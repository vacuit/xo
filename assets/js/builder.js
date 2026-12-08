/* ══════════════════════════════════════════════════════════════════
   LAZY-LOADED EMBED BUILDER & PLAYGROUND
   ══════════════════════════════════════════════════════════════════ */
import { createModalController, copyToClipboard, sanitizeHttpUrl, showToast } from './dom.js?v=6';

const DEFAULT_COLOR_HEX = '#e2e8f0';
const DEFAULT_COLOR_INT = 0xe2e8f0;

export function parseColorHexToInt(rawHex) {
  const trimmed = String(rawHex ?? '').trim();
  const match = /^#?([0-9a-fA-F]{6})$/.exec(trimmed);
  if (!match) return DEFAULT_COLOR_INT;
  const parsed = Number.parseInt(match[1], 16);
  return Number.isNaN(parsed) ? DEFAULT_COLOR_INT : parsed;
}

export function normalizeHexColor(rawHex) {
  const trimmed = String(rawHex ?? '').trim();
  if (/^#?[0-9a-fA-F]{6}$/.test(trimmed)) {
    const clean = trimmed.startsWith('#') ? trimmed.slice(1) : trimmed;
    return `#${clean.toLowerCase()}`;
  }
  if (/^#?[0-9a-fA-F]{3}$/.test(trimmed)) {
    const clean = trimmed.startsWith('#') ? trimmed.slice(1) : trimmed;
    return `#${clean.split('').map(c => c + c).join('').toLowerCase()}`;
  }
  return null;
}

