/* How the Hitclub Stole Christmas — player, countdown, snow */

// ---------------------------------------------------------------
// Tracklist. Fill in `title` and point `src` at an audio file
// (e.g. 'audio/01-a-clean-break.mp3') and the player will play it.
// Tracks without a `src` show a "no preview yet" message instead.
// ---------------------------------------------------------------
const TRACKS = [
  { artist: 'A Clean Break',     title: '', src: '' },
  { artist: 'epic fail',         title: '', src: '' },
  { artist: 'Healer',            title: '', src: '' },
  { artist: 'blehh',             title: '', src: '' },
  { artist: 'h4rtbrkr',          title: '', src: '' },
  { artist: 'Soul Bird',         title: '', src: '' },
  { artist: 'Untender',          title: '', src: '' },
  { artist: 'Hermit Of Babylon', title: '', src: '' },
  { artist: 'Slugcat',           title: '', src: '' },
  { artist: 'Bleeder',           title: '', src: '' },
  { artist: 'Dan Desolate',      title: '', src: '' },
  { artist: 'Cosolus',           title: '', src: '' },
  { artist: 'GULP',              title: '', src: '' },
  { artist: 'MIL3KARTON',        title: '', src: '' },
];

// Midnight at the start of release day, in the visitor's own time zone.
const RELEASE = new Date(2026, 11, 18, 0, 0, 0);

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

  const label = (i) => {
    const t = TRACKS[i];
    return pad2(i + 1) + '. ' + t.artist.toUpperCase() + (t.title ? ' — ' + t.title.toUpperCase() : '');
  };

  // build the naughty list
  const buttons = TRACKS.map((t, i) => {
    const li = document.createElement('li');
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'trk';
    b.innerHTML = '<span class="trk-n"></span><span class="trk-name"></span>';
    b.querySelector('.trk-n').textContent = pad2(i + 1);
    b.querySelector('.trk-name').textContent = t.artist + (t.title ? ' — ' + t.title : '');
    b.addEventListener('click', () => select(i, true));
    li.appendChild(b);
    el.list.appendChild(li);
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
    flash(Date.now() < RELEASE ? 'NO PREVIEW YET — OUT 12.18' : 'NO PREVIEW — STREAM IT BELOW');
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

/* ---------------- release countdown ---------------- */
(function countdown() {
  const line = $('release-line');
  const box = $('countdown');

  function tick() {
    const ms = RELEASE - Date.now();
    if (ms <= 0) {
      line.textContent = 'OUT NOW';
      box.hidden = true;
      return false;
    }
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
