/* How the Hitclub Stole Christmas — player, countdown, snow */

// ---------------------------------------------------------------
// Tracklist, in album order. Titles and artists are shown exactly as
// written here (no forced capitals), so keep the spelling as-is.
// `src` is each track's 15-second preview in audio/ (picked 2026-12-17);
// tracks without one show "no preview yet".
// ---------------------------------------------------------------
const TRACKS = [
  { title: 'it’s a wonderful life',                    artist: 'Healer',            src: 'audio/01-healer.mp3' },
  { title: 'it’s christmas!',                          artist: 'h4rtbrkr',          src: 'audio/02-h4rtbrkr.mp3' },
  { title: 'Bury Me Alive in Coal',                    artist: 'Untender',          src: 'audio/03-untender.mp3' },
  { title: 'snowday!',                                 artist: 'Hermit of Babylon', src: 'audio/04-hermit-of-babylon.mp3' },
  { title: 'this december',                            artist: 'cosolus',           src: 'audio/05-cosolus.mp3' },
  { title: 'christmas party',                          artist: 'bleeder',           src: 'audio/06-bleeder.mp3' },
  { title: 'your cold heart',                          artist: 'GULP!',             src: 'audio/07-gulp.mp3' },
  { title: 'Blood on the Snow',                        artist: 'SOVLBIRD',          src: 'audio/08-sovlbird.mp3' },
  { title: 'eyes wide shut',                           artist: 'a clean break',     src: 'audio/09-a-clean-break.mp3' },
  { title: 'i’m painting my walls blehh for christmas', artist: 'blehh',             src: 'audio/10-blehh.mp3' },
  { title: 'gay love song.wav',                        artist: 'mil3karton',        src: 'audio/11-mil3karton.mp3' },
  { title: 'Healer Hit His Head',                      artist: 'Slugcat',           src: 'audio/12-slugcat.mp3' },
  { title: 'Frostbiter',                               artist: 'epic fail',         src: 'audio/13-epic-fail.mp3' },
  { title: 'christmas',                                artist: 'Dan Desolate',      src: 'audio/14-dan-desolate.mp3' },
];

// Release: midnight at the start of December 18 in New York (EST, UTC-5).
// It's the same moment for every visitor, wherever they are. At that moment
// the page switches itself to its "out now" version (see "release switch"
// below), so nothing has to be deployed at midnight.
const RELEASE = new Date('2026-12-18T00:00:00-05:00');
// Add ?outnow to the address to see the page as it will look after release.
const PREVIEW_OUT = new URLSearchParams(location.search).has('outnow');
const isOut = () => PREVIEW_OUT || Date.now() >= RELEASE;

const $ = (id) => document.getElementById(id);
const pad2 = (n) => String(n).padStart(2, '0');
const fmtTime = (s) => (isFinite(s) ? pad2(Math.floor(s / 60)) + ':' + pad2(Math.floor(s % 60)) : '00:00');

