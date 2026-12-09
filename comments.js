/* How the Hitclub Stole Christmas — anonymous comments, 4chan style.
 *
 * Everyone posts as "Anonymous". Top-level posts start threads; replies go
 * one level deep. Lines starting with ">" show as greentext, and ">>123"
 * links to post No.123.
 *
 * Talks to the comments API in comments-api/ (a Cloudflare Worker). Its
 * address is the data-api attribute on <section id="comments">; on
 * localhost the page uses the local API (npm run dev, port 8787) instead.
 *
 * Admin: open the page with #admin on the end of the address, enter the
 * admin key, and every post gets a [DELETE] button. The key is remembered
 * in this browser until you press [LOCK].
 */
(function comments() {
  const root = document.getElementById('comments');
  if (!root || !window.fetch) return;

  const LOCAL = /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname);
  const API = (LOCAL ? 'http://localhost:8787' : root.dataset.api || '').replace(/\/+$/, '');
  const KEY_STORE = 'hitclub-admin-key';
  const MAX_CHARS = 2000;
  const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

  const el = {
    formSlot: root.querySelector('#post-form-slot'),
    tpl: root.querySelector('#post-form-tpl'),
    count: root.querySelector('#comments-count'),
    msg: root.querySelector('#comments-msg'),
    threads: root.querySelector('#threads'),
    older: root.querySelector('#comments-older'),
    admin: root.querySelector('#admin'),
    adminLogin: root.querySelector('#admin-login'),
    adminKey: root.querySelector('#admin-key'),
    adminOn: root.querySelector('#admin-on'),
    adminStatus: root.querySelector('#admin-status'),
  };

  let cfg = { read_only: false, turnstile: null };
  let total = 0;
  let oldest = null;
  let started = false;
  let loading = false;
  let adminKey = store('get') || '';

  const pad2 = (n) => String(n).padStart(2, '0');

  function store(op, value) {
    try {
      if (op === 'get') return localStorage.getItem(KEY_STORE);
      if (op === 'set') localStorage.setItem(KEY_STORE, value);
      if (op === 'del') localStorage.removeItem(KEY_STORE);
    } catch (e) { /* storage blocked: admin key just isn't remembered */ }
    return null;
  }

  // 12/09/26(Wed)21:52:07 in the visitor's own time zone
  function stamp(ms) {
    const d = new Date(ms);
    return pad2(d.getMonth() + 1) + '/' + pad2(d.getDate()) + '/' + pad2(d.getFullYear() % 100) +
      '(' + DAYS[d.getDay()] + ')' + pad2(d.getHours()) + ':' + pad2(d.getMinutes()) + ':' + pad2(d.getSeconds());
  }

  function make(tag, className, text) {
    const n = document.createElement(tag);
    if (className) n.className = className;
    if (text != null) n.textContent = text;
    return n;
  }

  function actButton(label, act, ariaLabel) {
    const b = make('button', 'post-act' + (act === 'delete' ? ' post-del' : ''), '[' + label + ']');
    b.type = 'button';
    b.dataset.act = act;
    b.setAttribute('aria-label', ariaLabel);
    return b;
  }

  /* ---------------- showing posts ---------------- */

  // Plain text only (never HTML): greentext lines and >>123 links are
  // built as separate elements around text nodes.
  function fillBody(box, text) {
    text.split('\n').forEach((line, i) => {
      if (i) box.append('\n');
      const green = line.startsWith('>') && !/^>>\d/.test(line);
      const target = green ? box.appendChild(make('span', 'gt')) : box;
      line.split(/(>>\d+)/).forEach((part) => {
        if (/^>>\d+$/.test(part)) {
          const a = make('a', 'post-ref', part);
          a.href = '#p' + part.slice(2);
          target.append(a);
        } else if (part) {
          target.append(part);
        }
      });
    });
  }

  function renderPost(p, isReply) {
    const post = make('article', 'post ' + (isReply ? 'reply' : 'op'));
    post.id = 'p' + p.id;
    post.dataset.id = p.id;

    const head = make('header', 'post-head');
    const time = make('time', null, stamp(p.created_at));
    time.dateTime = new Date(p.created_at).toISOString();
    const no = make('a', 'post-no', 'No.' + p.id);
    no.href = '#p' + p.id;
    head.append(
      make('span', 'post-name', 'Anonymous'), ' ', time, ' ', no, ' ',
      actButton('REPLY', 'reply', 'Reply to No.' + p.id), ' ',
      actButton('DELETE', 'delete', 'Delete No.' + p.id)
    );

    const body = make('div', 'post-body');
    fillBody(body, p.body);
    post.append(head, body);
    return post;
  }

  function renderThread(t) {
    const thread = make('div', 'thread');
    thread.dataset.id = t.id;
    const replies = make('div', 'replies');
    (t.replies || []).forEach((r) => replies.append(renderPost(r, true)));
    thread.append(renderPost(t, false), replies);
    return thread;
  }

  function renderCount() {
    el.count.textContent = total === 1 ? '1 POST' : total + ' POSTS';
    el.count.hidden = false;
  }

  function message(text, retry) {
    el.msg.textContent = text;
    if (retry) {
      const b = make('button', 'post-act', '[TRY AGAIN]');
      b.type = 'button';
      b.addEventListener('click', () => { message('LOADING COMMENTS…'); load(false); });
      el.msg.append(' ', b);
    }
    el.msg.hidden = !text;
  }

  function updateEmpty() {
    if (el.threads.children.length) message('');
    else message(cfg.read_only ? '' : 'NO POSTS YET. START A THREAD.');
  }

  function flash(node) {
    node.classList.remove('is-hl');
    void node.offsetWidth; // restart the animation
    node.classList.add('is-hl');
  }

  function jumpTo(id, smooth) {
    const target = document.getElementById('p' + id);
    if (!target) return false;
    target.scrollIntoView({ behavior: smooth ? 'smooth' : 'auto', block: 'center' });
    flash(target);
    return true;
  }

  /* ---------------- loading ---------------- */

  async function load(more) {
    if (loading) return;
    loading = true;
    el.older.disabled = true;
    try {
      const res = await fetch(API + '/posts' + (more && oldest ? '?before=' + oldest : ''), {
        headers: { Accept: 'application/json' },
      });
      if (!res.ok) throw new Error('HTTP ' + res.status);
      const data = await res.json();
      cfg = data;
      total = data.total;
      root.classList.toggle('is-closed', !!data.read_only);
      if (!more) el.threads.textContent = '';
      data.threads.forEach((t) => el.threads.append(renderThread(t)));
      if (data.threads.length) oldest = data.threads[data.threads.length - 1].id;
      el.older.hidden = !data.more;
      renderCount();
      if (!more) {
        showMainForm();
        const m = location.hash.match(/^#p(\d+)$/);
        if (m) jumpTo(m[1], false);
      }
      updateEmpty();
    } catch (err) {
      if (!more) message("COULDN'T LOAD THE COMMENTS.", true);
    } finally {
      loading = false;
      el.older.disabled = false;
    }
  }

  /* ---------------- posting ---------------- */

  function makeForm(parentId) {
    const form = el.tpl.content.firstElementChild.cloneNode(true);
    const ta = form.elements.body;
    const counter = form.querySelector('.post-count');
    form.querySelector('.post-form-title').textContent = parentId ? 'REPLY TO No.' + parentId : 'NEW THREAD';
    ta.maxLength = MAX_CHARS;
    const close = form.querySelector('.post-close');
    if (parentId) close.addEventListener('click', () => form.remove());
    else close.remove();

    const updateCount = () => {
      counter.textContent = ta.value.length + '/' + MAX_CHARS;
      counter.classList.toggle('is-near', ta.value.length > MAX_CHARS - 200);
    };
    ta.addEventListener('input', () => { updateCount(); formStatus(form, ''); });
    ta.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); form.requestSubmit(); }
      if (e.key === 'Escape' && parentId && !ta.value.trim()) form.remove();
    });
    form.addEventListener('submit', (e) => { e.preventDefault(); submit(form, parentId, updateCount); });
    updateCount();
    return form;
  }

  function showMainForm() {
    el.formSlot.textContent = '';
    el.formSlot.append(cfg.read_only ? make('p', 'comments-msg', 'COMMENTS ARE CLOSED.') : makeForm(null));
  }

  function formStatus(form, text, isError) {
    const s = form.querySelector('.post-status');
    s.textContent = text;
    s.classList.toggle('is-error', !!isError);
  }

  async function submit(form, parentId, updateCount) {
    const ta = form.elements.body;
    const button = form.querySelector('button[type="submit"]');
    if (!ta.value.trim()) { formStatus(form, 'WRITE SOMETHING FIRST.', true); ta.focus(); return; }
    button.disabled = true;
    formStatus(form, 'POSTING…');
    try {
      const payload = { body: ta.value, website: form.elements.website.value };
      if (parentId) payload.parent_id = parentId;
      if (cfg.turnstile) {
        formStatus(form, 'CHECKING YOU’RE NOT A BOT…');
        payload.turnstile = await turnstileToken(form);
        formStatus(form, 'POSTING…');
      }
      const res = await fetch(API + '/posts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) { formStatus(form, data.error || 'THAT DIDN’T WORK. TRY AGAIN.', true); return; }

      ta.value = '';
      updateCount();
      total += 1;
      renderCount();
      const p = data.post;
      if (p.parent_id) {
        const thread = el.threads.querySelector('.thread[data-id="' + p.parent_id + '"]');
        if (thread) {
          const post = renderPost(p, true);
          thread.querySelector('.replies').append(post);
          form.remove();
          flash(post);
        }
      } else {
        const thread = renderThread(Object.assign(p, { replies: [] }));
        el.threads.prepend(thread);
        formStatus(form, 'POSTED.');
        updateEmpty();
        flash(thread.firstElementChild);
      }
    } catch (err) {
      formStatus(form, err && err.message === 'bot-check'
        ? 'THE BOT CHECK DIDN’T LOAD. TRY AGAIN.'
        : 'COULDN’T REACH THE SERVER. TRY AGAIN.', true);
    } finally {
      button.disabled = false;
    }
  }

  function openReply(thread, quoteId) {
    const threadId = thread.dataset.id;
    // keep one reply box open at a time, unless someone's typing in another
    root.querySelectorAll('.thread > .post-form').forEach((f) => {
      if (f.parentNode !== thread && !f.elements.body.value.trim()) f.remove();
    });
    let form = thread.querySelector(':scope > .post-form');
    if (!form) {
      form = makeForm(threadId);
      thread.append(form);
    }
    const ta = form.elements.body;
    const quote = '>>' + quoteId;
    if (quoteId !== threadId && !ta.value.includes(quote)) {
      ta.value = quote + '\n' + ta.value;
      ta.dispatchEvent(new Event('input'));
    }
    ta.focus();
    ta.setSelectionRange(ta.value.length, ta.value.length);
    form.scrollIntoView({ block: 'nearest' });
  }

  /* ---------------- bot check (only if Turnstile is turned on in the API) ---------------- */

  let turnstileScript;
  function loadTurnstile() {
    if (window.turnstile) return Promise.resolve();
    if (!turnstileScript) {
      turnstileScript = new Promise((resolve, reject) => {
        const s = document.createElement('script');
        s.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
        s.async = true;
        s.onload = resolve;
        s.onerror = () => { turnstileScript = null; reject(new Error('bot-check')); };
        document.head.append(s);
      });
    }
    return turnstileScript;
  }

  async function turnstileToken(form) {
    await loadTurnstile();
    const box = form.querySelector('.ts-box');
    return new Promise((resolve, reject) => {
      if (box.dataset.wid) { try { window.turnstile.remove(box.dataset.wid); } catch (e) { /* already gone */ } }
      box.dataset.wid = window.turnstile.render(box, {
        sitekey: cfg.turnstile,
        theme: 'dark',
        appearance: 'interaction-only', // invisible unless Cloudflare wants a click
        callback: resolve,
        'error-callback': () => reject(new Error('bot-check')),
      });
    });
  }

  /* ---------------- admin ---------------- */

  function setAdmin(key) {
    adminKey = key;
    if (key) store('set', key); else store('del');
    root.classList.toggle('is-admin', !!key);
    el.adminLogin.hidden = !!key;
    el.adminOn.hidden = !key;
    el.adminStatus.textContent = '';
  }

  function showAdmin() {
    el.admin.hidden = false;
    setAdmin(adminKey);
  }

  el.adminLogin.addEventListener('submit', async (e) => {
    e.preventDefault();
    const key = el.adminKey.value.trim();
    if (!key) return;
    el.adminStatus.textContent = 'CHECKING…';
    try {
      const res = await fetch(API + '/admin', { headers: { Authorization: 'Bearer ' + key } });
      if (res.status === 204) {
        el.adminKey.value = '';
        setAdmin(key);
      } else {
        el.adminStatus.textContent = 'WRONG KEY.';
      }
    } catch (err) {
      el.adminStatus.textContent = 'COULDN’T REACH THE SERVER.';
    }
  });
  root.querySelector('#admin-lock').addEventListener('click', () => setAdmin(''));

  async function deletePost(post) {
    const id = post.dataset.id;
    const isOp = post.classList.contains('op');
    const thread = post.closest('.thread');
    const n = isOp ? thread.querySelectorAll('.reply').length : 0;
    const what = 'No.' + id + (n ? ' and its ' + n + (n === 1 ? ' reply' : ' replies') : '');
    if (!window.confirm('Delete ' + what + '? This can’t be undone.')) return;
    try {
      const res = await fetch(API + '/posts/' + id, {
        method: 'DELETE',
        headers: { Authorization: 'Bearer ' + adminKey },
      });
      if (res.status === 401) {
        setAdmin('');
        el.adminStatus.textContent = 'THE ADMIN KEY STOPPED WORKING. ENTER IT AGAIN.';
        return;
      }
      if (!res.ok) throw new Error('HTTP ' + res.status);
      (isOp ? thread : post).remove();
      total = Math.max(0, total - 1 - n);
      renderCount();
      updateEmpty();
    } catch (err) {
      window.alert('Couldn’t delete ' + what + '. Try again.');
    }
  }

  /* ---------------- clicks on posts ---------------- */

  el.threads.addEventListener('click', (e) => {
    const act = e.target.closest('[data-act]');
    if (act) {
      const post = act.closest('.post');
      if (act.dataset.act === 'reply') openReply(post.closest('.thread'), post.dataset.id);
      if (act.dataset.act === 'delete') deletePost(post);
      return;
    }
    const ref = e.target.closest('a.post-ref');
    if (ref && jumpTo(ref.hash.slice(2), true)) {
      e.preventDefault();
      history.replaceState(null, '', ref.hash);
    }
  });

  el.older.addEventListener('click', () => load(true));

  /* ---------------- start: only once the visitor gets near the comments ---------------- */

  function start() {
    if (started) return;
    started = true;
    load(false);
  }

  const wantsComments = () => /^#(comments|admin|p\d+)$/.test(location.hash);
  if (location.hash === '#admin' || adminKey) showAdmin();
  if (wantsComments() || !('IntersectionObserver' in window)) {
    start();
  } else {
    const io = new IntersectionObserver((entries) => {
      if (entries.some((en) => en.isIntersecting)) { io.disconnect(); start(); }
    }, { rootMargin: '600px 0px' });
    io.observe(root);
  }
  window.addEventListener('hashchange', () => {
    if (location.hash === '#admin') showAdmin();
    if (wantsComments()) start();
    const m = location.hash.match(/^#p(\d+)$/);
    if (m) jumpTo(m[1], true);
  });
})();
