/* ══════════════════════════════════════════════════════════════════
   LAZY-LOADED COMMANDS EXPLORER & MODAL
   ══════════════════════════════════════════════════════════════════ */
import {
  CAT_ACCENTS,
  CAT_ICON_IDS,
  CAT_ORDER,
  DATA_URL,
  SECTION_ORDER,
  STORAGE_KEYS,
  getTierInfo,
  resolveTier,
} from './config.js';
import {
  appendHighlightedText,
  copyToClipboard,
  createModalController,
  el,
  renderUsageFragment,
  showToast,
  svgUse,
  tokenizeSearch,
} from './dom.js';
import { hydrateStats } from './home.js';
import { safeGetJson, safeSetJson } from './storage.js';

let allData = null;
let loadPromise = null;
let initialized = false;

let activeFilter = 'all';
let activeCat = 'all';
let searchQuery = '';
let searchTokens = [];
let prevHighlightedQuery = '';

let recentSearches = safeGetJson(
  STORAGE_KEYS.recent,
  [],
  v => Array.isArray(v) && v.every(item => typeof item === 'string')
);
let collapsedCats = new Set(
  safeGetJson(
    STORAGE_KEYS.collapsed,
    [],
    v => Array.isArray(v) && v.every(item => typeof item === 'string')
  )
);

let allRecords = [];
let catStates = [];
let byQualifiedName = new Map();
let byCommandName = new Map();
let byAlias = new Map();

let visibleCards = [];
let kbFocusedIdx = -1;
let searchDebounce = null;
let catObserver = null;

let modalCtrl = null;
let currentModalRecord = null;
let onNavigateRoute = null;

export function getOrderedCats(cats) {
  const keys = Object.keys(cats || {});
  const known = CAT_ORDER.filter(id => cats[id]);
  const extra = keys.filter(id => !CAT_ORDER.includes(id));
  return [...known, ...extra];
}

export function getOrderedSections(catId, sections) {
  const entries = Object.entries(sections || {});
  const order = SECTION_ORDER[catId];
  if (!order) return entries;
  const ordered = order.filter(n => sections[n]).map(n => [n, sections[n]]);
  const extra = entries.filter(([n]) => !order.includes(n));
  return [...ordered, ...extra];
}

export function passesFilter(tier, filterKey = activeFilter) {
  const info = getTierInfo(tier);
  if (filterKey === 'admin' || filterKey === 'owner') return info.filterGroup === 'admin';
  if (filterKey === 'staff' || filterKey === 'whitelist') return info.filterGroup === 'staff';
  if (filterKey === 'public') return info.filterGroup === 'public';
  return true;
}

export function matchesSearch(searchIndex, tokens) {
  if (!tokens || !tokens.length) return true;
  for (let i = 0; i < tokens.length; i++) {
    if (!searchIndex.includes(tokens[i])) return false;
  }
  return true;
}

export function buildCommandIndex(data) {
  const records = [];
  const qMap = new Map();
  const nMap = new Map();
  const aMap = new Map();

  if (!data || !data.categories) {
    return { records, qMap, nMap, aMap };
  }

  for (const catId of getOrderedCats(data.categories)) {
    const cat = data.categories[catId];
    if (!cat || !cat.sections) continue;

    for (const [secName, cmds] of getOrderedSections(catId, cat.sections)) {
      for (const cmd of cmds) {
        const tier = resolveTier(cmd, cat);
        const qName = String(cmd.qualified_name || cmd.name || '').trim();
        const parts = [
          cmd.name || '',
          qName,
          cat.label || catId,
          secName,
          ...(cmd.aliases || []),
          cmd.description || '',
          cmd.note || '',
          ...(cmd.examples || []),
          ...(cmd.params || []).map(p => `${p.name || ''} ${p.desc || ''}`),
          ...(cmd.subcommands || []).map(s => `${s.qualified_name || s.name || ''} ${s.description || ''}`),
        ];

        const rec = {
          cmd,
          catId,
          cat,
          catLabel: cat.label || catId,
          secName,
          tier,
          qualifiedName: qName,
          isSubcommand: Boolean(cmd.is_subcommand),
          rawDesc: cmd.description || '',
          rawUsage: cmd.usage || '',
          searchIndex: parts.join(' ').toLowerCase(),
          visible: true,
          cardEl: null,
          usageEl: null,
          descEl: null,
          highlightedQuery: '',
          catState: null,
          secState: null,
        };

        records.push(rec);

        if (qName) {
          qMap.set(qName.toLowerCase(), rec);
        }

        const nameKey = String(cmd.name || '').trim().toLowerCase();
        if (nameKey) {
          if (!nMap.has(nameKey)) nMap.set(nameKey, []);
          nMap.get(nameKey).push(rec);
        }

        for (const alias of cmd.aliases || []) {
          const aliasKey = String(alias || '').trim().toLowerCase();
          if (!aliasKey) continue;
          if (!aMap.has(aliasKey)) aMap.set(aliasKey, []);
          aMap.get(aliasKey).push(rec);
        }
      }
    }
  }

  return { records, qMap, nMap, aMap };
}

export function lookupCommandRecord(rawName, maps = { qMap: byQualifiedName, nMap: byCommandName, aMap: byAlias }) {
  const clean = String(rawName || '').trim().replace(/^\.+/, '').toLowerCase();
  if (!clean) return null;

  if (maps.qMap.has(clean)) {
    return maps.qMap.get(clean);
  }

  const byNameList = maps.nMap.get(clean);
  if (byNameList && byNameList.length) {
    return byNameList.find(r => !r.isSubcommand) || byNameList[0];
  }

  const byAliasList = maps.aMap.get(clean);
  if (byAliasList && byAliasList.length) {
    return byAliasList.find(r => !r.isSubcommand) || byAliasList[0];
  }

  return null;
}

function getCatAccent(catId) {
  return CAT_ACCENTS[catId] || '#cbd5e1';
}

