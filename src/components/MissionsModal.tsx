import React, { useEffect, useState } from 'react';
import {
  Check,
  Clock,
  Coins,
  Gift,
  RefreshCw,
  Target,
  X,
} from 'lucide-react';
import {
  DAILY_SWEEP_BONUS,
  getClaimableMissionCount,
  getCompletedMissionCount,
  getTimeUntilDailyReset,
} from '../data/missions';
import { DailyMissionState } from '../types/game';

interface MissionsModalProps {
  open: boolean;
  missionsState: DailyMissionState;
  coins: number;
  onClaimMission: (missionId: string) => void;
  onClaimDailyBonus: () => void;
  onClaimAll: () => void;
  onRerollIncomplete: () => void;
  onClose: () => void;
}

export const MissionsModal: React.FC<MissionsModalProps> = ({
  open,
  missionsState,
  coins,
  onClaimMission,
  onClaimDailyBonus,
  onClaimAll,
  onRerollIncomplete,
  onClose,
}) => {
  const [resetCountdown, setResetCountdown] = useState(() =>
    getTimeUntilDailyReset()
  );

  useEffect(() => {
    if (!open) return;
    setResetCountdown(getTimeUntilDailyReset());
    const id = window.setInterval(() => {
      setResetCountdown(getTimeUntilDailyReset());
    }, 30000);
    return () => window.clearInterval(id);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const handleEsc = (e: KeyboardEvent) => {
      if (e.code === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [open, onClose]);

  if (!open) return null;

  const totalMissions = missionsState.missions.length;
  const completedCount = getCompletedMissionCount(missionsState);
  const claimableCount = getClaimableMissionCount(missionsState);
  const allCompleted = totalMissions > 0 && completedCount === totalMissions;
  const hasIncomplete = completedCount < totalMissions;

  const claimableCoinsTotal =
    missionsState.missions
      .filter((m) => m.progress >= m.target && !m.claimed)
      .reduce((acc, m) => acc + m.reward, 0) +
    (allCompleted && !missionsState.bonusClaimed ? DAILY_SWEEP_BONUS : 0);

  return (
    <div
      data-ui-panel="true"
      className="fixed inset-0 z-30 bg-slate-950/88 overflow-y-auto overscroll-contain menu-scroll"
      onMouseDown={(e) => e.stopPropagation()}
    >
      <div className="min-h-full w-full flex items-center justify-center p-3 sm:p-4 md:p-6">
        <div className="w-full max-w-3xl flex flex-col bg-slate-950 border border-white/15 rounded-2xl shadow-2xl">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 px-5 sm:px-6 py-5 border-b border-white/10 bg-slate-900/70 rounded-t-2xl">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-amber-500/15 border border-amber-400/30 flex items-center justify-center shrink-0">
              <Target className="w-5 h-5 text-amber-400" />
            </div>
            <div>
              <h2 className="font-display font-extrabold text-2xl text-white tracking-tight">
                Daily Missions
              </h2>
              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400 mt-0.5">
                <span>
                  {completedCount}/{totalMissions} completed
                </span>
                <span aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-1 font-mono-num">
                  <Clock className="w-3 h-3 text-slate-400" />
                  Resets in {resetCountdown}
                </span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <div className="flex items-center gap-2 px-3 py-2 rounded-lg bg-slate-900 border border-amber-400/30">
              <Coins className="w-4 h-4 text-amber-400" />
              <span className="font-display font-extrabold text-base font-mono-num text-amber-300">
                {coins.toLocaleString()}
              </span>
            </div>

            <button
              onClick={onClose}
              className="p-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white border border-white/10 transition-colors cursor-pointer"
              title="Close Daily Missions"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Action Strip */}
        <div className="px-6 py-3 bg-slate-900/40 border-b border-white/10 flex flex-wrap items-center justify-between gap-3">
          <span className="text-xs text-slate-400">
            Complete arena objectives in any mode to claim bonus Armory coins.
          </span>

          <div className="flex items-center gap-2 shrink-0">
            {hasIncomplete && (
              <button
                onClick={onRerollIncomplete}
                disabled={missionsState.rerollsRemaining <= 0}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors whitespace-nowrap ${
                  missionsState.rerollsRemaining > 0
                    ? 'bg-slate-900 hover:bg-slate-800 text-slate-200 border-white/15 cursor-pointer'
                    : 'bg-slate-900/50 text-slate-500 border-white/5 cursor-not-allowed'
                }`}
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>
                  Reroll Incomplete ({missionsState.rerollsRemaining})
                </span>
              </button>
            )}

            {claimableCount > 0 && (
              <button
                onClick={onClaimAll}
                className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold transition-colors cursor-pointer whitespace-nowrap"
              >
                <Coins className="w-3.5 h-3.5" />
                <span>Claim All (+{claimableCoinsTotal})</span>
              </button>
            )}
          </div>
        </div>

        {/* Missions List */}
        <div className="p-5 sm:p-6 space-y-3">
          {missionsState.missions.map((mission) => {
            const pct = Math.min(
              100,
              Math.round((mission.progress / mission.target) * 100)
            );
            const isComplete = mission.progress >= mission.target;
            const canClaim = isComplete && !mission.claimed;

            return (
              <div
                key={mission.id}
                className={`p-4 rounded-xl border transition-colors ${
                  canClaim
                    ? 'bg-amber-500/10 border-amber-400/45'
                    : mission.claimed
                    ? 'bg-emerald-950/15 border-emerald-500/25'
                    : 'bg-slate-900/75 border-white/10'
                }`}
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-baseline justify-between sm:justify-start gap-2.5">
                      <h3 className="font-display font-bold text-base text-white">
                        {mission.title}
                      </h3>
                      <span className="text-xs font-mono-num font-semibold text-amber-300">
                        +{mission.reward} Coins
                      </span>
                    </div>
                    <p className="text-xs text-slate-400 mt-0.5">
                      {mission.description}
                    </p>

                    <div className="mt-3">
                      <div className="flex items-center justify-between text-[11px] font-mono-num mb-1">
                        <span
                          className={
                            isComplete
                              ? 'text-emerald-300 font-semibold'
                              : 'text-slate-300'
                          }
                        >
                          {mission.progress.toLocaleString()} /{' '}
                          {mission.target.toLocaleString()}
                        </span>
                        <span className="text-slate-500">{pct}%</span>
                      </div>
                      <div className="w-full h-2 bg-slate-950 rounded-sm overflow-hidden border border-white/5">
                        <div
                          className={`h-full transition-all duration-200 ${
                            mission.claimed
                              ? 'bg-emerald-400'
                              : isComplete
                              ? 'bg-amber-400'
                              : 'bg-sky-400'
                          }`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  </div>

                  <div className="shrink-0 sm:pl-3 flex items-center">
                    {canClaim ? (
                      <button
                        onClick={() => onClaimMission(mission.id)}
                        className="w-full sm:w-auto flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-display font-bold text-xs transition-colors cursor-pointer whitespace-nowrap"
                      >
                        <Coins className="w-3.5 h-3.5" />
                        <span>Claim +{mission.reward}</span>
                      </button>
                    ) : mission.claimed ? (
                      <div className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-500/10 text-emerald-300 text-xs font-semibold whitespace-nowrap">
                        <Check className="w-3.5 h-3.5" />
                        <span>Claimed</span>
                      </div>
                    ) : (
                      <div className="px-3.5 py-2 rounded-lg bg-slate-950/80 border border-white/10 text-slate-400 text-xs font-mono-num whitespace-nowrap">
                        In Progress
                      </div>
                    )}
                  </div>
                </div>
              </div>
            );
          })}

          {/* Daily Sweep Bonus Card */}
          <div
            className={`mt-4 p-4 rounded-xl border transition-colors ${
              allCompleted && !missionsState.bonusClaimed
                ? 'bg-amber-500/15 border-amber-400/60'
                : missionsState.bonusClaimed
                ? 'bg-emerald-950/20 border-emerald-500/30'
                : 'bg-slate-900/55 border-white/10'
            }`}
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-start gap-3">
                <div className="w-9 h-9 rounded-lg bg-amber-500/15 border border-amber-400/30 flex items-center justify-center shrink-0 mt-0.5">
                  <Gift className="w-4 h-4 text-amber-400" />
                </div>
                <div>
                  <div className="flex items-baseline gap-2">
                    <span className="font-display font-bold text-sm text-white">
                      Daily Sweep Bonus
                    </span>
                    <span className="text-xs font-mono-num font-bold text-amber-300">
                      +{DAILY_SWEEP_BONUS} Coins
                    </span>
                  </div>
                  <p className="text-xs text-slate-400 mt-0.5">
                    Complete all {totalMissions} daily missions ({completedCount}/
                    {totalMissions}) to unlock an extra coin payout.
                  </p>
                </div>
              </div>

              <div className="shrink-0">
                {allCompleted && !missionsState.bonusClaimed ? (
                  <button
                    onClick={onClaimDailyBonus}
                    className="w-full sm:w-auto flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-display font-bold text-xs transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <Coins className="w-3.5 h-3.5" />
                    <span>Claim +{DAILY_SWEEP_BONUS}</span>
                  </button>
                ) : missionsState.bonusClaimed ? (
                  <div className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-500/10 text-emerald-300 text-xs font-semibold whitespace-nowrap">
                    <Check className="w-3.5 h-3.5" />
                    <span>Claimed</span>
                  </div>
                ) : (
                  <div className="px-3.5 py-2 rounded-lg bg-slate-950/80 border border-white/10 text-slate-400 text-xs font-mono-num whitespace-nowrap">
                    {completedCount}/{totalMissions} Done
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="px-5 sm:px-6 py-3.5 border-t border-white/10 bg-slate-900/55 rounded-b-2xl flex items-center justify-between gap-4">
          <span className="text-xs text-slate-400">
            Progress saves automatically after every elimination and match.
          </span>
          <button
            onClick={onClose}
            className="px-5 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-white border border-white/10 font-display font-bold text-xs transition-colors cursor-pointer whitespace-nowrap"
          >
            Close
          </button>
        </div>
      </div>
      </div>
    </div>
  );
};
