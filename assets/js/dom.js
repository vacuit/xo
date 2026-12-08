/* ══════════════════════════════════════════════════════════════════
   SAFE DOM, URL, HIGHLIGHTING & ACCESSIBLE MODAL HELPERS
   ══════════════════════════════════════════════════════════════════ */
const SVG_NS = 'http://www.w3.org/2000/svg';

export function escHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function sanitizeHttpUrl(raw) {
  const trimmed = String(raw || '').trim();
  if (!trimmed || /[\u0000-\u001f\u007f]/.test(trimmed)) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.href;
    }
  } catch {
    return null;
  }
  return null;
}

export function escapeRegExp(str) {
  return String(str).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function tokenizeSearch(query) {
  const raw = String(query || '').trim().toLowerCase();
  if (!raw) return [];
  const seen = new Set();
  const tokens = [];
  for (const tok of raw.split(/\s+/)) {
    if (tok && !seen.has(tok)) {
      seen.add(tok);
      tokens.push(tok);
    }
  }
  tokens.sort((a, b) => b.length - a.length);
  return tokens;
}

export function splitHighlightSlices(rawText, tokens) {
  const text = String(rawText ?? '');
  if (!text || !tokens || !tokens.length) {
    return text ? [{ text, match: false }] : [];
  }
  const pattern = new RegExp(`(${tokens.map(escapeRegExp).join('|')})`, 'gi');
  const slices = [];
  let lastIndex = 0;
  let m;
  while ((m = pattern.exec(text)) !== null) {
    if (m.index > lastIndex) {
      slices.push({ text: text.slice(lastIndex, m.index), match: false });
    }
    if (m[0]) {
      slices.push({ text: m[0], match: true });
    }
    lastIndex = pattern.lastIndex;
    if (m[0].length === 0) pattern.lastIndex++;
  }
  if (lastIndex < text.length) {
    slices.push({ text: text.slice(lastIndex), match: false });
  }
  return slices;
}

export function appendHighlightedText(parent, rawText, tokens) {
  const slices = splitHighlightSlices(rawText, tokens);
  for (const slice of slices) {
    if (slice.match) {
      const mark = document.createElement('mark');
      mark.className = 'hl';
      mark.textContent = slice.text;
      parent.appendChild(mark);
    } else {
      parent.appendChild(document.createTextNode(slice.text));
    }
  }
}

export function el(tag, attrs = null, ...children) {
  const node = document.createElement(tag);
  if (attrs) {
    for (const [key, val] of Object.entries(attrs)) {
      if (val === undefined || val === null) continue;
      if (key === 'className') node.className = val;
      else if (key === 'textContent') node.textContent = String(val);
      else if (key === 'dataset' && typeof val === 'object') {
        for (const [dk, dv] of Object.entries(val)) {
          if (dv !== undefined && dv !== null) node.dataset[dk] = String(dv);
        }
      } else if (key === 'type' || key === 'tabIndex' || key === 'hidden' || key === 'disabled') {
        node[key] = val;
      } else {
        node.setAttribute(key, String(val));
      }
    }
  }
  for (const child of children) {
    if (child === undefined || child === null || child === false) continue;
    if (typeof child === 'string' || typeof child === 'number') {
      node.appendChild(document.createTextNode(String(child)));
    } else {
      node.appendChild(child);
    }
  }
  return node;
}

export function svgUse(symbolId, width = 14, height = 14, className = '') {
  const svg = document.createElementNS(SVG_NS, 'svg');
  if (width) svg.setAttribute('width', String(width));
  if (height) svg.setAttribute('height', String(height));
  svg.setAttribute('aria-hidden', 'true');
  if (className) svg.setAttribute('class', className);
  const use = document.createElementNS(SVG_NS, 'use');
  use.setAttribute('href', `#${symbolId}`);
  svg.appendChild(use);
  return svg;
}

export function renderUsageFragment(rawUsage, tokens = []) {
  const frag = document.createDocumentFragment();
  if (!rawUsage) return frag;

  const parts = String(rawUsage).includes('·')
    ? String(rawUsage).split(/\s*·\s*/).filter(Boolean)
    : [String(rawUsage)];

  parts.forEach((part, idx) => {
    if (idx > 0) {
      frag.appendChild(el('span', { className: 'u-sep', textContent: ' · ' }));
    }
    const clean = part.replace(/`/g, '').trim();
    if (!clean.startsWith('.')) {
      const plain = document.createElement('span');
      appendHighlightedText(plain, clean, tokens);
      frag.appendChild(plain);
      return;
    }

    const prefixSpan = el('span', { className: 'u-prefix', textContent: '.' });
    frag.appendChild(prefixSpan);

    const sp = clean.indexOf(' ');
    const nameSpan = el('span', { className: 'u-name' });
    if (sp === -1) {
      appendHighlightedText(nameSpan, clean.slice(1), tokens);
      frag.appendChild(nameSpan);
    } else {
      appendHighlightedText(nameSpan, clean.slice(1, sp), tokens);
      frag.appendChild(nameSpan);
      const argsSpan = el('span', { className: 'u-args' });
      appendHighlightedText(argsSpan, clean.slice(sp), tokens);
      frag.appendChild(argsSpan);
    }
  });

  return frag;
}

let toastTimer = null;
export function showToast(msg) {
  const toast = document.getElementById('toast');
  if (!toast) return;
  const iconWrap = el('span', { className: 'toast-icon' }, svgUse('icon-check', 14, 14));
  const textSpan = el('span', { textContent: String(msg) });
  toast.replaceChildren(iconWrap, textSpan);
  toast.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove('show'), 1700);
}

export async function copyToClipboard(text) {
  const str = String(text ?? '');
  try {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      await navigator.clipboard.writeText(str);
      return true;
    }
  } catch {
    // fallback below
  }
  try {
    const ta = document.createElement('textarea');
    ta.value = str;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    ta.remove();
    return ok;
  } catch {
    return false;
  }
}

/* ── ACCESSIBLE MODAL STACK + FOCUS TRAP ── */
const FOCUSABLE_SELECTOR = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled]):not([type="hidden"])',
  'textarea:not([disabled])',
  'select:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(',');

const modalStack = [];
let globalModalListenersAttached = false;

function getFocusableElements(container) {
  return Array.from(container.querySelectorAll(FOCUSABLE_SELECTOR)).filter(
    node => !node.hidden && node.offsetParent !== null
  );
}

function attachGlobalModalListeners() {
  if (globalModalListenersAttached || typeof document === 'undefined') return;
  globalModalListenersAttached = true;

  document.addEventListener('keydown', (e) => {
    if (!modalStack.length) return;
    const top = modalStack[modalStack.length - 1];

    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      top.close();
      return;
    }

    if (e.key === 'Tab') {
      const focusables = getFocusableElements(top.dialogEl);
      if (!focusables.length) {
        e.preventDefault();
        return;
      }
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      if (e.shiftKey) {
        if (document.activeElement === first || !top.dialogEl.contains(document.activeElement)) {
          e.preventDefault();
          last.focus();
        }
      } else if (document.activeElement === last || !top.dialogEl.contains(document.activeElement)) {
        e.preventDefault();
        first.focus();
      }
    }
  }, true);
}

export function isAnyModalOpen() {
  return modalStack.length > 0;
}

export function createModalController({ overlay, dialogSelector, initialFocusSelector, onAfterClose }) {
  if (!overlay) return null;
  attachGlobalModalListeners();

  const dialogEl = dialogSelector ? (overlay.querySelector(dialogSelector) || overlay) : overlay;
  let previouslyFocused = null;
  let isOpen = false;

  const controller = {
    isOpen: () => isOpen,
    open: () => {
      if (!isOpen) {
        previouslyFocused = document.activeElement instanceof HTMLElement ? document.activeElement : null;
        modalStack.push(controller);
      }
      isOpen = true;
      overlay.classList.add('open');
      overlay.setAttribute('aria-hidden', 'false');

      requestAnimationFrame(() => {
        const preferred = initialFocusSelector ? overlay.querySelector(initialFocusSelector) : null;
        if (preferred instanceof HTMLElement && !preferred.disabled && preferred.offsetParent !== null) {
          preferred.focus();
        } else {
          const focusables = getFocusableElements(dialogEl);
          if (focusables.length) focusables[0].focus();
        }
      });
    },
    close: (opts = {}) => {
      if (!isOpen) return;
      isOpen = false;
      overlay.classList.remove('open');
      overlay.setAttribute('aria-hidden', 'true');

      const idx = modalStack.lastIndexOf(controller);
      if (idx !== -1) modalStack.splice(idx, 1);

      if (previouslyFocused && previouslyFocused.isConnected) {
        previouslyFocused.focus();
      }
      previouslyFocused = null;

      if (typeof onAfterClose === 'function') {
        onAfterClose(opts);
      }
    },
  };

  overlay.addEventListener('click', (e) => {
    if (e.target === overlay) controller.close();
  });

  return controller;
}