function parseURLFilterState() {
  const params = new URLSearchParams(location.search);
  const cat = params.get('cat');
  const filter = params.get('filter');
  const q = params.get('q');
  if (cat) activeCat = cat;
  if (filter) activeFilter = filter;
  if (q) {
    searchQuery = q.trim().replace(/^\.+/, '').toLowerCase();
    searchTokens = tokenizeSearch(searchQuery);
  }
}

function syncURL() {
  const params = new URLSearchParams();
  if (activeCat !== 'all') params.set('cat', activeCat);
  if (activeFilter !== 'all') params.set('filter', activeFilter);
  if (searchQuery) params.set('q', searchQuery);
  const searchStr = params.toString() ? `?${params.toString()}` : '';
  const currentHash = window.location.hash || '#/commands';
  history.replaceState(null, '', location.pathname + searchStr + currentHash);
}

function makeIconNode(catId, fallbackGlyph, width = 15) {
  const symbolId = CAT_ICON_IDS[catId];
  if (symbolId) {
    return svgUse(symbolId, width, width, 'cat-svg-icon');
  }
  return el('span', { className: 'cat-glyph-fallback', 'aria-hidden': 'true', textContent: fallbackGlyph || '▪' });
}

function makeTierBadge(tier, isModalHeader = false) {
  const info = getTierInfo(tier);
  if (tier === 'public' && !isModalHeader) return null;

  const baseClass = isModalHeader ? 'modal-hbadge' : 'cmd-badge';
  const badge = el('span', { className: `${baseClass} ${info.badgeClass}` });
  if (info.iconId) {
    badge.appendChild(svgUse(info.iconId, 11, 11, 'tier-svg-icon'));
  }
  badge.appendChild(document.createTextNode(info.label));
  return badge;
}

function catCount(catId) {
  if (!allData || !allData.categories) return 0;
  if (catId === 'all') return allData.total_commands || allRecords.length;
  const cat = allData.categories[catId];
  if (!cat || !cat.sections) return 0;
  return Object.values(cat.sections).reduce((sum, cmds) => sum + cmds.length, 0);
}

function makeCatPill(id, cat, label, count, active) {
  const btn = el('button', {
    type: 'button',
    className: 'nav-pill' + (active ? ' active' : ''),
    dataset: { cat: id },
  },
    makeIconNode(id, cat?.icon, 15),
    el('span', { textContent: label }),
    el('span', { className: 'pill-count', textContent: String(count) })
  );
  btn.style.setProperty('--cat-accent', getCatAccent(id));
  btn.addEventListener('click', () => setCat(id));
  return btn;
}

function buildNav() {
  const scroll = document.getElementById('nav-scroll');
  const filterBar = document.getElementById('filter-bar');
  if (!scroll || !filterBar) return;

  const filters = [
    { key: 'all', label: 'All Commands' },
    { key: 'public', label: 'Public' },
    { key: 'admin', label: 'Admin & Owner' },
    { key: 'staff', label: 'Whitelist' },
  ];

  const leftGroup = el('div', { className: 'filter-bar-left' });
  for (const { key, label } of filters) {
    const btn = el('button', {
      type: 'button',
      className: 'nav-pill filter-pill' + (key === activeFilter ? ' active' : ''),
      dataset: { filter: key },
      textContent: label,
    });
    btn.addEventListener('click', () => setFilter(key));
    leftGroup.appendChild(btn);
  }

  const allIds = getOrderedCats(allData.categories);
  const collapseAllBtn = el('button', {
    type: 'button',
    className: 'nav-pill filter-pill',
    id: 'toggle-collapse-all',
    textContent: collapsedCats.size >= allIds.length ? 'Expand All' : 'Collapse All',
  });
  collapseAllBtn.addEventListener('click', () => {
    const shouldCollapse = collapsedCats.size < allIds.length;
    collapsedCats.clear();
    for (const st of catStates) {
      st.catSecEl.classList.toggle('collapsed', shouldCollapse);
      if (st.headerBtn) st.headerBtn.setAttribute('aria-expanded', String(!shouldCollapse));
      if (shouldCollapse) collapsedCats.add(st.catId);
    }
    collapseAllBtn.textContent = shouldCollapse ? 'Expand All' : 'Collapse All';
    safeSetJson(STORAGE_KEYS.collapsed, [...collapsedCats]);
  });

  const rightGroup = el('div', { className: 'filter-bar-right' }, collapseAllBtn);
  filterBar.replaceChildren(leftGroup, rightGroup);

  const pillsFrag = document.createDocumentFragment();
  pillsFrag.appendChild(makeCatPill('all', null, 'All', catCount('all'), activeCat === 'all'));
  for (const id of allIds) {
    const cat = allData.categories[id];
    pillsFrag.appendChild(makeCatPill(id, cat, cat.label || id, catCount(id), activeCat === id));
  }
  scroll.replaceChildren(pillsFrag);
}

function setupScrollFade() {
  const scroll = document.getElementById('nav-scroll');
  if (!scroll) return;
  scroll.addEventListener('wheel', (e) => {
    if (e.deltaY === 0) return;
    e.preventDefault();
    scroll.scrollBy({ left: e.deltaY * 2.2, behavior: 'auto' });
  }, { passive: false });

  let isDown = false;
  let startX = 0;
  let startLeft = 0;
  let dragged = false;

  scroll.addEventListener('mousedown', (e) => {
    if (e.button !== 0) return;
    isDown = true;
    dragged = false;
    startX = e.pageX;
    startLeft = scroll.scrollLeft;
    scroll.style.cursor = 'grabbing';
  });
  document.addEventListener('mousemove', (e) => {
    if (!isDown) return;
    const dx = e.pageX - startX;
    if (Math.abs(dx) > 4) dragged = true;
    if (dragged) scroll.scrollLeft = startLeft - dx;
  });
  document.addEventListener('mouseup', () => {
    if (!isDown) return;
    isDown = false;
    scroll.style.cursor = '';
    setTimeout(() => { dragged = false; }, 0);
  });
  scroll.addEventListener('click', (e) => {
    if (dragged) {
      e.preventDefault();
      e.stopImmediatePropagation();
    }
  }, true);
}

