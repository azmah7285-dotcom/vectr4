import { SeasonId, WeaponSkinId, WeaponSkinSpec } from '../types/game';

export interface SeasonMeta {
  id: SeasonId;
  name: string;
  shortName: string;
  subtitle: string;
  accentHex: string;
  monthsLabel: string;
}

export const SEASON_CATALOG: Record<SeasonId, SeasonMeta> = {
  winter: {
    id: 'winter',
    name: 'Winter Solstice',
    shortName: 'Winter',
    subtitle: 'Crystalline frost geometry & polar aurora weaves',
    accentHex: '#38bdf8',
    monthsLabel: 'Dec – Feb',
  },
  spring: {
    id: 'spring',
    name: 'Spring Bloom',
    shortName: 'Spring',
    subtitle: 'Lacquer blossom drift & botanical hex filigree',
    accentHex: '#f472b6',
    monthsLabel: 'Mar – May',
  },
  summer: {
    id: 'summer',
    name: 'Summer Solstice',
    shortName: 'Summer',
    subtitle: 'Heatwave horizon stripes & reef caustic ripples',
    accentHex: '#fb923c',
    monthsLabel: 'Jun – Aug',
  },
  autumn: {
    id: 'autumn',
    name: 'Autumn Equinox',
    shortName: 'Autumn',
    subtitle: 'Ember canopy foliage & forged Damascus steel',
    accentHex: '#f59e0b',
    monthsLabel: 'Sep – Nov',
  },
};

export const SEASON_ORDER: SeasonId[] = ['winter', 'spring', 'summer', 'autumn'];

export const SEASONAL_DISCOUNT_RATE = 0.15;

export function getActiveSeason(now: Date = new Date()): SeasonId {
  const month = now.getMonth(); // 0..11
  if (month === 11 || month === 0 || month === 1) return 'winter';
  if (month >= 2 && month <= 4) return 'spring';
  if (month >= 5 && month <= 7) return 'summer';
  return 'autumn';
}

export function getNextSeason(season: SeasonId): SeasonId {
  const idx = SEASON_ORDER.indexOf(season);
  return SEASON_ORDER[(idx + 1) % SEASON_ORDER.length];
}

/**
 * Returns a human-readable countdown until the next weekly pattern highlight
 * rotation (every Monday at 00:00 local time) as well as the active season.
 */
export function getPatternRotationCountdown(now: Date = new Date()): {
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
  label: string;
} {
  const next = new Date(now);
  const day = next.getDay(); // 0 = Sun, 1 = Mon ... 6 = Sat
  const daysUntilMonday = ((8 - day) % 7) || 7;
  next.setDate(next.getDate() + daysUntilMonday);
  next.setHours(0, 0, 0, 0);

  const diffMs = Math.max(0, next.getTime() - now.getTime());
  const totalSec = Math.floor(diffMs / 1000);
  const days = Math.floor(totalSec / 86400);
  const hours = Math.floor((totalSec % 86400) / 3600);
  const minutes = Math.floor((totalSec % 3600) / 60);
  const seconds = totalSec % 60;

  const pad = (n: number) => String(n).padStart(2, '0');
  const label =
    days > 0
      ? `${days}d ${pad(hours)}h ${pad(minutes)}m`
      : `${pad(hours)}h ${pad(minutes)}m ${pad(seconds)}s`;

  return { days, hours, minutes, seconds, label };
}

