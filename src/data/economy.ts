import { LoadoutSelection, MapId, WeaponId, WeaponSkinId } from '../types/game';
import { getEffectiveSkinPrice, UNLOCKABLE_SKIN_IDS, WEAPON_SKINS } from './skins';

export const WEAPON_PRICES: Partial<Record<WeaponId, number>> = {
  // Locked Primaries (6)
  scar: 250,
  bow: 350,
  lmg: 450,
  gl: 600,
  rpg: 750,
  minigun: 1000,
  // Locked Secondaries (2)
  deagle: 300,
  duals: 420,
  // Locked Melee (3)
  waraxe: 380,
  scythe: 650,
  doublescythe: 950,
  // Locked Utility (2)
  flashbang: 260,
  shuriken: 480,
};

export const MAP_PRICES: Partial<Record<MapId, number>> = {
  poolrooms: 350,
  station: 450,
  blockarena: 550,
  crossroads: 650,
  lava: 850,
};

export const COIN_REWARDS = {
  KILL: 5,
  HEADSHOT_BONUS: 4,
  STREAK_BONUS: 8,
  STREAK_MIN_KILLS: 3,
  COIN_PICKUP: 6,
  COIN_DROP_CHANCE: 0.35,
  MATCH_COMPLETE: 15,
  MATCH_VICTORY: 45,
} as const;

export const STARTER_COINS = 25;

export interface EconomyState {
  coins: number;
  unlockedWeapons: WeaponId[];
  unlockedMaps: MapId[];
  unlockedSkins: WeaponSkinId[];
  equippedSkins: Partial<Record<WeaponId, WeaponSkinId>>;
}

const STORAGE_KEY = 'vectr_economy_v1';

export function getWeaponPrice(id: WeaponId): number {
  return WEAPON_PRICES[id] ?? 0;
}

export function getMapPrice(id: MapId): number {
  return MAP_PRICES[id] ?? 0;
}

export function getSkinPrice(id: WeaponSkinId): number {
  return getEffectiveSkinPrice(id);
}

export function isWeaponUnlocked(id: WeaponId, state: EconomyState): boolean {
  return getWeaponPrice(id) === 0 || state.unlockedWeapons.includes(id);
}

export function isMapUnlocked(id: MapId, state: EconomyState): boolean {
  return getMapPrice(id) === 0 || state.unlockedMaps.includes(id);
}

export function isSkinUnlocked(id: WeaponSkinId, state: EconomyState): boolean {
  return getSkinPrice(id) === 0 || state.unlockedSkins.includes(id);
}

export function getEquippedSkin(
  weaponId: WeaponId,
  state: EconomyState
): WeaponSkinId {
  const skinId = state.equippedSkins[weaponId];
  if (skinId && WEAPON_SKINS[skinId] && isSkinUnlocked(skinId, state)) {
    return skinId;
  }
  return 'default';
}

export function getLockedWeaponCount(state: EconomyState): number {
  return (Object.keys(WEAPON_PRICES) as WeaponId[]).filter(
    (id) => !isWeaponUnlocked(id, state)
  ).length;
}

export function getLockedMapCount(state: EconomyState): number {
  return (Object.keys(MAP_PRICES) as MapId[]).filter(
    (id) => !isMapUnlocked(id, state)
  ).length;
}

export function getLockedSkinCount(state: EconomyState): number {
  return UNLOCKABLE_SKIN_IDS.filter((id) => !isSkinUnlocked(id, state)).length;
}

export function sanitizeLoadout(
  loadout: LoadoutSelection,
  state: EconomyState
): LoadoutSelection {
  return {
    primary: isWeaponUnlocked(loadout.primary, state) ? loadout.primary : 'ak47',
    secondary: isWeaponUnlocked(loadout.secondary, state) ? loadout.secondary : 'pistol',
    melee: isWeaponUnlocked(loadout.melee, state) ? loadout.melee : 'katana',
    utility: isWeaponUnlocked(loadout.utility, state) ? loadout.utility : 'shield',
  };
}

export function loadEconomyState(): EconomyState {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return {
        coins: STARTER_COINS,
        unlockedWeapons: [],
        unlockedMaps: [],
        unlockedSkins: [],
        equippedSkins: {},
      };
    }
    const parsed = JSON.parse(raw) as Partial<EconomyState>;
    const unlockedSkins = Array.isArray(parsed.unlockedSkins)
      ? parsed.unlockedSkins.filter(
          (x): x is WeaponSkinId =>
            typeof x === 'string' && x in WEAPON_SKINS
        )
      : [];
    const equippedSkins: Partial<Record<WeaponId, WeaponSkinId>> = {};
    if (parsed.equippedSkins && typeof parsed.equippedSkins === 'object') {
      for (const [wId, sId] of Object.entries(parsed.equippedSkins)) {
        if (typeof sId === 'string' && sId in WEAPON_SKINS) {
          equippedSkins[wId as WeaponId] = sId as WeaponSkinId;
        }
      }
    }
    return {
      coins:
        typeof parsed.coins === 'number' && Number.isFinite(parsed.coins) && parsed.coins >= 0
          ? Math.floor(parsed.coins)
          : STARTER_COINS,
      unlockedWeapons: Array.isArray(parsed.unlockedWeapons)
        ? (parsed.unlockedWeapons.filter((x): x is WeaponId => typeof x === 'string'))
        : [],
      unlockedMaps: Array.isArray(parsed.unlockedMaps)
        ? (parsed.unlockedMaps.filter((x): x is MapId => typeof x === 'string'))
        : [],
      unlockedSkins,
      equippedSkins,
    };
  } catch {
    return {
      coins: STARTER_COINS,
      unlockedWeapons: [],
      unlockedMaps: [],
      unlockedSkins: [],
      equippedSkins: {},
    };
  }
}

export function saveEconomyState(state: EconomyState): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota or private mode restrictions
  }
}
