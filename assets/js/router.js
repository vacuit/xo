/* ══════════════════════════════════════════════════════════════════
   SPA HASH ROUTER & LAZY MODULE LOADER
   ══════════════════════════════════════════════════════════════════ */
import { ASSET_VERSION } from './config.js';
import { setHomeActive } from './home.js';

/**
 * Parses clean routes (`#/`, `#/commands`, `#/commands?cmd=play`, `#/builder`)
 * as well as legacy inbound `#/commands#cmd=...` and `#cmd=...`.
 */
export function parseRoute(rawHash) {
  const hash = String(rawHash || '#/');
  let cmd = null;
  let view = 'home';

  if (hash.startsWith('#/builder')) {
    return { view: 'builder', cmd: null };
  }

  if (hash.includes('#/commands') || hash.startsWith('#cmd=')) {
    view = 'commands';
    const qIdx = hash.indexOf('?');
    if (qIdx !== -1) {
      const qs = new URLSearchParams(hash.slice(qIdx + 1).split('#')[0]);
      const c = qs.get('cmd');
      if (c) cmd = c;
    }
    if (!cmd) {
      const legacy = hash.match(/#cmd=([^&]+)/);
      if (legacy) {
        try {
          cmd = decodeURIComponent(legacy[1]);
        } catch {
          cmd = legacy[1];
        }
      }
    }
  }

  return { view, cmd };
}

let commandsModPromise = null;
let builderModPromise = null;

function loadCommandsModule() {
  if (!commandsModPromise) {
    commandsModPromise = import(`./commands.js?v=${ASSET_VERSION}`);
  }
  return commandsModPromise;
}

function loadBuilderModule() {
  if (!builderModPromise) {
    builderModPromise = import(`./builder.js?v=${ASSET_VERSION}`);
  }
  return builderModPromise;
}

export function initRouter() {
  const homeView = document.getElementById('home-view');
  const commandsView = document.getElementById('commands-view');
  const linkHome = document.getElementById('nav-link-home');
  const linkCommands = document.getElementById('nav-link-commands');

  let builderReturnHash = '#/';

  function pushCommandRoute(qualifiedName) {
    const nextHash = `#/commands?cmd=${encodeURIComponent(qualifiedName)}`;
    if (window.location.hash !== nextHash) {
      history.pushState(null, '', location.pathname + location.search + nextHash);
    }
  }

  async function openBuilderOverlay({ updateHash = false } = {}) {
    if (updateHash && window.location.hash !== '#/builder') {
      builderReturnHash = window.location.hash || '#/';
      history.pushState(null, '', location.pathname + location.search + '#/builder');
    }
    const mod = await loadBuilderModule();
    mod.initBuilder({
      onCloseRoute: () => {
        if (window.location.hash === '#/builder') {
          history.replaceState(null, '', location.pathname + location.search + builderReturnHash);
        }
      },
    });
    mod.openBuilder();
  }

  async function handleRoute() {
    const route = parseRoute(window.location.hash);

    if (route.view === 'builder') {
      if (homeView) homeView.hidden = false;
      if (commandsView) commandsView.hidden = true;
      setHomeActive(true);
      if (linkHome) linkHome.classList.add('active');
      if (linkCommands) linkCommands.classList.remove('active');
      if (commandsModPromise) {
        const cMod = await commandsModPromise;
        cMod.closeCommandModal({ fromRouter: true });
      }
      await openBuilderOverlay({ updateHash: false });
      return;
    }

    if (builderModPromise) {
      const bMod = await builderModPromise;
      if (bMod.isBuilderOpen()) {
        bMod.closeBuilder();
      }
    }

    if (route.view === 'commands') {
      if (homeView) homeView.hidden = true;
      if (commandsView) commandsView.hidden = false;
      setHomeActive(false);
      if (linkCommands) linkCommands.classList.add('active');
      if (linkHome) linkHome.classList.remove('active');

      const cMod = await loadCommandsModule();
      const loaded = await cMod.ensureCommandsReady({ onPushCommandRoute: pushCommandRoute });

      if (route.cmd && loaded) {
        cMod.openCommandByName(route.cmd);
      } else {
        cMod.closeCommandModal({ fromRouter: true });
        if (!route.cmd) {
          window.scrollTo({ top: 0, behavior: 'instant' });
        }
      }
      return;
    }

    // Home view
    if (homeView) homeView.hidden = false;
    if (commandsView) commandsView.hidden = true;
    setHomeActive(true);
    if (linkHome) linkHome.classList.add('active');
    if (linkCommands) linkCommands.classList.remove('active');

    if (commandsModPromise) {
      const cMod = await commandsModPromise;
      cMod.closeCommandModal({ fromRouter: true });
    }
  }

  async function openSearchAndFocus() {
    if (parseRoute(window.location.hash).view !== 'commands') {
      window.location.hash = '#/commands';
    }
    const cMod = await loadCommandsModule();
    await cMod.ensureCommandsReady({ onPushCommandRoute: pushCommandRoute });
    setTimeout(() => cMod.focusCommandSearch(), 20);
  }

  window.addEventListener('hashchange', handleRoute);
  window.addEventListener('popstate', handleRoute);

  return {
    handleRoute,
    openBuilderOverlay,
    openSearchAndFocus,
  };
}
