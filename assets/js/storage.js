/* ══════════════════════════════════════════════════════════════════
   ISOLATED STORAGE WRAPPER (Safe under strict privacy / sandbox)
   ══════════════════════════════════════════════════════════════════ */
const memoryFallback = new Map();

function getStorage() {
  try {
    if (typeof globalThis !== 'undefined' && 'localStorage' in globalThis && globalThis.localStorage) {
      return globalThis.localStorage;
    }
  } catch {
    return null;
  }
  return null;
}

export function safeGetJson(key, fallback, validator) {
  let raw = null;
  const store = getStorage();
  if (store) {
    try {
      raw = store.getItem(key);
    } catch {
      raw = memoryFallback.get(key) ?? null;
    }
  } else {
    raw = memoryFallback.get(key) ?? null;
  }

  if (raw === null || raw === undefined || raw === '') {
    return fallback;
  }

  try {
    const parsed = JSON.parse(raw);
    if (typeof validator === 'function') {
      return validator(parsed) ? parsed : fallback;
    }
    return parsed ?? fallback;
  } catch {
    return fallback;
  }
}

export function safeSetJson(key, value) {
  const serialized = JSON.stringify(value);
  memoryFallback.set(key, serialized);
  const store = getStorage();
  if (!store) return false;
  try {
    store.setItem(key, serialized);
    return true;
  } catch {
    return false;
  }
}
