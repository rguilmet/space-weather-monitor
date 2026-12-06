import { safeStorage } from '../utils/storage.js';

export const LAYOUT_STORAGE_KEY = 'swm_card_layout_v1';
const LAYOUT_SCHEMA_VERSION = 2;

export const CARD_CATEGORIES = [
  { id: 'space-weather', label: 'Space Weather' },
  { id: 'local-weather', label: 'Local Weather & PWS' },
  { id: 'astro', label: 'Astronomical Events' },
  { id: 'ai-brief', label: 'AI Sky Brief (Planned)' },
];

export const SECTION_ORDER = ['hero', 'grid', 'astro', 'panorama'];

export const CARD_SECTIONS = [
  { id: 'hero', label: 'Hero Flight Deck (Visibility Only)', reorderable: false },
  { id: 'grid', label: 'Space Weather Telemetry Grid (3 per row)', reorderable: true },
  { id: 'astro', label: 'Wide Celestial & Local Row (2 per row)', reorderable: true },
  { id: 'panorama', label: 'Full-Width Observatory Banner (1 per row)', reorderable: false },
];

export const DEFAULT_CARDS = [
  { id: 'tactical-hud', title: 'Tactical HUD & CME Summary', category: 'space-weather', section: 'hero', defaultEnabled: true },
  { id: 'north-scope', title: 'Horizon Aurora Scope', category: 'space-weather', section: 'hero', defaultEnabled: true },
  { id: 'cme-radar', title: 'Dual-View CME Radar', category: 'space-weather', section: 'hero', defaultEnabled: true },
  { id: 'kp', title: 'Planetary Kp Index', category: 'space-weather', section: 'grid', defaultEnabled: true },
  { id: 'bz', title: 'Bz (IMF Direction)', category: 'space-weather', section: 'grid', defaultEnabled: true },
  { id: 'bt', title: 'Bt (Total IMF)', category: 'space-weather', section: 'grid', defaultEnabled: true },
  { id: 'density', title: 'Solar Wind Density', category: 'space-weather', section: 'grid', defaultEnabled: true },
  { id: 'speed', title: 'Solar Wind Speed', category: 'space-weather', section: 'grid', defaultEnabled: true },
  { id: 'temp', title: 'Solar Wind Temperature', category: 'space-weather', section: 'grid', defaultEnabled: true },
  { id: 'solar-cycle', title: 'Solar Cycle (X-Ray / SSN / F10.7)', category: 'space-weather', section: 'grid', defaultEnabled: true },
  { id: 'aurora-power', title: 'Hemispheric Power (HPI) & OVATION', category: 'space-weather', section: 'grid', defaultEnabled: true },
  { id: 'l1-transit', title: 'L1 to Earth Transit', category: 'space-weather', section: 'grid', defaultEnabled: true },
  { id: 'sun', title: 'Sun Data (Twilight & Daylight)', category: 'astro', section: 'astro', defaultEnabled: true },
  { id: 'moon', title: 'Moon Data (Phase & Interference)', category: 'astro', section: 'astro', defaultEnabled: true },
  { id: 'local-weather', title: 'Viewing Conditions (Local Sky)', category: 'local-weather', section: 'astro', defaultEnabled: true },
  { id: 'radar-sat', title: 'Weather Radar & GOES Satellite', category: 'local-weather', section: 'astro', defaultEnabled: true },
  { id: 'sky-watch', title: 'Sky Watch (Meteor Showers & Dark Windows)', category: 'astro', section: 'astro', defaultEnabled: true },
  { id: 'pws-outdoor', title: 'Backyard Weather (PWS)', category: 'local-weather', section: 'astro', defaultEnabled: true },
  { id: 'pws-zones', title: 'Property & Soil Zones (PWS)', category: 'local-weather', section: 'astro', defaultEnabled: true },
  { id: 'pws-aqin', title: 'Indoor Air Quality (AQIN)', category: 'local-weather', section: 'astro', defaultEnabled: true },
  { id: 'sky-panorama', title: 'Sky Panorama (Planets, Stars & Horizon)', category: 'astro', section: 'panorama', defaultEnabled: true },
];

const CARD_META_MAP = new Map(DEFAULT_CARDS.map((c) => [c.id, c]));
const KNOWN_IDS = new Set(DEFAULT_CARDS.map((c) => c.id));

