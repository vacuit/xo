/* ══════════════════════════════════════════════════════════════════
   CONFIG & METADATA CONSTANTS
   ══════════════════════════════════════════════════════════════════ */
export const DATA_VERSION = '2026.12.06.1';
export const ASSET_VERSION = '5';
export const DATA_URL = `commands.json?v=${DATA_VERSION}`;

export const SITE_META = {
  totalCommands: 433,
  totalCategories: 15,
};

export const DISCORD_INVITE_URL = 'https://discord.com/users/887382911924441139';

/**
 * Optional Discord OAuth2 application client ID.
 * When empty, primary CTAs link to the creator's Discord profile to request access
 * because the bot enforces is_guild_approved().
 */
export const OAUTH_CLIENT_ID = '';

export function getPrimaryCtaConfig() {
  const clientId = String(OAUTH_CLIENT_ID || '').trim();
  if (/^\d{17,22}$/.test(clientId)) {
    return {
      href: `https://discord.com/oauth2/authorize?client_id=${encodeURIComponent(clientId)}&permissions=8&scope=bot%20applications.commands`,
      navLabel: 'Add to Discord',
      heroLabel: 'Add to Discord',
      ctaLabel: 'Add to Discord',
      isOAuthInvite: true,
    };
  }
  return {
    href: DISCORD_INVITE_URL,
    navLabel: 'Request Access',
    heroLabel: 'Contact Creator',
    ctaLabel: 'Request Access',
    isOAuthInvite: false,
  };
}

export const STORAGE_KEYS = {
  recent: 'xo:recent',
  collapsed: 'xo:collapsedCats',
};

export const CAT_ORDER = [
  'utility', 'music', 'ai', 'profile', 'admin', 'moderation',
  'theme', 'leveling', 'fun', 'minigames', 'reactions', 'image',
  'vanity', 'staff', 'developer', 'help',
];

export const SECTION_ORDER = {
  music: ['Playback', 'Controls', 'Music', 'Filters'],
};

/* Restrained Silver Angelic & Celestial Obsidian category indicators */
export const CAT_ACCENTS = {
  utility:    '#bae6fd',
  music:      '#fda4af',
  ai:         '#e2e8f0',
  profile:    '#cbd5e1',
  admin:      '#e2e8f0',
  moderation: '#fda4af',
  theme:      '#f8fafc',
  leveling:   '#bae6fd',
  fun:        '#cbd5e1',
  minigames:  '#bae6fd',
  reactions:  '#fda4af',
  image:      '#cbd5e1',
  vanity:     '#e2e8f0',
  staff:      '#94a3b8',
  developer:  '#94a3b8',
  help:       '#e2e8f0',
  misc:       '#94a3b8',
};

export const CAT_ICON_IDS = {
  general:    'icon-cat-general',
  music:      'icon-cat-music',
  image:      'icon-cat-image',
  reactions:  'icon-cat-reactions',
  leveling:   'icon-cat-leveling',
  profile:    'icon-cat-profile',
  theme:      'icon-cat-theme',
  utility:    'icon-cat-utility',
  fun:        'icon-cat-fun',
  minigames:  'icon-cat-minigames',
  developer:  'icon-cat-developer',
  misc:       'icon-cat-misc',
  vanity:     'icon-cat-vanity',
  moderation: 'icon-cat-moderation',
  staff:      'icon-cat-staff',
  ai:         'icon-cat-ai',
  admin:      'icon-cat-admin',
  help:       'icon-cat-help',
  all:        'icon-cat-all',
};

export const TIER_META = {
  creator:     { label: 'creator',      fullLabel: 'Creator Only',      iconId: 'icon-tier-creator',   badgeClass: 'perm-creator',     filterGroup: 'admin' },
  owner:       { label: 'owner',        fullLabel: 'Owner Only',        iconId: 'icon-tier-owner',     badgeClass: 'perm-owner',       filterGroup: 'admin' },
  guild_owner: { label: 'server owner', fullLabel: 'Server Owner Only', iconId: 'icon-tier-owner',     badgeClass: 'perm-guild-owner', filterGroup: 'admin' },
  supreme:     { label: 'supreme',      fullLabel: 'Supreme Only',      iconId: 'icon-tier-supreme',   badgeClass: 'perm-supreme',     filterGroup: 'admin' },
  admin:       { label: 'admin',        fullLabel: 'Administrator',     iconId: 'icon-tier-admin',     badgeClass: 'perm-admin',       filterGroup: 'admin' },
  whitelist:   { label: 'whitelist',    fullLabel: 'Whitelisted',       iconId: 'icon-tier-whitelist', badgeClass: 'perm-whitelist',   filterGroup: 'staff' },
  staff:       { label: 'whitelist',    fullLabel: 'Whitelisted',       iconId: 'icon-tier-whitelist', badgeClass: 'perm-whitelist',   filterGroup: 'staff' },
  public:      { label: 'public',       fullLabel: 'Everyone (Public)', iconId: '',                    badgeClass: 'perm-public',      filterGroup: 'public' },
};

export function resolveTier(cmd, cat = null) {
  const raw = String(cmd?.perm_tier || '').trim().toLowerCase();
  if (raw && Object.prototype.hasOwnProperty.call(TIER_META, raw)) {
    return raw;
  }
  if (cmd?.owner || cat?.owner) return 'creator';
  if (cmd?.staff || cat?.staff) return 'whitelist';
  if (cmd?.admin || cat?.admin) return 'admin';
  return 'public';
}

export function getTierInfo(tier) {
  return TIER_META[tier] || TIER_META.public;
}