/* ---------------- player ---------------- */
(function player() {
  const el = {
    root: $('listen'),
    status: $('status'),
    now: $('now-playing'),
    time: $('time'),
    seek: $('seek'),
    fill: $('seek-fill'),
    play: $('play'),
    list: $('tracks'),
  };
  const audio = new Audio();
  audio.preload = 'none';

  let cur = 0;
  let messageTimer = null;

  // player display, Winamp style: "01. artist — title"
  const label = (i) => {
    const t = TRACKS[i];
    return pad2(i + 1) + '. ' + t.artist + (t.title ? ' — ' + t.title : '');
  };

  // build the naughty list: number, then title over artist.
  // Two separate lists (01–07, 08–14) so each column stacks on its own
  // and a long title in one column doesn't push rows apart in the other.
  const half = Math.ceil(TRACKS.length / 2);
  const cols = [document.createElement('ol'), document.createElement('ol')];
  cols[1].start = half + 1;
  cols.forEach((ol) => el.list.appendChild(ol));

  const buttons = TRACKS.map((t, i) => {
    const li = document.createElement('li');
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'trk';
    b.innerHTML = '<span class="trk-n"></span><span class="trk-text"><span class="trk-title"></span><span class="trk-artist"></span></span>';
    b.querySelector('.trk-n').textContent = pad2(i + 1);
    b.querySelector('.trk-title').textContent = t.title;
    b.querySelector('.trk-artist').textContent = t.artist;
    b.addEventListener('click', () => select(i, true));
    li.appendChild(b);
    cols[i < half ? 0 : 1].appendChild(li);
    return b;
  });

  function setStatus(s) { el.status.textContent = s; }

  function setPlaying(on) {
    el.root.classList.toggle('is-playing', on);
    el.play.setAttribute('aria-label', on ? 'Pause' : 'Play');
    setStatus(on ? 'PLAYING' : (audio.currentTime > 0 ? 'PAUSED' : 'STOPPED'));
  }

  function flash(msg) {
    clearTimeout(messageTimer);
    el.now.textContent = msg;
    messageTimer = setTimeout(() => { el.now.textContent = label(cur); }, 2400);
  }

  function select(i, autoplay) {
    cur = (i + TRACKS.length) % TRACKS.length;
    buttons.forEach((b, j) => b.setAttribute('aria-current', j === cur ? 'true' : 'false'));
    clearTimeout(messageTimer);
    el.now.textContent = label(cur);
    audio.pause();
    el.fill.style.width = '0%';
    el.time.textContent = '00:00';
    const src = TRACKS[cur].src;
    if (src) {
      audio.src = src;
      if (autoplay) play();
      else setPlaying(false);
    } else {
      audio.removeAttribute('src');
      setPlaying(false);
      if (autoplay) noPreview();
    }
  }

  function noPreview() {
    setStatus('NO PREVIEW');
    const canStream = !$('buy').hidden;
    flash(!isOut() ? 'NO PREVIEW YET — OUT 12.18'
      : canStream ? 'NO PREVIEW — STREAM IT BELOW' : 'NO PREVIEW');
  }

  function play() {
    if (!TRACKS[cur].src) { noPreview(); return; }
    audio.play().then(() => setPlaying(true)).catch(() => {
      setStatus('ERROR');
      flash('COULD NOT LOAD THIS TRACK');
    });
  }

  el.play.addEventListener('click', () => {
    if (!audio.paused) { audio.pause(); setPlaying(false); }
    else play();
  });
  $('stop').addEventListener('click', () => {
    audio.pause();
    if (audio.src) audio.currentTime = 0;
    el.fill.style.width = '0%';
    el.time.textContent = '00:00';
    el.root.classList.remove('is-playing');
    el.play.setAttribute('aria-label', 'Play');
    setStatus('STOPPED');
  });
  $('prev').addEventListener('click', () => select(cur - 1, !audio.paused));
  $('next').addEventListener('click', () => select(cur + 1, !audio.paused));

  audio.addEventListener('timeupdate', () => {
    const pct = audio.duration ? (audio.currentTime / audio.duration) * 100 : 0;
    el.fill.style.width = pct + '%';
    el.seek.setAttribute('aria-valuenow', Math.round(pct));
    el.time.textContent = fmtTime(audio.currentTime);
  });
  audio.addEventListener('ended', () => select(cur + 1, true));

  // seeking: click / tap on the bar, or arrow keys when it has focus
  el.seek.addEventListener('click', (e) => {
    if (!audio.duration) return;
    const r = el.seek.getBoundingClientRect();
    audio.currentTime = ((e.clientX - r.left) / r.width) * audio.duration;
  });
  el.seek.addEventListener('keydown', (e) => {
    if (!audio.duration) return;
    if (e.key === 'ArrowRight') { audio.currentTime = Math.min(audio.duration, audio.currentTime + 5); e.preventDefault(); }
    if (e.key === 'ArrowLeft') { audio.currentTime = Math.max(0, audio.currentTime - 5); e.preventDefault(); }
  });

  select(0, false);
})();