export const WEAPON_SKINS: Record<WeaponSkinId, WeaponSkinSpec> = {
  default: {
    id: 'default',
    name: 'Factory Stock',
    finishLabel: 'Standard Issue',
    description: 'Original tactical steel, matte polymer, and factory emissive accents.',
    price: 0,
    swatch: ['#334155', '#a8b8cc', '#f59e0b'],
    palette: {
      darkPolymer: 0x18202c,
      woodStock: 0x8b4513,
      tanPolymer: 0xc29b61,
      brushedSteel: 0xa8b8cc,
      gunmetal: 0x334155,
      brassMat: 0xd4a74a,
      visorGlass: 0x7dd3fc,
      accentEmissive: 0xf59e0b,
    },
  },
  // ── Winter Solstice Seasonal Patterns ──
  glacial_fracture: {
    id: 'glacial_fracture',
    name: 'Glacial Fracture',
    finishLabel: 'Crystalline Frost Pattern',
    description: 'Faceted glacier ceramic tessellation etched across frosted titanium with cryo-blue sight rails.',
    price: 260,
    season: 'winter',
    pattern: {
      type: 'ice-shards',
      baseHex: '#dbeafe',
      secondaryHex: '#60a5fa',
      accentHex: '#0284c7',
      repeat: 2.2,
    },
    swatch: ['#dbeafe', '#38bdf8', '#0284c7'],
    palette: {
      darkPolymer: 0x1e293b,
      woodStock: 0xe0f2fe,
      tanPolymer: 0xdbeafe,
      brushedSteel: 0xbae6fd,
      gunmetal: 0x93c5fd,
      brassMat: 0x38bdf8,
      visorGlass: 0x7dd3fc,
      accentEmissive: 0x38bdf8,
      metalnessBoost: 0.14,
      roughnessScale: 0.72,
      emissiveIntensity: 1.9,
    },
  },
  aurora_veil: {
    id: 'aurora_veil',
    name: 'Aurora Veil',
    finishLabel: 'Polar Ribbon Pattern',
    description: 'Deep arctic midnight chassis draped in luminous teal and emerald polar aurora bands.',
    price: 340,
    season: 'winter',
    pattern: {
      type: 'aurora-wave',
      baseHex: '#0f172a',
      secondaryHex: '#14b8a6',
      accentHex: '#38bdf8',
      repeat: 1.8,
    },
    swatch: ['#0f172a', '#14b8a6', '#38bdf8'],
    palette: {
      darkPolymer: 0x0b1322,
      woodStock: 0x115e59,
      tanPolymer: 0x0f766e,
      brushedSteel: 0x5eead4,
      gunmetal: 0x1e3a5f,
      brassMat: 0x2dd4bf,
      visorGlass: 0x67e8f9,
      accentEmissive: 0x2dd4bf,
      metalnessBoost: 0.16,
      roughnessScale: 0.68,
      emissiveIntensity: 2.0,
    },
  },
  // ── Spring Bloom Seasonal Patterns ──
  sakura_drift: {
    id: 'sakura_drift',
    name: 'Sakura Drift',
    finishLabel: 'Blossom Lacquer Pattern',
    description: 'Hand-rubbed ink-slate lacquer scattered with drifting cherry blossoms and pale rose silver.',
    price: 260,
    season: 'spring',
    pattern: {
      type: 'sakura-petals',
      baseHex: '#2a1d28',
      secondaryHex: '#f9a8d4',
      accentHex: '#fce7f3',
      repeat: 2.0,
    },
    swatch: ['#2a1d28', '#f9a8d4', '#f472b6'],
    palette: {
      darkPolymer: 0x1f1620,
      woodStock: 0x9d174d,
      tanPolymer: 0xfbcfe8,
      brushedSteel: 0xfce7f3,
      gunmetal: 0x4c1d3d,
      brassMat: 0xf472b6,
      visorGlass: 0xf9a8d4,
      accentEmissive: 0xf472b6,
      metalnessBoost: 0.1,
      roughnessScale: 0.78,
      emissiveIntensity: 1.85,
    },
  },
  verdant_hex: {
    id: 'verdant_hex',
    name: 'Verdant Canopy',
    finishLabel: 'Botanical Hex Pattern',
    description: 'Spring moss honeycomb weave inlaid with sunlit brass veins and satin jade receiver plates.',
    price: 310,
    season: 'spring',
    pattern: {
      type: 'botanical-hex',
      baseHex: '#12352c',
      secondaryHex: '#34d399',
      accentHex: '#fde68a',
      repeat: 2.4,
    },
    swatch: ['#12352c', '#34d399', '#fbbf24'],
    palette: {
      darkPolymer: 0x0d211b,
      woodStock: 0x115e59,
      tanPolymer: 0x059669,
      brushedSteel: 0xa7f3d0,
      gunmetal: 0x065f46,
      brassMat: 0xfbbf24,
      visorGlass: 0x6ee7b7,
      accentEmissive: 0x34d399,
      metalnessBoost: 0.12,
      roughnessScale: 0.76,
      emissiveIntensity: 1.85,
    },
  },
  // ── Summer Solstice Seasonal Patterns ──
  solar_flare: {
    id: 'solar_flare',
    name: 'Solar Horizon',
    finishLabel: 'Solstice Chevron Pattern',
    description: 'Sun-baked coral and tangerine horizon chevrons fused with brushed titanium barrel hardware.',
    price: 280,
    season: 'summer',
    pattern: {
      type: 'sunburst-stripe',
      baseHex: '#271713',
      secondaryHex: '#fb923c',
      accentHex: '#fde047',
      repeat: 2.1,
    },
    swatch: ['#271713', '#fb923c', '#facc15'],
    palette: {
      darkPolymer: 0x1c1412,
      woodStock: 0xc2410c,
      tanPolymer: 0xfb923c,
      brushedSteel: 0xfed7aa,
      gunmetal: 0x7c2d12,
      brassMat: 0xfacc15,
      visorGlass: 0xfde047,
      accentEmissive: 0xfb923c,
      metalnessBoost: 0.15,
      roughnessScale: 0.7,
      emissiveIntensity: 1.95,
    },
  },
  reef_tide: {
    id: 'reef_tide',
    name: 'Coral Surge',
    finishLabel: 'Ocean Caustic Pattern',
    description: 'Sunlit turquoise reef caustic waves flowing across bleached coastal alloy and aqua optics.',
    price: 330,
    season: 'summer',
    pattern: {
      type: 'tide-ripple',
      baseHex: '#0e4f5c',
      secondaryHex: '#22d3ee',
      accentHex: '#fef3c7',
      repeat: 2.0,
    },
    swatch: ['#0e4f5c', '#22d3ee', '#fb7185'],
    palette: {
      darkPolymer: 0x0f2d36,
      woodStock: 0x0e7490,
      tanPolymer: 0x06b6d4,
      brushedSteel: 0xa5f3fc,
      gunmetal: 0x155e75,
      brassMat: 0xfb7185,
      visorGlass: 0x67e8f9,
      accentEmissive: 0x22d3ee,
      metalnessBoost: 0.14,
      roughnessScale: 0.66,
      emissiveIntensity: 1.9,
    },
  },
  // ── Autumn Equinox Seasonal Patterns ──
  ember_maple: {
    id: 'ember_maple',
    name: 'Ember Canopy',
    finishLabel: 'Foliage Inlay Pattern',
    description: 'Burnished mahogany receiver etched with scarlet maple motifs and warm ember-amber trim.',
    price: 270,
    season: 'autumn',
    pattern: {
      type: 'autumn-foliage',
      baseHex: '#2b1612',
      secondaryHex: '#dc2626',
      accentHex: '#f59e0b',
      repeat: 2.1,
    },
    swatch: ['#2b1612', '#dc2626', '#f59e0b'],
    palette: {
      darkPolymer: 0x1c1210,
      woodStock: 0x991b1b,
      tanPolymer: 0xd97706,
      brushedSteel: 0xfdba74,
      gunmetal: 0x5c1d18,
      brassMat: 0xf59e0b,
      visorGlass: 0xfcd34d,
      accentEmissive: 0xf59e0b,
      metalnessBoost: 0.12,
      roughnessScale: 0.78,
      emissiveIntensity: 1.85,
    },
  },
  harvest_damascus: {
    id: 'harvest_damascus',
    name: 'Harvest Damascus',
    finishLabel: 'Forged Damascus Pattern',
    description: 'Hand-folded obsidian and bronze Damascus steel waves with gilded solstice sights.',
    price: 380,
    season: 'autumn',
    pattern: {
      type: 'damascus-wave',
      baseHex: '#1c1917',
      secondaryHex: '#b45309',
      accentHex: '#fde68a',
      repeat: 2.3,
    },
    swatch: ['#1c1917', '#b45309', '#fbbf24'],
    palette: {
      darkPolymer: 0x171412,
      woodStock: 0x78350f,
      tanPolymer: 0xb45309,
      brushedSteel: 0xfcd34d,
      gunmetal: 0x451a03,
      brassMat: 0xfbbf24,
      visorGlass: 0xfef08a,
      accentEmissive: 0xfbbf24,
      metalnessBoost: 0.24,
      roughnessScale: 0.6,
      emissiveIntensity: 1.95,
    },
  },
  // ── Core Armory Finishes ──
  arctic: {
    id: 'arctic',
    name: 'Arctic Frost',
    finishLabel: 'Matte Ceramic',
    description: 'Snow-white ceramic polymer paired with ice-silver alloy and glacial cyan optics.',
    price: 120,
    swatch: ['#e2e8f0', '#94a3b8', '#38bdf8'],
    palette: {
      darkPolymer: 0xcbd5e1,
      woodStock: 0xf1f5f9,
      tanPolymer: 0xe2e8f0,
      brushedSteel: 0xdbeafe,
      gunmetal: 0x64748b,
      brassMat: 0x93c5fd,
      visorGlass: 0x38bdf8,
      accentEmissive: 0x38bdf8,
      roughnessScale: 0.9,
      emissiveIntensity: 1.75,
    },
  },
  crimson: {
    id: 'crimson',
    name: 'Crimson Fang',
    finishLabel: 'Anodized Alloy',
    description: 'Deep anodized blood-crimson housing over obsidian carbon with glowing ruby trim.',
    price: 150,
    swatch: ['#991b1b', '#1e293b', '#f43f5e'],
    palette: {
      darkPolymer: 0x111827,
      woodStock: 0x7f1d1d,
      tanPolymer: 0x991b1b,
      brushedSteel: 0x475569,
      gunmetal: 0x881337,
      brassMat: 0xe11d48,
      visorGlass: 0xfb7185,
      accentEmissive: 0xf43f5e,
      metalnessBoost: 0.08,
      emissiveIntensity: 1.85,
    },
  },
  cobalt: {
    id: 'cobalt',
    name: 'Cobalt Pulse',
    finishLabel: 'Anodized Alloy',
    description: 'Midnight navy receiver with electric cobalt plating and luminous sky rails.',
    price: 160,
    swatch: ['#1d4ed8', '#1e293b', '#38bdf8'],
    palette: {
      darkPolymer: 0x0f172a,
      woodStock: 0x1e3a8a,
      tanPolymer: 0x1d4ed8,
      brushedSteel: 0x93c5fd,
      gunmetal: 0x1e40af,
      brassMat: 0x38bdf8,
      visorGlass: 0x7dd3fc,
      accentEmissive: 0x0ea5e9,
      metalnessBoost: 0.1,
      emissiveIntensity: 1.8,
    },
  },
  emerald: {
    id: 'emerald',
    name: 'Venom Core',
    finishLabel: 'Tactical Finish',
    description: 'Stealth matte-black chassis infused with acid-emerald hardware and bio-green glow.',
    price: 180,
    swatch: ['#065f46', '#0f172a', '#34d399'],
    palette: {
      darkPolymer: 0x0b1314,
      woodStock: 0x065f46,
      tanPolymer: 0x047857,
      brushedSteel: 0x334155,
      gunmetal: 0x064e3b,
      brassMat: 0x10b981,
      visorGlass: 0x6ee7b7,
      accentEmissive: 0x22c55e,
      emissiveIntensity: 1.9,
    },
  },
  amber: {
    id: 'amber',
    name: 'Solar Forge',
    finishLabel: 'Brushed Bronze',
    description: 'Charcoal graphite body accented by forged copper-amber plates and molten gold sights.',
    price: 200,
    swatch: ['#c2410c', '#292524', '#fbbf24'],
    palette: {
      darkPolymer: 0x1c1917,
      woodStock: 0x9a3412,
      tanPolymer: 0xd97706,
      brushedSteel: 0xb45309,
      gunmetal: 0x44403c,
      brassMat: 0xf59e0b,
      visorGlass: 0xfde68a,
      accentEmissive: 0xfbbf24,
      metalnessBoost: 0.12,
      emissiveIntensity: 1.9,
    },
  },
  amethyst: {
    id: 'amethyst',
    name: 'Void Amethyst',
    finishLabel: 'Satin Plasma',
    description: 'Deep ultraviolet receiver with satin silver bolts and vivid plasma-violet highlights.',
    price: 240,
    swatch: ['#581c87', '#1e1b4b', '#c084fc'],
    palette: {
      darkPolymer: 0x130f24,
      woodStock: 0x4c1d95,
      tanPolymer: 0x6b21a8,
      brushedSteel: 0xc4b5fd,
      gunmetal: 0x3b0764,
      brassMat: 0xa855f7,
      visorGlass: 0xd8b4fe,
      accentEmissive: 0xc084fc,
      metalnessBoost: 0.1,
      emissiveIntensity: 2.0,
    },
  },
  gold: {
    id: 'gold',
    name: 'Royal Gold',
    finishLabel: '24K Brushed Metal',
    description: 'Mirror-brushed 24k gold alloy over jet-black carbon grip with radiant gold trim.',
    price: 350,
    swatch: ['#eab308', '#fef08a', '#f59e0b'],
    palette: {
      darkPolymer: 0x111114,
      woodStock: 0xca8a04,
      tanPolymer: 0xeab308,
      brushedSteel: 0xfacc15,
      gunmetal: 0xd97706,
      brassMat: 0xfef08a,
      visorGlass: 0xfef08a,
      accentEmissive: 0xfde047,
      metalnessBoost: 0.25,
      roughnessScale: 0.58,
      emissiveIntensity: 1.95,
    },
  },
  cyber: {
    id: 'cyber',
    name: 'Hyper Prism',
    finishLabel: 'Chrome Edition',
    description: 'High-gloss pearl-chrome frame with indigo alloy barrels and electric magenta glow.',
    price: 450,
    swatch: ['#f8fafc', '#312e81', '#ec4899'],
    palette: {
      darkPolymer: 0x1e1b4b,
      woodStock: 0xe2e8f0,
      tanPolymer: 0xf8fafc,
      brushedSteel: 0xa5b4fc,
      gunmetal: 0x3730a3,
      brassMat: 0xf472b6,
      visorGlass: 0x22d3ee,
      accentEmissive: 0xec4899,
      metalnessBoost: 0.2,
      roughnessScale: 0.65,
      emissiveIntensity: 2.1,
    },
  },
};

