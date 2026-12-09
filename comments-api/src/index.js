/**
 * Hitclub comments API: a Cloudflare Worker with a D1 (SQLite) database.
 *
 *   GET    /posts?before=ID   newest threads first, 30 at a time, each with all its replies
 *   POST   /posts             { body, parent_id?, website?, turnstile? }  ->  { post }
 *   DELETE /posts/ID          admin only: deletes a post (a thread takes its replies with it)
 *   GET    /admin             admin only: 204 if the key is right, 401 if not
 *
 * Everyone is "Anonymous": nothing about the poster is stored except a
 * scrambled IP address, kept for 24 hours to enforce the rate limits.
 */

const PAGE_SIZE = 30;
const MAX_CHARS = 2000;
const MAX_LINES = 50;
const MIN_GAP_MS = 15_000;        // one post per visitor every 15 seconds
const MAX_PER_HOUR = 20;          // per visitor
const MAX_PER_HOUR_ALL = 300;     // across the whole site: a brake on floods
const HOUR = 3_600_000;
const IP_HASH_TTL = 24 * HOUR;

// Spam is almost always links, so links aren't allowed at all.
const LINK_RE = /(https?:\/\/|www\.|\b[a-z0-9-]+\.(com|net|org|io|co|ru|cn|xyz|info|biz|top|site|online|shop|store|link|click|live|app|gg|ly|tk|cc|su|vip|win|club)\b)/i;

export default {
  async fetch(request, env, ctx) {
    const cors = corsHeaders(env, request.headers.get('Origin'));
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
    let res;
    try {
      res = await route(request, env, ctx);
    } catch (err) {
      console.error(err);
      res = json({ error: 'SOMETHING BROKE. TRY AGAIN.' }, 500);
    }
    for (const [k, v] of Object.entries(cors)) res.headers.set(k, v);
    return res;
  },

  // Daily clean-up (see "triggers" in wrangler.jsonc), so scrambled IPs are
  // erased after 24 hours even when nobody is posting.
  async scheduled(event, env, ctx) {
    ctx.waitUntil(eraseOldIpHashes(env, Date.now()));
  },
};

async function route(request, env, ctx) {
  const url = new URL(request.url);
  const path = url.pathname.replace(/\/+$/, '') || '/';
  const method = request.method;

  if (path === '/posts' && method === 'GET') return listPosts(url, env);

  // Writes only from the site itself (browsers always send Origin on these).
  if (method !== 'GET' && !originAllowed(env, request.headers.get('Origin'))) {
    return json({ error: 'NOT ALLOWED.' }, 403);
  }
  if (path === '/posts' && method === 'POST') return createPost(request, env, ctx);

  const one = path.match(/^\/posts\/(\d+)$/);
  if (one && method === 'DELETE') return deletePost(request, env, Number(one[1]));

  if (path === '/admin' && method === 'GET') {
    return (await isAdmin(request, env)) ? new Response(null, { status: 204 }) : json({ error: 'WRONG KEY.' }, 401);
  }
  if (path === '/') return json({ ok: true, service: 'hitclub-comments' });
  return json({ error: 'NOT FOUND.' }, 404);
}

/* ---------------- reading ---------------- */

async function listPosts(url, env) {
  const before = Number(url.searchParams.get('before')) || Number.MAX_SAFE_INTEGER;

  const [threadRows, totalRow] = await env.DB.batch([
    env.DB.prepare(
      'SELECT id, body, created_at FROM posts WHERE parent_id IS NULL AND id < ?1 ORDER BY id DESC LIMIT ?2'
    ).bind(before, PAGE_SIZE + 1),
    env.DB.prepare('SELECT COUNT(*) AS n FROM posts'),
  ]);
  const threads = threadRows.results;
  const more = threads.length > PAGE_SIZE;
  if (more) threads.pop();

  const byId = new Map(threads.map((t) => [t.id, Object.assign(t, { replies: [] })]));
  if (threads.length) {
    const { results } = await env.DB.prepare(
      'SELECT id, parent_id, body, created_at FROM posts WHERE parent_id IN (SELECT value FROM json_each(?1)) ORDER BY id'
    ).bind(JSON.stringify([...byId.keys()])).all();
    for (const r of results) byId.get(r.parent_id)?.replies.push({ id: r.id, body: r.body, created_at: r.created_at });
  }

  return json({
    threads,
    more,
    total: totalRow.results[0].n,
    read_only: env.READ_ONLY === 'true',
    turnstile: turnstileOn(env) ? env.TURNSTILE_SITE_KEY : null,
  });
}