/* ---------------- newsletter signup (EmailOctopus) ---------------- */
// EmailOctopus's own form loads off screen inside #eo-engine and brings
// its reCAPTCHA spam check with it. Our form, styled like the rest of
// the site, hands it the address, submits it and shows what it says back.
(function signup() {
  const form = $('signup-form');
  const engine = $('eo-engine');
  if (!form || !engine) return;
  const input = $('signup-email');
  const button = form.querySelector('button');
  const status = $('signup-status');
  let tried = false;
  let timer = 0;

  function show(msg, isError) {
    status.textContent = msg;
    status.classList.toggle('is-error', !!isError);
  }
  function settle() {
    clearTimeout(timer);
    button.disabled = false;
  }

  // Keep the hidden form out of the tab order, and pass its error messages on.
  new MutationObserver(() => {
    engine.querySelectorAll('a, input, button, iframe, textarea').forEach((el) => {
      if (el.getAttribute('tabindex') !== '-1') el.setAttribute('tabindex', '-1');
    });
    const err = engine.querySelector('.emailoctopus-error-message');
    const msg = err && err.textContent.trim();
    if (tried && msg && !form.hidden) {
      show(msg.toUpperCase(), true);
      settle();
    }
  }).observe(engine, { childList: true, subtree: true, characterData: true });

  document.addEventListener('emailoctopus:form.success', (e) => {
    settle();
    const contact = (e.detail && e.detail.contact) || {};
    form.reset();
    form.hidden = true;
    show(String(contact.status).toLowerCase() === 'pending'
      ? 'ALMOST THERE: CHECK YOUR INBOX TO CONFIRM.'
      : isOut() ? "YOU'RE ON THE LIST." : "YOU'RE ON THE LIST. SEE YOU 12.18.");
  });

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    if (button.disabled || !form.reportValidity()) return;
    const email = input.value.trim();
    if (!/\S+@\S+\.\S+/.test(email)) { // the same check EmailOctopus makes
      show("THAT EMAIL DOESN'T LOOK RIGHT.", true);
      input.focus();
      return;
    }
    const eo = engine.querySelector('form');
    if (!eo) {
      show('STILL LOADING. TRY AGAIN IN A SECOND.', true);
      return;
    }
    // Start clean: no old error message, and a fresh spam-check token.
    const err = engine.querySelector('.emailoctopus-error-message');
    if (err) err.textContent = '';
    eo.querySelectorAll('[name="recaptcha-response"]').forEach((el) => el.remove());
    if (window.grecaptcha && eo.dataset.recaptchaWidgetId !== undefined) {
      try { window.grecaptcha.reset(eo.dataset.recaptchaWidgetId); } catch (_) { /* not ready yet */ }
    }
    eo.querySelector('input[type=email]').value = email;

    tried = true;
    button.disabled = true;
    show('SENDING…');
    timer = setTimeout(() => {
      show('NO ANSWER FROM THE SIGN-UP SERVICE. TRY AGAIN.', true);
      button.disabled = false;
    }, 60000);
    // EmailOctopus's script listens for this, runs reCAPTCHA, then sends the address.
    eo.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
  });
})();

/* ---------------- release switch + countdown ---------------- */
// Before release the page shows the countdown and PRESALE. At release it
// swaps in the "out now" version written into index.html:
//   data-after="…"   the element's text after release
//   data-after-only  hidden before release, shown after
function applyRelease() {
  document.querySelectorAll('[data-after]').forEach((el) => { el.textContent = el.dataset.after; });
  document.querySelectorAll('[data-after-only]').forEach((el) => { el.hidden = false; });
}

