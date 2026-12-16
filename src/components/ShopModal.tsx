import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  Coins,
  Lock,
  Map as MapIcon,
  Palette,
  Pause,
  Play,
  RotateCcw,
  RotateCw,
  ShoppingBag,
  Sparkles,
  Swords,
  X,
} from 'lucide-react';
import {
  COIN_REWARDS,
  EconomyState,
  getEquippedSkin,
  getLockedMapCount,
  getLockedSkinCount,
  getLockedWeaponCount,
  getMapPrice,
  getSkinPrice,
  getWeaponPrice,
  isMapUnlocked,
  isSkinUnlocked,
  isWeaponUnlocked,
  MAP_PRICES,
  WEAPON_PRICES,
} from '../data/economy';
import {
  CORE_SKIN_IDS,
  getActiveSeason,
  getNextSeason,
  getPatternRotationCountdown,
  getSkinsBySeason,
  isSkinInActiveRotation,
  SEASON_CATALOG,
  SEASON_ORDER,
  SEASONAL_DISCOUNT_RATE,
  SEASONAL_SKIN_IDS,
  WEAPON_SKIN_ORDER,
  WEAPON_SKINS,
} from '../data/skins';
import { MAP_CATALOG, WEAPON_ORDER, WEAPONS } from '../data/weapons';
import { getSkinPatternSwatchUrl } from '../engine/skinPatterns';
import {
  LoadoutSelection,
  MapId,
  SeasonId,
  WeaponCategory,
  WeaponId,
  WeaponSkinId,
} from '../types/game';
import {
  PreviewCameraAngle,
  WeaponSkinPreview3D,
} from './WeaponSkinPreview3D';

interface ShopModalProps {
  open: boolean;
  economy: EconomyState;
  selectedLoadout: LoadoutSelection;
  onBuyWeapon: (id: WeaponId) => void;
  onBuyMap: (id: MapId) => void;
  onBuySkin: (skinId: WeaponSkinId, autoEquipWeapon?: WeaponId) => void;
  onEquipSkin: (weaponId: WeaponId, skinId: WeaponSkinId) => void;
  onEquipSkinAll: (skinId: WeaponSkinId) => void;
  onClose: () => void;
}

type ShopTab = 'all' | 'skins' | WeaponCategory | 'maps';
type SkinGalleryFilter = 'rotation' | 'seasonal' | SeasonId | 'core' | 'all';

const SHOP_TABS: Array<{ id: ShopTab; label: string }> = [
  { id: 'all', label: 'All Unlockables' },
  { id: 'skins', label: 'Weapon Skins' },
  { id: 'primary', label: 'Primary' },
  { id: 'secondary', label: 'Secondary' },
  { id: 'melee', label: 'Melee' },
  { id: 'utility', label: 'Utility' },
  { id: 'maps', label: 'Arenas' },
];

const SHOP_WEAPON_IDS = Object.keys(WEAPON_PRICES) as WeaponId[];
const SHOP_MAP_IDS = Object.keys(MAP_PRICES) as MapId[];
const AUTO_CYCLE_INTERVAL_MS = 4500;

