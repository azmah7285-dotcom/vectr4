import React, { useEffect, useState } from 'react';
import {
  Check,
  Cloud,
  Coins,
  Crosshair,
  Flame,
  Footprints,
  Globe,
  Heart,
  Keyboard,
  Lock,
  LogIn,
  LogOut,
  Maximize2,
  Minimize2,
  Play,
  RotateCcw,
  ShoppingBag,
  Shuffle,
  Sliders,
  Swords,
  Target,
  Trophy,
  Vote,
} from 'lucide-react';
import { formatInputCode } from '../data/controls';
import {
  EconomyState,
  getEquippedSkin,
  getLockedMapCount,
  getLockedSkinCount,
  getLockedWeaponCount,
  getMapPrice,
  getWeaponPrice,
  isMapUnlocked,
  isWeaponUnlocked,
} from '../data/economy';
import { GAME_MODES, GAME_MODE_MAP } from '../data/gamemodes';
import {
  DAILY_SWEEP_BONUS,
  getClaimableMissionCount,
  getCompletedMissionCount,
} from '../data/missions';
import { WEAPON_SKINS } from '../data/skins';
import {
  MAP_CATALOG,
  MELEE_WEAPONS,
  PRIMARY_WEAPONS,
  SECONDARY_WEAPONS,
  UTILITY_WEAPONS,
  WEAPONS,
} from '../data/weapons';
import type {
  ConnectionStatus,
  RemoteChatEvent,
} from '../services/multiplayerClient';
import {
  ControlConfig,
  DailyMissionState,
  GameMode,
  HudState,
  LeaderboardEntry,
  LoadoutSelection,
  MapId,
  MapSelection,
  MatchHistoryRecord,
  MultiplayerRoomState,
  MultiplayerRoomSummary,
  PlayerCustomization,
  PlayerSettings,
  WeaponId,
} from '../types/game';
import { CrosshairSettingsPanel } from './CrosshairSettingsPanel';
import { LeaderboardPanel } from './LeaderboardPanel';
import { MultiplayerPanel } from './MultiplayerPanel';
import { PlayerEmblemIcon } from './PlayerEmblemIcon';

interface LobbyOverlayProps {
  hud: HudState;
  economy: EconomyState;
  controls: ControlConfig;
  customization: PlayerCustomization;
  missionsState: DailyMissionState;
  selectedMode: GameMode;
  selectedMap: MapSelection;
  selectedLoadout: LoadoutSelection;
  settings: PlayerSettings;
  isFullscreen: boolean;
  authUser: { uid: string; displayName: string; isAnonymous: boolean } | null;
  authLoading: boolean;
  authError: string | null;
  cloudSyncing: boolean;
  mpStatus: ConnectionStatus;
  mpClientId: string | null;
  mpRooms: MultiplayerRoomSummary[];
  mpCurrentRoom: MultiplayerRoomState | null;
  mpRoomChat: RemoteChatEvent[];
  mpError: string | null;
  leaderboardEntries: LeaderboardEntry[];
  matchHistory: MatchHistoryRecord[];
  leaderboardLoading: boolean;
  onToggleFullscreen: (force?: boolean) => void;
  onChangeMode: (mode: GameMode) => void;
  onChangeMap: (map: MapSelection) => void;
  onToggleRandomMap: (enabled: boolean) => void;
  onChangeLoadout: (next: LoadoutSelection) => void;
  onUpdateSettings: (partial: Partial<PlayerSettings>) => void;
  onUpdateCustomization: (next: PlayerCustomization) => void;
  onStartMatch: () => void;
  onPlayVotedMap: (mapId: MapId) => void;
  onConfirmLoadout: () => void;
  onResume: () => void;
  onReturnToLobby: () => void;
  onOpenShop: () => void;
  onOpenControls: () => void;
  onOpenCustomize: () => void;
  onOpenMissions: () => void;
  onClaimMission: (missionId: string) => void;
  onClaimDailyBonus: () => void;
  onClaimAllMissions: () => void;
  onBuyWeapon: (id: WeaponId) => void;
  onBuyMap: (id: MapId) => void;
  onSignIn: () => void;
  onSignOut: () => void;
  onMpRefreshRooms: () => void;
  onMpQuickMatch: (mode: GameMode, mapId: MapId) => void;
  onMpCreateRoom: (opts: {
    name: string;
    mode: GameMode;
    mapId: MapId;
    maxPlayers: number;
    isPrivate: boolean;
    botBackfill: boolean;
  }) => void;
  onMpJoinRoom: (code: string) => void;
  onMpLeaveRoom: () => void;
  onMpUpdateRoom: (opts: {
    mode?: GameMode;
    mapId?: MapId;
    maxPlayers?: number;
    botBackfill?: boolean;
    isPrivate?: boolean;
  }) => void;
  onMpToggleReady: (ready: boolean) => void;
  onMpStartMatch: () => void;
  onMpSendChat: (text: string) => void;
  onRefreshLeaderboard: () => void;
}

const MODE_FILTERS: Array<{
  id: 'all' | 'solo' | 'squad' | 'objective';
  label: string;
}> = [
  { id: 'all', label: 'All (10)' },
  { id: 'solo', label: 'Solo' },
  { id: 'squad', label: '1v1–4v4' },
  { id: 'objective', label: 'Objectives' },
];

const HEALTH_FACTORS: Array<{ value: 0.5 | 1.0 | 1.5 | 2.0; label: string }> = [
  { value: 0.5, label: '0.5x (50 HP)' },
  { value: 1.0, label: '1.0x (100 HP)' },
  { value: 1.5, label: '1.5x (150 HP)' },
  { value: 2.0, label: '2.0x (200 HP)' },
];