(function countdown() {
  const box = $('countdown');

  function tick() {
    if (isOut()) {
      box.hidden = true;
      applyRelease();
      return false;
    }
    const ms = RELEASE - Date.now();
    const s = Math.floor(ms / 1000);
    const d = Math.floor(s / 86400);
    const h = Math.floor((s % 86400) / 3600);
    const m = Math.floor((s % 3600) / 60);
    box.textContent = pad2(d) + 'D ' + pad2(h) + 'H ' + pad2(m) + 'M ' + pad2(s % 60) + 'S';
    box.hidden = false;
    return true;
  }

  if (tick()) {
    const t = setInterval(() => { if (!tick()) clearInterval(t); }, 1000);
  }
})();

/* ---------------- snowy cover video ---------------- */
// Visitors who turn off animations get the still cover (the video's poster).
(function cover() {
  const video = $('cover');
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
  if (!video) return;
  function apply() {
    if (reduce.matches) {
      video.removeAttribute('autoplay');
      video.pause();
      video.currentTime = 0;
      video.load(); // back to the poster
    } else {
      video.play().catch(() => {}); // blocked autoplay just leaves the poster
    }
  }
  if (reduce.matches) apply();
  reduce.addEventListener('change', apply);
})();

/* ---------------- falling snow ---------------- */
(function snow() {
  const canvas = $('snowfall');
  if (!canvas || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const ctx = canvas.getContext('2d');
  let w = 0, h = 0, flakes = [];

  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    w = window.innerWidth;
    h = window.innerHeight;
    canvas.width = w * dpr;
    canvas.height = h * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const count = Math.round(Math.min(140, (w * h) / 11000));
    while (flakes.length < count) flakes.push(make(true));
    flakes.length = count;
  }

  function make(anywhere) {
    return {
      x: Math.random() * w,
      y: anywhere ? Math.random() * h : -4,
      r: 0.6 + Math.random() * 1.6,
      vy: 0.25 + Math.random() * 0.7,
      drift: Math.random() * Math.PI * 2,
      a: 0.25 + Math.random() * 0.5,
    };
  }

  function frame() {
    ctx.clearRect(0, 0, w, h);
    for (const f of flakes) {
      f.drift += 0.01;
      f.y += f.vy;
      f.x += Math.sin(f.drift) * 0.3;
      if (f.y > h + 4) Object.assign(f, make(false));
      ctx.globalAlpha = f.a;
      ctx.fillStyle = '#f4f1ea';
      ctx.beginPath();
      ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
      ctx.fill();
    }
    requestAnimationFrame(frame);
  }

  window.addEventListener('resize', resize);
  resize();
  requestAnimationFrame(frame);
})();

// ---------------------------------------------------------------
// The CD box. The CD is sold in the label's shop, so its price and
// stock come from the shop's items.json (item ID below). If that can't
// be read, the box keeps the price written in index.html. If the shop
// no longer lists the CD, the box and its menu link are hidden.
// ---------------------------------------------------------------
(() => {
  const box = document.getElementById('cd');
  if (!box) return;
  const ITEMS = 'https://hitclubrecords.com/merch/items.json';
  const ID = 'hcr001-cd';

  fetch(ITEMS)
    .then((res) => {
      if (!res.ok) throw new Error('HTTP ' + res.status);
      return res.json();
    })
    .then((data) => {
      const cd = (data.items || []).find((item) => item.id === ID);
      if (!cd || cd.draft) {
        box.hidden = true;
        const link = document.querySelector('.top nav a[href="#cd"]');
        if (link) link.hidden = true;
        return;
      }
      const price = Number(cd.price);
      if (price > 0) {
        document.getElementById('cd-price').textContent = new Intl.NumberFormat('en-US', {
          style: 'currency',
          currency: String(data.currency || 'usd').toUpperCase(),
          minimumFractionDigits: Number.isInteger(price) ? 0 : 2,
        }).format(price);
      }
      if (cd.soldOut) {
        document.getElementById('cd-stock').textContent = 'SOLD OUT';
        const buy = document.getElementById('cd-buy');
        buy.textContent = 'SOLD OUT';
        buy.classList.remove('btn-red');
      }
    })
    .catch((err) => console.warn('CD box: could not read the shop', err));
})();