/* ---------------- posting ---------------- */

async function createPost(request, env, ctx) {
  if (env.READ_ONLY === 'true') return json({ error: 'COMMENTS ARE CLOSED.' }, 403);
  if (!(request.headers.get('Content-Type') || '').includes('application/json')) {
    return json({ error: 'COULD NOT POST.' }, 415);
  }
  const raw = await request.text();
  if (raw.length > 20_000) return json({ error: "THAT'S TOO LONG." }, 413);
  let data;
  try { data = JSON.parse(raw); } catch { data = null; }
  if (!data || typeof data !== 'object') return json({ error: 'COULD NOT POST.' }, 400);

  // Honeypot: a field people never see. Only bots fill it in.
  if (data.website) return json({ error: 'COULD NOT POST.' }, 400);

  const ip = request.headers.get('CF-Connecting-IP') || '0.0.0.0';
  if (turnstileOn(env) && !(await passesTurnstile(env, data.turnstile, ip))) {
    return json({ error: 'BOT CHECK FAILED. TRY AGAIN.' }, 403);
  }

  const body = clean(data.body);
  if (!body) return json({ error: 'WRITE SOMETHING FIRST.' }, 400);
  if (body.length > MAX_CHARS) return json({ error: `THAT'S TOO LONG (${MAX_CHARS} CHARACTERS MAX).` }, 400);
  if (body.split('\n').length > MAX_LINES) return json({ error: 'TOO MANY LINES.' }, 400);
  if (LINK_RE.test(body)) return json({ error: 'NO LINKS, SORRY.' }, 400);

  // Replies always hang off the top-level post (one level of replies).
  let threadId = null;
  if (data.parent_id != null) {
    const pid = Number(data.parent_id);
    if (!Number.isSafeInteger(pid) || pid < 1) return json({ error: 'COULD NOT POST.' }, 400);
    const parent = await env.DB.prepare('SELECT id, parent_id FROM posts WHERE id = ?1').bind(pid).first();
    if (!parent) return json({ error: 'THAT POST WAS DELETED.' }, 404);
    threadId = parent.parent_id ?? parent.id;
  }

  const now = Date.now();
  const hash = await ipHash(env, ip);
  const seen = await env.DB.prepare(`SELECT
      (SELECT COUNT(*) FROM posts WHERE ip_hash = ?1 AND created_at > ?2) AS mine,
      (SELECT MAX(created_at) FROM posts WHERE ip_hash = ?1) AS last,
      (SELECT COUNT(*) FROM posts WHERE created_at > ?2) AS everyone,
      EXISTS (SELECT 1 FROM posts WHERE ip_hash = ?1 AND body = ?3) AS dupe`)
    .bind(hash, now - HOUR, body).first();

  if (seen.last && now - seen.last < MIN_GAP_MS) {
    const wait = Math.ceil((MIN_GAP_MS - (now - seen.last)) / 1000);
    return json({ error: `SLOW DOWN. WAIT ${wait} SECONDS.` }, 429, { 'Retry-After': String(wait) });
  }
  if (seen.mine >= MAX_PER_HOUR) return json({ error: "YOU'VE POSTED A LOT THIS HOUR. TRY AGAIN LATER." }, 429);
  if (seen.everyone >= MAX_PER_HOUR_ALL) return json({ error: 'THE BOARD IS BUSY. TRY AGAIN IN A BIT.' }, 429);
  if (seen.dupe) return json({ error: 'YOU ALREADY POSTED THAT.' }, 409);

  // Inserts only if the thread still exists (it may be deleted meanwhile).
  const post = await env.DB.prepare(`INSERT INTO posts (parent_id, body, created_at, ip_hash)
      SELECT ?1, ?2, ?3, ?4
      WHERE ?1 IS NULL OR EXISTS (SELECT 1 FROM posts WHERE id = ?1 AND parent_id IS NULL)
      RETURNING id, parent_id, body, created_at`)
    .bind(threadId, body, now, hash).first();
  if (!post) return json({ error: 'THAT POST WAS DELETED.' }, 404);

  ctx.waitUntil(eraseOldIpHashes(env, now));
  return json({ post }, 201);
}

