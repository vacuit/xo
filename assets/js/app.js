/* ══════════════════════════════════════════════════════════════════
   APPLICATION ENTRYPOINT
   ══════════════════════════════════════════════════════════════════ */
import { SITE_META, getPrimaryCtaConfig } from './config.js';
import { hydrateStats, initHome } from './home.js';
import { initRouter } from './router.js';
import { initShortcuts } from './shortcuts.js';

function hydratePrimaryCtas() {
  const cta = getPrimaryCtaConfig();

  const navCta = document.getElementById('nav-cta-primary');
  if (navCta) {
    navCta.href = cta.href;
    navCta.textContent = cta.navLabel;
  }

  const menuCta = document.getElementById('menu-cta-primary');
  if (menuCta) {
    menuCta.href = cta.href;
    menuCta.textContent = cta.navLabel;
  }

  const heroCtaLabel = document.getElementById('hero-cta-discord-label');
  const heroCtaLink = document.getElementById('hero-cta-discord');
  if (heroCtaLink) heroCtaLink.href = cta.href;
  if (heroCtaLabel) heroCtaLabel.textContent = cta.heroLabel;

  const bottomCta = document.getElementById('bottom-cta-discord');
  if (bottomCta) {
    bottomCta.href = cta.href;
    bottomCta.textContent = cta.ctaLabel;
  }
}

function initHamburger() {
  const btn = document.getElementById('nav-hamburger');
  const menu = document.getElementById('nav-menu');
  if (!btn || !menu) return;

  const toggle = (open) => {
    const willOpen = open ?? !btn.classList.contains('open');
    btn.classList.toggle('open', willOpen);
    menu.classList.toggle('open', willOpen);
    btn.setAttribute('aria-expanded', String(willOpen));
  };

  btn.addEventListener('click', () => toggle());
  menu.querySelectorAll('.nav-menu-link').forEach(link =>
    link.addEventListener('click', () => toggle(false))
  );
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && btn.classList.contains('open')) {
      toggle(false);
    }
  });
}

function initScrollTop() {
  const btn = document.getElementById('scroll-top');
  const nav = document.getElementById('nav');
  if (btn) {
    btn.addEventListener('click', () => window.scrollTo({ top: 0, behavior: 'smooth' }));
  }

  let ticking = false;
  window.addEventListener('scroll', () => {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(() => {
      const y = window.scrollY;
      if (btn) btn.classList.toggle('show', y > 500);
      if (nav) nav.classList.toggle('scrolled', y > 24);
      ticking = false;
    });
  }, { passive: true });
}

function boot() {
  hydratePrimaryCtas();
  hydrateStats(SITE_META.totalCommands, SITE_META.totalCategories);
  initHamburger();
  initScrollTop();
  initHome();

  const router = initRouter();
  initShortcuts({ onFocusSearch: router.openSearchAndFocus });

  const builderTriggers = [
    document.getElementById('open-builder-nav'),
    document.getElementById('open-builder-menu'),
    document.getElementById('open-builder-home'),
    document.getElementById('open-builder-footer'),
  ];
  for (const trigger of builderTriggers) {
    if (!trigger) continue;
    trigger.addEventListener('click', (e) => {
      e.preventDefault();
      router.openBuilderOverlay({ updateHash: false });
    });
  }

  router.handleRoute();
}

boot();
