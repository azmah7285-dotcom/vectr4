import React, { useState } from 'react';
import {
  Cloud,
  History,
  LogIn,
  RefreshCw,
  Trophy,
  Award,
  Coins,
} from 'lucide-react';
import { GAME_MODE_MAP } from '../data/gamemodes';
import { MAP_CATALOG } from '../data/weapons';
import type { LeaderboardEntry, MatchHistoryRecord } from '../types/game';
import { PlayerEmblemIcon } from './PlayerEmblemIcon';

interface LeaderboardPanelProps {
  signedInUid: string | null;
  authLoading: boolean;
  authError: string | null;
  entries: LeaderboardEntry[];
  history: MatchHistoryRecord[];
  loading: boolean;
  onSignIn: () => void;
  onRefresh: () => void;
}

export const LeaderboardPanel: React.FC<LeaderboardPanelProps> = ({
  signedInUid,
  authLoading,
  authError,
  entries,
  history,
  loading,
  onSignIn,
  onRefresh,
}) => {
  const [subTab, setSubTab] = useState<'global' | 'history'>('global');

  if (!signedInUid) {
    return (
      <div className="bg-slate-900/80 border border-white/10 rounded-xl p-8 text-center space-y-4">
        <div className="w-12 h-12 rounded-2xl bg-amber-500/15 border border-amber-400/35 flex items-center justify-center mx-auto">
          <Trophy className="w-6 h-6 text-amber-400" />
        </div>
        <div className="space-y-1.5 max-w-md mx-auto">
          <h3 className="font-display font-extrabold text-xl text-white">
            Global Rankings & Anonymous Cloud Save
          </h3>
          <p className="text-xs text-slate-400 leading-relaxed">
            Continue with an instant anonymous guest session to save your coins, unlocked weapon skins, custom crosshair, match history, and compete on the live VECTR global leaderboard — no email or password required.
          </p>
        </div>
        {authError && (
          <p className="text-xs text-amber-300 bg-amber-500/10 border border-amber-400/25 rounded-lg px-3 py-2 max-w-md mx-auto leading-relaxed">
            {authError}
          </p>
        )}
        <button
          type="button"
          disabled={authLoading}
          onClick={onSignIn}
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-60 text-slate-950 font-display font-extrabold text-xs tracking-wide transition-colors cursor-pointer"
        >
          <LogIn className="w-4 h-4" />
          <span>{authLoading ? 'Connecting...' : 'Continue Anonymously'}</span>
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-900/75 border border-white/10 rounded-xl p-3">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setSubTab('global')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
              subTab === 'global'
                ? 'bg-amber-500 text-slate-950'
                : 'bg-slate-950 text-slate-300 hover:text-white border border-white/10'
            }`}
          >
            <Trophy className="w-3.5 h-3.5" />
            <span>Global Top 25</span>
          </button>
          <button
            type="button"
            onClick={() => setSubTab('history')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
              subTab === 'history'
                ? 'bg-amber-500 text-slate-950'
                : 'bg-slate-950 text-slate-300 hover:text-white border border-white/10'
            }`}
          >
            <History className="w-3.5 h-3.5" />
            <span>My Match History ({history.length})</span>
          </button>
        </div>

        <div className="flex items-center gap-2">
          <span className="inline-flex items-center gap-1 text-[11px] text-emerald-300 font-medium">
            <Cloud className="w-3.5 h-3.5" />
            <span>Cloud Synced</span>
          </span>
          <button
            type="button"
            disabled={loading}
            onClick={onRefresh}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-50 border border-white/10 text-xs font-semibold text-slate-200 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {subTab === 'global' ? (
        <div className="bg-slate-900/75 border border-white/10 rounded-xl overflow-hidden">
          {entries.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-400">
              {loading
                ? 'Loading global rankings...'
                : 'Complete a match to claim your spot on the VECTR global leaderboard!'}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-950/75 border-b border-white/10 text-[11px] uppercase tracking-wider text-slate-400">
                  <tr>
                    <th className="py-2.5 px-3">Rank</th>
                    <th className="py-2.5 px-3">Player</th>
                    <th className="py-2.5 px-3 text-right">Rating</th>
                    <th className="py-2.5 px-3 text-right">Wins</th>
                    <th className="py-2.5 px-3 text-right">Kills</th>
                    <th className="py-2.5 px-3 text-right">K/D</th>
                    <th className="py-2.5 px-3 text-right">Best Streak</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/8">
                  {entries.map((row, idx) => {
                    const isMe = row.uid === signedInUid;
                    const kd =
                      row.totalDeaths > 0
                        ? (row.totalKills / row.totalDeaths).toFixed(2)
                        : row.totalKills.toFixed(2);
                    return (
                      <tr
                        key={row.uid}
                        className={
                          isMe
                            ? 'bg-amber-500/12 text-white'
                            : 'hover:bg-white/[0.03] text-slate-200'
                        }
                      >
                        <td className="py-2.5 px-3 font-mono-num font-bold">
                          {idx === 0 ? (
                            <span className="text-amber-300 inline-flex items-center gap-1">
                              <Award className="w-3.5 h-3.5" /> #1
                            </span>
                          ) : idx === 1 ? (
                            <span className="text-slate-200">#2</span>
                          ) : idx === 2 ? (
                            <span className="text-amber-500">#3</span>
                          ) : (
                            <span className="text-slate-400">#{idx + 1}</span>
                          )}
                        </td>
                        <td className="py-2.5 px-3">
                          <div className="flex items-center gap-2">
                            <PlayerEmblemIcon
                              emblemId={row.emblemId}
                              className="w-4 h-4 shrink-0"
                              style={{ color: row.accentColor }}
                            />
                            <span className="font-bold text-white">{row.callsign}</span>
                            {isMe && (
                              <span className="text-[10px] font-bold text-amber-300">
                                (You)
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono-num font-bold text-cyan-300">
                          {row.rating.toLocaleString()}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono-num">
                          {row.totalWins}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono-num">
                          {row.totalKills}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono-num text-slate-300">
                          {kd}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono-num text-amber-300">
                          {row.bestStreak}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      ) : (
        <div className="bg-slate-900/75 border border-white/10 rounded-xl overflow-hidden">
          {history.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-400">
              {loading
                ? 'Loading match history...'
                : 'No cloud-recorded matches yet. Play a Solo or Online match to track your career!'}
            </div>
          ) : (
            <div className="divide-y divide-white/8">
              {history.map((m) => {
                const modeLabel = GAME_MODE_MAP[m.mode]?.shortLabel ?? m.mode;
                const mapName =
                  MAP_CATALOG.find((item) => item.id === m.mapId)?.name ?? m.mapId;
                return (
                  <div
                    key={m.id}
                    className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-xs"
                  >
                    <div className="flex items-center gap-3">
                      <span
                        className={`px-2 py-0.5 rounded font-bold text-[11px] ${
                          m.won
                            ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/35'
                            : 'bg-rose-500/15 text-rose-300 border border-rose-400/30'
                        }`}
                      >
                        {m.won ? 'VICTORY' : 'DEFEAT'}
                      </span>
                      <div>
                        <div className="font-bold text-white">
                          {modeLabel} · {mapName}
                        </div>
                        <div className="text-[11px] text-slate-400">
                          {m.isMultiplayer ? 'Online Multiplayer' : 'Solo Arena'} ·{' '}
                          {new Date(m.playedAtMs).toLocaleDateString()}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-4 font-mono-num">
                      <span className="text-slate-200 font-bold">
                        {m.kills}K / {m.deaths}D
                      </span>
                      <span className="text-amber-300 inline-flex items-center gap-1 font-bold">
                        <Coins className="w-3.5 h-3.5" />+{m.coinsEarned}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