export const LAYOUT_PRESETS = {
  'aurora-chase': {
    id: 'aurora-chase',
    label: 'Aurora Chase (Full Flight Deck)',
    enabled: DEFAULT_CARDS.map((c) => c.id),
  },
  'compact-tactical': {
    id: 'compact-tactical',
    label: 'Compact Tactical',
    enabled: ['tactical-hud', 'north-scope', 'cme-radar', 'kp', 'bz', 'speed', 'local-weather', 'sky-watch'],
  },
  'local-sky': {
    id: 'local-sky',
    label: 'Local Sky & PWS Foundation',
    enabled: ['tactical-hud', 'kp', 'solar-cycle', 'aurora-power', 'sun', 'moon', 'local-weather', 'radar-sat', 'sky-watch', 'pws-outdoor', 'pws-zones', 'pws-aqin', 'sky-panorama'],
  },
};

function _defaultLayout() {
  return {
    schemaVersion: LAYOUT_SCHEMA_VERSION,
    presetId: 'aurora-chase',
    order: DEFAULT_CARDS.map((c) => c.id),
    enabled: DEFAULT_CARDS.filter((c) => c.defaultEnabled).map((c) => c.id),
  };
}

function _normalizeLayout(raw) {
  const def = _defaultLayout();
  if (!raw || typeof raw !== 'object') return def;

  const hasSavedOrder = Array.isArray(raw.order);
  const rawOrder = hasSavedOrder ? raw.order.filter((id) => KNOWN_IDS.has(id)) : [];
  const savedOrderSet = new Set(rawOrder);
  const savedEnabledSet = new Set(Array.isArray(raw.enabled) ? raw.enabled : []);

  const newlyIntroducedIds = hasSavedOrder
    ? DEFAULT_CARDS.filter((c) => c.defaultEnabled && !savedOrderSet.has(c.id) && !savedEnabledSet.has(c.id)).map((c) => c.id)
    : [];

  // Group card order strictly by section so cards never interleave or jump across sections
  const buckets = { hero: [], grid: [], astro: [], panorama: [] };
  const seen = new Set();
  for (const id of rawOrder) {
    if (seen.has(id)) continue;
    const sec = CARD_META_MAP.get(id)?.section;
    if (sec && buckets[sec]) {
      buckets[sec].push(id);
      seen.add(id);
    }
  }
  for (const id of def.order) {
    if (seen.has(id)) continue;
    const sec = CARD_META_MAP.get(id)?.section;
    if (sec && buckets[sec]) {
      buckets[sec].push(id);
      seen.add(id);
    }
  }
  // Migrate v8.20.0 cached order where pws-aqin auto-appended before sun when moving sections
  if ((!raw.schemaVersion || raw.schemaVersion < LAYOUT_SCHEMA_VERSION) && buckets.astro[0] === 'pws-aqin') {
    buckets.astro.shift();
    const zonesIdx = buckets.astro.indexOf('pws-zones');
    if (zonesIdx !== -1) buckets.astro.splice(zonesIdx + 1, 0, 'pws-aqin');
    else buckets.astro.push('pws-aqin');
  }

  const groupedOrder = SECTION_ORDER.flatMap((sec) => buckets[sec]);

  const presetId =
    typeof raw.presetId === 'string' && (raw.presetId === 'custom' || LAYOUT_PRESETS[raw.presetId])
      ? raw.presetId
      : 'custom';

  const rawEnabled = Array.isArray(raw.enabled)
    ? [...new Set(raw.enabled.filter((id) => KNOWN_IDS.has(id)))]
    : [...def.enabled];

  if (newlyIntroducedIds.length > 0) {
    if (presetId !== 'custom' && LAYOUT_PRESETS[presetId]) {
      const presetEnabledSet = new Set(LAYOUT_PRESETS[presetId].enabled);
      for (const id of newlyIntroducedIds) {
        if (presetEnabledSet.has(id) && !rawEnabled.includes(id)) {
          rawEnabled.push(id);
        }
      }
    } else {
      for (const id of newlyIntroducedIds) {
        if (!rawEnabled.includes(id)) {
          rawEnabled.push(id);
        }
      }
    }
  }

  const enabledSet = new Set(rawEnabled);
  const orderedEnabled = groupedOrder.filter((id) => enabledSet.has(id));

  return { schemaVersion: LAYOUT_SCHEMA_VERSION, presetId, order: groupedOrder, enabled: orderedEnabled };
}

