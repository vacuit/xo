/* ══════════════════════════════════════════════════════════════════
   HOME VIEW ANIMATIONS, CANVAS & DYNAMIC STATS HYDRATION
   ══════════════════════════════════════════════════════════════════ */
import { el } from './dom.js';

const reducedMotionQuery = typeof window !== 'undefined' && window.matchMedia
  ? window.matchMedia('(prefers-reduced-motion: reduce)')
  : { matches: false, addEventListener: null };

let homeActive = true;
let drawWaveFn = null;
let syncLyricTimerFn = null;

export function setHomeActive(active) {
  homeActive = Boolean(active);
  if (homeActive && drawWaveFn) drawWaveFn();
  if (syncLyricTimerFn) syncLyricTimerFn();
}

export function hydrateStats(totalCommands, totalCategories) {
  const totalBadge = document.getElementById('total-badge');
  if (totalBadge && Number.isFinite(Number(totalCommands))) {
    totalBadge.replaceChildren(
      el('strong', { textContent: String(totalCommands) }),
      ' commands'
    );
  }

  const homeCmds = document.getElementById('home-stat-cmds');
  if (homeCmds && Number.isFinite(Number(totalCommands))) {
    homeCmds.dataset.count = String(totalCommands);
    homeCmds.replaceChildren(String(totalCommands), el('sup', { textContent: '+' }));
  }

  const homeCats = document.getElementById('home-stat-cats');
  if (homeCats && Number.isFinite(Number(totalCategories))) {
    homeCats.dataset.count = String(totalCategories);
    homeCats.textContent = String(totalCategories);
  }
}

function initStarfield() {
  const cvs = document.getElementById('star-canvas');
  if (!cvs) return;
  const ctx = cvs.getContext('2d');
  if (!ctx) return;

  let stars = [];
  let W = 0;
  let H = 0;
  let isMobile = false;
  let shootingStar = null;
  let t = 0;
  let lastFrame = 0;
  let rafId = null;

  function resize() {
    W = cvs.width = window.innerWidth;
    H = cvs.height = window.innerHeight;
    isMobile = W < 768;
    const density = isMobile ? 16000 : 9000;
    const n = Math.min(isMobile ? 45 : 95, Math.floor((W * H) / density));
    stars = Array.from({ length: n }, (_, idx) => ({
      x: Math.random() * W,
      y: Math.random() * H,
      r: Math.random() * 1.1 + 0.3,
      a: Math.random() * 0.55 + 0.15,
      sp: Math.random() * 0.025 + 0.008,
      ph: Math.random() * Math.PI * 2,
      sparkle: idx % 6 === 0,
    }));
  }

  function drawFourPointStar(x, y, radius, alpha) {
    ctx.save();
    ctx.translate(x, y);
    ctx.beginPath();
    const outer = radius * 3.2;
    const inner = radius * 0.55;
    for (let i = 0; i < 4; i++) {
      const angle = (i * Math.PI) / 2;
      ctx.lineTo(Math.cos(angle) * outer, Math.sin(angle) * outer);
      const midAngle = angle + Math.PI / 4;
      ctx.lineTo(Math.cos(midAngle) * inner, Math.sin(midAngle) * inner);
    }
    ctx.closePath();
    ctx.fillStyle = `rgba(248, 250, 252, ${alpha.toFixed(3)})`;
    ctx.fill();
    ctx.restore();
  }

  function renderFrame(animate) {
    ctx.clearRect(0, 0, W, H);
    if (animate) t++;

    for (const s of stars) {
      const a = animate
        ? s.a * (0.4 + 0.6 * Math.sin(s.ph + t * s.sp))
        : s.a * 0.75;
      if (s.sparkle) {
        drawFourPointStar(s.x, s.y, s.r, a);
      } else {
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.r, 0, 6.2832);
        ctx.fillStyle = `rgba(226, 232, 240, ${a.toFixed(3)})`;
        ctx.fill();
      }
    }

    if (animate && !isMobile) {
      if (!shootingStar && Math.random() < 0.008) {
        shootingStar = {
          x: Math.random() * W * 0.8 + W * 0.1,
          y: Math.random() * H * 0.35,
          vx: 9 + Math.random() * 5,
          vy: 4 + Math.random() * 3,
          life: 0,
          maxLife: 28,
        };
      }
      if (shootingStar) {
        shootingStar.x += shootingStar.vx;
        shootingStar.y += shootingStar.vy;
        shootingStar.life++;
        const progress = shootingStar.life / shootingStar.maxLife;
        const opacity = Math.sin(progress * Math.PI) * 0.75;
        const grad = ctx.createLinearGradient(
          shootingStar.x, shootingStar.y,
          shootingStar.x - shootingStar.vx * 5, shootingStar.y - shootingStar.vy * 5
        );
        grad.addColorStop(0, `rgba(255,255,255,${opacity.toFixed(3)})`);
        grad.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.strokeStyle = grad;
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(shootingStar.x, shootingStar.y);
        ctx.lineTo(shootingStar.x - shootingStar.vx * 5, shootingStar.y - shootingStar.vy * 5);
        ctx.stroke();
        if (shootingStar.life >= shootingStar.maxLife) shootingStar = null;
      }
    }
  }

  function stopLoop() {
    if (rafId !== null) {
      cancelAnimationFrame(rafId);
      rafId = null;
    }
  }

  function tick(now) {
    if (document.hidden || reducedMotionQuery.matches) {
      rafId = null;
      return;
    }
    rafId = requestAnimationFrame(tick);
    if (now - lastFrame < (isMobile ? 45 : 34)) return;
    lastFrame = now;
    renderFrame(true);
  }

  function syncState() {
    stopLoop();
    if (document.hidden) return;
    if (reducedMotionQuery.matches) {
      shootingStar = null;
      renderFrame(false);
      return;
    }
    rafId = requestAnimationFrame(tick);
  }

  document.addEventListener('visibilitychange', syncState);
  if (typeof reducedMotionQuery.addEventListener === 'function') {
    reducedMotionQuery.addEventListener('change', syncState);
  }
  window.addEventListener('resize', () => {
    resize();
    if (reducedMotionQuery.matches) renderFrame(false);
  }, { passive: true });

  resize();
  syncState();
}