function setFilter(key) {
  activeFilter = key;
  document.querySelectorAll('.filter-bar-left .nav-pill.filter-pill').forEach(b =>
    b.classList.toggle('active', b.dataset.filter === key)
  );
  syncURL();
  applyFilterAndSearch();
}

function setCat(id) {
  activeCat = id;
  document.querySelectorAll('.nav-pill[data-cat]').forEach(b =>
    b.classList.toggle('active', b.dataset.cat === id)
  );
  const activePill = document.querySelector('.nav-pill[data-cat].active');
  if (activePill) activePill.scrollIntoView({ inline: 'nearest', block: 'nearest', behavior: 'smooth' });
  syncURL();
  applyFilterAndSearch();
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function resetAllFilters() {
  activeFilter = 'all';
  activeCat = 'all';
  searchQuery = '';
  searchTokens = [];
  const searchEl = document.getElementById('search');
  if (searchEl) searchEl.value = '';
  const clearEl = document.getElementById('search-clear');
  if (clearEl) clearEl.classList.remove('visible');
  const countEl = document.getElementById('search-count');
  if (countEl) {
    countEl.textContent = '';
    countEl.classList.remove('visible');
  }
  document.querySelectorAll('.nav-pill').forEach(b => {
    const isAll = b.dataset.cat === 'all' || b.dataset.filter === 'all';
    b.classList.toggle('active', isAll);
  });
  syncURL();
  applyFilterAndSearch();
}

function setupSearch() {
  const searchEl = document.getElementById('search');
  const clearEl = document.getElementById('search-clear');
  const nrClearBtn = document.getElementById('nr-clear-btn');

  if (nrClearBtn) {
    nrClearBtn.addEventListener('click', resetAllFilters);
  }
  if (!searchEl) return;

  searchEl.addEventListener('blur', () => {
    if (searchQuery.length >= 2) saveRecentSearch(searchQuery);
  });

  const doSearch = (val) => {
    searchQuery = val.trim().replace(/^\.+/, '').toLowerCase();
    searchTokens = tokenizeSearch(searchQuery);
    if (clearEl) clearEl.classList.toggle('visible', Boolean(searchQuery));
    syncURL();
    applyFilterAndSearch();
  };

  searchEl.addEventListener('input', (e) => {
    clearTimeout(searchDebounce);
    searchDebounce = setTimeout(() => doSearch(e.target.value), 35);
  });

  if (clearEl) {
    clearEl.addEventListener('click', () => {
      searchEl.value = '';
      doSearch('');
      searchEl.focus();
    });
  }

  if (searchQuery) {
    searchEl.value = searchQuery;
    if (clearEl) clearEl.classList.add('visible');
  }
}

function saveRecentSearch(q) {
  recentSearches = recentSearches.filter(s => s !== q);
  recentSearches.unshift(q);
  if (recentSearches.length > 5) recentSearches = recentSearches.slice(0, 5);
  safeSetJson(STORAGE_KEYS.recent, recentSearches);
  renderRecentSearches();
}

function renderRecentSearches() {
  const container = document.getElementById('recent-searches');
  if (!container) return;
  if (!recentSearches.length || searchQuery) {
    container.classList.remove('show');
    container.replaceChildren();
    return;
  }

  container.classList.add('show');
  const frag = document.createDocumentFragment();
  frag.appendChild(el('span', { className: 'recent-label', textContent: 'Recent:' }));

  for (const q of recentSearches) {
    const tagBtn = el('button', {
      type: 'button',
      className: 'recent-tag',
      textContent: q,
    });
    tagBtn.addEventListener('click', () => {
      const searchEl = document.getElementById('search');
      if (searchEl) searchEl.value = q;
      searchQuery = q.toLowerCase();
      searchTokens = tokenizeSearch(searchQuery);
      const clearEl = document.getElementById('search-clear');
      if (clearEl) clearEl.classList.add('visible');
      syncURL();
      applyFilterAndSearch();
    });

    const delBtn = el('button', {
      type: 'button',
      className: 'recent-tag-x',
      'aria-label': `Remove recent search ${q}`,
      textContent: '✕',
    });
    delBtn.addEventListener('click', () => {
      recentSearches = recentSearches.filter(s => s !== q);
      safeSetJson(STORAGE_KEYS.recent, recentSearches);
      renderRecentSearches();
    });

    frag.appendChild(el('span', { className: 'recent-tag-wrap' }, tagBtn, delBtn));
  }

  container.replaceChildren(frag);
}

/* ── CARD & CATEGORY DOM BUILDERS (Lazy Category Hydration) ── */
function syncCardHighlight(rec) {
  if (!rec.cardEl) return;
  if (rec.highlightedQuery === searchQuery) return;
  rec.highlightedQuery = searchQuery;

  if (rec.usageEl) {
    rec.usageEl.replaceChildren(renderUsageFragment(rec.rawUsage, searchTokens));
  }
  if (rec.descEl) {
    if (searchTokens.length) {
      rec.descEl.replaceChildren();
      appendHighlightedText(rec.descEl, rec.rawDesc, searchTokens);
    } else {
      rec.descEl.textContent = rec.rawDesc;
    }
  }
}

function buildCard(rec) {
  const { cmd, catId, tier, rawDesc, rawUsage } = rec;
  const accent = getCatAccent(catId);

  const card = el('div', { className: 'cmd-card', tabIndex: -1 });
  card.style.setProperty('--cat-accent', accent);
  card._record = rec;

  const usageEl = el('div', { className: 'cmd-usage' });
  usageEl.appendChild(renderUsageFragment(rawUsage, searchTokens));

  const descEl = el('div', { className: 'cmd-desc' });
  if (searchTokens.length) {
    appendHighlightedText(descEl, rawDesc, searchTokens);
  } else {
    descEl.textContent = rawDesc;
  }

  const footer = el('div', { className: 'cmd-footer' });
  const tierBadge = makeTierBadge(tier, false);
  if (tierBadge) footer.appendChild(tierBadge);

  if (cmd.is_subcommand) {
    footer.appendChild(el('span', { className: 'cmd-sub-badge', textContent: 'sub' }));
  } else if (cmd.has_subcommands || (cmd.subcommands && cmd.subcommands.length)) {
    footer.appendChild(el('span', { className: 'cmd-parent-badge', textContent: '+ subs' }));
  }

  for (const alias of (cmd.aliases || []).slice(0, 3)) {
    footer.appendChild(el('span', { className: 'alias-tag', textContent: `.${alias}` }));
  }

  footer.appendChild(el('span', { className: 'cmd-footer-spacer' }));

  const copyBtn = el('button', {
    type: 'button',
    className: 'copy-btn',
    dataset: { copyBtn: '1' },
    'aria-label': `Copy command .${rec.qualifiedName || cmd.name}`,
  },
    svgUse('icon-copy', 11, 11),
    'copy'
  );
  footer.appendChild(copyBtn);

  const infoBtn = el('button', {
    type: 'button',
    className: 'info-btn',
    dataset: { infoBtn: '1' },
    'aria-label': `View details for .${rec.qualifiedName || cmd.name}`,
    title: 'View command details',
  }, svgUse('icon-info', 13, 13));
  footer.appendChild(infoBtn);

  card.append(usageEl, descEl, footer);

  rec.cardEl = card;
  rec.usageEl = usageEl;
  rec.descEl = descEl;
  rec.highlightedQuery = searchQuery;

  return card;
}

function hydrateCategory(catState) {
  if (catState.hydrated) return;
  catState.hydrated = true;

  const frag = document.createDocumentFragment();
  for (const secState of catState.secStates) {
    const labelBtn = el('button', {
      type: 'button',
      className: 'sec-label',
      'aria-expanded': 'true',
    },
      secState.secName,
      el('span', { className: 'sec-collapse-icon', 'aria-hidden': 'true', textContent: '▾' })
    );

    const grid = el('div', { className: 'cmd-grid' });
    let secVisible = 0;
    for (const rec of secState.records) {
      const card = buildCard(rec);
      card.hidden = !rec.visible;
      if (rec.visible) secVisible++;
      grid.appendChild(card);
    }

    const secContent = el('div', { className: 'sec-content' }, grid);
    const secWrap = el('div', { className: 'sec-wrap' }, labelBtn, secContent);
    secWrap.hidden = secVisible === 0;

    secState.secWrapEl = secWrap;
    secState.labelBtn = labelBtn;
    frag.appendChild(secWrap);
  }

  catState.bodyEl.replaceChildren(frag);
  if (catObserver) catObserver.unobserve(catState.catSecEl);
}

function resolveCategoryHeaderBadge(cat, catRecords) {
  const hasPublic = catRecords.some(r => r.tier === 'public');
  if (hasPublic) return null;
  if (cat.owner) return { cls: 'perm-creator', text: 'owner only' };
  if (cat.staff) return { cls: 'perm-whitelist', text: 'whitelist' };
  if (cat.admin) return { cls: 'perm-admin', text: 'admin only' };
  return null;
}

function buildDOM() {
  const content = document.getElementById('content');
  if (!content || !allData || !allData.categories) return;

  if (catObserver) {
    catObserver.disconnect();
    catObserver = null;
  }

  const index = buildCommandIndex(allData);
  allRecords = index.records;
  byQualifiedName = index.qMap;
  byCommandName = index.nMap;
  byAlias = index.aMap;
  catStates = [];

  const frag = document.createDocumentFragment();

  for (const catId of getOrderedCats(allData.categories)) {
    const cat = allData.categories[catId];
    if (!cat || !cat.sections) continue;
    const accent = getCatAccent(catId);
    const isCollapsed = collapsedCats.has(catId);

    const secStates = [];
    const catRecords = [];

    for (const [secName, cmds] of getOrderedSections(catId, cat.sections)) {
      if (!cmds.length) continue;
      const secRecords = allRecords.filter(r => r.catId === catId && r.secName === secName);
      catRecords.push(...secRecords);
      secStates.push({
        secName,
        records: secRecords,
        secWrapEl: null,
        labelBtn: null,
      });
    }

    const countEl = el('span', { className: 'cat-cmd-count', textContent: `${catRecords.length} cmds` });
    const permBadgeInfo = resolveCategoryHeaderBadge(cat, catRecords);

    const metaEl = el('div', { className: 'cat-meta' }, countEl);
    if (permBadgeInfo) {
      metaEl.appendChild(el('span', { className: `cat-perm ${permBadgeInfo.cls}`, textContent: permBadgeInfo.text }));
    }
    metaEl.appendChild(el('span', { className: 'cat-collapse-arrow', 'aria-hidden': 'true', textContent: '▾' }));

    const nameGroup = el('div', { className: 'cat-name-group' },
      el('span', { className: 'cat-title', textContent: cat.label || catId })
    );
    if (cat.desc) {
      nameGroup.appendChild(el('span', { className: 'cat-desc', textContent: cat.desc }));
    }

    const hdrBtn = el('button', {
      type: 'button',
      className: 'cat-header',
      'aria-expanded': String(!isCollapsed),
    },
      el('div', { className: 'cat-icon-wrap' }, makeIconNode(catId, cat.icon, 20)),
      nameGroup,
      metaEl
    );
    hdrBtn.style.setProperty('--cat-accent', accent);

    const bodyEl = el('div', { className: 'cat-body' });
    const sectionEl = el('section', {
      className: 'cat-section' + (isCollapsed ? ' collapsed' : ''),
      id: `cat-${catId}`,
    }, hdrBtn, bodyEl);
    sectionEl.style.setProperty('--cat-accent', accent);

    const catState = {
      catId,
      cat,
      catSecEl: sectionEl,
      headerBtn: hdrBtn,
      bodyEl,
      countEl,
      secStates,
      records: catRecords,
      hydrated: false,
    };

    for (const rec of catRecords) {
      rec.catState = catState;
    }

    catStates.push(catState);
    frag.appendChild(sectionEl);
  }

  content.replaceChildren(frag);

  if (typeof IntersectionObserver === 'function') {
    catObserver = new IntersectionObserver((entries) => {
      let didHydrate = false;
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        const st = catStates.find(c => c.catSecEl === entry.target);
        if (st && !st.hydrated && !st.catSecEl.hidden) {
          hydrateCategory(st);
          didHydrate = true;
        }
      }
      if (didHydrate) refreshVisibleCardsList();
    }, { rootMargin: '500px 0px' });

    for (const st of catStates) {
      catObserver.observe(st.catSecEl);
    }
  }
}

