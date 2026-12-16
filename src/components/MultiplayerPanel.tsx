import React, { useState } from 'react';
import {
  Check,
  Copy,
  Crown,
  Globe,
  Lock,
  LogOut,
  Play,
  Plus,
  RefreshCw,
  Send,
  Shield,
  Users,
  Wifi,
  WifiOff,
  Zap,
} from 'lucide-react';
import { GAME_MODES, GAME_MODE_MAP } from '../data/gamemodes';
import { MAP_CATALOG } from '../data/weapons';
import type {
  GameMode,
  MapId,
  MultiplayerRoomState,
  MultiplayerRoomSummary,
} from '../types/game';
import type { ConnectionStatus, RemoteChatEvent } from '../services/multiplayerClient';
import { PlayerEmblemIcon } from './PlayerEmblemIcon';

interface MultiplayerPanelProps {
  status: ConnectionStatus;
  clientId: string | null;
  rooms: MultiplayerRoomSummary[];
  currentRoom: MultiplayerRoomState | null;
  roomChat: RemoteChatEvent[];
  errorMessage: string | null;
  defaultMode: GameMode;
  defaultMapId: MapId;
  onRefreshRooms: () => void;
  onQuickMatch: (mode: GameMode, mapId: MapId) => void;
  onCreateRoom: (opts: {
    name: string;
    mode: GameMode;
    mapId: MapId;
    maxPlayers: number;
    isPrivate: boolean;
    botBackfill: boolean;
  }) => void;
  onJoinRoom: (code: string) => void;
  onLeaveRoom: () => void;
  onUpdateRoom: (opts: {
    mode?: GameMode;
    mapId?: MapId;
    maxPlayers?: number;
    botBackfill?: boolean;
    isPrivate?: boolean;
  }) => void;
  onToggleReady: (ready: boolean) => void;
  onStartMatch: () => void;
  onSendChat: (text: string) => void;
}