function initLyricCycler() {
  const lyricEl = document.getElementById('live-lyric-line');
  const barEl = document.getElementById('live-lyric-bar');
  if (!lyricEl || !barEl) return;

  const lines = [
    { text: '♪ "Oh, baby, where are you now when I need you most?"', pct: '38%' },
    { text: '♪ "I\'d give it all just to hold you close..."', pct: '56%' },
    { text: '♪ "Sorry that I broke your heart, your heart..."', pct: '74%' },
    { text: '♪ "Thought I almost died in my dream again..."', pct: '89%' },
  ];
  let idx = 0;
  let intervalId = null;
  let fadeTimerId = null;

  function stepLyric() {
    if (document.hidden || !homeActive || reducedMotionQuery.matches) return;
    idx = (idx + 1) % lines.length;
    lyricEl.style.opacity = '0';
    lyricEl.style.transform = 'translateY(3px)';
    clearTimeout(fadeTimerId);
    fadeTimerId = setTimeout(() => {
      lyricEl.textContent = lines[idx].text;
      barEl.style.width = lines[idx].pct;
      lyricEl.style.opacity = '1';
      lyricEl.style.transform = 'translateY(0)';
    }, 220);
  }

  function syncTimer() {
    const shouldRun = !document.hidden && homeActive && !reducedMotionQuery.matches;
    if (!shouldRun) {
      if (intervalId !== null) {
        clearInterval(intervalId);
        intervalId = null;
      }
      clearTimeout(fadeTimerId);
      lyricEl.style.opacity = '1';
      lyricEl.style.transform = 'translateY(0)';
      return;
    }
    if (intervalId === null) {
      intervalId = setInterval(stepLyric, 3800);
    }
  }

  syncLyricTimerFn = syncTimer;
  document.addEventListener('visibilitychange', syncTimer);
  if (typeof reducedMotionQuery.addEventListener === 'function') {
    reducedMotionQuery.addEventListener('change', syncTimer);
  }
  syncTimer();
}