function refreshVisibleCardsList() {
  visibleCards = [];
  for (const st of catStates) {
    if (!st.hydrated || st.catSecEl.hidden) continue;
    for (const rec of st.records) {
      if (rec.visible && rec.cardEl && !rec.cardEl.hidden) {
        visibleCards.push(rec.cardEl);
      }
    }
  }
}

function applyFilterAndSearch() {
  let totalRendered = 0;
  let hydratedImmediate = 0;
  const searchChanged = prevHighlightedQuery !== searchQuery;

  for (const st of catStates) {
    const isCatActive = activeCat === 'all' || activeCat === st.catId;
    let catVisibleCount = 0;

    for (const sec of st.secStates) {
      let secVisibleCount = 0;
      for (const rec of sec.records) {
        const passes = isCatActive && passesFilter(rec.tier, activeFilter) && matchesSearch(rec.searchIndex, searchTokens);
        rec.visible = passes;
        if (passes) {
          secVisibleCount++;
          catVisibleCount++;
          totalRendered++;
        }
        if (st.hydrated && rec.cardEl) {
          rec.cardEl.hidden = !passes;
          if (passes && searchChanged) {
            syncCardHighlight(rec);
          } else if (!passes && !searchQuery && rec.highlightedQuery) {
            syncCardHighlight(rec);
          }
        }
      }
      if (st.hydrated && sec.secWrapEl) {
        sec.secWrapEl.hidden = secVisibleCount === 0;
      }
    }

    if (!isCatActive || catVisibleCount === 0) {
      st.catSecEl.hidden = true;
    } else {
      st.catSecEl.hidden = false;
      if (searchQuery && st.catSecEl.classList.contains('collapsed')) {
        st.catSecEl.classList.remove('collapsed');
        if (st.headerBtn) st.headerBtn.setAttribute('aria-expanded', 'true');
      }
      if (st.countEl) {
        st.countEl.textContent = `${catVisibleCount} cmd${catVisibleCount !== 1 ? 's' : ''}`;
      }
      if (!st.hydrated && (hydratedImmediate < 3 || activeCat !== 'all' || typeof IntersectionObserver !== 'function')) {
        hydrateCategory(st);
        hydratedImmediate++;
      } else if (st.hydrated && catObserver) {
        // already hydrated
      }
    }
  }

  prevHighlightedQuery = searchQuery;
  refreshVisibleCardsList();

  const empty = totalRendered === 0;
  const noResults = document.getElementById('no-results');
  if (noResults) {
    noResults.classList.toggle('show', empty);
    if (empty) {
      const qEl = document.getElementById('no-results-query');
      if (qEl) {
        qEl.textContent = `"${searchQuery || (activeFilter !== 'all' ? activeFilter : 'this filter')}"`;
      }
    }
  }

  const countEl = document.getElementById('search-count');
  if (countEl) {
    if (searchQuery) {
      countEl.textContent = `${totalRendered} match${totalRendered !== 1 ? 'es' : ''}`;
      countEl.classList.add('visible');
    } else {
      countEl.textContent = '';
      countEl.classList.remove('visible');
    }
  }

  kbFocusedIdx = -1;
  renderRecentSearches();
}

