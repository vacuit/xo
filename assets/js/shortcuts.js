/* ══════════════════════════════════════════════════════════════════
   KEYBOARD SHORTCUTS OVERLAY
   ══════════════════════════════════════════════════════════════════ */
import { createModalController, isAnyModalOpen } from './dom.js?v=6';

let modalCtrl = null;

export function initShortcuts({ onFocusSearch }) {
  const btn = document.getElementById('kb-btn');
  const overlay = document.getElementById('shortcuts-overlay');
  const closeBtn = document.getElementById('shortcuts-close');

  modalCtrl = createModalController({
    overlay,
    dialogSelector: '.shortcuts-box',
    initialFocusSelector: '#shortcuts-close',
  });

  if (btn && modalCtrl) {
    btn.addEventListener('click', () => {
      if (modalCtrl.isOpen()) modalCtrl.close();
      else modalCtrl.open();
    });
  }
  if (closeBtn && modalCtrl) {
    closeBtn.addEventListener('click', () => modalCtrl.close());
  }

  document.addEventListener('keydown', (e) => {
    const tag = e.target?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || e.target?.isContentEditable) {
      return;
    }

    if (e.key === '/' && !e.ctrlKey && !e.metaKey && !e.altKey) {
      if (isAnyModalOpen()) return;
      e.preventDefault();
      if (typeof onFocusSearch === 'function') onFocusSearch();
      return;
    }

    if ((e.key === '?' || (e.shiftKey && e.key === '/')) && !e.ctrlKey && !e.metaKey && !e.altKey) {
      e.preventDefault();
      if (!modalCtrl) return;
      if (modalCtrl.isOpen()) modalCtrl.close();
      else modalCtrl.open();
    }
  });
}

export function isShortcutsOpen() {
  return Boolean(modalCtrl && modalCtrl.isOpen());
}