function initWaveCanvas() {
  const cvs = document.getElementById('wave-cvs');
  if (!cvs) return;
  const ctx = cvs.getContext('2d');
  if (!ctx) return;

  function draw() {
    const W = cvs.offsetWidth;
    const H = cvs.offsetHeight;
    if (!W || !H) return;
    cvs.width = W;
    cvs.height = H;
    ctx.clearRect(0, 0, W, H);
    const waves = [
      { amp: 32, freq: 0.0074, y0: H * 0.42, op: 0.34, sp: 7, r: 1.2, col: '241,245,249' },
      { amp: 22, freq: 0.0088, y0: H * 0.56, op: 0.18, sp: 9, r: 0.9, col: '203,213,225' },
      { amp: 14, freq: 0.0102, y0: H * 0.68, op: 0.12, sp: 12, r: 0.7, col: '244,63,94' },
    ];
    const edgeFrac = 0.12;
    for (const w of waves) {
      for (let x = 0; x <= W; x += w.sp) {
        const y = w.y0 + Math.sin(x * w.freq) * w.amp;
        const ef = Math.min(x / (W * edgeFrac), 1) * Math.min((W - x) / (W * edgeFrac), 1);
        ctx.beginPath();
        ctx.arc(x, y, w.r, 0, 6.2832);
        ctx.fillStyle = `rgba(${w.col},${(w.op * ef).toFixed(3)})`;
        ctx.fill();
      }
    }
  }

  drawWaveFn = draw;
  window.addEventListener('resize', draw, { passive: true });
  draw();
}

function initMarquee() {
  const tags = [
    'Server Themes & Fonts', 'AI & Image Gen', 'Neural Voice TTS', 'Embed Builder',
    'Music & Synced Lyrics', 'Leveling & XP', 'Moderation & Bait Traps',
    'Fun & Minigames', 'Utility Tools', 'Auto Responses', 'Server Backups',
    'Profiles & RPC', 'Reaction Leaderboards', 'Vanity & Stats',
  ];
  const container = document.getElementById('mq');
  if (!container) return;

  const frag = document.createDocumentFragment();
  for (const t of [...tags, ...tags]) {
    frag.appendChild(
      el('span', { className: 'mq-tag' },
        el('span', { className: 'mq-dot', 'aria-hidden': 'true', textContent: '✦' }),
        t
      )
    );
  }
  container.replaceChildren(frag);
}

function initScrollObservers() {
  const rvEls = document.querySelectorAll('.rv');
  const cardEls = document.querySelectorAll('.f-card');
  const countEls = document.querySelectorAll('[data-count]');

  if (typeof IntersectionObserver !== 'function' || reducedMotionQuery.matches) {
    rvEls.forEach(node => node.classList.add('on'));
    cardEls.forEach(node => node.classList.add('visible'));
    countEls.forEach(node => {
      const end = Number.parseInt(node.dataset.count || '0', 10) || 0;
      const suf = node.dataset.suf || '';
      node.replaceChildren(String(end), suf ? el('sup', { textContent: suf }) : '');
    });
    return;
  }

  const rvObs = new IntersectionObserver((entries) => {
    for (const e of entries) {
      if (e.isIntersecting) {
        e.target.classList.add('on');
        rvObs.unobserve(e.target);
      }
    }
  }, { threshold: 0.1 });
  rvEls.forEach(node => rvObs.observe(node));
  setTimeout(() => document.querySelectorAll('.hero .rv').forEach(node => node.classList.add('on')), 60);

  const cardObs = new IntersectionObserver((entries) => {
    for (const e of entries) {
      if (!e.isIntersecting) continue;
      const d = (Number.parseInt(e.target.dataset.delay || '0', 10) || 0) * 65;
      setTimeout(() => e.target.classList.add('visible'), d);
      cardObs.unobserve(e.target);
    }
  }, { threshold: 0.08 });
  cardEls.forEach(node => cardObs.observe(node));

  const countObs = new IntersectionObserver((entries) => {
    for (const e of entries) {
      if (!e.isIntersecting) continue;
      countObs.unobserve(e.target);
      const node = e.target;
      const end = Number.parseInt(node.dataset.count || '0', 10) || 0;
      const suf = node.dataset.suf || '';
      const dur = 1100;
      const t0 = performance.now();
      const step = (now) => {
        const currentEnd = Number.parseInt(node.dataset.count || String(end), 10) || end;
        const p = Math.min((now - t0) / dur, 1);
        const val = Math.round((1 - Math.pow(1 - p, 3)) * currentEnd);
        node.replaceChildren(String(val), suf ? el('sup', { textContent: suf }) : '');
        if (p < 1) requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
    }
  }, { threshold: 0.5 });
  countEls.forEach(node => countObs.observe(node));
}

export function initHome() {
  initStarfield();
  initLyricCycler();
  initWaveCanvas();
  initMarquee();
  initScrollObservers();
}