export const MultiplayerPanel: React.FC<MultiplayerPanelProps> = ({
  status,
  clientId,
  rooms,
  currentRoom,
  roomChat,
  errorMessage,
  defaultMode,
  defaultMapId,
  onRefreshRooms,
  onQuickMatch,
  onCreateRoom,
  onJoinRoom,
  onLeaveRoom,
  onUpdateRoom,
  onToggleReady,
  onStartMatch,
  onSendChat,
}) => {
  const [joinCode, setJoinCode] = useState('');
  const [roomName, setRoomName] = useState('');
  const [createMode, setCreateMode] = useState<GameMode>(defaultMode);
  const [createMap, setCreateMap] = useState<MapId>(defaultMapId);
  const [maxPlayers, setMaxPlayers] = useState(8);
  const [isPrivate, setIsPrivate] = useState(false);
  const [botBackfill, setBotBackfill] = useState(true);
  const [copiedCode, setCopiedCode] = useState(false);
  const [chatDraft, setChatDraft] = useState('');

  const connected = status === 'connected';

  const handleCopyCode = async (code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      setCopiedCode(true);
      window.setTimeout(() => setCopiedCode(false), 1800);
    } catch {
      // Fallback ignored in restricted clipboard contexts
    }
  };

  const handleCreateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!connected) return;
    onCreateRoom({
      name: roomName.trim() || 'VECTR Arena Lobby',
      mode: createMode,
      mapId: createMap,
      maxPlayers,
      isPrivate,
      botBackfill,
    });
  };

  const handleJoinSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!connected || !joinCode.trim()) return;
    onJoinRoom(joinCode.trim().toUpperCase());
    setJoinCode('');
  };

  const handleChatSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = chatDraft.trim();
    if (!cleaned) return;
    onSendChat(cleaned);
    setChatDraft('');
  };

  // Waiting Room View (Inside an active room)
  if (currentRoom) {
    const localPlayer = currentRoom.players.find((p) => p.id === clientId) ?? null;
    const isHost = currentRoom.hostId === clientId;
    const modeSpec = GAME_MODE_MAP[currentRoom.mode] ?? GAME_MODES[0];
    const mapSpec =
      MAP_CATALOG.find((m) => m.id === currentRoom.mapId) ?? MAP_CATALOG[0];

    return (
      <div className="space-y-4">
        {/* Room Header */}
        <div className="bg-slate-900/80 backdrop-blur-md border border-cyan-400/30 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className="font-display font-extrabold text-lg text-white truncate">
                {currentRoom.name}
              </h3>
              <button
                type="button"
                onClick={() => void handleCopyCode(currentRoom.code)}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-cyan-500/20 hover:bg-cyan-500/30 border border-cyan-400/45 text-xs font-mono-num font-bold text-cyan-200 transition-colors cursor-pointer whitespace-nowrap"
                title="Copy Room Code to share with friends"
              >
                {copiedCode ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-300" />
                    <span>Copied {currentRoom.code}</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    <span>Code: {currentRoom.code}</span>
                  </>
                )}
              </button>
              <span className="text-[11px] font-semibold text-slate-300">
                {currentRoom.isPrivate ? 'Private' : 'Public'} · {currentRoom.players.length}/
                {currentRoom.maxPlayers} Players
              </span>
            </div>
            <p className="text-xs text-slate-400 mt-1">
              {modeSpec.label} on {mapSpec.name} ·{' '}
              {currentRoom.botBackfill ? 'Bot Backfill Enabled' : 'Players Only'}
            </p>
          </div>

          <button
            type="button"
            onClick={onLeaveRoom}
            className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg bg-slate-800 hover:bg-rose-500/20 border border-white/10 hover:border-rose-400/40 text-xs font-semibold text-slate-200 hover:text-rose-200 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Leave Room</span>
          </button>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          {/* Connected Roster */}
          <div className="lg:col-span-7 bg-slate-900/75 border border-white/10 rounded-xl p-4 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-xs font-semibold text-slate-300">
                <Users className="w-4 h-4 text-cyan-400" />
                <span>Connected Players ({currentRoom.players.length})</span>
              </div>
              <span className="text-[11px] text-slate-400">
                Share room code <strong className="text-cyan-300 font-mono-num">{currentRoom.code}</strong> to invite friends
              </span>
            </div>

            <div className="space-y-2">
              {currentRoom.players.map((p) => {
                const isMe = p.id === clientId;
                return (
                  <div
                    key={p.id}
                    className={`flex items-center justify-between gap-3 px-3 py-2.5 rounded-lg border ${
                      isMe
                        ? 'bg-cyan-500/12 border-cyan-400/40'
                        : 'bg-slate-950/70 border-white/10'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div
                        className="w-8 h-8 rounded-lg border flex items-center justify-center shrink-0"
                        style={{
                          borderColor: `${p.accentColor}66`,
                          backgroundColor: `${p.accentColor}1c`,
                        }}
                      >
                        <PlayerEmblemIcon
                          emblemId={p.emblemId}
                          className="w-4 h-4"
                          style={{ color: p.accentColor }}
                        />
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="text-sm font-bold text-white truncate">
                            {p.callsign}
                          </span>
                          {isMe && (
                            <span className="text-[10px] font-bold text-cyan-300">(You)</span>
                          )}
                          {p.isHost && (
                            <Crown className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                          )}
                        </div>
                        <div className="text-[11px] text-slate-400">
                          {p.team === 'blue'
                            ? 'Blue Team'
                            : p.team === 'red'
                              ? 'Crimson Team'
                              : 'Free For All'}
                        </div>
                      </div>
                    </div>

                    <span
                      className={`px-2.5 py-1 rounded text-[11px] font-semibold ${
                        p.isHost
                          ? 'bg-amber-500/20 text-amber-300 border border-amber-400/35'
                          : p.ready
                            ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/35'
                            : 'bg-slate-800 text-slate-400 border border-white/10'
                      }`}
                    >
                      {p.isHost ? 'Host' : p.ready ? 'Ready' : 'Waiting'}
                    </span>
                  </div>
                );
              })}
            </div>

            {/* Lobby Chat */}
            <div className="pt-3 border-t border-white/10 space-y-2">
              <div className="h-28 overflow-y-auto menu-scroll bg-slate-950/75 border border-white/10 rounded-lg p-2.5 space-y-1">
                {roomChat.length === 0 ? (
                  <div className="text-xs text-slate-500 italic">
                    Room chat ready. Say hi to your squad!
                  </div>
                ) : (
                  roomChat.slice(-20).map((m, idx) => (
                    <div key={`${m.timestamp}-${idx}`} className="text-xs leading-snug">
                      <span
                        className={
                          m.kind === 'system'
                            ? 'text-cyan-400 font-semibold'
                            : 'text-amber-300 font-semibold'
                        }
                      >
                        {m.sender}:{' '}
                      </span>
                      <span className="text-slate-200">{m.text}</span>
                    </div>
                  ))
                )}
              </div>
              <form onSubmit={handleChatSubmit} className="flex gap-2">
                <input
                  type="text"
                  maxLength={140}
                  value={chatDraft}
                  onChange={(e) => setChatDraft(e.target.value)}
                  placeholder="Message lobby..."
                  className="flex-1 px-3 py-1.5 rounded-lg bg-slate-950 border border-white/15 focus:border-cyan-400 focus:outline-none text-xs text-white"
                />
                <button
                  type="submit"
                  className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-white/10 text-xs font-semibold text-white flex items-center gap-1 cursor-pointer"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>Send</span>
                </button>
              </form>
            </div>
          </div>

          {/* Host Controls / Ready CTA */}
          <div className="lg:col-span-5 bg-slate-900/75 border border-white/10 rounded-xl p-4 flex flex-col justify-between gap-4">
            <div className="space-y-3">
              <div className="text-xs font-semibold text-slate-300">
                {isHost ? 'Host Match Settings' : 'Match Configuration'}
              </div>

              <div>
                <label className="block text-[11px] text-slate-400 mb-1">Game Mode</label>
                <select
                  disabled={!isHost}
                  value={currentRoom.mode}
                  onChange={(e) => onUpdateRoom({ mode: e.target.value as GameMode })}
                  className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-white/15 text-xs font-semibold text-white disabled:opacity-65"
                >
                  {GAME_MODES.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] text-slate-400 mb-1">Arena Map</label>
                <select
                  disabled={!isHost}
                  value={currentRoom.mapId}
                  onChange={(e) => onUpdateRoom({ mapId: e.target.value as MapId })}
                  className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-white/15 text-xs font-semibold text-white disabled:opacity-65"
                >
                  {MAP_CATALOG.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name} ({m.paletteLabel})
                    </option>
                  ))}
                </select>
              </div>

              {isHost && (
                <div className="space-y-2 pt-1">
                  <div className="flex items-center justify-between text-xs text-slate-300">
                    <span>AI Bot Backfill</span>
                    <button
                      type="button"
                      onClick={() => onUpdateRoom({ botBackfill: !currentRoom.botBackfill })}
                      className={`px-3 py-1 rounded text-[11px] font-semibold cursor-pointer ${
                        currentRoom.botBackfill
                          ? 'bg-cyan-500 text-slate-950'
                          : 'bg-slate-800 text-slate-300 border border-white/10'
                      }`}
                    >
                      {currentRoom.botBackfill ? 'On' : 'Off'}
                    </button>
                  </div>
                  <div className="flex items-center justify-between text-xs text-slate-300">
                    <span>Room Visibility</span>
                    <button
                      type="button"
                      onClick={() => onUpdateRoom({ isPrivate: !currentRoom.isPrivate })}
                      className="px-3 py-1 rounded text-[11px] font-semibold bg-slate-800 text-slate-200 border border-white/10 cursor-pointer"
                    >
                      {currentRoom.isPrivate ? 'Private Code' : 'Public Browser'}
                    </button>
                  </div>
                </div>
              )}
            </div>

            {isHost ? (
              <button
                type="button"
                onClick={onStartMatch}
                className="w-full py-3 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-display font-extrabold text-sm tracking-wide flex items-center justify-center gap-2 transition-colors shadow-lg cursor-pointer"
              >
                <Play className="w-4 h-4 fill-slate-950" />
                <span>Launch Online Match</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => onToggleReady(!localPlayer?.ready)}
                className={`w-full py-3 rounded-xl font-display font-extrabold text-sm tracking-wide flex items-center justify-center gap-2 transition-colors cursor-pointer ${
                  localPlayer?.ready
                    ? 'bg-emerald-500 text-slate-950 hover:bg-emerald-400'
                    : 'bg-cyan-500 text-slate-950 hover:bg-cyan-400'
                }`}
              >
                <Shield className="w-4 h-4" />
                <span>{localPlayer?.ready ? 'Ready! Waiting for Host...' : 'Ready Up'}</span>
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }

  // Server Browser + Create Room View
  return (
    <div className="space-y-4">
      {/* Connection & Quick Action Strip */}
      <div className="bg-slate-900/80 border border-white/10 rounded-xl p-3.5 flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 text-xs">
          {connected ? (
            <Wifi className="w-4 h-4 text-emerald-400 shrink-0" />
          ) : (
            <WifiOff className="w-4 h-4 text-amber-400 shrink-0" />
          )}
          <span className={connected ? 'text-emerald-300 font-semibold' : 'text-amber-300 font-semibold'}>
            {connected
              ? 'Multiplayer Server Connected'
              : status === 'connecting'
                ? 'Connecting to Arena Server...'
                : 'Reconnecting to Arena Server...'}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={!connected}
            onClick={() => onQuickMatch(defaultMode, defaultMapId)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-cyan-500 hover:bg-cyan-400 disabled:opacity-50 text-slate-950 font-display font-bold text-xs transition-colors cursor-pointer whitespace-nowrap"
          >
            <Zap className="w-3.5 h-3.5" />
            <span>Quick Match</span>
          </button>

          <form onSubmit={handleJoinSubmit} className="flex items-center gap-1.5">
            <input
              type="text"
              maxLength={6}
              value={joinCode}
              onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
              placeholder="CODE"
              className="w-24 px-2.5 py-2 rounded-lg bg-slate-950 border border-white/15 focus:border-cyan-400 focus:outline-none text-xs font-mono-num font-bold text-white uppercase tracking-wider"
            />
            <button
              type="submit"
              disabled={!connected || joinCode.trim().length < 3}
              className="px-3 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-50 border border-white/10 text-xs font-semibold text-white cursor-pointer whitespace-nowrap"
            >
              Join Code
            </button>
          </form>

          <button
            type="button"
            disabled={!connected}
            onClick={onRefreshRooms}
            className="p-2 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-50 border border-white/10 text-slate-300 hover:text-white cursor-pointer"
            title="Refresh Lobbies"
          >
            <RefreshCw className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {errorMessage && (
        <div className="px-3.5 py-2 rounded-lg bg-rose-500/15 border border-rose-400/35 text-xs text-rose-200">
          {errorMessage}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Public Server Browser */}
        <div className="lg:col-span-7 bg-slate-900/75 border border-white/10 rounded-xl p-4 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-xs font-semibold text-slate-300">
              <Globe className="w-4 h-4 text-cyan-400" />
              <span>Public Arena Lobbies ({rooms.length})</span>
            </div>
            <span className="text-[11px] text-slate-400">Live WebSocket Rooms</span>
          </div>

          {rooms.length === 0 ? (
            <div className="rounded-xl bg-slate-950/70 border border-white/8 p-8 text-center space-y-2">
              <div className="text-sm font-bold text-white">No Public Lobbies Open Yet</div>
              <p className="text-xs text-slate-400 max-w-xs mx-auto">
                Click Quick Match or create your own lobby on the right, then share the 4-character Room Code with friends.
              </p>
            </div>
          ) : (
            <div className="space-y-2">
              {rooms.map((room) => {
                const modeLabel = GAME_MODE_MAP[room.mode]?.shortLabel ?? room.mode;
                const mapName =
                  MAP_CATALOG.find((m) => m.id === room.mapId)?.name ?? room.mapId;
                const full = room.playerCount >= room.maxPlayers;
                return (
                  <div
                    key={room.code}
                    className="flex items-center justify-between gap-3 px-3.5 py-3 rounded-lg bg-slate-950/75 border border-white/10 hover:border-cyan-400/40 transition-colors"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-bold text-white truncate">
                          {room.name}
                        </span>
                        <span className="font-mono-num text-[11px] font-bold text-cyan-300">
                          #{room.code}
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-400 mt-0.5">
                        {modeLabel} · {mapName} · Host: {room.hostCallsign} ·{' '}
                        <span className={room.status === 'playing' ? 'text-amber-300' : 'text-emerald-300'}>
                          {room.status === 'playing' ? 'In Match' : 'Waiting'}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center gap-3 shrink-0">
                      <span className="text-xs font-mono-num font-bold text-slate-300">
                        {room.playerCount}/{room.maxPlayers}
                      </span>
                      <button
                        type="button"
                        disabled={!connected || full}
                        onClick={() => onJoinRoom(room.code)}
                        className="px-3 py-1.5 rounded-lg bg-cyan-500 hover:bg-cyan-400 disabled:opacity-40 text-slate-950 font-bold text-xs transition-colors cursor-pointer"
                      >
                        {full ? 'Full' : 'Join'}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Host New Room Form */}
        <form
          onSubmit={handleCreateSubmit}
          className="lg:col-span-5 bg-slate-900/75 border border-white/10 rounded-xl p-4 space-y-3"
        >
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-300">
            <Plus className="w-4 h-4 text-amber-400" />
            <span>Host New Online Room</span>
          </div>

          <div>
            <label className="block text-[11px] text-slate-400 mb-1">Room Name</label>
            <input
              type="text"
              maxLength={28}
              value={roomName}
              onChange={(e) => setRoomName(e.target.value)}
              placeholder="e.g. Friday Night Scrim"
              className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-white/15 focus:border-amber-400 focus:outline-none text-xs text-white"
            />
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="block text-[11px] text-slate-400 mb-1">Mode</label>
              <select
                value={createMode}
                onChange={(e) => setCreateMode(e.target.value as GameMode)}
                className="w-full px-2.5 py-2 rounded-lg bg-slate-950 border border-white/15 text-xs font-semibold text-white"
              >
                {GAME_MODES.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.shortLabel}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[11px] text-slate-400 mb-1">Map</label>
              <select
                value={createMap}
                onChange={(e) => setCreateMap(e.target.value as MapId)}
                className="w-full px-2.5 py-2 rounded-lg bg-slate-950 border border-white/15 text-xs font-semibold text-white"
              >
                {MAP_CATALOG.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <div className="flex justify-between text-[11px] text-slate-400 mb-1">
              <span>Max Players</span>
              <span className="font-mono-num text-amber-300 font-bold">{maxPlayers}</span>
            </div>
            <input
              type="range"
              min={2}
              max={10}
              step={1}
              value={maxPlayers}
              onChange={(e) => setMaxPlayers(parseInt(e.target.value, 10))}
              className="w-full accent-amber-500 cursor-pointer"
            />
          </div>

          <div className="grid grid-cols-2 gap-2 pt-0.5">
            <button
              type="button"
              onClick={() => setIsPrivate((v) => !v)}
              className={`flex items-center justify-center gap-1.5 py-2 rounded-lg border text-[11px] font-semibold cursor-pointer transition-colors ${
                isPrivate
                  ? 'bg-amber-500/20 border-amber-400/50 text-amber-200'
                  : 'bg-slate-950 border-white/10 text-slate-300 hover:border-white/25'
              }`}
            >
              {isPrivate ? <Lock className="w-3.5 h-3.5" /> : <Globe className="w-3.5 h-3.5" />}
              <span>{isPrivate ? 'Private Room' : 'Public Room'}</span>
            </button>

            <button
              type="button"
              onClick={() => setBotBackfill((v) => !v)}
              className={`flex items-center justify-center gap-1.5 py-2 rounded-lg border text-[11px] font-semibold cursor-pointer transition-colors ${
                botBackfill
                  ? 'bg-cyan-500/20 border-cyan-400/50 text-cyan-200'
                  : 'bg-slate-950 border-white/10 text-slate-300 hover:border-white/25'
              }`}
            >
              <span>Bots: {botBackfill ? 'Fill' : 'Off'}</span>
            </button>
          </div>

          <button
            type="submit"
            disabled={!connected}
            className="w-full py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-slate-950 font-display font-extrabold text-xs tracking-wide transition-colors cursor-pointer"
          >
            Create Online Lobby
          </button>
        </form>
      </div>
    </div>
  );
};
