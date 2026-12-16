import React from 'react';
import {
  Coins,
  Crosshair,
  Flag,
  Flame,
  Heart,
  Maximize2,
  MessageSquare,
  Minimize2,
  Pause,
  Shield,
  ShieldAlert,
  Skull,
  Target,
  Zap,
} from 'lucide-react';
import { formatInputCode } from '../data/controls';
import { GAME_MODE_MAP, isTeamMode } from '../data/gamemodes';
import { WEAPONS } from '../data/weapons';
import { ControlConfig, HudState, PlayerCustomization, WeaponId } from '../types/game';
import { ChatPanel } from './ChatPanel';

interface GameHudProps {
  hud: HudState;
  controls: ControlConfig;
  customization: PlayerCustomization;
  missionToast: { id: number; title: string; reward: number } | null;
  isFullscreen: boolean;
  chatOpen: boolean;
  chatPrefill: string;
  multiplayerRoom?: { code: string; playerCount: number } | null;
  onPause: () => void;
  onToggleFullscreen: () => void;
  onSelectWeapon: (id: WeaponId) => void;
  onLockPointer: () => void;
  onOpenChat: () => void;
  onCloseChat: () => void;
  onSendChat: (text: string) => void;
}

function formatTime(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${s.toString().padStart(2, '0')}`;
}

export const GameHud: React.FC<GameHudProps> = ({
  hud,
  controls,
  customization,
  missionToast,
  isFullscreen,
  chatOpen,
  chatPrefill,
  multiplayerRoom,
  onPause,
  onToggleFullscreen,
  onSelectWeapon,
  onLockPointer,
  onOpenChat,
  onCloseChat,
  onSendChat,
}) => {
  const spec = WEAPONS[hud.weaponId];
  const isSniperScope = hud.isAds && hud.weaponId === 'sniper';
  const spreadPx = Math.max(
    1,
    Math.round(6 + hud.crosshairSpread * 290 + customization.crosshairGap)
  );
  const reticleColor =
    customization.crosshairColor === 'weapon'
      ? spec.accentColor
      : customization.crosshairColor;
  const reticleOpacity = Math.max(0.15, Math.min(1, customization.crosshairOpacity ?? 0.95));
  const reticleArm = Math.round(10 * customization.crosshairSize);
  const reticleThick = customization.crosshairThickness;
  const reticleRingSize = Math.round(
    (18 + hud.crosshairSpread * 420) * customization.crosshairSize
  );
  const healthPct = hud.maxHealth > 0 ? (hud.health / hud.maxHealth) * 100 : 0;
  const lowHealth = hud.health > 0 && healthPct <= 30;
  const showChargeBar =
    (hud.weaponId === 'bow' || hud.weaponId === 'minigun') && hud.weaponCharge > 0.01;

  const superReady = hud.superChargePct >= 0.999;

  const fireKey = formatInputCode(controls.bindings.fire);
  const aimKey = formatInputCode(controls.bindings.aim);
  const slideKey = formatInputCode(controls.bindings.slide);
  const superKey = formatInputCode(controls.bindings.superAttack);
  const inspectKey = formatInputCode(controls.bindings.inspect);
  const chatKey = formatInputCode(controls.bindings.chat);
  const pauseKey = formatInputCode(controls.bindings.pause);

  const modeSpec = GAME_MODE_MAP[hud.mode];
  const teamMode = isTeamMode(hud.mode);

  const loadoutSlots: Array<{ slotKey: string; label: string; id: WeaponId }> =
    hud.mode === 'sniperonly'
      ? [
          { slotKey: formatInputCode(controls.bindings.slot1), label: 'Primary', id: 'sniper' },
          { slotKey: formatInputCode(controls.bindings.slot2), label: 'Melee', id: 'karambit' },
        ]
      : [
          { slotKey: formatInputCode(controls.bindings.slot1), label: 'Primary', id: hud.loadout.primary },
          { slotKey: formatInputCode(controls.bindings.slot2), label: 'Secondary', id: hud.loadout.secondary },
          { slotKey: formatInputCode(controls.bindings.slot3), label: 'Melee', id: hud.loadout.melee },
          { slotKey: formatInputCode(controls.bindings.slot4), label: 'Utility', id: hud.loadout.utility },
        ];

  return (
    <div className="fixed inset-0 z-10 pointer-events-none select-none overflow-hidden">
      {/* Slide edge vignette feedback */}
      {hud.isSliding && (
        <div
          className="absolute inset-0 transition-opacity duration-100"
          style={{
            boxShadow: 'inset 0 0 90px rgba(56, 189, 248, 0.25)',
          }}
        />
      )}

      {/* Riot Shield Frontal Block Vignette */}
      {hud.shieldActive && (
        <div
          className="absolute inset-0 transition-opacity duration-100"
          style={{
            boxShadow: 'inset 0 0 85px rgba(96, 165, 250, 0.3)',
          }}
        />
      )}

      {/* Damage / Low-health radial edge flash */}
      {(hud.damageFlash > 0.02 || lowHealth) && (
        <div
          className="absolute inset-0 transition-opacity duration-150"
          style={{
            boxShadow: `inset 0 0 110px rgba(239, 68, 68, ${
              Math.max(hud.damageFlash * 0.65, lowHealth ? 0.32 : 0)
            })`,
          }}
        />
      )}

      {/* Sniper Scope Overlay */}
      {isSniperScope && (
        <div
          className="absolute inset-0 flex items-center justify-center"
          style={{
            background:
              'radial-gradient(circle at center, transparent 27%, rgba(5, 8, 15, 0.96) 28.5%)',
          }}
        >
          <div className="relative w-[54vh] h-[54vh] rounded-full border border-sky-400/50 flex items-center justify-center">
            <div className="absolute inset-x-0 top-1/2 h-px bg-sky-300/60" />
            <div className="absolute inset-y-0 left-1/2 w-px bg-sky-300/60" />
            <div className="w-2 h-2 rounded-full bg-red-500" />
          </div>
        </div>
      )}

      {/* Dynamic Center Crosshair (Player Customized) */}
      {!isSniperScope && hud.respawnTimer <= 0 && (
        <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2">
          <div className="relative w-1 h-1" style={{ opacity: reticleOpacity }}>
            {(customization.crosshairCenterDot ||
              customization.crosshairStyle === 'dot') && (
              <div
                className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full"
                style={{
                  width: `${Math.max(3, Math.round(reticleThick * 1.8))}px`,
                  height: `${Math.max(3, Math.round(reticleThick * 1.8))}px`,
                  backgroundColor: reticleColor,
                  boxShadow: '0 0 3px rgba(0,0,0,0.85)',
                }}
              />
            )}

            {customization.crosshairStyle === 'circle' && (
              <div
                className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full"
                style={{
                  width: `${reticleRingSize}px`,
                  height: `${reticleRingSize}px`,
                  border: `${reticleThick}px solid ${reticleColor}`,
                  boxShadow: '0 0 3px rgba(0,0,0,0.85)',
                }}
              />
            )}

            {(customization.crosshairStyle === 'classic' ||
              customization.crosshairStyle === 't-shape' ||
              customization.crosshairStyle === 'cross') && (
              <>
                {customization.crosshairStyle !== 't-shape' && (
                  <div
                    className="absolute left-1/2 -translate-x-1/2 rounded-full"
                    style={{
                      width: `${reticleThick}px`,
                      height: `${reticleArm}px`,
                      bottom: `${
                        customization.crosshairStyle === 'cross'
                          ? Math.max(1, 2 + customization.crosshairGap)
                          : spreadPx
                      }px`,
                      backgroundColor: reticleColor,
                      boxShadow: '0 0 3px rgba(0,0,0,0.85)',
                    }}
                  />
                )}
                <div
                  className="absolute left-1/2 -translate-x-1/2 rounded-full"
                  style={{
                    width: `${reticleThick}px`,
                    height: `${reticleArm}px`,
                    top: `${
                      customization.crosshairStyle === 'cross'
                        ? Math.max(1, 2 + customization.crosshairGap)
                        : spreadPx
                    }px`,
                    backgroundColor: reticleColor,
                    boxShadow: '0 0 3px rgba(0,0,0,0.85)',
                  }}
                />
                <div
                  className="absolute top-1/2 -translate-y-1/2 rounded-full"
                  style={{
                    height: `${reticleThick}px`,
                    width: `${reticleArm}px`,
                    right: `${
                      customization.crosshairStyle === 'cross'
                        ? Math.max(1, 2 + customization.crosshairGap)
                        : spreadPx
                    }px`,
                    backgroundColor: reticleColor,
                    boxShadow: '0 0 3px rgba(0,0,0,0.85)',
                  }}
                />
                <div
                  className="absolute top-1/2 -translate-y-1/2 rounded-full"
                  style={{
                    height: `${reticleThick}px`,
                    width: `${reticleArm}px`,
                    left: `${
                      customization.crosshairStyle === 'cross'
                        ? Math.max(1, 2 + customization.crosshairGap)
                        : spreadPx
                    }px`,
                    backgroundColor: reticleColor,
                    boxShadow: '0 0 3px rgba(0,0,0,0.85)',
                  }}
                />
              </>
            )}
          </div>

          {/* Live Bow Draw / Minigun Spin-up Indicator beneath Crosshair */}
          {showChargeBar && (
            <div className="mt-7 -ml-10 w-20 flex flex-col items-center gap-1">
              <div className="w-full h-1.5 bg-slate-950/90 border border-white/15 rounded-sm overflow-hidden">
                <div
                  className="h-full transition-all duration-75"
                  style={{
                    width: `${Math.round(hud.weaponCharge * 100)}%`,
                    backgroundColor: spec.accentColor,
                  }}
                />
              </div>
              <span className="text-[10px] font-mono-num font-semibold text-white/90">
                {hud.weaponId === 'bow'
                  ? `DRAW ${Math.round(hud.weaponCharge * 100)}%`
                  : hud.weaponCharge >= 0.9
                  ? 'SPIN READY'
                  : `SPIN ${Math.round(hud.weaponCharge * 100)}%`}
              </span>
            </div>
          )}

          {/* Riot Shield Raised Indicator */}
          {hud.shieldActive && (
            <div className="mt-7 -ml-14 w-28 flex items-center justify-center gap-1 text-[11px] font-semibold text-sky-300">
              <Shield className="w-3.5 h-3.5" />
              <span>BLOCKING 80%</span>
            </div>
          )}

          {/* Active Weapon RMB Special Cooldown Indicator */}
          {hud.specialLabel && !showChargeBar && !hud.shieldActive && (
            <div className="mt-7 -ml-14 w-28 flex flex-col items-center gap-1">
              <div className="w-20 h-1 bg-slate-950/90 border border-white/15 rounded-sm overflow-hidden">
                <div
                  className="h-full transition-all duration-75"
                  style={{
                    width: `${Math.round(hud.specialReadyPct * 100)}%`,
                    backgroundColor:
                      hud.specialReadyPct >= 0.99 ? spec.accentColor : '#94a3b8',
                  }}
                />
              </div>
              <span
                className="text-[10px] font-mono-num font-semibold tracking-tight"
                style={{
                  color: hud.specialReadyPct >= 0.99 ? spec.accentColor : '#94a3b8',
                }}
              >
                {hud.specialReadyPct >= 0.99
                  ? `[${aimKey}] ${hud.specialLabel}`
                  : `${Math.round(hud.specialReadyPct * 100)}%`}
              </span>
            </div>
          )}

          {/* Crosshair Callout When Super Attack Is Fully Charged */}
          {hud.superLabel && superReady && !showChargeBar && !hud.shieldActive && (
            <div className="mt-1.5 -ml-20 w-40 text-center">
              <span className="text-[10px] font-mono-num font-bold text-amber-300 tracking-wide">
                [{superKey}] {hud.superLabel} READY
              </span>
            </div>
          )}
        </div>
      )}

      {/* Hitmarker X Flash */}
      {hud.hitMarker !== 'none' && (
        <div
          key={hud.hitMarkerSeq}
          className="absolute left-1/2 top-1/2 animate-hit-pop"
        >
          <svg
            width="32"
            height="32"
            viewBox="0 0 32 32"
            fill="none"
            style={{
              color:
                hud.hitMarker === 'head'
                  ? '#fbbf24'
                  : customization.hitmarkerColor,
            }}
          >
            <path
              d="M6 6L12 12M26 6L20 12M6 26L12 20M26 26L20 20"
              stroke="currentColor"
              strokeWidth={hud.hitMarker === 'head' ? '2.8' : '2.2'}
              strokeLinecap="square"
            />
          </svg>
        </div>
      )}

      {/* Floating Damage Numbers */}
      {hud.floatingDamages.map((fd) =>
        fd.x > 0 && fd.x < 100 && fd.y > 0 && fd.y < 100 ? (
          <div
            key={fd.id}
            className={`absolute font-display font-bold text-sm animate-float-dmg ${
              fd.headshot ? 'text-amber-400 text-base' : 'text-white'
            }`}
            style={{ left: `${fd.x}%`, top: `${fd.y}%` }}
          >
            {fd.amount}
          </div>
        ) : null
      )}

      {/* Top-Center Match Score & Clock */}
      <div className="absolute top-4 left-1/2 -translate-x-1/2 flex flex-col items-center gap-1.5">
        <div className="flex items-center gap-4 bg-slate-950/80 backdrop-blur-md border border-white/12 rounded-xl px-4 py-2 shadow-xl">
          {teamMode ? (
            <>
              <div className="flex items-center gap-2">
                <span className="text-xs font-semibold text-sky-400">
                  {hud.mode === 'duel1v1'
                    ? customization.callsign.toUpperCase().slice(0, 10)
                    : 'BLUE'}
                </span>
                <span className="font-display font-bold text-xl font-mono-num text-white">
                  {hud.blueScore}
                </span>
              </div>
              <div className="h-5 w-px bg-white/15" />
              <div className="flex flex-col items-center leading-tight px-1">
                <span className="font-mono-num text-sm font-bold text-slate-100">
                  {formatTime(hud.timeRemainingSec)}
                </span>
                <span className="text-[10px] font-mono-num text-slate-400">
                  {modeSpec.shortLabel} · /{hud.targetScore}
                </span>
              </div>
              <div className="h-5 w-px bg-white/15" />
              <div className="flex items-center gap-2">
                <span className="font-display font-bold text-xl font-mono-num text-white">
                  {hud.redScore}
                </span>
                <span className="text-xs font-semibold text-rose-400">
                  {hud.mode === 'duel1v1' ? 'RIVAL' : 'CRIMSON'}
                </span>
              </div>
            </>
          ) : hud.mode === 'gungame' ? (
            <>
              <div className="text-xs font-medium text-amber-400">
                Gun Tier{' '}
                <span className="font-mono-num font-bold text-white ml-1">
                  {hud.gunTier + 1}/{hud.gunTotalTiers}
                </span>
              </div>
              <div className="h-4 w-px bg-white/15" />
              <div className="font-mono-num text-sm font-bold text-slate-200">
                {formatTime(hud.timeRemainingSec)}
              </div>
              <div className="h-4 w-px bg-white/15" />
              <div className="text-xs text-slate-300">
                Kills{' '}
                <span className="font-mono-num font-bold text-white ml-1">
                  {hud.kills}
                </span>
              </div>
            </>
          ) : (
            <>
              <div className="text-xs text-slate-300">
                Kills{' '}
                <span className="font-mono-num font-bold text-amber-400 ml-1">
                  {hud.kills}/{hud.targetScore}
                </span>
              </div>
              <div className="h-4 w-px bg-white/15" />
              <div className="flex flex-col items-center leading-tight">
                <span className="font-mono-num text-sm font-bold text-slate-100">
                  {formatTime(hud.timeRemainingSec)}
                </span>
                {hud.mode === 'sniperonly' && (
                  <span className="text-[10px] font-mono-num text-sky-400">
                    SNIPER ONLY
                  </span>
                )}
              </div>
              <div className="h-4 w-px bg-white/15" />
              <div className="text-xs text-slate-300">
                Deaths{' '}
                <span className="font-mono-num font-bold text-slate-200 ml-1">
                  {hud.deaths}
                </span>
              </div>
            </>
          )}
        </div>

        {/* Live Mode Objective Strip (KOTH / Kill Confirmed / CTF) */}
        {hud.objectiveStatus && (
          <div
            className={`flex items-center gap-1.5 px-3 py-1 rounded-md border text-[11px] font-mono-num font-bold tracking-wide whitespace-nowrap ${
              hud.objectiveAccent === 'blue'
                ? 'bg-sky-950/90 border-sky-400/50 text-sky-200'
                : hud.objectiveAccent === 'red'
                ? 'bg-rose-950/90 border-rose-400/50 text-rose-200'
                : hud.objectiveAccent === 'amber'
                ? 'bg-amber-950/90 border-amber-400/55 text-amber-200'
                : 'bg-slate-950/85 border-white/15 text-slate-200'
            }`}
          >
            {hud.playerCarryingFlag && (
              <Flag className="w-3.5 h-3.5 text-rose-400 shrink-0" />
            )}
            <span>{hud.objectiveStatus}</span>
          </div>
        )}
      </div>

      {/* Live Daily Mission Complete Toast */}
      {missionToast && (
        <div
          key={missionToast.id}
          className={`absolute ${
            hud.objectiveStatus ? 'top-26' : 'top-18'
          } left-1/2 -translate-x-1/2 flex items-center gap-2.5 bg-slate-950/92 border border-amber-400/55 rounded-lg px-4 py-2 shadow-xl animate-hit-pop`}
        >
          <Target className="w-4 h-4 text-amber-400 shrink-0" />
          <span className="text-xs font-semibold text-amber-300 whitespace-nowrap">
            Mission Complete
          </span>
          <span className="text-slate-600" aria-hidden="true">
            ·
          </span>
          <span className="text-xs font-medium text-white whitespace-nowrap">
            {missionToast.title}
          </span>
          <span className="text-slate-600" aria-hidden="true">
            ·
          </span>
          <span className="text-xs font-mono-num font-bold text-amber-300 whitespace-nowrap">
            +{missionToast.reward} Coins
          </span>
        </div>
      )}

      {/* Top-Left Quick Pause, Fullscreen, Chat & Live Coins */}
      <div className="absolute top-4 left-4 flex flex-col items-start gap-2">
        <div className="pointer-events-auto flex items-center gap-2">
          <button
            onClick={onPause}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-slate-950/85 border border-white/10 text-xs font-medium text-slate-200 hover:bg-slate-900 transition-colors cursor-pointer"
            title={`Pause (${pauseKey})`}
          >
            <Pause className="w-3.5 h-3.5" />
            <span>Pause ({pauseKey})</span>
          </button>
          <button
            onClick={onToggleFullscreen}
            className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-md bg-slate-950/85 border border-white/10 text-xs font-medium text-slate-200 hover:bg-slate-900 transition-colors cursor-pointer"
            title={isFullscreen ? 'Exit Fullscreen' : 'Enter Fullscreen'}
          >
            {isFullscreen ? (
              <Minimize2 className="w-3.5 h-3.5 text-amber-400" />
            ) : (
              <Maximize2 className="w-3.5 h-3.5 text-slate-300" />
            )}
            <span>{isFullscreen ? 'Windowed' : 'Fullscreen'}</span>
          </button>
          <button
            onClick={onOpenChat}
            className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-md bg-slate-950/85 border border-white/10 text-xs font-medium text-slate-200 hover:bg-slate-900 transition-colors cursor-pointer"
            title={`Open Chat (${chatKey})`}
          >
            <MessageSquare className="w-3.5 h-3.5 text-sky-400" />
            <span>Chat ({chatKey})</span>
          </button>
          <div
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-slate-950/88 border border-amber-400/35 text-xs font-mono-num font-bold text-amber-300"
            title="Match coins are banked into your wallet when the match ends"
          >
            <Coins className="w-3.5 h-3.5 text-amber-400" />
            <span>{hud.coins.toLocaleString()}</span>
            {hud.matchCoinsEarned > 0 && (
              <>
                <span className="text-slate-600">·</span>
                <span className="text-emerald-300">
                  +{hud.matchCoinsEarned.toLocaleString()} pot
                </span>
              </>
            )}
          </div>
          {multiplayerRoom && (
            <div className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-md bg-cyan-950/80 backdrop-blur-md border border-cyan-400/35 text-xs font-mono-num font-bold text-cyan-200">
              <span>ONLINE {multiplayerRoom.code}</span>
              <span className="text-cyan-500">·</span>
              <span>{multiplayerRoom.playerCount}P</span>
            </div>
          )}
        </div>

        {hud.coinGainLabel && hud.coinGainAmount > 0 && (
          <div
            key={hud.coinGainSeq}
            className="flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-amber-500/20 border border-amber-400/50 text-xs font-semibold text-amber-200 animate-hit-pop"
          >
            <Coins className="w-3.5 h-3.5 text-amber-400" />
            <span className="font-mono-num font-bold text-amber-300">
              +{hud.coinGainAmount}
            </span>
            <span className="text-amber-100/90">{hud.coinGainLabel}</span>
          </div>
        )}
      </div>

      {/* Top-Right Killfeed */}
      <div className="absolute top-4 right-4 flex flex-col items-end gap-1.5 w-72">
        {hud.killFeed.map((item) => (
          <div
            key={item.id}
            className="flex items-center gap-2 px-3 py-1.5 rounded bg-slate-950/80 border border-white/10 text-xs"
          >
            <span
              className={`font-semibold ${
                item.killerIsPlayer ? 'text-amber-400' : 'text-slate-200'
              }`}
            >
              {item.killer}
            </span>
            <span className="text-slate-400">·</span>
            <span className="font-mono-num text-[11px] text-slate-300">
              {WEAPONS[item.weapon].shortName}
            </span>
            {item.headshot && (
              <Crosshair className="w-3 h-3 text-amber-400 shrink-0" />
            )}
            <span className="text-slate-400">·</span>
            <span
              className={`font-semibold ${
                item.victimIsPlayer ? 'text-rose-400' : 'text-slate-300'
              }`}
            >
              {item.victim}
            </span>
          </div>
        ))}
      </div>

      {/* Streak Callout Banner */}
      {hud.streakBanner && (
        <div
          className={`absolute ${
            hud.objectiveStatus ? 'top-28' : 'top-24'
          } left-1/2 -translate-x-1/2 text-center`}
        >
          <div className="font-display font-extrabold text-2xl tracking-wider text-amber-400 drop-shadow-[0_2px_10px_rgba(245,158,11,0.45)]">
            {hud.streakBanner}
          </div>
        </div>
      )}

      {/* Non-spectator Respawn Cooldown Overlay */}
      {hud.respawnTimer > 0 && (
        <div className="absolute inset-0 z-20 bg-slate-950/92 flex items-center justify-center">
          <div className="w-80 bg-slate-900/95 border border-rose-500/40 rounded-xl p-5 text-center shadow-2xl">
            <div className="w-11 h-11 rounded-full bg-rose-500/15 border border-rose-500/35 flex items-center justify-center mx-auto mb-3">
              <Skull className="w-5 h-5 text-rose-400" />
            </div>
            <div className="text-xs font-medium text-rose-300 mb-1">
              Eliminated by{' '}
              <span className="font-bold text-white">{hud.eliminatedBy ?? 'Rival'}</span>
            </div>
            <div className="font-display font-extrabold text-xl text-white mb-3 font-mono-num">
              Respawning in {hud.respawnTimer.toFixed(1)}s
            </div>
            <div className="w-full h-2 bg-slate-800 rounded-sm overflow-hidden">
              <div
                className="h-full bg-rose-500 transition-all duration-75"
                style={{
                  width: `${Math.max(
                    0,
                    Math.min(100, (1 - hud.respawnTimer / 2.0) * 100)
                  )}%`,
                }}
              />
            </div>
          </div>
        </div>
      )}

      {/* Pointer Lock / Controls Hint when unlocked in match */}
      {!hud.pointerLocked && hud.respawnTimer <= 0 && !chatOpen && (
        <div className="absolute bottom-28 left-1/2 -translate-x-1/2 pointer-events-auto">
          <button
            onClick={onLockPointer}
            className="px-4 py-2 rounded-lg bg-amber-500 text-slate-950 font-semibold text-xs hover:bg-amber-400 transition-colors shadow-lg cursor-pointer whitespace-nowrap"
          >
            Click Arena to Lock Aim · {chatKey} Chat · {inspectKey} Inspect · {pauseKey} Pause
          </button>
        </div>
      )}

      {/* Arena Chat */}
      <ChatPanel
        messages={hud.chatMessages}
        chatOpen={chatOpen}
        prefill={chatPrefill}
        onSend={onSendChat}
        onClose={onCloseChat}
      />

      {/* Bottom-Left Health Factor, Regen & Slide Momentum */}
      <div className="absolute bottom-5 left-5 w-68 bg-slate-950/80 backdrop-blur-md border border-white/12 rounded-xl p-3.5 shadow-xl">
        <div className="flex items-baseline justify-between mb-1.5">
          <div className="flex items-center gap-1.5">
            <Heart
              className={`w-3.5 h-3.5 ${
                hud.healthRegenerating
                  ? 'text-emerald-400'
                  : lowHealth
                  ? 'text-rose-400'
                  : 'text-slate-400'
              }`}
            />
            <span className="text-xs font-medium text-slate-400">
              {hud.healthRegenerating ? 'Regenerating' : 'Health'}
            </span>
          </div>
          <div className="flex items-baseline gap-1">
            <span
              className={`font-display font-bold text-2xl font-mono-num ${
                lowHealth ? 'text-rose-400' : 'text-white'
              }`}
            >
              {hud.health}
            </span>
            <span className="text-xs font-mono-num text-slate-400">
              / {hud.maxHealth}
            </span>
          </div>
        </div>
        <div className="w-full h-2.5 bg-slate-800 rounded-sm overflow-hidden mb-3">
          <div
            className={`h-full transition-all duration-150 ${
              lowHealth
                ? 'bg-rose-500'
                : hud.healthRegenerating
                ? 'bg-emerald-300'
                : 'bg-emerald-400'
            }`}
            style={{ width: `${Math.min(100, healthPct)}%` }}
          />
        </div>

        <div className="flex items-center justify-between text-[11px] text-slate-400 mb-1">
          <span className={hud.isSliding ? 'text-sky-300 font-semibold' : ''}>
            {hud.isSliding ? 'Sliding' : `Slide (${slideKey})`}
          </span>
          <span className="font-mono-num text-sky-400 font-semibold">
            {hud.speedMps.toFixed(1)} m/s
          </span>
        </div>
        <div className="w-full h-1.5 bg-slate-800 rounded-sm overflow-hidden">
          <div
            className={`h-full transition-all duration-75 ${
              hud.isSliding ? 'bg-amber-400' : 'bg-sky-400'
            }`}
            style={{ width: `${Math.round(hud.slideCharge * 100)}%` }}
          />
        </div>
      </div>

      {/* Bottom-Right Super Attack Charge, Active Weapon & 4-Slot Loadout Switcher */}
      <div className="absolute bottom-5 right-5 flex flex-col items-end gap-2">
        {hud.superLabel && (
          <div
            className={`w-76 bg-slate-950/90 rounded-lg px-3.5 py-2 border transition-colors ${
              superReady
                ? 'border-amber-400/80 shadow-[0_0_16px_rgba(245,158,11,0.25)]'
                : 'border-white/10'
            }`}
          >
            <div className="flex items-center justify-between text-[11px] mb-1.5">
              <span className="flex items-center gap-1.5 font-semibold text-white">
                <Flame
                  className={`w-3.5 h-3.5 ${
                    superReady ? 'text-amber-400' : 'text-slate-400'
                  }`}
                />
                <span>[{superKey}] {hud.superLabel}</span>
              </span>
              <span
                className={`font-mono-num font-bold ${
                  superReady ? 'text-amber-300' : 'text-slate-400'
                }`}
              >
                {superReady
                  ? 'READY'
                  : `DMG ${Math.round(hud.superChargePct * 100)}%`}
              </span>
            </div>
            <div className="w-full h-1.5 bg-slate-800 rounded-sm overflow-hidden">
              <div
                className="h-full transition-all duration-100"
                style={{
                  width: `${Math.round(hud.superChargePct * 100)}%`,
                  backgroundColor: superReady ? '#f59e0b' : spec.accentColor,
                }}
              />
            </div>
          </div>
        )}

        <div className="w-76 bg-slate-950/80 backdrop-blur-md border border-white/12 rounded-xl p-3.5 shadow-xl">
          <div className="flex items-center justify-between mb-0.5">
            <span
              className="font-display font-bold text-sm"
              style={{ color: spec.accentColor }}
            >
              {spec.name}
            </span>
            {hud.isReloading ? (
              <span className="text-[11px] font-medium text-amber-400">
                Reloading...
              </span>
            ) : hud.isInspecting ? (
              <span className="text-[11px] font-medium text-sky-300">
                Inspecting...
              </span>
            ) : (
              <span className="text-[11px] text-slate-500 font-mono-num">
                [{inspectKey}] Inspect
              </span>
            )}
          </div>
          <div className="text-[11px] text-slate-400 mb-1.5">{spec.featureTag}</div>

          {spec.magSize > 0 ? (
            <div className="flex items-baseline justify-end gap-1.5">
              <span
                className={`font-display font-extrabold text-3xl font-mono-num ${
                  hud.ammo <= Math.ceil(spec.magSize * 0.25)
                    ? 'text-rose-400'
                    : 'text-white'
                }`}
              >
                {hud.ammo}
              </span>
              <span className="text-sm font-mono-num text-slate-400">
                / {spec.magSize}
              </span>
            </div>
          ) : (
            <div className="flex items-center justify-end gap-1.5 text-sm font-semibold text-purple-400">
              <ShieldAlert className="w-4 h-4" />
              <span>
                {spec.blocksFrontal
                  ? `${aimKey} Block · ${fireKey} Bash`
                  : 'Melee Attack'}
              </span>
            </div>
          )}

          {hud.specialLabel && (
            <div className="mt-2.5 pt-2 border-t border-white/10">
              <div className="flex items-center justify-between text-[11px] mb-1">
                <span className="flex items-center gap-1 font-medium text-slate-300">
                  <Zap className="w-3 h-3" style={{ color: spec.accentColor }} />
                  <span>[{aimKey}] {hud.specialLabel}</span>
                </span>
                <span
                  className="font-mono-num font-semibold"
                  style={{
                    color: hud.specialReadyPct >= 0.99 ? spec.accentColor : '#94a3b8',
                  }}
                >
                  {hud.specialReadyPct >= 0.99
                    ? 'READY'
                    : `${Math.round(hud.specialReadyPct * 100)}%`}
                </span>
              </div>
              <div className="w-full h-1 bg-slate-800 rounded-sm overflow-hidden">
                <div
                  className="h-full transition-all duration-75"
                  style={{
                    width: `${Math.round(hud.specialReadyPct * 100)}%`,
                    backgroundColor:
                      hud.specialReadyPct >= 0.99 ? spec.accentColor : '#64748b',
                  }}
                />
              </div>
            </div>
          )}

          {hud.isReloading && (
            <div className="w-full h-1.5 bg-slate-800 rounded-sm overflow-hidden mt-2">
              <div
                className="h-full bg-amber-400"
                style={{ width: `${Math.round(hud.reloadProgress * 100)}%` }}
              />
            </div>
          )}
        </div>

        {/* 4-Slot Loadout Switcher */}
        {hud.mode !== 'gungame' && (
          <div className="flex items-center gap-1 pointer-events-auto bg-slate-950/85 border border-white/10 rounded-lg p-1">
            {loadoutSlots.map((item) => {
              const w = WEAPONS[item.id];
              const active = hud.weaponId === item.id;
              return (
                <button
                  key={item.label}
                  onClick={() => onSelectWeapon(item.id)}
                  className={`px-2.5 py-1.5 rounded text-xs font-mono-num font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                    active
                      ? 'bg-amber-500 text-slate-950'
                      : 'text-slate-300 hover:text-white hover:bg-white/5'
                  }`}
                >
                  {item.slotKey} · {w.shortName}
                </button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