// Tidy what people type: plain text only, no invisible tricks.
function clean(text) {
  if (typeof text !== 'string') return '';
  return text
    .normalize('NFC')
    .replace(/\r\n?/g, '\n')
    .replace(/\t/g, '  ')
    // control characters, zero-width spaces, text-direction overrides
    .replace(/[\u0000-\u0009\u000B-\u001F\u007F-\u009F​‎‏‪-‮⁦-⁩﻿]/g, '')
    // "zalgo" text: at most 3 stacked accents per letter
    .replace(/(\p{M}{3})\p{M}+/gu, '$1')
    .replace(/[  ]+$/gm, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/* ---------------- deleting ---------------- */

async function deletePost(request, env, id) {
  if (!(await isAdmin(request, env))) return json({ error: 'WRONG KEY.' }, 401);
  await env.DB.prepare('DELETE FROM posts WHERE id = ?1 OR parent_id = ?1').bind(id).run();
  return json({ ok: true });
}

async function isAdmin(request, env) {
  const auth = request.headers.get('Authorization') || '';
  const given = auth.startsWith('Bearer ') ? auth.slice(7) : '';
  if (!env.ADMIN_KEY || !given) return false;
  const enc = new TextEncoder();
  const [a, b] = await Promise.all([
    crypto.subtle.digest('SHA-256', enc.encode(env.ADMIN_KEY)),
    crypto.subtle.digest('SHA-256', enc.encode(given)),
  ]);
  return crypto.subtle.timingSafeEqual(a, b);
}

/* ---------------- spam limits ---------------- */

async function ipHash(env, ip) {
  const salt = await env.DB.prepare("SELECT value FROM meta WHERE key = 'ip_salt'").first('value');
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(salt + '|' + ipKey(ip)));
  return [...new Uint8Array(digest).slice(0, 16)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

// One IPv6 connection usually owns a whole /64 block, so limit per block.
function ipKey(ip) {
  if (!ip.includes(':')) return ip;
  const [head, tail] = ip.toLowerCase().split('::');
  const h = head ? head.split(':') : [];
  const t = tail ? tail.split(':') : [];
  const full = tail === undefined ? h : [...h, ...Array(Math.max(0, 8 - h.length - t.length)).fill('0'), ...t];
  return full.slice(0, 4).map((g) => g.replace(/^0+(?=.)/, '')).join(':') + '::/64';
}

function eraseOldIpHashes(env, now) {
  return env.DB.prepare('UPDATE posts SET ip_hash = NULL WHERE ip_hash IS NOT NULL AND created_at < ?1')
    .bind(now - IP_HASH_TTL).run();
}

function turnstileOn(env) {
  return Boolean(env.TURNSTILE_SITE_KEY && env.TURNSTILE_SECRET);
}

async function passesTurnstile(env, token, ip) {
  if (typeof token !== 'string' || !token) return false;
  const form = new FormData();
  form.append('secret', env.TURNSTILE_SECRET);
  form.append('response', token);
  form.append('remoteip', ip);
  const res = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', { method: 'POST', body: form });
  const out = await res.json().catch(() => ({}));
  return out.success === true;
}

/* ---------------- helpers ---------------- */

function allowedOrigins(env) {
  return (env.ALLOWED_ORIGINS || '').split(',').map((s) => s.trim()).filter(Boolean);
}

function originAllowed(env, origin) {
  return Boolean(origin) && allowedOrigins(env).includes(origin);
}

function corsHeaders(env, origin) {
  const h = { Vary: 'Origin' };
  if (originAllowed(env, origin)) {
    h['Access-Control-Allow-Origin'] = origin;
    h['Access-Control-Allow-Methods'] = 'GET, POST, DELETE, OPTIONS';
    h['Access-Control-Allow-Headers'] = 'Content-Type, Authorization';
    h['Access-Control-Max-Age'] = '86400';
  }
  return h;
}

function json(data, status = 200, headers = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
      ...headers,
    },
  });
}