export const ShopModal: React.FC<ShopModalProps> = ({
  open,
  economy,
  selectedLoadout,
  onBuyWeapon,
  onBuyMap,
  onBuySkin,
  onEquipSkin,
  onEquipSkinAll,
  onClose,
}) => {
  const activeSeason = useMemo(() => getActiveSeason(), []);
  const activeSeasonMeta = SEASON_CATALOG[activeSeason];
  const nextSeasonMeta = SEASON_CATALOG[getNextSeason(activeSeason)];

  const [tab, setTab] = useState<ShopTab>('all');
  const [targetWeapon, setTargetWeapon] = useState<WeaponId>(
    selectedLoadout.primary
  );
  const [skinFilter, setSkinFilter] = useState<SkinGalleryFilter>('seasonal');
  const [previewSkinId, setPreviewSkinId] = useState<WeaponSkinId>(
    () => getSkinsBySeason(getActiveSeason())[0] ?? 'glacial_fracture'
  );
  const [autoRotate3D, setAutoRotate3D] = useState(true);
  const [autoCyclePatterns, setAutoCyclePatterns] = useState(true);
  const [cameraAngle, setCameraAngle] =
    useState<PreviewCameraAngle>('threeQuarter');
  const [resetSignal, setResetSignal] = useState(0);
  const [countdownLabel, setCountdownLabel] = useState(
    () => getPatternRotationCountdown().label
  );

  // Live ticking countdown for the weekly/seasonal rotation
  useEffect(() => {
    if (!open) return;
    setCountdownLabel(getPatternRotationCountdown().label);
    const id = window.setInterval(() => {
      setCountdownLabel(getPatternRotationCountdown().label);
    }, 1000);
    return () => window.clearInterval(id);
  }, [open]);

  const unlockedWeapons = useMemo(
    () => WEAPON_ORDER.filter((id) => isWeaponUnlocked(id, economy)),
    [economy]
  );

  // Pre-compute procedural pattern swatch previews once for all seasonal skins
  const patternSwatchUrls = useMemo(() => {
    const map: Partial<Record<WeaponSkinId, string>> = {};
    for (const id of WEAPON_SKIN_ORDER) {
      const url = getSkinPatternSwatchUrl(WEAPON_SKINS[id]);
      if (url) {
        map[id] = url;
      }
    }
    return map;
  }, []);

  const filteredSkinIds = useMemo<WeaponSkinId[]>(() => {
    if (skinFilter === 'rotation') {
      return getSkinsBySeason(activeSeason);
    }
    if (skinFilter === 'seasonal') {
      // Put active season's skins first in the rotating seasonal gallery
      const current = getSkinsBySeason(activeSeason);
      const rest = SEASONAL_SKIN_IDS.filter((id) => !current.includes(id));
      return [...current, ...rest];
    }
    if (skinFilter === 'core') {
      return CORE_SKIN_IDS;
    }
    if (skinFilter === 'all') {
      const current = getSkinsBySeason(activeSeason);
      const rest = WEAPON_SKIN_ORDER.filter((id) => !current.includes(id));
      return [...current, ...rest];
    }
    return getSkinsBySeason(skinFilter);
  }, [skinFilter, activeSeason]);

  // Keep previewSkinId valid when switching filters
  useEffect(() => {
    if (
      filteredSkinIds.length > 0 &&
      !filteredSkinIds.includes(previewSkinId)
    ) {
      setPreviewSkinId(filteredSkinIds[0]);
    }
  }, [filteredSkinIds, previewSkinId]);

  // Auto-cycle through seasonal patterns on the 3D stage
  useEffect(() => {
    if (!open || !autoCyclePatterns) return;
    const showSkinsTab = tab === 'all' || tab === 'skins';
    if (!showSkinsTab || filteredSkinIds.length <= 1) return;

    const timer = window.setInterval(() => {
      setPreviewSkinId((prev) => {
        const idx = filteredSkinIds.indexOf(prev);
        const nextIdx = idx === -1 ? 0 : (idx + 1) % filteredSkinIds.length;
        return filteredSkinIds[nextIdx];
      });
    }, AUTO_CYCLE_INTERVAL_MS);

    return () => window.clearInterval(timer);
  }, [open, autoCyclePatterns, tab, filteredSkinIds]);

  if (!open) return null;

  const activeWeaponId: WeaponId = isWeaponUnlocked(targetWeapon, economy)
    ? targetWeapon
    : selectedLoadout.primary;
  const activeWeaponSpec = WEAPONS[activeWeaponId];
  const equippedSkinId = getEquippedSkin(activeWeaponId, economy);

  const previewSkin = WEAPON_SKINS[previewSkinId] ?? WEAPON_SKINS.default;
  const previewPrice = getSkinPrice(previewSkin.id);
  const previewBasePrice = previewSkin.price;
  const previewInRotation = isSkinInActiveRotation(previewSkin.id);
  const previewOwned = isSkinUnlocked(previewSkin.id, economy);
  const previewCanAfford = economy.coins >= previewPrice;
  const previewIsEquipped = previewOwned && equippedSkinId === previewSkin.id;
  const previewSeasonMeta = previewSkin.season
    ? SEASON_CATALOG[previewSkin.season]
    : null;

  const remainingWeapons = getLockedWeaponCount(economy);
  const remainingMaps = getLockedMapCount(economy);
  const remainingSkins = getLockedSkinCount(economy);
  const totalRemaining = remainingWeapons + remainingMaps + remainingSkins;

  const showSkins = tab === 'all' || tab === 'skins';

  const visibleWeapons =
    tab === 'maps' || tab === 'skins'
      ? []
      : SHOP_WEAPON_IDS.filter(
          (id) => tab === 'all' || WEAPONS[id].category === tab
        ).sort((a, b) => getWeaponPrice(a) - getWeaponPrice(b));

  const visibleMaps =
    tab === 'all' || tab === 'maps'
      ? MAP_CATALOG.filter((m) => SHOP_MAP_IDS.includes(m.id)).sort(
          (a, b) => getMapPrice(a.id) - getMapPrice(b.id)
        )
      : [];

  const loadoutQuickList: Array<{ label: string; id: WeaponId }> = [
    { label: 'Primary', id: selectedLoadout.primary },
    { label: 'Secondary', id: selectedLoadout.secondary },
    { label: 'Melee', id: selectedLoadout.melee },
    { label: 'Utility', id: selectedLoadout.utility },
  ];

  const handleSelectSkinPreview = (skinId: WeaponSkinId) => {
    setPreviewSkinId(skinId);
    setAutoCyclePatterns(false);
  };

  const handleStepPreview = (delta: -1 | 1) => {
    if (filteredSkinIds.length === 0) return;
    setAutoCyclePatterns(false);
    const idx = filteredSkinIds.indexOf(previewSkinId);
    const base = idx === -1 ? 0 : idx;
    const nextIdx =
      (base + delta + filteredSkinIds.length) % filteredSkinIds.length;
    setPreviewSkinId(filteredSkinIds[nextIdx]);
  };

  const galleryFilters: Array<{ id: SkinGalleryFilter; label: string }> = [
    { id: 'seasonal', label: 'All Seasonal' },
    { id: 'rotation', label: `${activeSeasonMeta.shortName} Live` },
    ...SEASON_ORDER.filter((s) => s !== activeSeason).map((s) => ({
      id: s as SkinGalleryFilter,
      label: SEASON_CATALOG[s].shortName,
    })),
    { id: 'core', label: 'Core Finishes' },
    { id: 'all', label: 'All' },
  ];

  return (
    <div
      data-ui-panel="true"
      className="fixed inset-0 z-30 bg-slate-950/90 overflow-y-auto overscroll-contain menu-scroll"
      onMouseDown={(e) => e.stopPropagation()}
    >
      <div className="min-h-full w-full flex items-center justify-center p-3 sm:p-4 md:p-6">
        <div className="w-full max-w-6xl flex flex-col bg-slate-950 border border-white/12 rounded-2xl shadow-2xl">
          {/* Header */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 px-5 sm:px-6 py-5 border-b border-white/10 bg-slate-900/70 rounded-t-2xl">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-amber-500/15 border border-amber-400/30 flex items-center justify-center shrink-0">
                <ShoppingBag className="w-5 h-5 text-amber-400" />
              </div>
              <div>
                <h2 className="font-display font-extrabold text-2xl text-white tracking-tight">
                  Armory Shop
                </h2>
                <p className="text-xs text-slate-400 mt-0.5">
                  {totalRemaining > 0
                    ? `${totalRemaining} locked item${totalRemaining === 1 ? '' : 's'} remaining · Unlock weapons, seasonal patterns & arenas`
                    : 'All weapons, seasonal skins, and arenas unlocked'}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-3">
              <div className="flex items-center gap-2 px-3.5 py-2 rounded-lg bg-amber-500/15 border border-amber-400/35">
                <Coins className="w-4 h-4 text-amber-400" />
                <span className="font-display font-extrabold text-lg font-mono-num text-amber-300">
                  {economy.coins.toLocaleString()}
                </span>
                <span className="text-xs font-medium text-amber-200/80">
                  Coins
                </span>
              </div>

              <button
                onClick={onClose}
                className="p-2.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white border border-white/10 transition-colors cursor-pointer"
                title="Close Shop"
                aria-label="Close Shop"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* How to Earn Coins Bar */}
          <div className="px-5 sm:px-6 py-2.5 bg-slate-900/40 border-b border-white/10 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-300">
            <span className="flex items-center gap-1.5 font-semibold text-amber-300">
              <Sparkles className="w-3.5 h-3.5" />
              Earn Coins at Match End
            </span>
            <span className="text-slate-600" aria-hidden="true">
              ·
            </span>
            <span className="font-mono-num">
              +{COIN_REWARDS.KILL} Elimination
            </span>
            <span className="text-slate-600" aria-hidden="true">
              ·
            </span>
            <span className="font-mono-num">
              +{COIN_REWARDS.HEADSHOT_BONUS} Headshot
            </span>
            <span className="text-slate-600" aria-hidden="true">
              ·
            </span>
            <span className="font-mono-num">
              +{COIN_REWARDS.STREAK_BONUS} Streak ({COIN_REWARDS.STREAK_MIN_KILLS}+)
            </span>
            <span className="text-slate-600" aria-hidden="true">
              ·
            </span>
            <span className="font-mono-num text-amber-300">
              +{COIN_REWARDS.COIN_PICKUP} Coin Drop
            </span>
            <span className="text-slate-600" aria-hidden="true">
              ·
            </span>
            <span className="font-mono-num">
              +{COIN_REWARDS.MATCH_COMPLETE} Match / +{COIN_REWARDS.MATCH_VICTORY} Win
            </span>
          </div>

          {/* Filter Tabs */}
          <div className="px-5 sm:px-6 pt-4 pb-3 flex flex-wrap items-center gap-1.5 border-b border-white/10">
            {SHOP_TABS.map((t) => {
              const active = tab === t.id;
              return (
                <button
                  key={t.id}
                  onClick={() => setTab(t.id)}
                  className={`px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                    active
                      ? 'bg-amber-500 text-slate-950'
                      : 'bg-slate-900 text-slate-300 hover:text-white hover:bg-slate-800 border border-white/10'
                  }`}
                >
                  {t.label}
                </button>
              );
            })}
          </div>

          {/* Main Catalog Content */}
          <div className="p-5 sm:p-6 space-y-8">
            {/* Dedicated Weapon Skins Preview Gallery */}
            {showSkins && (
              <section aria-label="Weapon Skins Preview Gallery">
                {/* Section Header + Live Seasonal Rotation Info */}
                <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-3 pb-4 border-b border-white/10">
                  <div>
                    <div className="flex items-center gap-2 text-xs text-slate-400">
                      <Palette className="w-3.5 h-3.5 text-amber-400" />
                      <span>Weapon Skins Gallery</span>
                      <span aria-hidden="true">·</span>
                      <span
                        className="font-semibold"
                        style={{ color: activeSeasonMeta.accentHex }}
                      >
                        {activeSeasonMeta.name} Rotation Active
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>
                        {Math.round(SEASONAL_DISCOUNT_RATE * 100)}% Off Active Season
                      </span>
                    </div>
                    <h3 className="font-display font-bold text-xl text-white mt-1">
                      3D Pattern Preview Studio
                    </h3>
                    <p className="text-xs text-slate-400 mt-0.5">
                      {activeSeasonMeta.subtitle}. Preview any seasonal pattern or core finish in 3D before unlocking.
                    </p>
                  </div>

                  {/* Live Rotation Timer & Auto-Cycle Controls */}
                  <div className="flex flex-wrap items-center gap-3 text-xs">
                    <div className="flex items-center gap-2 text-slate-300">
                      <Clock className="w-3.5 h-3.5 text-slate-400" />
                      <span className="text-slate-400">Next rotation:</span>
                      <span className="font-mono-num font-semibold text-white">
                        {countdownLabel}
                      </span>
                      <span className="text-slate-600" aria-hidden="true">
                        ·
                      </span>
                      <span className="text-slate-400">
                        Up next: {nextSeasonMeta.shortName}
                      </span>
                    </div>
                  </div>
                </div>

                {/* 2-Column Studio Split: 3D Preview Stage + Rotating Seasonal Patterns */}
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 mt-5 items-stretch">
                  {/* Left Column (7 cols): Interactive 3D Weapon Preview Stage */}
                  <div className="lg:col-span-7 flex flex-col bg-slate-900/65 border border-white/10 rounded-xl p-4">
                    {/* Stage Top Controls */}
                    <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 text-xs text-slate-400 truncate">
                          <span>{activeWeaponSpec.name}</span>
                          <span aria-hidden="true">·</span>
                          <span>{previewSkin.finishLabel}</span>
                          {previewSeasonMeta && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span
                                className="font-semibold"
                                style={{ color: previewSeasonMeta.accentHex }}
                              >
                                {previewSeasonMeta.name}
                              </span>
                            </>
                          )}
                        </div>
                        <div className="font-display font-bold text-lg text-white truncate">
                          {previewSkin.name}
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          onClick={() => handleStepPreview(-1)}
                          className="p-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 border border-white/10 transition-colors cursor-pointer"
                          title="Previous pattern"
                          aria-label="Previous pattern"
                        >
                          <ChevronLeft className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => setAutoCyclePatterns((v) => !v)}
                          className={`flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold border transition-colors cursor-pointer whitespace-nowrap ${
                            autoCyclePatterns
                              ? 'bg-amber-500/15 border-amber-400/50 text-amber-300'
                              : 'bg-slate-800 border-white/10 text-slate-300 hover:text-white'
                          }`}
                          title="Automatically rotate through seasonal patterns"
                        >
                          {autoCyclePatterns ? (
                            <Pause className="w-3.5 h-3.5" />
                          ) : (
                            <Play className="w-3.5 h-3.5" />
                          )}
                          <span>
                            {autoCyclePatterns ? 'Cycling Patterns' : 'Auto-Cycle'}
                          </span>
                        </button>
                        <button
                          onClick={() => handleStepPreview(1)}
                          className="p-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 border border-white/10 transition-colors cursor-pointer"
                          title="Next pattern"
                          aria-label="Next pattern"
                        >
                          <ChevronRight className="w-4 h-4" />
                        </button>
                      </div>
                    </div>

                    {/* 3D Canvas Stage (Unobstructed Viewport) */}
                    <div className="w-full h-[270px] sm:h-[320px] shrink-0">
                      <WeaponSkinPreview3D
                        weaponId={activeWeaponId}
                        skinId={previewSkin.id}
                        autoRotate={autoRotate3D}
                        cameraAngle={cameraAngle}
                        resetSignal={resetSignal}
                      />
                    </div>

                    {/* Camera & Turntable Dock Below Canvas */}
                    <div className="flex flex-wrap items-center justify-between gap-2 mt-3 pt-3 border-t border-white/10">
                      <div className="flex flex-wrap items-center gap-1.5">
                        {(
                          [
                            { id: 'threeQuarter', label: '3/4 View' },
                            { id: 'profile', label: 'Side Profile' },
                            { id: 'top', label: 'Top Angle' },
                          ] as Array<{ id: PreviewCameraAngle; label: string }>
                        ).map((preset) => {
                          const active = cameraAngle === preset.id;
                          return (
                            <button
                              key={preset.id}
                              onClick={() => {
                                setCameraAngle(preset.id);
                                setResetSignal((n) => n + 1);
                              }}
                              className={`px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                                active
                                  ? 'bg-slate-700 text-white border border-white/20'
                                  : 'bg-slate-800/80 text-slate-400 hover:text-white border border-white/10'
                              }`}
                            >
                              {preset.label}
                            </button>
                          );
                        })}
                        <button
                          onClick={() => setResetSignal((n) => n + 1)}
                          className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium bg-slate-800/80 text-slate-400 hover:text-white border border-white/10 transition-colors cursor-pointer whitespace-nowrap"
                          title="Reset camera orbit"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                          <span>Reset</span>
                        </button>
                      </div>

                      <div className="flex items-center gap-3">
                        <span className="hidden sm:inline text-xs text-slate-500">
                          Drag to inspect · Scroll to zoom
                        </span>
                        <button
                          onClick={() => setAutoRotate3D((v) => !v)}
                          className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium border transition-colors cursor-pointer whitespace-nowrap ${
                            autoRotate3D
                              ? 'bg-slate-800 border-white/20 text-white'
                              : 'bg-slate-900 border-white/10 text-slate-400 hover:text-white'
                          }`}
                        >
                          <RotateCw className="w-3.5 h-3.5" />
                          <span>{autoRotate3D ? 'Spin On' : 'Spin Off'}</span>
                        </button>
                      </div>
                    </div>

                    {/* Active Previewed Skin Details & Buy/Equip Bar */}
                    <div className="mt-4 pt-4 border-t border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                      <div className="min-w-0">
                        <p className="text-xs text-slate-300 leading-relaxed">
                          {previewSkin.description}
                        </p>
                        <div className="flex items-center gap-2 mt-2 text-xs text-slate-400">
                          <span>Palette</span>
                          <span
                            className="w-3.5 h-3.5 rounded-sm border border-white/20 inline-block"
                            style={{ backgroundColor: previewSkin.swatch[0] }}
                            title="Primary Body"
                          />
                          <span
                            className="w-3.5 h-3.5 rounded-sm border border-white/20 inline-block"
                            style={{ backgroundColor: previewSkin.swatch[1] }}
                            title="Metallic Hardware"
                          />
                          <span
                            className="w-3.5 h-3.5 rounded-sm border border-white/20 inline-block"
                            style={{ backgroundColor: previewSkin.swatch[2] }}
                            title="Emissive Trim"
                          />
                          {previewInRotation && !previewOwned && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="text-amber-300 font-medium font-mono-num">
                                Seasonal Sale {previewPrice} Coins{' '}
                                <span className="line-through text-slate-500">
                                  {previewBasePrice}
                                </span>
                              </span>
                            </>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        {previewOwned ? (
                          <>
                            <button
                              onClick={() =>
                                onEquipSkin(activeWeaponId, previewSkin.id)
                              }
                              disabled={previewIsEquipped}
                              className={`py-2.5 px-4 rounded-lg text-xs font-bold transition-colors whitespace-nowrap ${
                                previewIsEquipped
                                  ? 'bg-amber-500/20 text-amber-200 cursor-default'
                                  : 'bg-amber-500 hover:bg-amber-400 text-slate-950 cursor-pointer'
                              }`}
                            >
                              {previewIsEquipped
                                ? `Equipped on ${activeWeaponSpec.shortName}`
                                : `Equip on ${activeWeaponSpec.shortName}`}
                            </button>
                            <button
                              onClick={() => onEquipSkinAll(previewSkin.id)}
                              className="py-2.5 px-3 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 border border-white/10 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
                              title={`Apply ${previewSkin.name} to all weapons`}
                            >
                              Equip All
                            </button>
                          </>
                        ) : (
                          <button
                            onClick={() =>
                              onBuySkin(previewSkin.id, activeWeaponId)
                            }
                            disabled={!previewCanAfford}
                            className={`flex items-center justify-center gap-1.5 py-2.5 px-4 rounded-lg text-xs font-bold transition-colors whitespace-nowrap ${
                              previewCanAfford
                                ? 'bg-amber-500 hover:bg-amber-400 text-slate-950 cursor-pointer'
                                : 'bg-slate-800 text-slate-500 border border-white/5 cursor-not-allowed'
                            }`}
                          >
                            <Coins className="w-3.5 h-3.5" />
                            <span>
                              {previewCanAfford
                                ? `Unlock Skin · ${previewPrice} Coins`
                                : `Need ${previewPrice - economy.coins} More Coins`}
                            </span>
                          </button>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Right Column (5 cols): Weapon Selector & Seasonal Pattern Gallery */}
                  <div className="lg:col-span-5 flex flex-col bg-slate-900/65 border border-white/10 rounded-xl p-4">
                    {/* Target Weapon Picker */}
                    <div className="pb-3 border-b border-white/10">
                      <div className="flex items-center justify-between gap-2 mb-2">
                        <span className="text-xs font-semibold text-slate-300">
                          Preview Weapon
                        </span>
                        <select
                          value={activeWeaponId}
                          onChange={(e) =>
                            setTargetWeapon(e.target.value as WeaponId)
                          }
                          aria-label="Select weapon to preview skin on"
                          className="px-2.5 py-1.5 rounded-lg bg-slate-950 border border-white/15 text-xs font-semibold text-white cursor-pointer focus:outline-none focus:border-amber-400"
                        >
                          {unlockedWeapons.map((wId) => {
                            const wSkin = getEquippedSkin(wId, economy);
                            const skinTag =
                              wSkin !== 'default'
                                ? ` (${WEAPON_SKINS[wSkin].name})`
                                : '';
                            return (
                              <option key={wId} value={wId}>
                                {WEAPONS[wId].name}
                                {skinTag}
                              </option>
                            );
                          })}
                        </select>
                      </div>

                      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-2 gap-1.5">
                        {loadoutQuickList.map((slot) => {
                          const isSelected = activeWeaponId === slot.id;
                          const slotSkin =
                            WEAPON_SKINS[getEquippedSkin(slot.id, economy)];
                          return (
                            <button
                              key={slot.label}
                              onClick={() => setTargetWeapon(slot.id)}
                              className={`flex items-center justify-between gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs transition-colors cursor-pointer min-w-0 ${
                                isSelected
                                  ? 'bg-slate-800 border-amber-400/60 text-white font-semibold'
                                  : 'bg-slate-950/60 border-white/10 text-slate-300 hover:border-white/25'
                              }`}
                            >
                              <span className="flex items-center gap-1.5 truncate">
                                <span
                                  className="w-2.5 h-2.5 rounded-sm shrink-0 border border-white/20"
                                  style={{
                                    backgroundColor: slotSkin.swatch[2],
                                  }}
                                />
                                <span className="truncate">
                                  {WEAPONS[slot.id].shortName}
                                </span>
                              </span>
                              <span className="text-[11px] text-slate-400 shrink-0">
                                {slot.label}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Season / Collection Filter Tabs */}
                    <div className="flex flex-wrap items-center gap-1.5 py-3 border-b border-white/10">
                      {galleryFilters.map((f) => {
                        const active = skinFilter === f.id;
                        return (
                          <button
                            key={f.id}
                            onClick={() => setSkinFilter(f.id)}
                            className={`px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                              active
                                ? 'bg-white text-slate-950 font-semibold'
                                : 'bg-slate-950/70 text-slate-300 hover:text-white border border-white/10'
                            }`}
                          >
                            {f.label}
                          </button>
                        );
                      })}
                    </div>

                    {/* Pattern Swatch Grid */}
                    <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-h-[340px] overflow-y-auto pr-1 menu-scroll">
                      {filteredSkinIds.map((skinId) => {
                        const skin = WEAPON_SKINS[skinId];
                        const price = getSkinPrice(skinId);
                        const basePrice = skin.price;
                        const inRotation = isSkinInActiveRotation(skinId);
                        const owned = isSkinUnlocked(skinId, economy);
                        const isEquipped = owned && equippedSkinId === skinId;
                        const isPreviewing = previewSkin.id === skinId;
                        const swatchUrl = patternSwatchUrls[skinId];
                        const sMeta = skin.season
                          ? SEASON_CATALOG[skin.season]
                          : null;

                        return (
                          <button
                            key={skinId}
                            type="button"
                            onClick={() => handleSelectSkinPreview(skinId)}
                            className={`text-left flex flex-col p-2.5 rounded-xl border transition-colors cursor-pointer ${
                              isPreviewing
                                ? 'bg-amber-500/12 border-amber-400/75'
                                : isEquipped
                                ? 'bg-emerald-950/20 border-emerald-500/40'
                                : 'bg-slate-950/70 border-white/10 hover:border-white/25'
                            }`}
                          >
                            {/* Procedural Pattern or 3-Tone Swatch Preview */}
                            <div className="w-full h-14 rounded-lg overflow-hidden border border-white/15 mb-2 shrink-0">
                              {swatchUrl ? (
                                <img
                                  src={swatchUrl}
                                  alt={`${skin.name} pattern preview`}
                                  className="w-full h-full object-cover"
                                  referrerPolicy="no-referrer"
                                />
                              ) : (
                                <div className="w-full h-full flex">
                                  <div
                                    className="flex-[5] h-full"
                                    style={{ backgroundColor: skin.swatch[0] }}
                                  />
                                  <div
                                    className="flex-[3] h-full"
                                    style={{ backgroundColor: skin.swatch[1] }}
                                  />
                                  <div
                                    className="flex-[2] h-full"
                                    style={{ backgroundColor: skin.swatch[2] }}
                                  />
                                </div>
                              )}
                            </div>

                            <div className="flex items-start justify-between gap-2">
                              <div className="min-w-0">
                                <div className="font-display font-bold text-sm text-white truncate">
                                  {skin.name}
                                </div>
                                <div className="text-[11px] text-slate-400 truncate mt-0.5">
                                  {sMeta ? (
                                    <span style={{ color: sMeta.accentHex }}>
                                      {sMeta.shortName}
                                    </span>
                                  ) : (
                                    <span>Core</span>
                                  )}
                                  <span className="mx-1 text-slate-600">·</span>
                                  <span>{skin.finishLabel}</span>
                                </div>
                              </div>
                            </div>

                            <div className="flex items-center justify-between gap-2 mt-2 pt-2 border-t border-white/10 text-[11px]">
                              {isEquipped ? (
                                <span className="inline-flex items-center gap-1 font-semibold text-amber-300">
                                  <Check className="w-3 h-3" />
                                  Equipped
                                </span>
                              ) : owned ? (
                                <span className="inline-flex items-center gap-1 font-semibold text-emerald-300">
                                  <Check className="w-3 h-3" />
                                  Owned
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1 font-mono-num font-semibold text-amber-300">
                                  <Lock className="w-3 h-3" />
                                  <span>{price}</span>
                                  {inRotation && price < basePrice && (
                                    <span className="line-through text-slate-500 font-normal">
                                      {basePrice}
                                    </span>
                                  )}
                                </span>
                              )}

                              <span className="text-slate-400">
                                {isPreviewing
                                  ? 'Viewing'
                                  : inRotation
                                  ? 'In Rotation'
                                  : 'Preview'}
                              </span>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </section>
            )}

            {/* Unlockable Weapons Section */}
            {visibleWeapons.length > 0 && (
              <section aria-label="Unlockable Weapons">
                <div className="flex items-center gap-2 text-xs font-semibold text-slate-400 mb-3">
                  <Swords className="w-3.5 h-3.5 text-amber-400" />
                  <span>Unlockable Weapons ({visibleWeapons.length})</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  {visibleWeapons.map((id) => {
                    const w = WEAPONS[id];
                    const price = getWeaponPrice(id);
                    const owned = isWeaponUnlocked(id, economy);
                    const canAfford = economy.coins >= price;

                    return (
                      <div
                        key={id}
                        className={`flex flex-col justify-between p-4 rounded-xl border transition-colors ${
                          owned
                            ? 'bg-emerald-950/20 border-emerald-500/30'
                            : canAfford
                            ? 'bg-slate-900/90 border-amber-400/35'
                            : 'bg-slate-900/60 border-white/10'
                        }`}
                      >
                        <div>
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <div className="text-xs font-medium capitalize text-slate-400">
                                {w.category}
                              </div>
                              <div
                                className="font-display font-bold text-base mt-0.5"
                                style={{ color: w.accentColor }}
                              >
                                {w.name}
                              </div>
                            </div>
                            {owned ? (
                              <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-300">
                                <Check className="w-3.5 h-3.5" />
                                Owned
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 text-xs font-mono-num font-bold text-amber-300">
                                <Lock className="w-3 h-3" />
                                {price}
                              </span>
                            )}
                          </div>

                          <p className="text-xs text-slate-300 mt-2 leading-relaxed">
                            {w.featureTag}
                          </p>

                          <div className="flex items-center gap-2.5 mt-3 text-xs font-mono-num text-slate-400">
                            <span>DMG {w.damage}</span>
                            <span aria-hidden="true">·</span>
                            <span>
                              {w.magSize > 0 ? `MAG ${w.magSize}` : 'MELEE'}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span>RNG {w.range}m</span>
                          </div>
                        </div>

                        <div className="mt-4 pt-3 border-t border-white/10">
                          {owned ? (
                            <div className="w-full py-2 rounded-lg bg-emerald-500/10 text-emerald-300 text-xs font-semibold text-center">
                              Unlocked in Loadout
                            </div>
                          ) : (
                            <button
                              onClick={() => onBuyWeapon(id)}
                              disabled={!canAfford}
                              className={`w-full flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg text-xs font-bold transition-colors ${
                                canAfford
                                  ? 'bg-amber-500 hover:bg-amber-400 text-slate-950 cursor-pointer'
                                  : 'bg-slate-800 text-slate-500 border border-white/5 cursor-not-allowed'
                              }`}
                            >
                              <Coins className="w-3.5 h-3.5" />
                              <span>
                                {canAfford
                                  ? `Buy for ${price} Coins`
                                  : `Need ${price - economy.coins} More Coins`}
                              </span>
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            )}

            {/* Unlockable Arenas Section */}
            {visibleMaps.length > 0 && (
              <section aria-label="Unlockable Arenas">
                <div className="flex items-center gap-2 text-xs font-semibold text-slate-400 mb-3">
                  <MapIcon className="w-3.5 h-3.5 text-sky-400" />
                  <span>Unlockable Arenas ({visibleMaps.length})</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  {visibleMaps.map((map) => {
                    const price = getMapPrice(map.id);
                    const owned = isMapUnlocked(map.id, economy);
                    const canAfford = economy.coins >= price;

                    return (
                      <div
                        key={map.id}
                        className={`flex flex-col justify-between p-4 rounded-xl border transition-colors ${
                          owned
                            ? 'bg-emerald-950/20 border-emerald-500/30'
                            : canAfford
                            ? 'bg-slate-900/90 border-sky-400/35'
                            : 'bg-slate-900/60 border-white/10'
                        }`}
                      >
                        <div>
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <div className="text-xs font-medium text-sky-400">
                                {map.paletteLabel}
                              </div>
                              <div className="font-display font-bold text-base text-white mt-0.5">
                                {map.name}
                              </div>
                            </div>
                            {owned ? (
                              <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-300">
                                <Check className="w-3.5 h-3.5" />
                                Owned
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 text-xs font-mono-num font-bold text-amber-300">
                                <Lock className="w-3 h-3" />
                                {price}
                              </span>
                            )}
                          </div>

                          <p className="text-xs text-slate-300 mt-2 leading-relaxed">
                            {map.tagline}
                          </p>
                        </div>

                        <div className="mt-4 pt-3 border-t border-white/10">
                          {owned ? (
                            <div className="w-full py-2 rounded-lg bg-emerald-500/10 text-emerald-300 text-xs font-semibold text-center">
                              Unlocked in Arena Select
                            </div>
                          ) : (
                            <button
                              onClick={() => onBuyMap(map.id)}
                              disabled={!canAfford}
                              className={`w-full flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg text-xs font-bold transition-colors ${
                                canAfford
                                  ? 'bg-amber-500 hover:bg-amber-400 text-slate-950 cursor-pointer'
                                  : 'bg-slate-800 text-slate-500 border border-white/5 cursor-not-allowed'
                              }`}
                            >
                              <Coins className="w-3.5 h-3.5" />
                              <span>
                                {canAfford
                                  ? `Unlock for ${price} Coins`
                                  : `Need ${price - economy.coins} More Coins`}
                              </span>
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