export function createCardRegistry(storage = safeStorage) {
  const storedRaw = storage.getJson(LAYOUT_STORAGE_KEY, null);
  let layout = _normalizeLayout(storedRaw);

  function _save() {
    storage.setJson(LAYOUT_STORAGE_KEY, layout);
  }

  if (storedRaw && JSON.stringify(layout) !== JSON.stringify(storedRaw)) {
    _save();
  }

  function getLayout() {
    return {
      presetId: layout.presetId,
      order: [...layout.order],
      enabled: [...layout.enabled],
    };
  }

  function getEnabledCardIds() {
    return new Set(layout.enabled);
  }

  function getCards() {
    const byId = new Map(DEFAULT_CARDS.map((c) => [c.id, c]));
    const enabledSet = new Set(layout.enabled);
    return layout.order
      .map((id) => byId.get(id))
      .filter(Boolean)
      .map((card) => ({
        ...card,
        enabled: enabledSet.has(card.id),
      }));
  }

  function applyPreset(presetId) {
    const preset = LAYOUT_PRESETS[presetId];
    if (!preset) return false;
    layout = _normalizeLayout({
      presetId,
      order: DEFAULT_CARDS.map((c) => c.id),
      enabled: [...preset.enabled],
    });
    _save();
    return true;
  }

  function toggleCard(cardId) {
    if (!KNOWN_IDS.has(cardId)) return false;
    const enabledSet = new Set(layout.enabled);
    if (enabledSet.has(cardId)) {
      enabledSet.delete(cardId);
    } else {
      enabledSet.add(cardId);
    }
    layout = {
      ...layout,
      presetId: 'custom',
      enabled: layout.order.filter((id) => enabledSet.has(id)),
    };
    _save();
    return true;
  }

  function moveCard(cardId, delta) {
    const idx = layout.order.indexOf(cardId);
    if (idx === -1 || !Number.isInteger(delta) || delta === 0) return false;
    const cardMeta = CARD_META_MAP.get(cardId);
    if (!cardMeta || cardMeta.section === 'hero' || cardMeta.section === 'panorama') return false;

    const sectionIds = layout.order.filter((id) => CARD_META_MAP.get(id)?.section === cardMeta.section);
    const secIdx = sectionIds.indexOf(cardId);
    const targetSecIdx = secIdx + delta;
    if (targetSecIdx < 0 || targetSecIdx >= sectionIds.length) return false;

    const swapId = sectionIds[targetSecIdx];
    const swapIdx = layout.order.indexOf(swapId);
    const nextOrder = [...layout.order];
    nextOrder[idx] = swapId;
    nextOrder[swapIdx] = cardId;

    layout = {
      ...layout,
      presetId: 'custom',
      order: nextOrder,
    };
    _save();
    return true;
  }

  function exportLayoutJson() {
    return JSON.stringify({ version: 1, ...getLayout() }, null, 2);
  }

  function importLayoutJson(jsonStr) {
    if (typeof jsonStr !== 'string') return { ok: false, error: 'Invalid input' };
    try {
      const parsed = JSON.parse(jsonStr);
      if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.enabled)) {
        return { ok: false, error: 'JSON must contain an "enabled" card list' };
      }
      const validEnabled = parsed.enabled.filter((id) => KNOWN_IDS.has(id));
      if (validEnabled.length === 0) {
        return { ok: false, error: 'No recognized card IDs found in layout JSON' };
      }
      layout = _normalizeLayout(parsed);
      _save();
      return { ok: true };
    } catch (e) {
      return { ok: false, error: e.message || 'Malformed JSON' };
    }
  }

  function applyToDom(rootDoc = typeof document !== 'undefined' ? document : null) {
    if (!rootDoc) return;
    const enabledSet = getEnabledCardIds();

    // Toggle visibility on all [data-card-id] elements
    rootDoc.querySelectorAll('[data-card-id]').forEach((el) => {
      const id = el.getAttribute('data-card-id');
      if (enabledSet.has(id)) {
        el.classList.remove('hidden');
      } else {
        el.classList.add('hidden');
      }
    });

    // Keep hero left stack wrapper and full-width panorama section hidden when their cards are disabled
    const heroLeft = rootDoc.getElementById('hero-left-stack');
    if (heroLeft) {
      const showLeft = enabledSet.has('tactical-hud') || enabledSet.has('north-scope');
      heroLeft.classList.toggle('hidden', !showLeft);
    }
    const panoramaSection = rootDoc.getElementById('panorama-section');
    if (panoramaSection) {
      panoramaSection.classList.toggle('hidden', !enabledSet.has('sky-panorama'));
    }

    // Reorder cards cleanly within #card-grid and #astro-grid
    const gridEl = rootDoc.getElementById('card-grid');
    const astroEl = rootDoc.getElementById('astro-grid');
    for (const card of getCards()) {
      const el = rootDoc.querySelector(`[data-card-id="${card.id}"]`);
      if (!el) continue;
      if (card.section === 'grid' && gridEl && el.parentElement === gridEl) {
        gridEl.appendChild(el);
      } else if (card.section === 'astro' && astroEl && el.parentElement === astroEl) {
        astroEl.appendChild(el);
      }
    }
  }

  return {
    getLayout,
    getCards,
    getEnabledCardIds,
    applyPreset,
    toggleCard,
    moveCard,
    exportLayoutJson,
    importLayoutJson,
    applyToDom,
  };
}
