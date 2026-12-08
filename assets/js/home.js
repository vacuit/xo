/* ══════════════════════════════════════════════════════════════════
   HOME VIEW — Live Lyric Cycler & Dynamic Stats Hydration
   ══════════════════════════════════════════════════════════════════ */
import { el } from './dom.js?v=6';

const reducedMotionQuery = typeof window !== 'undefined' && window.matchMedia
  ? window.matchMedia('(prefers-reduced-motion: reduce)')
  : { matches: false, addEventListener: null };

let homeActive = true;
let syncLyricTimerFn = null;

export function setHomeActive(active) {
  homeActive = Boolean(active);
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

function initLyricCycler() {
  const lyricEl = document.getElementById('live-lyric-line');
  const barEl = document.getElementById('live-lyric-bar');
  if (!lyricEl || !barEl) return;

  const lines = [
    { text: '"Oh, baby, where are you now when I need you most?"', pct: '38%' },
    { text: '"I\'d give it all just to hold you close..."', pct: '56%' },
    { text: '"Sorry that I broke your heart, your heart..."', pct: '74%' },
    { text: '"Thought I almost died in my dream again..."', pct: '89%' },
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
    }, 200);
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

function initCountHydration() {
  const countEls = document.querySelectorAll('[data-count]');
  if (typeof IntersectionObserver !== 'function' || reducedMotionQuery.matches) {
    countEls.forEach(node => {
      const end = Number.parseInt(node.dataset.count || '0', 10) || 0;
      const suf = node.dataset.suf || '';
      node.replaceChildren(String(end), suf ? el('sup', { textContent: suf }) : '');
    });
    return;
  }

  const countObs = new IntersectionObserver((entries) => {
    for (const e of entries) {
      if (!e.isIntersecting) continue;
      countObs.unobserve(e.target);
      const node = e.target;
      const end = Number.parseInt(node.dataset.count || '0', 10) || 0;
      const suf = node.dataset.suf || '';
      const dur = 750;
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
  }, { threshold: 0.4 });
  countEls.forEach(node => countObs.observe(node));
}

export function initHome() {
  initLyricCycler();
  initCountHydration();
}