/* ── MODAL ── */
function setCopyButtonState(btn, copied) {
  if (!btn) return;
  if (copied) {
    btn.replaceChildren(svgUse('icon-check', 15, 15), ' Copied!');
    btn.classList.add('done');
  } else {
    btn.replaceChildren(svgUse('icon-copy', 15, 15), ' Copy Command');
    btn.classList.remove('done');
  }
}

function setupModal() {
  const overlay = document.getElementById('modal-overlay');
  const closeBtn = document.getElementById('modal-close');
  const shareBtn = document.getElementById('modal-share-btn');
  const copyUsageBtn = document.getElementById('modal-copy-btn');

  modalCtrl = createModalController({
    overlay,
    dialogSelector: '.modal-box',
    initialFocusSelector: '#modal-close',
    onAfterClose: ({ fromRouter } = {}) => {
      currentModalRecord = null;
      if (!fromRouter && (location.hash.includes('cmd=') || location.hash.startsWith('#cmd='))) {
        const cleanBase = '#/commands';
        history.replaceState(null, '', location.pathname + location.search + cleanBase);
      }
    },
  });

  if (closeBtn && modalCtrl) {
    closeBtn.addEventListener('click', () => modalCtrl.close());
  }

  if (shareBtn) {
    shareBtn.addEventListener('click', () => {
      if (!currentModalRecord) return;
      const targetKey = currentModalRecord.qualifiedName || currentModalRecord.cmd.name;
      const url = `${location.origin}${location.pathname}#/commands?cmd=${encodeURIComponent(targetKey)}`;
      copyToClipboard(url).then(ok => {
        showToast(ok ? 'Direct command link copied!' : 'Unable to copy link.');
      });
    });
  }

  if (copyUsageBtn) {
    let resetTimer = null;
    copyUsageBtn.addEventListener('click', () => {
      if (!currentModalRecord) return;
      const rawUsage = (currentModalRecord.rawUsage || '').replace(/`/g, '').trim().split(' · ')[0].trim();
      copyToClipboard(rawUsage).then(ok => {
        if (!ok) {
          showToast('Unable to copy to clipboard.');
          return;
        }
        setCopyButtonState(copyUsageBtn, true);
        showToast(`Copied ${rawUsage}`);
        clearTimeout(resetTimer);
        resetTimer = setTimeout(() => setCopyButtonState(copyUsageBtn, false), 1600);
      });
    });
  }
}

export function openModalForRecord(rec, { pushRoute = false } = {}) {
  if (!rec || !modalCtrl) return;
  currentModalRecord = rec;
  const { cmd, catId, cat, catLabel, tier } = rec;
  const accent = getCatAccent(catId);

  if (pushRoute && typeof onNavigateRoute === 'function') {
    onNavigateRoute(rec.qualifiedName || cmd.name);
  }

  const modalBox = document.getElementById('modal-box');
  if (modalBox) {
    modalBox.style.setProperty('--cat-accent', accent);
  }

  const catLabelEl = document.getElementById('modal-cat-label');
  if (catLabelEl) {
    catLabelEl.replaceChildren(
      makeIconNode(catId, cat?.icon, 14),
      ' ',
      catLabel
    );
  }

  const badgesEl = document.getElementById('modal-header-badges');
  if (badgesEl) {
    const badgeNodes = [];
    if (cmd.is_subcommand) {
      badgeNodes.push(el('span', {
        className: 'modal-hbadge sub',
        textContent: cmd.group ? `sub of .${cmd.group}` : 'subcommand',
      }));
    } else if (cmd.has_subcommands || (cmd.subcommands && cmd.subcommands.length)) {
      const countText = cmd.subcommands ? `${cmd.subcommands.length} subcommands` : 'subcommands';
      badgeNodes.push(el('span', { className: 'modal-hbadge parent', textContent: countText }));
    }
    const tierBadge = makeTierBadge(tier, true);
    if (tierBadge) badgeNodes.push(tierBadge);
    badgesEl.replaceChildren(...badgeNodes);
  }

  const titleEl = document.getElementById('modal-title');
  if (titleEl) titleEl.textContent = `.${rec.qualifiedName || cmd.name}`;

  const descEl = document.getElementById('modal-desc');
  if (descEl) descEl.textContent = cmd.description || '—';

  const usageEl = document.getElementById('modal-usage');
  if (usageEl) {
    usageEl.replaceChildren(renderUsageFragment(cmd.usage));
  }

  const paramsWrap = document.getElementById('modal-params-wrap');
  const paramsContainer = document.getElementById('modal-params');
  const params = (cmd.params || []).filter(p => p && p.name);
  if (params.length && paramsWrap && paramsContainer) {
    paramsWrap.hidden = false;
    const paramNodes = params.map(p => {
      const typeStr = p.type ? String(p.type).replace('discord.', '') : '';
      const row = el('div', { className: 'modal-param-row' },
        el('span', { className: 'param-name', textContent: p.name })
      );
      if (typeStr) row.appendChild(el('span', { className: 'param-type', textContent: typeStr }));
      if (p.required === true) row.appendChild(el('span', { className: 'param-req required', textContent: 'required' }));
      else if (p.required === false) row.appendChild(el('span', { className: 'param-req optional', textContent: 'optional' }));
      row.appendChild(el('span', { className: 'param-desc', textContent: p.desc || '—' }));
      return row;
    });
    paramsContainer.replaceChildren(...paramNodes);
  } else if (paramsWrap) {
    paramsWrap.hidden = true;
    if (paramsContainer) paramsContainer.replaceChildren();
  }

  const aliasesWrap = document.getElementById('modal-aliases-wrap');
  const aliasesContainer = document.getElementById('modal-aliases');
  if (cmd.aliases && cmd.aliases.length && aliasesWrap && aliasesContainer) {
    aliasesWrap.hidden = false;
    const aliasNodes = cmd.aliases.map(a => {
      const btn = el('button', {
        type: 'button',
        className: 'modal-alias-tag',
        textContent: `.${a}`,
      });
      btn.addEventListener('click', () => {
        copyToClipboard(`.${a}`).then(ok => {
          if (!ok) return;
          btn.classList.add('copied-tag');
          showToast(`Copied .${a}`);
          setTimeout(() => btn.classList.remove('copied-tag'), 1500);
        });
      });
      return btn;
    });
    aliasesContainer.replaceChildren(...aliasNodes);
  } else if (aliasesWrap) {
    aliasesWrap.hidden = true;
    if (aliasesContainer) aliasesContainer.replaceChildren();
  }

  const exWrap = document.getElementById('modal-examples-wrap');
  const exList = document.getElementById('modal-examples');
  if (cmd.examples && cmd.examples.length && exWrap && exList) {
    exWrap.hidden = false;
    const exNodes = cmd.examples.map(ex => {
      const btn = el('button', { type: 'button', className: 'modal-example' },
        el('span', { textContent: ex }),
        el('span', { className: 'modal-example-copy', textContent: 'copy' })
      );
      btn.addEventListener('click', () => {
        copyToClipboard(ex).then(ok => {
          if (!ok) return;
          btn.classList.add('copied-ex');
          showToast('Example copied!');
          setTimeout(() => btn.classList.remove('copied-ex'), 1500);
        });
      });
      return btn;
    });
    exList.replaceChildren(...exNodes);
  } else if (exWrap) {
    exWrap.hidden = true;
    if (exList) exList.replaceChildren();
  }

  const permEl = document.getElementById('modal-perm');
  if (permEl) {
    const info = getTierInfo(tier);
    const permBadge = el('span', { className: `cat-perm ${info.badgeClass}` });
    if (info.iconId) permBadge.appendChild(svgUse(info.iconId, 11, 11, 'tier-svg-icon'));
    permBadge.appendChild(document.createTextNode(info.fullLabel));

    const permNodes = [permBadge];
    for (const dp of cmd.discord_perms || []) {
      permNodes.push(el('span', { className: 'discord-perm-chip', textContent: String(dp).replace(/_/g, ' ') }));
    }
    permEl.replaceChildren(...permNodes);
  }

  const noteEl = document.getElementById('modal-note');
  if (noteEl) {
    if (cmd.note) {
      noteEl.hidden = false;
      noteEl.replaceChildren(
        el('span', { className: 'modal-note-icon', 'aria-hidden': 'true', textContent: 'ℹ' }),
        el('span', { textContent: cmd.note })
      );
    } else {
      noteEl.hidden = true;
      noteEl.replaceChildren();
    }
  }

  const subWrap = document.getElementById('modal-subcmds-wrap');
  const subList = document.getElementById('modal-subcmds');
  const subcmds = cmd.subcommands || [];
  if (subcmds.length && subWrap && subList) {
    subWrap.hidden = false;
    const subNodes = subcmds.map(sub => {
      const subQName = sub.qualified_name || `${rec.qualifiedName || cmd.name} ${sub.name}`;
      const row = el('button', { type: 'button', className: 'modal-sub-row' },
        el('span', { className: 'modal-sub-name', textContent: `.${subQName}` }),
        el('span', { className: 'modal-sub-desc', textContent: sub.description || '—' })
      );
      row.addEventListener('click', () => {
        const fullRec = lookupCommandRecord(subQName) || {
          cmd: {
            ...sub,
            qualified_name: subQName,
            is_subcommand: true,
            group: rec.qualifiedName || cmd.name,
            note: sub.note ?? cmd.note ?? null,
          },
          catId,
          cat,
          catLabel,
          tier: resolveTier(sub, cat),
          qualifiedName: subQName,
          isSubcommand: true,
          rawDesc: sub.description || '',
          rawUsage: sub.usage || `.${subQName}`,
        };
        openModalForRecord(fullRec, { pushRoute: true });
      });
      return row;
    });
    subList.replaceChildren(...subNodes);
  } else if (subWrap) {
    subWrap.hidden = true;
    if (subList) subList.replaceChildren();
  }

  setCopyButtonState(document.getElementById('modal-copy-btn'), false);
  modalCtrl.open();
}

export function closeCommandModal(opts = {}) {
  if (modalCtrl && modalCtrl.isOpen()) {
    modalCtrl.close(opts);
  }
}

export function openCommandByName(name) {
  if (!allData) return false;
  const rec = lookupCommandRecord(name);
  if (rec) {
    openModalForRecord(rec, { pushRoute: false });
    return true;
  }
  return false;
}

/* ── EVENT DELEGATION & KEYBOARD NAV ── */
function copyCmd(card, usage, e) {
  const text = String(usage || '').replace(/`/g, '').trim().split(' · ')[0].trim();
  copyToClipboard(text).then(ok => {
    if (!ok) {
      showToast('Unable to copy to clipboard.');
      return;
    }
    if (e && e.clientX) {
      const rect = card.getBoundingClientRect();
      const ripple = document.createElement('span');
      ripple.className = 'ripple';
      const size = Math.max(card.offsetWidth, card.offsetHeight) * 1.5;
      ripple.style.width = `${size}px`;
      ripple.style.height = `${size}px`;
      ripple.style.left = `${e.clientX - rect.left - size / 2}px`;
      ripple.style.top = `${e.clientY - rect.top - size / 2}px`;
      card.appendChild(ripple);
      setTimeout(() => ripple.remove(), 550);
    }

    card.classList.add('copied');
    const btn = card.querySelector('[data-copy-btn]');
    if (btn) {
      btn.replaceChildren(svgUse('icon-check', 11, 11), 'copied');
      btn.classList.add('done');
    }
    showToast(`Copied ${text}`);
    setTimeout(() => {
      card.classList.remove('copied');
      if (btn) {
        btn.replaceChildren(svgUse('icon-copy', 11, 11), 'copy');
        btn.classList.remove('done');
      }
    }, 1600);
  });
}

function setupContentDelegation() {
  const content = document.getElementById('content');
  if (!content) return;

  let touchStartX = 0;
  let touchStartY = 0;
  let longPressTimer = null;
  let longPressTriggered = false;

  content.addEventListener('click', (e) => {
    if (longPressTriggered) {
      longPressTriggered = false;
      e.preventDefault();
      e.stopPropagation();
      return;
    }

    const catHdr = e.target.closest('.cat-header');
    if (catHdr) {
      const catSec = catHdr.closest('.cat-section');
      if (catSec) {
        const catId = catSec.id.replace('cat-', '');
        const collapsed = catSec.classList.toggle('collapsed');
        catHdr.setAttribute('aria-expanded', String(!collapsed));
        if (collapsed) collapsedCats.add(catId);
        else {
          collapsedCats.delete(catId);
          const st = catStates.find(c => c.catId === catId);
          if (st && !st.hydrated) {
            hydrateCategory(st);
            refreshVisibleCardsList();
          }
        }
        safeSetJson(STORAGE_KEYS.collapsed, [...collapsedCats]);
      }
      return;
    }

    const secLbl = e.target.closest('.sec-label');
    if (secLbl) {
      const secWrap = secLbl.closest('.sec-wrap');
      if (secWrap) {
        const collapsed = secWrap.classList.toggle('collapsed');
        secLbl.setAttribute('aria-expanded', String(!collapsed));
      }
      return;
    }

    const infoBtn = e.target.closest('[data-info-btn]');
    if (infoBtn) {
      e.stopPropagation();
      const card = infoBtn.closest('.cmd-card');
      if (card && card._record) {
        openModalForRecord(card._record, { pushRoute: true });
      }
      return;
    }

    const card = e.target.closest('.cmd-card');
    if (card && card._record) {
      if (e.shiftKey) {
        e.preventDefault();
        openModalForRecord(card._record, { pushRoute: true });
      } else {
        copyCmd(card, card._record.rawUsage, e);
      }
    }
  });

  content.addEventListener('touchstart', (e) => {
    const card = e.target.closest('.cmd-card');
    if (!card || e.target.closest('[data-info-btn]')) return;
    longPressTriggered = false;
    const touch = e.touches[0];
    touchStartX = touch.clientX;
    touchStartY = touch.clientY;
    clearTimeout(longPressTimer);
    longPressTimer = setTimeout(() => {
      longPressTriggered = true;
      if (card._record) openModalForRecord(card._record, { pushRoute: true });
    }, 480);
  }, { passive: true });

  content.addEventListener('touchmove', (e) => {
    if (!longPressTimer) return;
    const touch = e.touches[0];
    if (Math.abs(touch.clientX - touchStartX) > 10 || Math.abs(touch.clientY - touchStartY) > 10) {
      clearTimeout(longPressTimer);
      longPressTimer = null;
    }
  }, { passive: true });

  content.addEventListener('touchend', () => {
    if (longPressTimer) {
      clearTimeout(longPressTimer);
      longPressTimer = null;
    }
  }, { passive: true });
}

function hydrateNextPendingCategory() {
  const next = catStates.find(st => !st.hydrated && !st.catSecEl.hidden);
  if (!next) return false;
  hydrateCategory(next);
  refreshVisibleCardsList();
  return true;
}

function clearKbFocus() {
  visibleCards.forEach(c => c.classList.remove('kb-focused'));
  kbFocusedIdx = -1;
}

function updateKbFocus() {
  visibleCards.forEach((c, i) => c.classList.toggle('kb-focused', i === kbFocusedIdx));
  const target = visibleCards[kbFocusedIdx];
  if (target) target.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
}

function moveFocus(delta) {
  if (!visibleCards.length) return;
  if (delta > 0 && kbFocusedIdx >= visibleCards.length - 1) {
    hydrateNextPendingCategory();
  }
  kbFocusedIdx = (kbFocusedIdx + delta + visibleCards.length) % visibleCards.length;
  updateKbFocus();
}

function handleArrowNav(key) {
  if (!visibleCards.length) {
    if (!hydrateNextPendingCategory()) return;
  }
  if (kbFocusedIdx < 0) {
    kbFocusedIdx = 0;
    updateKbFocus();
    return;
  }
  const card = visibleCards[kbFocusedIdx];
  if (!card) return;

  if (key === 'ArrowDown' || key === 'ArrowUp') {
    const cardRect = card.getBoundingClientRect();
    const grid = card.parentElement;
    const gridCards = Array.from(grid.children).filter(c => !c.hidden);
    const colCount = Math.max(1, Math.round(grid.clientWidth / (cardRect.width + 12)));
    const localIdx = gridCards.indexOf(card);
    const targetLocal = key === 'ArrowDown' ? localIdx + colCount : localIdx - colCount;
    if (targetLocal >= 0 && targetLocal < gridCards.length) {
      kbFocusedIdx = visibleCards.indexOf(gridCards[targetLocal]);
      updateKbFocus();
    } else {
      moveFocus(key === 'ArrowDown' ? 1 : -1);
    }
  } else {
    moveFocus(key === 'ArrowRight' ? 1 : -1);
  }
}

function setupKeyboardNav() {
  const searchEl = document.getElementById('search');
  document.addEventListener('keydown', (e) => {
    const commandsView = document.getElementById('commands-view');
    if (commandsView && commandsView.hidden) return;

    if (document.activeElement === searchEl) {
      if (e.key === 'Escape') {
        searchEl.blur();
        return;
      }
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        searchEl.blur();
        kbFocusedIdx = -1;
        moveFocus(1);
      }
      return;
    }

    const tag = e.target?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA') return;
    if (modalCtrl && modalCtrl.isOpen()) return;

    if (e.key === 'Escape' && kbFocusedIdx >= 0) {
      clearKbFocus();
      return;
    }

    if (['ArrowDown', 'ArrowUp', 'ArrowLeft', 'ArrowRight'].includes(e.key)) {
      e.preventDefault();
      handleArrowNav(e.key);
      return;
    }

    if (e.key === 'Enter' && kbFocusedIdx >= 0) {
      e.preventDefault();
      const card = visibleCards[kbFocusedIdx];
      if (!card || !card._record) return;
      if (e.shiftKey) {
        openModalForRecord(card._record, { pushRoute: true });
      } else {
        copyCmd(card, card._record.rawUsage, null);
      }
    }
  });
}

function renderFetchError(errMsg) {
  const content = document.getElementById('content');
  if (!content) return;
  const retryBtn = el('button', {
    type: 'button',
    className: 'nr-clear-btn',
    textContent: 'Retry',
  });
  retryBtn.addEventListener('click', () => {
    loadPromise = null;
    ensureCommandsReady();
  });

  const errBox = el('div', { className: 'error-state show', role: 'alert' },
    el('div', { className: 'nr-title', textContent: 'Failed to load commands' }),
    el('div', { className: 'nr-sub', textContent: errMsg || 'Could not retrieve commands.json.' }),
    retryBtn
  );
  content.replaceChildren(errBox);
}

export async function ensureCommandsReady({ onPushCommandRoute } = {}) {
  if (typeof onPushCommandRoute === 'function') {
    onNavigateRoute = onPushCommandRoute;
  }

  if (initialized && allData) {
    return allData;
  }

  if (!loadPromise) {
    loadPromise = (async () => {
      const res = await fetch(DATA_URL);
      if (!res.ok) {
        throw new Error(`HTTP ${res.status} while loading commands.json`);
      }
      const data = await res.json();
      if (!data || !data.categories) {
        throw new Error('Invalid commands.json structure');
      }
      allData = data;
      const total = data.total_commands || Object.values(data.categories).reduce(
        (n, c) => n + Object.values(c.sections || {}).reduce((m, list) => m + list.length, 0),
        0
      );
      hydrateStats(total, Object.keys(data.categories).length);

      if (!initialized) {
        initialized = true;
        parseURLFilterState();
        buildNav();
        setupSearch();
        setupScrollFade();
        setupModal();
        setupKeyboardNav();
        setupContentDelegation();
        buildDOM();
        applyFilterAndSearch();
      }
      return data;
    })().catch((err) => {
      renderFetchError(err?.message || 'Network error');
      loadPromise = null;
      return null;
    });
  }

  return loadPromise;
}

export function focusCommandSearch() {
  const s = document.getElementById('search');
  if (s) s.focus();
}