export const SEASONAL_SKIN_IDS: WeaponSkinId[] = [
  'glacial_fracture',
  'aurora_veil',
  'sakura_drift',
  'verdant_hex',
  'solar_flare',
  'reef_tide',
  'ember_maple',
  'harvest_damascus',
];

export const CORE_SKIN_IDS: WeaponSkinId[] = [
  'default',
  'arctic',
  'crimson',
  'cobalt',
  'emerald',
  'amber',
  'amethyst',
  'gold',
  'cyber',
];

export const WEAPON_SKIN_ORDER: WeaponSkinId[] = [
  ...SEASONAL_SKIN_IDS,
  ...CORE_SKIN_IDS,
];

export const UNLOCKABLE_SKIN_IDS: WeaponSkinId[] = WEAPON_SKIN_ORDER.filter(
  (id) => WEAPON_SKINS[id].price > 0
);

export function getSkinsBySeason(season: SeasonId): WeaponSkinId[] {
  return SEASONAL_SKIN_IDS.filter((id) => WEAPON_SKINS[id].season === season);
}

export function isSkinInActiveRotation(
  skinId: WeaponSkinId,
  now: Date = new Date()
): boolean {
  const skin = WEAPON_SKINS[skinId];
  return Boolean(skin?.season && skin.season === getActiveSeason(now));
}

export function getEffectiveSkinPrice(
  skinId: WeaponSkinId,
  now: Date = new Date()
): number {
  const skin = WEAPON_SKINS[skinId];
  if (!skin || skin.price <= 0) return 0;
  if (isSkinInActiveRotation(skinId, now)) {
    return Math.round((skin.price * (1 - SEASONAL_DISCOUNT_RATE)) / 5) * 5;
  }
  return skin.price;
}