export function parseImportedColorToHex(rawColor) {
  if (rawColor === null || rawColor === undefined || rawColor === '') return null;
  if (typeof rawColor === 'number') {
    if (!Number.isFinite(rawColor) || rawColor < 0 || rawColor > 0xffffff) return null;
    return `#${Math.trunc(rawColor).toString(16).padStart(6, '0')}`;
  }
  if (typeof rawColor === 'string') {
    const s = rawColor.trim();
    if (/^(#|0x)?[0-9a-fA-F]{6}$/.test(s) || /^#?[0-9a-fA-F]{3}$/.test(s)) {
      const stripped = s.replace(/^0x/i, '');
      return normalizeHexColor(stripped);
    }
    if (/^\d+$/.test(s)) {
      const num = Number.parseInt(s, 10);
      if (!Number.isNaN(num) && num >= 0 && num <= 0xffffff) {
        return `#${num.toString(16).padStart(6, '0')}`;
      }
    }
  }
  return null;
}

let initialized = false;
let modalCtrl = null;

function setPreviewImage(imgEl, rawUrl, inputEl, invalidList) {
  if (!imgEl) return null;
  const trimmed = String(rawUrl || '').trim();
  if (!trimmed) {
    imgEl.removeAttribute('src');
    imgEl.hidden = true;
    if (inputEl) inputEl.removeAttribute('aria-invalid');
    return null;
  }
  const safe = sanitizeHttpUrl(trimmed);
  if (!safe) {
    imgEl.removeAttribute('src');
    imgEl.hidden = true;
    if (inputEl) inputEl.setAttribute('aria-invalid', 'true');
    if (invalidList && inputEl?.placeholder) invalidList.push(inputEl.placeholder);
    return null;
  }
  imgEl.src = safe;
  imgEl.hidden = false;
  if (inputEl) inputEl.removeAttribute('aria-invalid');
  return safe;
}

export function initBuilder({ onCloseRoute } = {}) {
  if (initialized) return;
  initialized = true;

  const overlay = document.getElementById('builder-overlay');
  const closeBtn = document.getElementById('builder-close');
  modalCtrl = createModalController({
    overlay,
    dialogSelector: '.builder-box',
    initialFocusSelector: '#eb-title',
    onAfterClose: () => {
      if (typeof onCloseRoute === 'function') onCloseRoute();
    },
  });

  if (closeBtn && modalCtrl) {
    closeBtn.addEventListener('click', () => modalCtrl.close());
  }

  const titleInput = document.getElementById('eb-title');
  const urlInput = document.getElementById('eb-url');
  const descInput = document.getElementById('eb-desc');
  const colorPicker = document.getElementById('eb-color-picker');
  const colorHex = document.getElementById('eb-color-hex');
  const authName = document.getElementById('eb-author-name');
  const authIcon = document.getElementById('eb-author-icon');
  const thumbInput = document.getElementById('eb-thumb');
  const imgInput = document.getElementById('eb-image');
  const footerInput = document.getElementById('eb-footer');
  const urlHint = document.getElementById('eb-url-hint');

  const prevCard = document.getElementById('prev-card');
  const prevTitle = document.getElementById('prev-title');
  const prevDesc = document.getElementById('prev-desc');
  const prevAuthor = document.getElementById('prev-author');
  const prevAuthorName = document.getElementById('prev-author-name');
  const prevAuthorImg = document.getElementById('prev-author-img');
  const prevThumb = document.getElementById('prev-thumb');
  const prevImg = document.getElementById('prev-image');
  const prevFooter = document.getElementById('prev-footer');

  const titleCount = document.getElementById('eb-title-count');
  const descCount = document.getElementById('eb-desc-count');
  const footerCount = document.getElementById('eb-footer-count');

  const importDrawer = document.getElementById('eb-import-drawer');
  const importTextarea = document.getElementById('eb-import-textarea');
  const importApply = document.getElementById('eb-import-apply');
  const importCancel = document.getElementById('eb-import-cancel');

  if (!titleInput) return;

  function updatePreview() {
    const invalidFields = [];
    const normalizedCol = normalizeHexColor(colorHex.value) || DEFAULT_COLOR_HEX;
    if (prevCard) prevCard.style.borderLeftColor = normalizedCol;

    const t = titleInput.value.trim();
    if (titleCount) titleCount.textContent = `${t.length}/256`;
    if (prevTitle) {
      prevTitle.textContent = t || 'Embed Title';
      const rawTitleUrl = urlInput.value.trim();
      const safeTitleUrl = sanitizeHttpUrl(rawTitleUrl);
      if (safeTitleUrl) {
        prevTitle.setAttribute('href', safeTitleUrl);
        prevTitle.setAttribute('target', '_blank');
        prevTitle.setAttribute('rel', 'noopener noreferrer');
        urlInput.removeAttribute('aria-invalid');
      } else {
        prevTitle.removeAttribute('href');
        prevTitle.removeAttribute('target');
        prevTitle.removeAttribute('rel');
        if (rawTitleUrl) {
          urlInput.setAttribute('aria-invalid', 'true');
          invalidFields.push('Title Link');
        } else {
          urlInput.removeAttribute('aria-invalid');
        }
      }
    }

    const d = descInput.value;
    if (descCount) descCount.textContent = `${d.length}/4096`;
    if (prevDesc) {
      prevDesc.textContent = d || '';
      prevDesc.hidden = !d;
    }

    if (authName.value.trim()) {
      if (prevAuthor) prevAuthor.hidden = false;
      if (prevAuthorName) prevAuthorName.textContent = authName.value.trim();
      setPreviewImage(prevAuthorImg, authIcon.value, authIcon, invalidFields);
    } else {
      if (prevAuthor) prevAuthor.hidden = true;
      if (authIcon.value.trim() && !sanitizeHttpUrl(authIcon.value)) {
        authIcon.setAttribute('aria-invalid', 'true');
        invalidFields.push('Author Icon URL');
      } else {
        authIcon.removeAttribute('aria-invalid');
      }
    }

    setPreviewImage(prevThumb, thumbInput.value, thumbInput, invalidFields);
    setPreviewImage(prevImg, imgInput.value, imgInput, invalidFields);

    if (urlHint) {
      if (invalidFields.length) {
        urlHint.textContent = 'Only http:// and https:// URLs are allowed in preview/export.';
        urlHint.hidden = false;
      } else {
        urlHint.textContent = '';
        urlHint.hidden = true;
      }
    }

    const f = footerInput.value.trim();
    if (footerCount) footerCount.textContent = `${f.length}/2048`;
    if (prevFooter) {
      prevFooter.textContent = f || '';
      prevFooter.hidden = !f;
    }
  }

  function syncColorChips(hex) {
    document.querySelectorAll('.builder-color-chip').forEach(chip => {
      chip.classList.toggle('active', (chip.dataset.col || '').toLowerCase() === (hex || '').toLowerCase());
    });
  }

  [titleInput, urlInput, descInput, authName, authIcon, thumbInput, imgInput, footerInput].forEach(inp => {
    if (inp) inp.addEventListener('input', updatePreview);
  });

  if (colorPicker && colorHex) {
    colorPicker.addEventListener('input', () => {
      colorHex.value = colorPicker.value;
      syncColorChips(colorPicker.value);
      updatePreview();
    });
    colorHex.addEventListener('input', () => {
      const norm = normalizeHexColor(colorHex.value);
      if (norm) {
        colorPicker.value = norm;
        syncColorChips(norm);
      }
      updatePreview();
    });
  }

  document.querySelectorAll('.builder-color-chip').forEach(chip => {
    chip.addEventListener('click', () => {
      const hex = chip.dataset.col || DEFAULT_COLOR_HEX;
      if (colorPicker) colorPicker.value = hex;
      if (colorHex) colorHex.value = hex;
      syncColorChips(hex);
      updatePreview();
    });
  });

  const cmdBtn = document.getElementById('eb-copy-cmd');
  if (cmdBtn) {
    cmdBtn.addEventListener('click', () => {
      const t = titleInput.value.trim() || 'Title';
      const d = descInput.value.trim() || 'Description';
      let cmd = `.embed ${t} | ${d}`;
      const col = normalizeHexColor(colorHex.value);
      if (col) cmd += ` --color ${col}`;
      const safeImg = sanitizeHttpUrl(imgInput.value);
      const safeThumb = sanitizeHttpUrl(thumbInput.value);
      const safeAuthIcon = sanitizeHttpUrl(authIcon.value);
      const safeUrl = sanitizeHttpUrl(urlInput.value);
      if (safeImg) cmd += ` --image ${safeImg}`;
      if (safeThumb) cmd += ` --thumb ${safeThumb}`;
      if (authName.value.trim()) {
        const a = authName.value.trim();
        cmd += a.includes(' ') ? ` --author "${a}"` : ` --author ${a}`;
      }
      if (safeAuthIcon) cmd += ` --author-icon ${safeAuthIcon}`;
      if (safeUrl) cmd += ` --url ${safeUrl}`;
      if (footerInput.value.trim() && footerInput.value.trim() !== 'xo system') {
        const foot = footerInput.value.trim();
        cmd += foot.includes(' ') ? ` --footer "${foot}"` : ` --footer ${foot}`;
      }

      copyToClipboard(cmd).then(ok => {
        showToast(ok ? 'Copied .embed command!' : 'Unable to copy to clipboard.');
      });
    });
  }

  const jsonBtn = document.getElementById('eb-copy-json');
  if (jsonBtn) {
    jsonBtn.addEventListener('click', () => {
      const intCol = parseColorHexToInt(colorHex.value);
      const safeUrl = sanitizeHttpUrl(urlInput.value);
      const safeAuthIcon = sanitizeHttpUrl(authIcon.value);
      const safeThumb = sanitizeHttpUrl(thumbInput.value);
      const safeImg = sanitizeHttpUrl(imgInput.value);

      const jsonPayload = {
        title: titleInput.value.trim() || undefined,
        url: safeUrl || undefined,
        description: descInput.value.trim() || undefined,
        color: intCol,
      };
      if (authName.value.trim()) {
        jsonPayload.author = {
          name: authName.value.trim(),
          icon_url: safeAuthIcon || undefined,
        };
      }
      if (safeThumb) jsonPayload.thumbnail = { url: safeThumb };
      if (safeImg) jsonPayload.image = { url: safeImg };
      if (footerInput.value.trim()) jsonPayload.footer = { text: footerInput.value.trim() };

      copyToClipboard(JSON.stringify(jsonPayload, null, 2)).then(ok => {
        showToast(ok ? 'Copied JSON payload!' : 'Unable to copy to clipboard.');
      });
    });
  }

  const importBtn = document.getElementById('eb-import-json');
  if (importBtn && importDrawer && importTextarea) {
    const closeDrawer = () => {
      importDrawer.hidden = true;
      importTextarea.value = '';
    };

    importBtn.addEventListener('click', () => {
      importDrawer.hidden = !importDrawer.hidden;
      if (!importDrawer.hidden) importTextarea.focus();
    });

    if (importCancel) {
      importCancel.addEventListener('click', closeDrawer);
    }

    if (importApply) {
      importApply.addEventListener('click', () => {
        const raw = importTextarea.value.trim();
        if (!raw) return;
        try {
          const parsed = JSON.parse(raw);
          const data = Array.isArray(parsed?.embeds) ? parsed.embeds[0] : parsed;
          if (!data || typeof data !== 'object') throw new Error('Invalid embed object');

          if (typeof data.title === 'string') titleInput.value = data.title;
          if (typeof data.url === 'string') urlInput.value = data.url;
          if (typeof data.description === 'string') descInput.value = data.description;

          const parsedHex = parseImportedColorToHex(data.color);
          if (parsedHex) {
            colorHex.value = parsedHex;
            if (colorPicker) colorPicker.value = parsedHex;
            syncColorChips(parsedHex);
          }

          if (data.author && typeof data.author === 'object') {
            if (typeof data.author.name === 'string') authName.value = data.author.name;
            if (typeof data.author.icon_url === 'string') authIcon.value = data.author.icon_url;
          }
          if (data.thumbnail && typeof data.thumbnail.url === 'string') {
            thumbInput.value = data.thumbnail.url;
          }
          if (data.image && typeof data.image.url === 'string') {
            imgInput.value = data.image.url;
          }
          if (data.footer && typeof data.footer.text === 'string') {
            footerInput.value = data.footer.text;
          }

          closeDrawer();
          updatePreview();
          showToast('JSON imported successfully!');
        } catch {
          showToast('Invalid JSON provided.');
        }
      });
    }
  }

  updatePreview();
}

export function openBuilder() {
  if (!initialized) initBuilder();
  if (modalCtrl) modalCtrl.open();
}

export function closeBuilder(opts) {
  if (modalCtrl) modalCtrl.close(opts);
}

export function isBuilderOpen() {
  return Boolean(modalCtrl && modalCtrl.isOpen());
}