export const LobbyOverlay: React.FC<LobbyOverlayProps> = ({
  hud,
  economy,
  controls,
  customization,
  missionsState,
  selectedMode,
  selectedMap,
  selectedLoadout,
  settings,
  isFullscreen,
  authUser,
  authLoading,
  authError,
  cloudSyncing,
  mpStatus,
  mpClientId,
  mpRooms,
  mpCurrentRoom,
  mpRoomChat,
  mpError,
  leaderboardEntries,
  matchHistory,
  leaderboardLoading,
  onToggleFullscreen,
  onChangeMode,
  onChangeMap,
  onToggleRandomMap,
  onChangeLoadout,
  onUpdateSettings,
  onUpdateCustomization,
  onStartMatch,
  onPlayVotedMap,
  onConfirmLoadout,
  onResume,
  onReturnToLobby,
  onOpenShop,
  onOpenControls,
  onOpenCustomize,
  onOpenMissions,
  onClaimMission,
  onClaimDailyBonus,
  onClaimAllMissions,
  onBuyWeapon,
  onBuyMap,
  onSignIn,
  onSignOut,
  onMpRefreshRooms,
  onMpQuickMatch,
  onMpCreateRoom,
  onMpJoinRoom,
  onMpLeaveRoom,
  onMpUpdateRoom,
  onMpToggleReady,
  onMpStartMatch,
  onMpSendChat,
  onRefreshLeaderboard,
}) => {
  const [tallyProgress, setTallyProgress] = useState(1);
  const [modeFilter, setModeFilter] = useState<
    'all' | 'solo' | 'squad' | 'objective'
  >('all');
  const [lobbyTab, setLobbyTab] = useState<'solo' | 'multiplayer' | 'leaderboard'>('solo');
  const [settingsTab, setSettingsTab] = useState<'general' | 'crosshair'>('general');
  const [pauseSettingsTab, setPauseSettingsTab] = useState<'general' | 'crosshair'>('general');
  const [voteCandidates, setVoteCandidates] = useState<MapId[]>([]);
  const [playerVote, setPlayerVote] = useState<MapId | null>(null);
  const [botVotes, setBotVotes] = useState<Record<string, number>>({});

  useEffect(() => {
    if (mpCurrentRoom && hud.phase === 'lobby') {
      setLobbyTab('multiplayer');
    }
  }, [mpCurrentRoom, hud.phase]);

  useEffect(() => {
    if (hud.phase !== 'gameover') {
      setTallyProgress(0);
      return;
    }
    let rafId = 0;
    const start = performance.now();
    const duration = 950;
    const step = (now: number) => {
      const t = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      setTallyProgress(eased);
      if (t < 1) {
        rafId = requestAnimationFrame(step);
      }
    };
    setTallyProgress(0);
    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  }, [hud.phase, hud.matchCoinsEarned]);

  // Post-Match 3-Map Voting: roll 3 randomized maps & simulate rival bot votes
  useEffect(() => {
    if (hud.phase !== 'gameover') {
      setVoteCandidates([]);
      setPlayerVote(null);
      setBotVotes({});
      return;
    }

    const unlocked = MAP_CATALOG.map((m) => m.id).filter((id) =>
      isMapUnlocked(id, economy)
    );
    const primaryPool =
      unlocked.length >= 3
        ? unlocked.filter((id) => id !== hud.mapId)
        : MAP_CATALOG.map((m) => m.id).filter((id) => id !== hud.mapId);
    const fallbackPool =
      unlocked.length >= 3 ? unlocked : MAP_CATALOG.map((m) => m.id);
    const source = primaryPool.length >= 3 ? [...primaryPool] : [...fallbackPool];

    // Fisher-Yates shuffle to pick 3 distinct randomized maps
    for (let i = source.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [source[i], source[j]] = [source[j], source[i]];
    }
    const picked = source.slice(0, 3);
    setVoteCandidates(picked);
    setPlayerVote(null);
    setBotVotes(Object.fromEntries(picked.map((id) => [id, 0])));

    const botCountToVote = Math.min(6, Math.max(3, hud.scoreboard.length - 1));
    const timers: number[] = [];
    for (let i = 0; i < botCountToVote; i++) {
      const delay = 450 + i * 360 + Math.floor(Math.random() * 240);
      const tid = window.setTimeout(() => {
        const chosen = picked[Math.floor(Math.random() * picked.length)];
        setBotVotes((prev) => ({
          ...prev,
          [chosen]: (prev[chosen] ?? 0) + 1,
        }));
      }, delay);
      timers.push(tid);
    }

    return () => {
      for (const tid of timers) window.clearTimeout(tid);
    };
  }, [hud.phase, hud.mapId]);

  if (hud.phase === 'playing') return null;

  const totalLockedCount =
    getLockedWeaponCount(economy) +
    getLockedMapCount(economy) +
    getLockedSkinCount(economy);
  const unlockedMapCount = MAP_CATALOG.filter((m) =>
    isMapUnlocked(m.id, economy)
  ).length;
  const isRandomMap = selectedMap === 'random';
  const currentMapName =
    MAP_CATALOG.find((m) => m.id === hud.mapId)?.name ?? 'Arena';
  const claimableMissions = getClaimableMissionCount(missionsState);
  const completedMissions = getCompletedMissionCount(missionsState);
  const allMissionsComplete =
    missionsState.missions.length > 0 &&
    completedMissions === missionsState.missions.length;

  // Match-Start Loadout Picker (27 items across 4 categories: Primary, Secondary, Melee, Utility)
  if (hud.phase === 'loadout') {
    const handleWeaponClick = (slot: keyof LoadoutSelection, id: WeaponId) => {
      if (isWeaponUnlocked(id, economy)) {
        onChangeLoadout({ ...selectedLoadout, [slot]: id });
        return;
      }
      const price = getWeaponPrice(id);
      if (economy.coins >= price) {
        onBuyWeapon(id);
      } else {
        onOpenShop();
      }
    };

    const renderWeaponCard = (
      slot: keyof LoadoutSelection,
      id: WeaponId,
      activeBorderClass: string,
      compact = false
    ) => {
      const w = WEAPONS[id];
      const unlocked = isWeaponUnlocked(id, economy);
      const price = getWeaponPrice(id);
      const canAfford = economy.coins >= price;
      const active = unlocked && selectedLoadout[slot] === id;
      const activeSkinId = unlocked ? getEquippedSkin(id, economy) : 'default';
      const activeSkin = activeSkinId !== 'default' ? WEAPON_SKINS[activeSkinId] : null;

      return (
        <button
          key={id}
          onClick={() => handleWeaponClick(slot, id)}
          className={`text-left p-2.5 rounded-lg border transition-colors cursor-pointer ${
            active
              ? `bg-slate-800 ${activeBorderClass} text-white`
              : unlocked
              ? 'bg-slate-900/90 border-white/10 text-slate-300 hover:border-white/25'
              : canAfford
              ? 'bg-slate-900/75 border-amber-400/40 text-slate-300 hover:bg-slate-800/80'
              : 'bg-slate-950/80 border-white/10 text-slate-500 hover:border-white/20'
          }`}
        >
          <div className="flex items-baseline justify-between gap-1">
            <span
              className={`font-display font-bold text-xs flex items-center gap-1 ${
                !unlocked ? 'opacity-80' : ''
              }`}
              style={{ color: unlocked ? w.accentColor : '#94a3b8' }}
            >
              {!unlocked && <Lock className="w-3 h-3 text-amber-400 shrink-0" />}
              <span>{w.name}</span>
            </span>
            {unlocked ? (
              <span className="text-[10px] font-mono-num text-slate-400">
                {compact ? w.damage : `${w.damage} DMG`}
              </span>
            ) : (
              <span
                className={`inline-flex items-center gap-0.5 text-[10px] font-mono-num font-bold px-1.5 py-0.5 rounded ${
                  canAfford
                    ? 'bg-amber-500 text-slate-950'
                    : 'bg-amber-500/15 text-amber-300'
                }`}
              >
                <Coins className="w-2.5 h-2.5" />
                {canAfford ? `Buy ${price}` : price}
              </span>
            )}
          </div>
          <div
            className={`${
              compact ? 'text-[10px]' : 'text-[11px]'
            } text-slate-400 mt-1 leading-snug`}
          >
            {w.featureTag}
            {activeSkin && (
              <span className="text-amber-300/90"> · {activeSkin.name}</span>
            )}
          </div>
        </button>
      );
    };

    return (
      <div
        key="loadout"
        className="fixed inset-0 z-20 bg-slate-950/75 overflow-y-auto overscroll-contain menu-scroll"
      >
        <div className="min-h-full w-full flex items-center justify-center p-3 sm:p-4 md:p-6">
          <div className="w-full max-w-6xl bg-slate-950/95 border border-white/15 rounded-2xl p-5 sm:p-6 shadow-2xl">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-white/10">
            <div>
              <div className="text-xs font-medium text-amber-400">
                {GAME_MODE_MAP[hud.mode].label} · {currentMapName}
                {isRandomMap ? ' (Random)' : ''}
              </div>
              <h2 className="font-display font-extrabold text-2xl md:text-3xl text-white mt-0.5">
                Pick Your 4-Category Loadout
              </h2>
            </div>

            <div className="flex items-center gap-2.5 shrink-0">
              <button
                onClick={onOpenShop}
                className="flex items-center gap-2 px-3.5 py-2.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-amber-400/35 text-xs font-semibold text-amber-300 transition-colors cursor-pointer whitespace-nowrap"
              >
                <Coins className="w-4 h-4 text-amber-400" />
                <span className="font-mono-num font-bold">
                  {economy.coins.toLocaleString()}
                </span>
                <span className="text-slate-500">·</span>
                <span>Shop</span>
              </button>

              <button
                onClick={onConfirmLoadout}
                className="flex items-center justify-center gap-2 px-6 py-3 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-display font-bold text-sm tracking-wide transition-colors cursor-pointer shrink-0 whitespace-nowrap"
              >
                <Check className="w-4 h-4" />
                <span>Lock In & Deploy</span>
              </button>
            </div>
          </div>

          <div className="space-y-4 pt-4">
            {/* Slot 1: Primary (12) */}
            <div>
              <div className="flex items-baseline justify-between mb-2">
                <span className="text-xs font-semibold text-slate-300">
                  1 · Primary Weapon ({PRIMARY_WEAPONS.length})
                </span>
                <span className="text-xs font-mono-num text-amber-400">
                  {WEAPONS[selectedLoadout.primary].name}
                </span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2">
                {PRIMARY_WEAPONS.map((id) =>
                  renderWeaponCard('primary', id, 'border-amber-400', false)
                )}
              </div>
            </div>

            {/* Slot 2: Secondary (5), Slot 3: Melee (5), Slot 4: Utility (5) */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
              <div>
                <div className="flex items-baseline justify-between mb-2">
                  <span className="text-xs font-semibold text-slate-300">
                    2 · Secondary ({SECONDARY_WEAPONS.length})
                  </span>
                  <span className="text-xs font-mono-num text-sky-400">
                    {WEAPONS[selectedLoadout.secondary].name}
                  </span>
                </div>
                <div className="grid grid-cols-2 lg:grid-cols-1 xl:grid-cols-2 gap-2">
                  {SECONDARY_WEAPONS.map((id) =>
                    renderWeaponCard('secondary', id, 'border-sky-400', true)
                  )}
                </div>
              </div>

              <div>
                <div className="flex items-baseline justify-between mb-2">
                  <span className="text-xs font-semibold text-slate-300">
                    3 · Melee ({MELEE_WEAPONS.length})
                  </span>
                  <span className="text-xs font-mono-num text-purple-400">
                    {WEAPONS[selectedLoadout.melee].name}
                  </span>
                </div>
                <div className="grid grid-cols-2 lg:grid-cols-1 xl:grid-cols-2 gap-2">
                  {MELEE_WEAPONS.map((id) =>
                    renderWeaponCard('melee', id, 'border-purple-400', true)
                  )}
                </div>
              </div>

              <div>
                <div className="flex items-baseline justify-between mb-2">
                  <span className="text-xs font-semibold text-slate-300">
                    4 · Utility ({UTILITY_WEAPONS.length})
                  </span>
                  <span className="text-xs font-mono-num text-emerald-400">
                    {WEAPONS[selectedLoadout.utility].name}
                  </span>
                </div>
                <div className="grid grid-cols-2 lg:grid-cols-1 xl:grid-cols-2 gap-2">
                  {UTILITY_WEAPONS.map((id) =>
                    renderWeaponCard('utility', id, 'border-emerald-400', true)
                  )}
                </div>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-4 mt-4 border-t border-white/10 text-xs text-slate-400">
            <span>
              Swap slots anytime with keys{' '}
              {formatInputCode(controls.bindings.slot1)},{' '}
              {formatInputCode(controls.bindings.slot2)},{' '}
              {formatInputCode(controls.bindings.slot3)},{' '}
              {formatInputCode(controls.bindings.slot4)} or wheel · Click locked gear when you have enough coins to unlock
            </span>
            <button
              onClick={onReturnToLobby}
              className="text-slate-300 hover:text-white underline cursor-pointer"
            >
              Back to Lobby
            </button>
          </div>
        </div>
        </div>
      </div>
    );
  }

  if (hud.phase === 'paused') {
    return (
      <div
        key="paused"
        className="fixed inset-0 z-20 bg-slate-950/85 overflow-y-auto overscroll-contain menu-scroll"
      >
        <div className="min-h-full w-full flex items-center justify-center p-4 sm:p-6">
          <div className="w-full max-w-xl bg-slate-900/95 backdrop-blur-md border border-white/12 rounded-2xl p-6 shadow-2xl">
          <div className="flex items-baseline justify-between mb-4">
            <h2 className="font-display font-bold text-2xl text-white">
              Match Paused
            </h2>
            <span className="text-xs text-slate-400">
              {GAME_MODE_MAP[hud.mode].label} ·{' '}
              {MAP_CATALOG.find((m) => m.id === hud.mapId)?.name}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-1 p-1 bg-slate-950 rounded-lg border border-white/10 mb-5">
            <button
              type="button"
              onClick={() => setPauseSettingsTab('general')}
              className={`py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                pauseSettingsTab === 'general'
                  ? 'bg-amber-500 text-slate-950'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              General Settings
            </button>
            <button
              type="button"
              onClick={() => setPauseSettingsTab('crosshair')}
              className={`py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                pauseSettingsTab === 'crosshair'
                  ? 'bg-cyan-500 text-slate-950'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              Crosshair Studio
            </button>
          </div>

          {pauseSettingsTab === 'crosshair' ? (
            <div className="mb-6 bg-slate-950/70 border border-white/10 rounded-xl p-4">
              <CrosshairSettingsPanel
                customization={customization}
                weaponAccentColor={WEAPONS[hud.weaponId]?.accentColor ?? customization.accentColor}
                onChange={onUpdateCustomization}
                compact
              />
            </div>
          ) : (
          <div className="space-y-4 mb-6">
            <div>
              <div className="flex justify-between text-xs text-slate-300 mb-1.5">
                <span>Mouse Sensitivity</span>
                <span className="font-mono-num text-amber-400">
                  {settings.sensitivity.toFixed(2)}x
                </span>
              </div>
              <input
                type="range"
                min={0.3}
                max={2.4}
                step={0.05}
                value={settings.sensitivity}
                onChange={(e) =>
                  onUpdateSettings({ sensitivity: parseFloat(e.target.value) })
                }
                className="w-full accent-amber-500 cursor-pointer"
              />
            </div>

            <div>
              <div className="flex justify-between text-xs text-slate-300 mb-1.5">
                <span>Field of View (FOV)</span>
                <span className="font-mono-num text-amber-400">{settings.fov}°</span>
              </div>
              <input
                type="range"
                min={75}
                max={110}
                step={1}
                value={settings.fov}
                onChange={(e) =>
                  onUpdateSettings({ fov: parseInt(e.target.value, 10) })
                }
                className="w-full accent-amber-500 cursor-pointer"
              />
            </div>

            <div>
              <div className="flex justify-between text-xs text-slate-300 mb-1.5">
                <span>Audio Volume</span>
                <span className="font-mono-num text-amber-400">
                  {Math.round(settings.volume * 100)}%
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={settings.volume}
                onChange={(e) =>
                  onUpdateSettings({ volume: parseFloat(e.target.value) })
                }
                className="w-full accent-amber-500 cursor-pointer"
              />
            </div>

            <div className="pt-2 border-t border-white/10 space-y-3">
              <div>
                <div className="flex justify-between text-xs text-slate-300 mb-1.5">
                  <span>Display Mode</span>
                  <span className="font-mono-num text-amber-400">
                    {isFullscreen ? 'Fullscreen' : 'Windowed'}
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-1 p-1 bg-slate-950 rounded-md border border-white/10">
                  <button
                    onClick={() => onToggleFullscreen(false)}
                    className={`flex items-center justify-center gap-1.5 py-1.5 text-xs font-medium rounded transition-colors cursor-pointer ${
                      !isFullscreen
                        ? 'bg-amber-500 text-slate-950 font-semibold'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    <Minimize2 className="w-3.5 h-3.5" />
                    <span>Windowed</span>
                  </button>
                  <button
                    onClick={() => onToggleFullscreen(true)}
                    className={`flex items-center justify-center gap-1.5 py-1.5 text-xs font-medium rounded transition-colors cursor-pointer ${
                      isFullscreen
                        ? 'bg-amber-500 text-slate-950 font-semibold'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    <Maximize2 className="w-3.5 h-3.5" />
                    <span>Fullscreen</span>
                  </button>
                </div>
              </div>

              <div className="flex items-center justify-between text-xs text-slate-300">
                <span>Auto Fullscreen in Match</span>
                <button
                  onClick={() =>
                    onUpdateSettings({ autoFullscreen: !settings.autoFullscreen })
                  }
                  className={`px-3 py-1 rounded text-xs font-semibold transition-colors cursor-pointer ${
                    settings.autoFullscreen
                      ? 'bg-amber-500 text-slate-950'
                      : 'bg-slate-800 text-slate-300 hover:text-white border border-white/10'
                  }`}
                >
                  {settings.autoFullscreen ? 'On' : 'Off'}
                </button>
              </div>
            </div>
          </div>
          )}

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              onClick={onResume}
              className="flex-1 py-2.5 px-4 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold text-sm transition-colors cursor-pointer whitespace-nowrap"
            >
              Resume Match
            </button>
            <button
              onClick={onOpenMissions}
              className={`flex items-center gap-1.5 py-2.5 px-4 rounded-lg font-medium text-sm border transition-colors cursor-pointer whitespace-nowrap ${
                claimableMissions > 0
                  ? 'bg-amber-500/15 hover:bg-amber-500/25 text-amber-300 border-amber-400/45'
                  : 'bg-slate-800 hover:bg-slate-700 text-slate-200 border-white/10'
              }`}
            >
              <Target className="w-4 h-4 text-amber-400" />
              <span>
                Missions{claimableMissions > 0 ? ` (${claimableMissions})` : ''}
              </span>
            </button>
            <button
              onClick={onOpenCustomize}
              className="flex items-center gap-1.5 py-2.5 px-4 rounded-lg bg-slate-800 hover:bg-slate-700 text-white font-medium text-sm border border-white/15 transition-colors cursor-pointer whitespace-nowrap"
            >
              <PlayerEmblemIcon
                emblemId={customization.emblemId}
                className="w-4 h-4"
                style={{ color: customization.accentColor }}
              />
              <span>Customize</span>
            </button>
            <button
              onClick={onOpenControls}
              className="flex items-center gap-1.5 py-2.5 px-4 rounded-lg bg-slate-800 hover:bg-slate-700 text-sky-300 font-medium text-sm border border-sky-400/25 transition-colors cursor-pointer whitespace-nowrap"
            >
              <Keyboard className="w-4 h-4" />
              <span>Controls</span>
            </button>
            <button
              onClick={onOpenShop}
              className="flex items-center gap-1.5 py-2.5 px-4 rounded-lg bg-slate-800 hover:bg-slate-700 text-amber-300 font-medium text-sm border border-amber-400/25 transition-colors cursor-pointer whitespace-nowrap"
            >
              <ShoppingBag className="w-4 h-4" />
              <span>Shop ({economy.coins})</span>
            </button>
            <button
              onClick={onReturnToLobby}
              className="py-2.5 px-4 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 font-medium text-sm border border-white/10 transition-colors cursor-pointer whitespace-nowrap"
            >
              Exit to Lobby
            </button>
          </div>
        </div>
        </div>
      </div>
    );
  }

  if (hud.phase === 'gameover') {
    const isVictory =
      hud.winnerName === 'You' ||
      hud.winnerName === customization.callsign ||
      hud.winnerName === 'Blue Team';
    const kdRatio =
      hud.deaths === 0
        ? hud.kills.toFixed(2)
        : (hud.kills / hud.deaths).toFixed(2);
    const formattedDistance =
      hud.distanceTraveled >= 1000
        ? `${(hud.distanceTraveled / 1000).toFixed(2)} km`
        : `${Math.round(hud.distanceTraveled)} m`;

    return (
      <div
        key="gameover"
        className="fixed inset-0 z-20 bg-slate-950/90 overflow-y-auto overscroll-contain menu-scroll"
      >
        <div className="min-h-full w-full flex items-center justify-center p-3 sm:p-5 md:p-6">
          <div className="w-full max-w-2xl bg-slate-900 border border-white/10 rounded-xl p-5 sm:p-6 shadow-2xl">
          <div className="flex items-center justify-between mb-5">
            <div className="flex items-center gap-3">
              <Trophy
                className={`w-8 h-8 ${
                  isVictory ? 'text-amber-400' : 'text-slate-400'
                }`}
              />
              <div>
                <div className="text-xs text-slate-400">
                  Match Complete · {GAME_MODE_MAP[hud.mode].label} ·{' '}
                  {MAP_CATALOG.find((m) => m.id === hud.mapId)?.name}
                </div>
                <h2 className="font-display font-extrabold text-3xl text-white">
                  {hud.winnerName === 'Draw'
                    ? 'Match Draw'
                    : `${hud.winnerName} Wins`}
                </h2>
              </div>
            </div>
            <div className="text-right text-xs text-slate-400 font-mono-num">
              {hud.kills} K · {hud.deaths} D
            </div>
          </div>

          {/* Animated End-of-Match Coin Payout & Itemized Breakdown */}
          {(() => {
            const totalEarned = hud.matchCoinsEarned;
            const animatedEarned = Math.round(totalEarned * tallyProgress);
            const startingWallet = Math.max(0, economy.coins - totalEarned);
            const animatedWallet = startingWallet + animatedEarned;
            const bd = hud.coinBreakdown;
            const breakdownItems = [
              { label: 'Eliminations', value: bd.kills, color: 'text-amber-300' },
              { label: 'Headshots', value: bd.headshots, color: 'text-rose-300' },
              { label: '3+ Streaks', value: bd.streaks, color: 'text-orange-300' },
              { label: 'Coin Drops', value: bd.pickups, color: 'text-yellow-300' },
              {
                label: isVictory ? 'Victory Bonus' : 'Match Bonus',
                value: bd.matchBonus,
                color: 'text-emerald-300',
              },
            ];

            return (
              <div className="px-4 py-3.5 rounded-xl bg-amber-500/12 border border-amber-400/35 mb-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <Coins className="w-5 h-5 text-amber-400 shrink-0" />
                    <div>
                      <div className="text-xs font-semibold text-amber-200">
                        Match Payout Banked
                      </div>
                      <div className="text-[11px] text-amber-300/80">
                        All coins earned this match have been added to your Armory wallet
                      </div>
                    </div>
                  </div>
                  <div className="flex items-baseline gap-3">
                    <span className="font-display font-extrabold text-2xl font-mono-num text-amber-300">
                      +{animatedEarned.toLocaleString()}
                    </span>
                    <span className="text-xs font-mono-num text-slate-200">
                      Wallet: {animatedWallet.toLocaleString()}
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-5 gap-1.5 pt-2 border-t border-amber-400/20">
                  {breakdownItems.map((item) => (
                    <div
                      key={item.label}
                      className="bg-slate-950/70 border border-white/10 rounded-md px-2.5 py-1.5 flex flex-col"
                    >
                      <span className="text-[10px] text-slate-400 truncate">
                        {item.label}
                      </span>
                      <span
                        className={`font-mono-num font-bold text-xs mt-0.5 ${
                          item.value > 0 ? item.color : 'text-slate-600'
                        }`}
                      >
                        +{Math.round(item.value * tallyProgress)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            );
          })()}

          {/* Post-Match Daily Missions Progress & Instant Claim */}
          <div className="px-4 py-3 rounded-xl bg-slate-950/75 border border-white/10 mb-4">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
              <div className="flex items-center gap-2 text-xs font-semibold text-white">
                <Target className="w-3.5 h-3.5 text-amber-400" />
                <span>
                  Daily Missions ({completedMissions}/
                  {missionsState.missions.length})
                </span>
              </div>
              <div className="flex items-center gap-2">
                {claimableMissions > 0 && (
                  <button
                    onClick={onClaimAllMissions}
                    className="px-2.5 py-1 rounded bg-amber-500 hover:bg-amber-400 text-slate-950 text-[11px] font-bold transition-colors cursor-pointer whitespace-nowrap"
                  >
                    Claim Ready ({claimableMissions})
                  </button>
                )}
                <button
                  onClick={onOpenMissions}
                  className="text-[11px] text-slate-300 hover:text-white underline cursor-pointer whitespace-nowrap"
                >
                  Open All
                </button>
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {missionsState.missions.map((m) => {
                const pct = Math.min(
                  100,
                  Math.round((m.progress / m.target) * 100)
                );
                const done = m.progress >= m.target;
                const canClaim = done && !m.claimed;
                return (
                  <div
                    key={m.id}
                    className={`px-3 py-2 rounded-lg border text-xs ${
                      canClaim
                        ? 'bg-amber-500/12 border-amber-400/45'
                        : 'bg-slate-900/80 border-white/10'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <span className="font-semibold text-slate-100 truncate">
                        {m.title}
                      </span>
                      {canClaim ? (
                        <button
                          onClick={() => onClaimMission(m.id)}
                          className="px-2 py-0.5 rounded bg-amber-500 hover:bg-amber-400 text-slate-950 font-mono-num font-bold text-[10px] cursor-pointer shrink-0 whitespace-nowrap"
                        >
                          Claim +{m.reward}
                        </button>
                      ) : m.claimed ? (
                        <span className="text-[10px] font-semibold text-emerald-300 shrink-0">
                          Claimed
                        </span>
                      ) : (
                        <span className="text-[10px] font-mono-num text-amber-300 shrink-0">
                          +{m.reward}
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-2">
                      <div className="flex-1 h-1.5 bg-slate-950 rounded-sm overflow-hidden">
                        <div
                          className={`h-full ${
                            m.claimed
                              ? 'bg-emerald-400'
                              : done
                              ? 'bg-amber-400'
                              : 'bg-sky-400'
                          }`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                      <span className="text-[10px] font-mono-num text-slate-400 shrink-0">
                        {m.progress}/{m.target}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Detailed Player Match Statistics */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 mb-5">
            <div className="bg-slate-950/85 border border-white/10 rounded-lg p-3">
              <div className="flex items-center gap-1.5 text-[11px] text-slate-400 mb-1">
                <Swords className="w-3.5 h-3.5 text-amber-400" />
                <span>K/D Ratio</span>
              </div>
              <div className="font-display font-extrabold text-xl font-mono-num text-white">
                {kdRatio}
              </div>
              <div className="text-[11px] text-slate-500 font-mono-num mt-0.5">
                {hud.kills} K / {hud.deaths} D
              </div>
            </div>

            <div className="bg-slate-950/85 border border-white/10 rounded-lg p-3">
              <div className="flex items-center gap-1.5 text-[11px] text-slate-400 mb-1">
                <Crosshair className="w-3.5 h-3.5 text-rose-400" />
                <span>Total Headshots</span>
              </div>
              <div className="font-display font-extrabold text-xl font-mono-num text-white">
                {hud.headshots}
              </div>
              <div className="text-[11px] text-slate-500 font-mono-num mt-0.5">
                Precision hits
              </div>
            </div>

            <div className="bg-slate-950/85 border border-white/10 rounded-lg p-3">
              <div className="flex items-center gap-1.5 text-[11px] text-slate-400 mb-1">
                <Footprints className="w-3.5 h-3.5 text-sky-400" />
                <span>Distance Traveled</span>
              </div>
              <div className="font-display font-extrabold text-xl font-mono-num text-white">
                {formattedDistance}
              </div>
              <div className="text-[11px] text-slate-500 font-mono-num mt-0.5">
                {Math.round(hud.distanceTraveled).toLocaleString()} meters
              </div>
            </div>

            <div className="bg-slate-950/85 border border-white/10 rounded-lg p-3">
              <div className="flex items-center gap-1.5 text-[11px] text-slate-400 mb-1">
                <Flame className="w-3.5 h-3.5 text-emerald-400" />
                <span>Damage / Streak</span>
              </div>
              <div className="font-display font-extrabold text-xl font-mono-num text-white">
                {hud.damageDealt.toLocaleString()}
              </div>
              <div className="text-[11px] text-slate-500 font-mono-num mt-0.5">
                Best streak: {hud.bestStreak}
              </div>
            </div>
          </div>

          <div className="border border-white/10 rounded-lg overflow-hidden mb-6">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-950 text-slate-400 border-b border-white/10">
                <tr>
                  <th className="py-2.5 px-4 font-medium">Player</th>
                  <th className="py-2.5 px-4 font-medium text-right">Kills</th>
                  <th className="py-2.5 px-4 font-medium text-right">Deaths</th>
                  <th className="py-2.5 px-4 font-medium text-right">K/D</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {hud.scoreboard.slice(0, 8).map((row) => {
                  const kd =
                    row.deaths === 0
                      ? row.kills.toFixed(1)
                      : (row.kills / row.deaths).toFixed(2);
                  return (
                    <tr
                      key={row.id}
                      className={
                        row.isPlayer ? 'bg-amber-500/10 text-amber-300' : 'text-slate-200'
                      }
                    >
                      <td className="py-2 px-4 font-semibold">
                        <span className="inline-flex items-center gap-1.5">
                          {row.isPlayer && (
                            <PlayerEmblemIcon
                              emblemId={customization.emblemId}
                              className="w-3.5 h-3.5 shrink-0"
                              style={{ color: customization.accentColor }}
                            />
                          )}
                          <span>{row.name}</span>
                        </span>
                        {row.team !== 'none' && (
                          <span
                            className={`ml-2 text-[11px] font-normal ${
                              row.team === 'blue' ? 'text-sky-400' : 'text-rose-400'
                            }`}
                          >
                            {row.team === 'blue' ? 'Blue' : 'Crimson'}
                          </span>
                        )}
                      </td>
                      <td className="py-2 px-4 text-right font-mono-num">
                        {row.kills}
                      </td>
                      <td className="py-2 px-4 text-right font-mono-num text-slate-400">
                        {row.deaths}
                      </td>
                      <td className="py-2 px-4 text-right font-mono-num">{kd}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Post-Match Next Map Voting (3 Randomized Maps) */}
          {(() => {
            const getTotalVotes = (id: MapId) =>
              (botVotes[id] ?? 0) + (playerVote === id ? 1 : 0);
            const totalCast = voteCandidates.reduce(
              (acc, id) => acc + getTotalVotes(id),
              0
            );
            let winningMapId: MapId = voteCandidates[0] ?? hud.mapId;
            let bestCount = -1;
            for (const id of voteCandidates) {
              const v = getTotalVotes(id);
              if (
                v > bestCount ||
                (v === bestCount && playerVote === id)
              ) {
                bestCount = v;
                winningMapId = id;
              }
            }
            const winningMapMeta = MAP_CATALOG.find((m) => m.id === winningMapId);

            return (
              <>
                {voteCandidates.length > 0 && (
                  <div className="px-4 py-3.5 rounded-xl bg-slate-950/80 border border-white/10 mb-5">
                    <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
                      <div className="flex items-center gap-2 text-xs font-semibold text-white">
                        <Vote className="w-4 h-4 text-sky-400" />
                        <span>Vote Next Arena</span>
                      </div>
                      <span className="text-[11px] font-mono-num text-slate-400">
                        {totalCast} {totalCast === 1 ? 'vote' : 'votes'} cast · Leading:{' '}
                        <span className="text-amber-300 font-semibold">
                          {winningMapMeta?.name ?? 'Arena'}
                        </span>
                      </span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      {voteCandidates.map((id) => {
                        const meta = MAP_CATALOG.find((m) => m.id === id);
                        if (!meta) return null;
                        const votes = getTotalVotes(id);
                        const pct =
                          totalCast > 0 ? Math.round((votes / totalCast) * 100) : 0;
                        const isMine = playerVote === id;
                        const isLeading = winningMapId === id && votes > 0;
                        return (
                          <button
                            key={id}
                            onClick={() => setPlayerVote(id)}
                            className={`text-left p-2.5 rounded-lg border transition-colors cursor-pointer ${
                              isMine
                                ? 'bg-amber-500/15 border-amber-400 text-white'
                                : isLeading
                                ? 'bg-sky-500/10 border-sky-400/50 text-slate-100 hover:border-sky-400'
                                : 'bg-slate-900/90 border-white/10 text-slate-300 hover:border-white/25'
                            }`}
                          >
                            <div className="flex items-baseline justify-between gap-1.5">
                              <span className="font-display font-bold text-xs truncate">
                                {meta.name}
                              </span>
                              <span className="font-mono-num font-bold text-xs text-amber-300 shrink-0">
                                {votes}
                              </span>
                            </div>
                            <div className="text-[10px] text-slate-400 truncate mt-0.5">
                              {meta.paletteLabel}
                              {isMine ? ' · Your Vote' : isLeading ? ' · Leading' : ''}
                            </div>
                            <div className="w-full h-1.5 bg-slate-950 rounded-sm overflow-hidden mt-2">
                              <div
                                className={`h-full transition-all duration-300 ${
                                  isMine
                                    ? 'bg-amber-400'
                                    : isLeading
                                    ? 'bg-sky-400'
                                    : 'bg-slate-600'
                                }`}
                                style={{ width: `${pct}%` }}
                              />
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    onClick={() =>
                      voteCandidates.length > 0
                        ? onPlayVotedMap(winningMapId)
                        : onStartMatch()
                    }
                    className="flex-1 flex items-center justify-center gap-2 py-3 px-5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-sm transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <Play className="w-4 h-4 fill-current" />
                    <span>
                      {voteCandidates.length > 0
                        ? `Play Next: ${winningMapMeta?.name ?? 'Arena'}`
                        : isRandomMap
                        ? 'Play Again (Random Map)'
                        : 'Play Again'}
                    </span>
                  </button>
                  <button
                    onClick={onStartMatch}
                    className="flex items-center justify-center gap-1.5 py-3 px-4 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 font-semibold text-sm border border-white/10 transition-colors cursor-pointer whitespace-nowrap"
                    title="Rematch on current selection"
                  >
                    {isRandomMap ? (
                      <Shuffle className="w-4 h-4" />
                    ) : (
                      <RotateCcw className="w-4 h-4" />
                    )}
                    <span>Rematch</span>
                  </button>
                  <button
                    onClick={onOpenShop}
                    className="flex items-center justify-center gap-2 py-3 px-4 rounded-lg bg-slate-800 hover:bg-slate-700 text-amber-300 font-semibold text-sm border border-amber-400/30 transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <ShoppingBag className="w-4 h-4" />
                    <span>Shop</span>
                  </button>
                  <button
                    onClick={onReturnToLobby}
                    className="py-3 px-4 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 font-medium text-sm border border-white/10 transition-colors cursor-pointer whitespace-nowrap"
                  >
                    Lobby
                  </button>
                </div>
              </>
            );
          })()}
        </div>
        </div>
      </div>
    );
  }

  // Main Lobby Overlay
  return (
    <div
      key="lobby"
      className="fixed inset-0 z-20 bg-slate-950/60 overflow-y-auto overscroll-contain menu-scroll"
    >
      <div className="min-h-full w-full flex items-center justify-center p-3 sm:p-4 md:p-6">
        <div className="w-full max-w-6xl bg-slate-950/90 backdrop-blur-md border border-white/12 rounded-2xl p-5 sm:p-6 shadow-2xl">
        {/* Top Row: Brand, Firebase Account & Start Match CTA */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-white/10">
          <div>
            <div className="flex items-center gap-2.5">
              <Crosshair className="w-6 h-6 text-amber-400" />
              <h1 className="font-display font-extrabold text-3xl tracking-tight text-white">
                VECTR
              </h1>
              {authUser ? (
                <div className="ml-2 flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-500/10 border border-emerald-400/30 text-[11px] font-semibold text-emerald-300">
                  <Cloud className="w-3.5 h-3.5" />
                  <span className="max-w-[130px] truncate">
                    {customization.callsign && customization.callsign !== 'You'
                      ? customization.callsign
                      : authUser.displayName}
                  </span>
                  <span className="text-slate-400 font-normal">· Guest</span>
                  {cloudSyncing && <span className="text-slate-400">· Saving</span>}
                  <button
                    type="button"
                    onClick={onSignOut}
                    className="ml-1 text-slate-400 hover:text-rose-300 transition-colors cursor-pointer"
                    title="Sign Out"
                  >
                    <LogOut className="w-3 h-3" />
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  disabled={authLoading}
                  onClick={onSignIn}
                  className="ml-2 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white/5 hover:bg-white/10 border border-white/15 text-[11px] font-semibold text-slate-200 transition-colors cursor-pointer whitespace-nowrap"
                >
                  <LogIn className="w-3.5 h-3.5 text-cyan-400" />
                  <span>{authLoading ? 'Connecting...' : 'Anonymous Login'}</span>
                </button>
              )}
            </div>
            {authError && !authUser && (
              <p className="text-[11px] text-amber-300 mt-1.5 max-w-xl leading-snug">
                {authError}
              </p>
            )}
            <p className="text-sm text-slate-400 mt-1">
              Online 3D arena FPS · {GAME_MODES.length} modes · 27 weapons · {MAP_CATALOG.length} arenas
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <div className="flex items-center gap-2 px-3 py-2.5 rounded-lg bg-slate-900 border border-amber-400/30">
              <Coins className="w-4 h-4 text-amber-400" />
              <span className="font-display font-extrabold text-base font-mono-num text-amber-300">
                {economy.coins.toLocaleString()}
              </span>
              <span className="text-[11px] font-medium text-slate-400">COINS</span>
            </div>
            <button
              onClick={onOpenCustomize}
              className="flex items-center justify-center gap-2 px-3 py-2.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white border border-white/15 font-display font-bold text-xs tracking-wide transition-colors cursor-pointer whitespace-nowrap"
              title="Customize Callsign, Emblem, Crosshair & Tracers"
            >
              <PlayerEmblemIcon
                emblemId={customization.emblemId}
                className="w-4 h-4 shrink-0"
                style={{ color: customization.accentColor }}
              />
              <span>{customization.callsign}</span>
            </button>
            <button
              onClick={onOpenMissions}
              className={`flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-lg border font-display font-bold text-xs tracking-wide transition-colors cursor-pointer whitespace-nowrap ${
                claimableMissions > 0
                  ? 'bg-amber-500/15 hover:bg-amber-500/25 text-amber-300 border-amber-400/55'
                  : 'bg-slate-900 hover:bg-slate-800 text-slate-200 border-white/15'
              }`}
            >
              <Target className="w-4 h-4 text-amber-400" />
              <span>
                Missions
                {claimableMissions > 0 ? ` (${claimableMissions})` : ''}
              </span>
            </button>
            <button
              onClick={onOpenControls}
              className="flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-sky-300 border border-sky-400/35 font-display font-bold text-xs tracking-wide transition-colors cursor-pointer whitespace-nowrap"
            >
              <Keyboard className="w-4 h-4 text-sky-400" />
              <span>Controls</span>
            </button>
            <button
              onClick={onOpenShop}
              className="flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-amber-300 border border-amber-400/35 font-display font-bold text-xs tracking-wide transition-colors cursor-pointer whitespace-nowrap"
            >
              <ShoppingBag className="w-4 h-4 text-amber-400" />
              <span>
                Shop{totalLockedCount > 0 ? ` (${totalLockedCount})` : ''}
              </span>
            </button>
            <button
              onClick={onStartMatch}
              className="flex items-center justify-center gap-2 px-6 py-2.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-display font-extrabold text-sm tracking-wide transition-colors cursor-pointer whitespace-nowrap shadow-lg"
            >
              <Play className="w-4 h-4 fill-current" />
              <span>Play Solo</span>
            </button>
          </div>
        </div>

        {/* Primary Navigation Switcher: Solo | Online Multiplayer | Global Leaderboard */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-4">
          <div className="inline-flex items-center gap-1 p-1 bg-slate-900/90 border border-white/10 rounded-xl">
            <button
              type="button"
              onClick={() => setLobbyTab('solo')}
              className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-display font-bold transition-colors cursor-pointer whitespace-nowrap ${
                lobbyTab === 'solo'
                  ? 'bg-amber-500 text-slate-950'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              <Swords className="w-3.5 h-3.5" />
              <span>Solo / Bots</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setLobbyTab('multiplayer');
                onMpRefreshRooms();
              }}
              className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-display font-bold transition-colors cursor-pointer whitespace-nowrap ${
                lobbyTab === 'multiplayer'
                  ? 'bg-cyan-400 text-slate-950'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              <Globe className="w-3.5 h-3.5" />
              <span>
                Online Multiplayer
                {mpCurrentRoom
                  ? ` (#${mpCurrentRoom.code})`
                  : mpRooms.length > 0
                    ? ` (${mpRooms.length})`
                    : ''}
              </span>
            </button>
            <button
              type="button"
              onClick={() => {
                setLobbyTab('leaderboard');
                onRefreshLeaderboard();
              }}
              className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-display font-bold transition-colors cursor-pointer whitespace-nowrap ${
                lobbyTab === 'leaderboard'
                  ? 'bg-amber-500 text-slate-950'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              <Trophy className="w-3.5 h-3.5" />
              <span>Leaderboard</span>
            </button>
          </div>
        </div>

        {/* Main 2-Column Configuration Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 pt-4">
          {/* Left Column: Solo Mode/Maps OR Online Multiplayer OR Global Leaderboard */}
          <div className="lg:col-span-8 space-y-5">
            {lobbyTab === 'multiplayer' ? (
              <MultiplayerPanel
                status={mpStatus}
                clientId={mpClientId}
                rooms={mpRooms}
                currentRoom={mpCurrentRoom}
                roomChat={mpRoomChat}
                errorMessage={mpError}
                defaultMode={selectedMode}
                defaultMapId={selectedMap === 'random' ? 'circle' : selectedMap}
                onRefreshRooms={onMpRefreshRooms}
                onQuickMatch={onMpQuickMatch}
                onCreateRoom={onMpCreateRoom}
                onJoinRoom={onMpJoinRoom}
                onLeaveRoom={onMpLeaveRoom}
                onUpdateRoom={onMpUpdateRoom}
                onToggleReady={onMpToggleReady}
                onStartMatch={onMpStartMatch}
                onSendChat={onMpSendChat}
              />
            ) : lobbyTab === 'leaderboard' ? (
              <LeaderboardPanel
                signedInUid={authUser?.uid ?? null}
                authLoading={authLoading}
                authError={authError}
                entries={leaderboardEntries}
                history={matchHistory}
                loading={leaderboardLoading}
                onSignIn={onSignIn}
                onRefresh={onRefreshLeaderboard}
              />
            ) : (
            <>
            {/* Game Mode Selector (All 10 Modes) */}
            <div>
              <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                <h2 className="text-xs font-semibold text-slate-400">
                  Game Mode ({GAME_MODES.length})
                </h2>
                <div className="flex items-center gap-1 p-0.5 bg-slate-900 rounded-md border border-white/10">
                  {MODE_FILTERS.map((f) => (
                    <button
                      key={f.id}
                      onClick={() => setModeFilter(f.id)}
                      className={`px-2 py-0.5 text-[11px] font-medium rounded transition-colors cursor-pointer whitespace-nowrap ${
                        modeFilter === f.id
                          ? 'bg-amber-500 text-slate-950 font-semibold'
                          : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2">
                {GAME_MODES.filter(
                  (m) => modeFilter === 'all' || m.category === modeFilter
                ).map((m) => {
                  const active = selectedMode === m.id;
                  const meta =
                    m.id === 'gungame'
                      ? `${m.targetScore} Tiers`
                      : m.id === 'koth'
                      ? `${m.targetScore} Pts`
                      : m.id === 'killconfirmed'
                      ? `${m.targetScore} Tags`
                      : m.id === 'ctf'
                      ? `${m.targetScore} Flags`
                      : `First to ${m.targetScore}`;
                  return (
                    <button
                      key={m.id}
                      onClick={() => onChangeMode(m.id)}
                      className={`text-left p-2.5 rounded-lg border transition-colors cursor-pointer ${
                        active
                          ? 'bg-amber-500/15 border-amber-500 text-white'
                          : 'bg-slate-900/90 border-white/10 text-slate-300 hover:border-white/25'
                      }`}
                    >
                      <div className="font-display font-bold text-xs leading-tight">
                        {m.label}
                      </div>
                      <div className="text-[10px] font-mono-num text-slate-400 mt-1">
                        {meta} · {Math.floor(m.durationSec / 60)}:
                        {(m.durationSec % 60).toString().padStart(2, '0')}
                      </div>
                    </button>
                  );
                })}
              </div>

              <div className="mt-2 px-3 py-2 rounded-lg bg-slate-900/75 border border-white/10 text-xs text-slate-300 flex items-center justify-between gap-3">
                <span>
                  <span className="font-semibold text-amber-300">
                    {GAME_MODE_MAP[selectedMode].label}:
                  </span>{' '}
                  {GAME_MODE_MAP[selectedMode].desc}
                </span>
                <span className="text-[11px] font-mono-num text-slate-400 shrink-0 whitespace-nowrap">
                  {GAME_MODE_MAP[selectedMode].isTeam ? 'Team' : 'Solo'}
                </span>
              </div>
            </div>

            {/* Map Selector (Random + All Arenas) */}
            <div>
              <div className="flex items-baseline justify-between gap-2 mb-2">
                <h2 className="text-xs font-semibold text-slate-400">
                  Arena Map ({MAP_CATALOG.length})
                </h2>
                {isRandomMap && (
                  <span className="text-[11px] font-mono-num text-amber-300">
                    Random rotation · Previewing {currentMapName}
                  </span>
                )}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                {/* Random Arena Option */}
                <button
                  onClick={() => onChangeMap('random')}
                  className={`text-left p-2.5 rounded-lg border transition-colors cursor-pointer ${
                    isRandomMap
                      ? 'bg-amber-500/15 border-amber-400 text-white'
                      : 'bg-slate-900/90 border-white/10 text-slate-300 hover:border-amber-400/40'
                  }`}
                >
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="font-display font-bold text-sm flex items-center gap-1.5 text-amber-300">
                      <Shuffle className="w-3.5 h-3.5 shrink-0" />
                      <span>Random Arena</span>
                    </span>
                    <span className="text-[10px] font-mono-num text-amber-200/80">
                      {unlockedMapCount} maps
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-400 mt-1 leading-snug">
                    Rolls a fresh unlocked arena every match without repeats
                  </div>
                </button>

                {MAP_CATALOG.map((map) => {
                  const unlocked = isMapUnlocked(map.id, economy);
                  const price = getMapPrice(map.id);
                  const canAfford = economy.coins >= price;
                  const active = !isRandomMap && unlocked && selectedMap === map.id;
                  return (
                    <button
                      key={map.id}
                      onClick={() => {
                        if (unlocked) {
                          onChangeMap(map.id);
                        } else if (canAfford) {
                          onBuyMap(map.id);
                        } else {
                          onOpenShop();
                        }
                      }}
                      className={`text-left p-2.5 rounded-lg border transition-colors cursor-pointer ${
                        active
                          ? 'bg-sky-500/15 border-sky-400 text-white'
                          : unlocked
                          ? 'bg-slate-900/90 border-white/10 text-slate-300 hover:border-white/25'
                          : canAfford
                          ? 'bg-slate-900/80 border-amber-400/40 text-slate-300 hover:bg-slate-800/80'
                          : 'bg-slate-950/75 border-white/10 text-slate-500 hover:border-white/20'
                      }`}
                    >
                      <div className="flex items-baseline justify-between gap-2">
                        <span className="font-display font-bold text-sm flex items-center gap-1.5">
                          {!unlocked && (
                            <Lock className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                          )}
                          <span>{map.name}</span>
                        </span>
                        {unlocked ? (
                          <span className="text-[10px] text-slate-400">
                            {map.paletteLabel}
                          </span>
                        ) : (
                          <span
                            className={`inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded text-[10px] font-mono-num font-bold ${
                              canAfford
                                ? 'bg-amber-500 text-slate-950'
                                : 'bg-amber-500/15 text-amber-300'
                            }`}
                          >
                            <Coins className="w-2.5 h-2.5" />
                            {canAfford ? `Unlock ${price}` : `${price}`}
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-slate-400 mt-1 leading-snug">
                        {map.tagline}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Health Factor Selector */}
            <div>
              <div className="flex items-center gap-1.5 mb-2">
                <Heart className="w-3.5 h-3.5 text-emerald-400" />
                <h2 className="text-xs font-semibold text-slate-400">
                  Health Factor (Player & Bots + Medkits + Out-of-Combat Regen)
                </h2>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {HEALTH_FACTORS.map((hf) => {
                  const active = settings.healthFactor === hf.value;
                  return (
                    <button
                      key={hf.value}
                      onClick={() => onUpdateSettings({ healthFactor: hf.value })}
                      className={`py-2 px-3 rounded-lg border text-xs font-mono-num font-semibold transition-colors cursor-pointer ${
                        active
                          ? 'bg-emerald-500/15 border-emerald-400 text-emerald-300'
                          : 'bg-slate-900/90 border-white/10 text-slate-300 hover:border-white/25'
                      }`}
                    >
                      {hf.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Daily Missions Inline Preview & Claim Strip */}
            <div className="pt-1">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                <div className="flex items-center gap-1.5">
                  <Target className="w-3.5 h-3.5 text-amber-400" />
                  <h2 className="text-xs font-semibold text-slate-400">
                    Daily Missions ({completedMissions}/
                    {missionsState.missions.length} · +{DAILY_SWEEP_BONUS} Sweep
                    Bonus)
                  </h2>
                </div>
                <div className="flex items-center gap-2">
                  {claimableMissions > 0 && (
                    <button
                      onClick={onClaimAllMissions}
                      className="px-2.5 py-1 rounded bg-amber-500 hover:bg-amber-400 text-slate-950 text-[11px] font-bold transition-colors cursor-pointer whitespace-nowrap"
                    >
                      Claim All ({claimableMissions})
                    </button>
                  )}
                  <button
                    onClick={onOpenMissions}
                    className="text-xs font-medium text-amber-300 hover:text-amber-200 transition-colors cursor-pointer whitespace-nowrap"
                  >
                    Manage Missions
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {missionsState.missions.map((mission) => {
                  const pct = Math.min(
                    100,
                    Math.round((mission.progress / mission.target) * 100)
                  );
                  const done = mission.progress >= mission.target;
                  const canClaim = done && !mission.claimed;

                  return (
                    <div
                      key={mission.id}
                      className={`p-3 rounded-lg border transition-colors ${
                        canClaim
                          ? 'bg-amber-500/12 border-amber-400/50'
                          : mission.claimed
                          ? 'bg-emerald-950/15 border-emerald-500/25'
                          : 'bg-slate-900/90 border-white/10'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-display font-bold text-xs text-white truncate">
                          {mission.title}
                        </span>
                        {canClaim ? (
                          <button
                            onClick={() => onClaimMission(mission.id)}
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-500 hover:bg-amber-400 text-slate-950 font-mono-num font-bold text-[10px] transition-colors cursor-pointer shrink-0 whitespace-nowrap"
                          >
                            <Coins className="w-2.5 h-2.5" />
                            Claim +{mission.reward}
                          </button>
                        ) : mission.claimed ? (
                          <span className="inline-flex items-center gap-0.5 text-[10px] font-semibold text-emerald-300 shrink-0">
                            <Check className="w-3 h-3" />
                            Claimed
                          </span>
                        ) : (
                          <span className="text-[10px] font-mono-num font-semibold text-amber-300 shrink-0">
                            +{mission.reward} Coins
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-2 mt-2">
                        <div className="flex-1 h-1.5 bg-slate-950 rounded-sm overflow-hidden">
                          <div
                            className={`h-full transition-all duration-200 ${
                              mission.claimed
                                ? 'bg-emerald-400'
                                : done
                                ? 'bg-amber-400'
                                : 'bg-sky-400'
                            }`}
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                        <span className="text-[10px] font-mono-num text-slate-400 shrink-0">
                          {mission.progress}/{mission.target}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>

              {allMissionsComplete && !missionsState.bonusClaimed && (
                <button
                  onClick={onClaimDailyBonus}
                  className="mt-2 w-full flex items-center justify-center gap-2 py-2 px-3 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-display font-bold text-xs transition-colors cursor-pointer"
                >
                  <Coins className="w-3.5 h-3.5" />
                  <span>
                    All Daily Missions Complete · Claim +{DAILY_SWEEP_BONUS} Sweep
                    Bonus
                  </span>
                </button>
              )}
            </div>
            </>
            )}
          </div>

          {/* Right Column: Match Settings & Live Crosshair Customization */}
          <div className="lg:col-span-4 self-start space-y-4 bg-slate-900/80 backdrop-blur-md border border-white/10 rounded-xl p-5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-sm font-semibold text-white">
                <Sliders className="w-4 h-4 text-amber-400" />
                <span>Settings</span>
              </div>
              <div className="inline-flex items-center gap-1 p-0.5 bg-slate-950 rounded-lg border border-white/10">
                <button
                  type="button"
                  onClick={() => setSettingsTab('general')}
                  className={`px-2.5 py-1 text-[11px] font-semibold rounded-md transition-colors cursor-pointer ${
                    settingsTab === 'general'
                      ? 'bg-amber-500 text-slate-950'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  Arena
                </button>
                <button
                  type="button"
                  onClick={() => setSettingsTab('crosshair')}
                  className={`px-2.5 py-1 text-[11px] font-semibold rounded-md transition-colors cursor-pointer ${
                    settingsTab === 'crosshair'
                      ? 'bg-cyan-400 text-slate-950'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  Crosshair
                </button>
              </div>
            </div>

            {settingsTab === 'crosshair' ? (
              <CrosshairSettingsPanel
                customization={customization}
                weaponAccentColor={customization.accentColor}
                onChange={onUpdateCustomization}
                compact
              />
            ) : (
            <>
            <div className="space-y-3.5">
              <div>
                <div className="flex justify-between text-xs text-slate-300 mb-1">
                  <span>Bot Difficulty</span>
                </div>
                <div className="grid grid-cols-3 gap-1 p-1 bg-slate-950 rounded-md border border-white/10">
                  {(['casual', 'competitive', 'cracked'] as const).map((diff) => (
                    <button
                      key={diff}
                      onClick={() => onUpdateSettings({ botDifficulty: diff })}
                      className={`py-1 text-xs font-medium rounded capitalize transition-colors cursor-pointer ${
                        settings.botDifficulty === diff
                          ? 'bg-amber-500 text-slate-950 font-semibold'
                          : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      {diff}
                    </button>
                  ))}
                </div>
              </div>

              {(() => {
                const modeSpec = GAME_MODE_MAP[selectedMode];
                const isFixedSquad =
                  modeSpec.fixedBlueAllies !== undefined &&
                  modeSpec.fixedRedEnemies !== undefined;
                const fixedBots = isFixedSquad
                  ? (modeSpec.fixedBlueAllies ?? 0) + (modeSpec.fixedRedEnemies ?? 0)
                  : settings.botCount;
                return (
                  <div>
                    <div className="flex justify-between text-xs text-slate-300 mb-1">
                      <span>Bot Count</span>
                      <span className="font-mono-num text-amber-400">
                        {isFixedSquad
                          ? `${fixedBots} (${modeSpec.shortLabel})`
                          : settings.botCount}
                      </span>
                    </div>
                    <input
                      type="range"
                      min={4}
                      max={10}
                      step={1}
                      disabled={isFixedSquad}
                      value={isFixedSquad ? Math.min(10, Math.max(4, fixedBots)) : settings.botCount}
                      onChange={(e) =>
                        onUpdateSettings({ botCount: parseInt(e.target.value, 10) })
                      }
                      className={`w-full accent-amber-500 ${
                        isFixedSquad ? 'opacity-40 cursor-not-allowed' : 'cursor-pointer'
                      }`}
                    />
                  </div>
                );
              })()}

              <div>
                <div className="flex justify-between text-xs text-slate-300 mb-1">
                  <span>Sensitivity</span>
                  <span className="font-mono-num text-amber-400">
                    {settings.sensitivity.toFixed(2)}x
                  </span>
                </div>
                <input
                  type="range"
                  min={0.3}
                  max={2.4}
                  step={0.05}
                  value={settings.sensitivity}
                  onChange={(e) =>
                    onUpdateSettings({ sensitivity: parseFloat(e.target.value) })
                  }
                  className="w-full accent-amber-500 cursor-pointer"
                />
              </div>

              <div>
                <div className="flex justify-between text-xs text-slate-300 mb-1">
                  <span>Field of View</span>
                  <span className="font-mono-num text-amber-400">
                    {settings.fov}°
                  </span>
                </div>
                <input
                  type="range"
                  min={75}
                  max={110}
                  step={1}
                  value={settings.fov}
                  onChange={(e) =>
                    onUpdateSettings({ fov: parseInt(e.target.value, 10) })
                  }
                  className="w-full accent-amber-500 cursor-pointer"
                />
              </div>

              <div>
                <div className="flex justify-between text-xs text-slate-300 mb-1">
                  <span>Master Volume</span>
                  <span className="font-mono-num text-amber-400">
                    {Math.round(settings.volume * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={settings.volume}
                  onChange={(e) =>
                    onUpdateSettings({ volume: parseFloat(e.target.value) })
                  }
                  className="w-full accent-amber-500 cursor-pointer"
                />
              </div>

              <div className="pt-2 border-t border-white/10 space-y-2.5">
                <div>
                  <div className="flex justify-between text-xs text-slate-300 mb-1">
                    <span>Display Mode</span>
                    <span className="font-mono-num text-amber-400">
                      {isFullscreen ? 'Fullscreen' : 'Windowed'}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-1 p-1 bg-slate-950 rounded-md border border-white/10">
                    <button
                      onClick={() => onToggleFullscreen(false)}
                      className={`flex items-center justify-center gap-1.5 py-1 text-xs font-medium rounded transition-colors cursor-pointer ${
                        !isFullscreen
                          ? 'bg-amber-500 text-slate-950 font-semibold'
                          : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      <Minimize2 className="w-3.5 h-3.5" />
                      <span>Windowed</span>
                    </button>
                    <button
                      onClick={() => onToggleFullscreen(true)}
                      className={`flex items-center justify-center gap-1.5 py-1 text-xs font-medium rounded transition-colors cursor-pointer ${
                        isFullscreen
                          ? 'bg-amber-500 text-slate-950 font-semibold'
                          : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      <Maximize2 className="w-3.5 h-3.5" />
                      <span>Fullscreen</span>
                    </button>
                  </div>
                </div>

                <div className="flex items-center justify-between text-xs text-slate-300">
                  <span>Random Map Rotation</span>
                  <button
                    onClick={() => onToggleRandomMap(!isRandomMap)}
                    className={`px-3 py-1 rounded text-xs font-semibold transition-colors cursor-pointer ${
                      isRandomMap
                        ? 'bg-amber-500 text-slate-950'
                        : 'bg-slate-800 text-slate-300 hover:text-white border border-white/10'
                    }`}
                  >
                    {isRandomMap ? 'On' : 'Off'}
                  </button>
                </div>

                <div className="flex items-center justify-between text-xs text-slate-300">
                  <span>Auto Fullscreen in Match</span>
                  <button
                    onClick={() =>
                      onUpdateSettings({ autoFullscreen: !settings.autoFullscreen })
                    }
                    className={`px-3 py-1 rounded text-xs font-semibold transition-colors cursor-pointer ${
                      settings.autoFullscreen
                        ? 'bg-amber-500 text-slate-950'
                        : 'bg-slate-800 text-slate-300 hover:text-white border border-white/10'
                    }`}
                  >
                    {settings.autoFullscreen ? 'On' : 'Off'}
                  </button>
                </div>
              </div>
            </div>

            <div className="pt-3 border-t border-white/10">
              <div className="flex items-center justify-between mb-2">
                <div className="text-xs font-semibold text-slate-300">
                  Keybinds
                </div>
                <button
                  onClick={onOpenControls}
                  className="flex items-center gap-1 px-2.5 py-1 rounded-md bg-slate-800 hover:bg-slate-700 text-sky-300 border border-sky-400/30 text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Keyboard className="w-3 h-3" />
                  <span>Customize</span>
                </button>
              </div>
              <div className="grid grid-cols-2 gap-y-1.5 gap-x-2 text-xs text-slate-400">
                <span>Move</span>
                <span className="text-right font-mono-num text-slate-200">
                  {(() => {
                    const keys = [
                      formatInputCode(controls.bindings.moveForward),
                      formatInputCode(controls.bindings.moveLeft),
                      formatInputCode(controls.bindings.moveBackward),
                      formatInputCode(controls.bindings.moveRight),
                    ];
                    return keys.every((k) => k.length === 1)
                      ? keys.join('')
                      : keys.join(' · ');
                  })()}
                </span>
                <span>Slide / Jump</span>
                <span className="text-right font-mono-num text-slate-200">
                  {formatInputCode(controls.bindings.slide)} /{' '}
                  {formatInputCode(controls.bindings.jump)}
                </span>
                <span>Fire / Aim</span>
                <span className="text-right font-mono-num text-slate-200">
                  {formatInputCode(controls.bindings.fire)} /{' '}
                  {formatInputCode(controls.bindings.aim)}
                </span>
                <span>Reload / Inspect</span>
                <span className="text-right font-mono-num text-slate-200">
                  {formatInputCode(controls.bindings.reload)} /{' '}
                  {formatInputCode(controls.bindings.inspect)}
                </span>
                <span>Super Special</span>
                <span className="text-right font-mono-num text-amber-300">
                  {formatInputCode(controls.bindings.superAttack)}
                </span>
                <span>Chat / Pause</span>
                <span className="text-right font-mono-num text-sky-300">
                  {formatInputCode(controls.bindings.chat)} /{' '}
                  {formatInputCode(controls.bindings.pause)}
                </span>
                <span>Loadout Slots</span>
                <span className="text-right font-mono-num text-slate-200">
                  {formatInputCode(controls.bindings.slot1)} ·{' '}
                  {formatInputCode(controls.bindings.slot2)} ·{' '}
                  {formatInputCode(controls.bindings.slot3)} ·{' '}
                  {formatInputCode(controls.bindings.slot4)}
                </span>
              </div>
            </div>
            </>
            )}
          </div>
        </div>
        </div>
      </div>
    </div>
  );
};
