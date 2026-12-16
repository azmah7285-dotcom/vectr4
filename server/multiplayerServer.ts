import crypto from 'node:crypto';
import type { WebSocket, WebSocketServer } from 'ws';

interface WeaponDamageSpec {
  damage: number;
  headshotMult: number;
}

const WEAPON_DAMAGE: Record<string, WeaponDamageSpec> = {
  ak47: { damage: 28, headshotMult: 1.65 },
  smg: { damage: 17, headshotMult: 1.5 },
  burst: { damage: 24, headshotMult: 1.6 },
  scar: { damage: 34, headshotMult: 1.7 },
  lmg: { damage: 22, headshotMult: 1.5 },
  minigun: { damage: 14, headshotMult: 1.4 },
  shawty: { damage: 18, headshotMult: 1.35 },
  sniper: { damage: 88, headshotMult: 2.2 },
  rpg: { damage: 95, headshotMult: 1.1 },
  gl: { damage: 76, headshotMult: 1.1 },
  bow: { damage: 72, headshotMult: 1.9 },
  paintball: { damage: 26, headshotMult: 1.5 },
  pistol: { damage: 25, headshotMult: 1.65 },
  revolver: { damage: 52, headshotMult: 1.95 },
  deagle: { damage: 48, headshotMult: 1.9 },
  duals: { damage: 19, headshotMult: 1.5 },
  uzi: { damage: 15, headshotMult: 1.45 },
  katana: { damage: 68, headshotMult: 1.25 },
  karambit: { damage: 55, headshotMult: 1.35 },
  scythe: { damage: 72, headshotMult: 1.2 },
  doublescythe: { damage: 64, headshotMult: 1.2 },
  waraxe: { damage: 85, headshotMult: 1.2 },
  shield: { damage: 45, headshotMult: 1.1 },
  shuriken: { damage: 42, headshotMult: 1.75 },
  frag: { damage: 92, headshotMult: 1.0 },
  flashbang: { damage: 18, headshotMult: 1.0 },
  smoke: { damage: 10, headshotMult: 1.0 },
};

const VALID_MODES = new Set([
  'ffa',
  'duel1v1',
  'tdm2v2',
  'tdm3v3',
  'tdm',
  'gungame',
  'sniperonly',
  'koth',
  'killconfirmed',
  'ctf',
]);

const TEAM_MODES = new Set([
  'duel1v1',
  'tdm2v2',
  'tdm3v3',
  'tdm',
  'koth',
  'killconfirmed',
  'ctf',
]);

const VALID_MAPS = new Set([
  'circle',
  'backrooms',
  'bigcity',
  'graveyard',
  'factory',
  'bridge',
  'poolrooms',
  'blockarena',
  'lava',
  'construction',
  'docks',
  'station',
  'crossroads',
]);

const MODE_TARGETS: Record<string, { targetScore: number; durationSec: number }> = {
  ffa: { targetScore: 20, durationSec: 240 },
  duel1v1: { targetScore: 10, durationSec: 180 },
  tdm2v2: { targetScore: 20, durationSec: 240 },
  tdm3v3: { targetScore: 30, durationSec: 240 },
  tdm: { targetScore: 35, durationSec: 270 },
  gungame: { targetScore: 16, durationSec: 300 },
  sniperonly: { targetScore: 20, durationSec: 240 },
  koth: { targetScore: 100, durationSec: 240 },
  killconfirmed: { targetScore: 25, durationSec: 240 },
  ctf: { targetScore: 3, durationSec: 300 },
};

const SPAWN_RING: Array<[number, number, number]> = [
  [-16, 1.7, -16],
  [16, 1.7, 16],
  [-16, 1.7, 16],
  [16, 1.7, -16],
  [0, 1.7, -20],
  [0, 1.7, 20],
  [-20, 1.7, 0],
  [20, 1.7, 0],
];

interface ServerPlayer {
  id: string;
  ws: WebSocket;
  callsign: string;
  emblemId: string;
  accentColor: string;
  team: 'blue' | 'red' | 'none';
  weaponId: string;
  weaponSkinId: string;
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
  isSliding: boolean;
  health: number;
  maxHealth: number;
  alive: boolean;
  respawnAt: number;
  kills: number;
  deaths: number;
  streak: number;
  gunTier: number;
  ready: boolean;
  roomCode: string | null;
  lastHitAt: number;
}

interface ServerRoom {
  code: string;
  name: string;
  hostId: string;
  mode: string;
  mapId: string;
  maxPlayers: number;
  isPrivate: boolean;
  botBackfill: boolean;
  status: 'waiting' | 'playing' | 'gameover';
  blueScore: number;
  redScore: number;
  targetScore: number;
  timeRemainingSec: number;
  winnerName: string | null;
  players: Map<string, ServerPlayer>;
  dirtySnapshot: boolean;
  killSeq: number;
}

function sanitizeText(raw: unknown, maxLen: number, fallback: string): string {
  if (typeof raw !== 'string') return fallback;
  const cleaned = raw.replace(/[^\w\s\-!?.,:#']/g, '').trim().slice(0, maxLen);
  return cleaned.length > 0 ? cleaned : fallback;
}

function sanitizeHex(raw: unknown, fallback: string): string {
  if (typeof raw === 'string' && /^#[0-9a-fA-F]{6}$/.test(raw)) {
    return raw;
  }
  return fallback;
}

function clampNum(raw: unknown, min: number, max: number, fallback: number): number {
  const n = typeof raw === 'number' && Number.isFinite(raw) ? raw : fallback;
  return Math.max(min, Math.min(max, n));
}

function generateRoomCode(existing: Map<string, ServerRoom>): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  for (let attempt = 0; attempt < 25; attempt++) {
    let code = '';
    for (let i = 0; i < 4; i++) {
      code += alphabet[Math.floor(Math.random() * alphabet.length)];
    }
    if (!existing.has(code)) return code;
  }
  return crypto.randomBytes(2).toString('hex').toUpperCase();
}

function safeSend(ws: WebSocket, payload: unknown): void {
  if (ws.readyState === 1) {
    ws.send(JSON.stringify(payload));
  }
}

export function attachMultiplayerServer(wss: WebSocketServer): void {
  const clients = new Map<string, ServerPlayer>();
  const rooms = new Map<string, ServerRoom>();

  function serializePlayer(p: ServerPlayer, hostId: string) {
    return {
      id: p.id,
      callsign: p.callsign,
      emblemId: p.emblemId,
      accentColor: p.accentColor,
      team: p.team,
      weaponId: p.weaponId,
      weaponSkinId: p.weaponSkinId,
      x: Number(p.x.toFixed(2)),
      y: Number(p.y.toFixed(2)),
      z: Number(p.z.toFixed(2)),
      yaw: Number(p.yaw.toFixed(3)),
      pitch: Number(p.pitch.toFixed(3)),
      isSliding: p.isSliding,
      health: p.health,
      maxHealth: p.maxHealth,
      alive: p.alive,
      kills: p.kills,
      deaths: p.deaths,
      streak: p.streak,
      gunTier: p.gunTier,
      ready: p.ready,
      isHost: p.id === hostId,
    };
  }

  function serializeRoomSummary(room: ServerRoom) {
    const host = room.players.get(room.hostId);
    return {
      code: room.code,
      name: room.name,
      hostCallsign: host?.callsign ?? 'Host',
      mode: room.mode,
      mapId: room.mapId,
      playerCount: room.players.size,
      maxPlayers: room.maxPlayers,
      status: room.status,
      isPrivate: room.isPrivate,
      botBackfill: room.botBackfill,
    };
  }

  function serializeRoomState(room: ServerRoom) {
    return {
      ...serializeRoomSummary(room),
      hostId: room.hostId,
      blueScore: room.blueScore,
      redScore: room.redScore,
      targetScore: room.targetScore,
      timeRemainingSec: room.timeRemainingSec,
      winnerName: room.winnerName,
      players: Array.from(room.players.values()).map((p) =>
        serializePlayer(p, room.hostId),
      ),
    };
  }

  function getPublicRooms() {
    return Array.from(rooms.values())
      .filter((r) => !r.isPrivate)
      .map(serializeRoomSummary);
  }

  function broadcastRoom(room: ServerRoom, message: unknown, excludeId?: string): void {
    for (const p of room.players.values()) {
      if (excludeId && p.id === excludeId) continue;
      safeSend(p.ws, message);
    }
  }

  function broadcastPublicRoomList(): void {
    const list = getPublicRooms();
    for (const client of clients.values()) {
      if (!client.roomCode) {
        safeSend(client.ws, { type: 'rooms:list', rooms: list });
      }
    }
  }

  function assignTeamsForRoom(room: ServerRoom): void {
    const isTeam = TEAM_MODES.has(room.mode);
    let idx = 0;
    for (const p of room.players.values()) {
      p.team = isTeam ? (idx % 2 === 0 ? 'blue' : 'red') : 'none';
      idx++;
    }
  }

  function assignTeamForJoiner(room: ServerRoom): 'blue' | 'red' | 'none' {
    if (!TEAM_MODES.has(room.mode)) return 'none';
    let blue = 0;
    let red = 0;
    for (const p of room.players.values()) {
      if (p.team === 'blue') blue++;
      else if (p.team === 'red') red++;
    }
    return blue <= red ? 'blue' : 'red';
  }

  function leaveCurrentRoom(player: ServerPlayer): void {
    if (!player.roomCode) return;
    const room = rooms.get(player.roomCode);
    player.roomCode = null;
    player.ready = false;
    if (!room) return;

    room.players.delete(player.id);
    if (room.players.size === 0) {
      rooms.delete(room.code);
    } else {
      if (room.hostId === player.id) {
        const nextHost = room.players.values().next().value;
        if (nextHost) room.hostId = nextHost.id;
      }
      broadcastRoom(room, {
        type: 'chat:message',
        sender: 'System',
        text: `${player.callsign} left the lobby.`,
        kind: 'system',
        timestamp: Date.now(),
      });
      broadcastRoom(room, {
        type: 'room:state',
        room: serializeRoomState(room),
      });
    }
    broadcastPublicRoomList();
  }

  function startMatchInRoom(room: ServerRoom): void {
    const cfg = MODE_TARGETS[room.mode] ?? MODE_TARGETS.ffa;
    room.status = 'playing';
    room.blueScore = 0;
    room.redScore = 0;
    room.targetScore = cfg.targetScore;
    room.timeRemainingSec = cfg.durationSec;
    room.winnerName = null;
    assignTeamsForRoom(room);

    let idx = 0;
    for (const p of room.players.values()) {
      const sp = SPAWN_RING[idx % SPAWN_RING.length];
      p.x = sp[0];
      p.y = sp[1];
      p.z = sp[2];
      p.yaw = Math.atan2(-sp[0], -sp[2]);
      p.pitch = 0;
      p.health = p.maxHealth;
      p.alive = true;
      p.respawnAt = 0;
      p.kills = 0;
      p.deaths = 0;
      p.streak = 0;
      p.gunTier = 0;
      p.isSliding = false;
      idx++;
    }

    const roomState = serializeRoomState(room);
    broadcastRoom(room, { type: 'match:started', room: roomState });
    broadcastRoom(room, { type: 'room:state', room: roomState });
    broadcastPublicRoomList();
  }

  function finishMatchInRoom(room: ServerRoom, winnerName: string): void {
    if (room.status !== 'playing') return;
    room.status = 'gameover';
    room.winnerName = winnerName;
    const roomState = serializeRoomState(room);
    broadcastRoom(room, {
      type: 'match:ended',
      winnerName,
      room: roomState,
    });
    broadcastRoom(room, { type: 'room:state', room: roomState });
    broadcastPublicRoomList();
  }

  function joinRoom(player: ServerPlayer, room: ServerRoom): void {
    if (room.players.size >= room.maxPlayers) {
      safeSend(player.ws, { type: 'error', message: 'Room is full.' });
      return;
    }
    leaveCurrentRoom(player);
    player.roomCode = room.code;
    player.team = assignTeamForJoiner(room);
    player.health = player.maxHealth;
    player.alive = true;
    player.kills = 0;
    player.deaths = 0;
    player.streak = 0;
    player.gunTier = 0;
    player.ready = false;

    const sp = SPAWN_RING[room.players.size % SPAWN_RING.length];
    player.x = sp[0];
    player.y = sp[1];
    player.z = sp[2];
    room.players.set(player.id, player);

    const roomState = serializeRoomState(room);
    safeSend(player.ws, { type: 'room:joined', room: roomState });
    broadcastRoom(room, { type: 'room:state', room: roomState });
    broadcastRoom(
      room,
      {
        type: 'chat:message',
        sender: 'System',
        text: `${player.callsign} joined the arena.`,
        kind: 'system',
        timestamp: Date.now(),
      },
    );

    if (room.status === 'playing') {
      safeSend(player.ws, { type: 'match:started', room: roomState });
    }
    broadcastPublicRoomList();
  }

  // 20Hz authoritative movement snapshot broadcast
  const snapshotInterval = setInterval(() => {
    for (const room of rooms.values()) {
      if (room.status !== 'playing' || !room.dirtySnapshot) continue;
      room.dirtySnapshot = false;
      const players = Array.from(room.players.values()).map((p) => ({
        id: p.id,
        x: Number(p.x.toFixed(2)),
        y: Number(p.y.toFixed(2)),
        z: Number(p.z.toFixed(2)),
        yaw: Number(p.yaw.toFixed(3)),
        pitch: Number(p.pitch.toFixed(3)),
        weaponId: p.weaponId,
        weaponSkinId: p.weaponSkinId,
        isSliding: p.isSliding,
        health: p.health,
        maxHealth: p.maxHealth,
        alive: p.alive,
        kills: p.kills,
        deaths: p.deaths,
        streak: p.streak,
        team: p.team,
      }));
      broadcastRoom(room, {
        type: 'players:snapshot',
        blueScore: room.blueScore,
        redScore: room.redScore,
        timeRemainingSec: room.timeRemainingSec,
        players,
      });
    }
  }, 50);

  // 1Hz authoritative match clock & respawn ticker
  const clockInterval = setInterval(() => {
    const now = Date.now();
    for (const room of rooms.values()) {
      if (room.status !== 'playing') continue;

      let respawnedAny = false;
      let idx = 0;
      for (const p of room.players.values()) {
        if (!p.alive && p.respawnAt > 0 && now >= p.respawnAt) {
          const sp = SPAWN_RING[(idx + Math.floor(now / 1000)) % SPAWN_RING.length];
          p.x = sp[0];
          p.y = sp[1];
          p.z = sp[2];
          p.health = p.maxHealth;
          p.alive = true;
          p.respawnAt = 0;
          respawnedAny = true;
          broadcastRoom(room, {
            type: 'player:respawned',
            playerId: p.id,
            x: p.x,
            y: p.y,
            z: p.z,
            health: p.health,
          });
        }
        idx++;
      }

      if (room.timeRemainingSec > 0) {
        room.timeRemainingSec = Math.max(0, room.timeRemainingSec - 1);
      }

      if (respawnedAny) {
        room.dirtySnapshot = true;
      }

      if (room.timeRemainingSec <= 0) {
        let winner = 'Draw';
        if (TEAM_MODES.has(room.mode)) {
          if (room.blueScore > room.redScore) winner = 'Blue Team';
          else if (room.redScore > room.blueScore) winner = 'Crimson Team';
        } else {
          const sorted = Array.from(room.players.values()).sort(
            (a, b) => b.kills - a.kills || a.deaths - b.deaths,
          );
          if (sorted[0]) winner = sorted[0].callsign;
        }
        finishMatchInRoom(room, winner);
      }
    }
  }, 1000);

  wss.on('close', () => {
    clearInterval(snapshotInterval);
    clearInterval(clockInterval);
  });

  wss.on('connection', (ws: WebSocket) => {
    const id = `p_${crypto.randomBytes(6).toString('hex')}`;
    const player: ServerPlayer = {
      id,
      ws,
      callsign: `Pilot-${id.slice(-4).toUpperCase()}`,
      emblemId: 'crosshair',
      accentColor: '#38bdf8',
      team: 'none',
      weaponId: 'ak47',
      weaponSkinId: 'default',
      x: 0,
      y: 1.7,
      z: 0,
      yaw: 0,
      pitch: 0,
      isSliding: false,
      health: 100,
      maxHealth: 100,
      alive: true,
      respawnAt: 0,
      kills: 0,
      deaths: 0,
      streak: 0,
      gunTier: 0,
      ready: false,
      roomCode: null,
      lastHitAt: 0,
    };

    clients.set(id, player);
    safeSend(ws, {
      type: 'welcome',
      clientId: id,
      rooms: getPublicRooms(),
    });

    ws.on('message', (rawBuf) => {
      let msg: Record<string, unknown>;
      try {
        msg = JSON.parse(String(rawBuf)) as Record<string, unknown>;
      } catch {
        return;
      }

      const type = msg.type;
      if (typeof type !== 'string') return;

      if (type === 'hello') {
        player.callsign = sanitizeText(msg.callsign, 16, player.callsign);
        player.emblemId = sanitizeText(msg.emblemId, 24, player.emblemId);
        player.accentColor = sanitizeHex(msg.accentColor, player.accentColor);
        if (typeof msg.weaponId === 'string' && WEAPON_DAMAGE[msg.weaponId]) {
          player.weaponId = msg.weaponId;
        }
        if (typeof msg.weaponSkinId === 'string') {
          player.weaponSkinId = msg.weaponSkinId.slice(0, 24);
        }
        if (player.roomCode) {
          const room = rooms.get(player.roomCode);
          if (room) {
            broadcastRoom(room, {
              type: 'room:state',
              room: serializeRoomState(room),
            });
          }
        }
        return;
      }

      if (type === 'rooms:list') {
        safeSend(ws, { type: 'rooms:list', rooms: getPublicRooms() });
        return;
      }

      if (type === 'room:create') {
        const mode =
          typeof msg.mode === 'string' && VALID_MODES.has(msg.mode)
            ? msg.mode
            : 'ffa';
        const mapId =
          typeof msg.mapId === 'string' && VALID_MAPS.has(msg.mapId)
            ? msg.mapId
            : 'circle';
        const maxPlayers = Math.round(clampNum(msg.maxPlayers, 2, 10, 8));
        const isPrivate = Boolean(msg.isPrivate);
        const botBackfill = msg.botBackfill !== false;
        const name = sanitizeText(msg.name, 28, `${player.callsign}'s Arena`);
        const code = generateRoomCode(rooms);
        const cfg = MODE_TARGETS[mode] ?? MODE_TARGETS.ffa;

        const room: ServerRoom = {
          code,
          name,
          hostId: player.id,
          mode,
          mapId,
          maxPlayers,
          isPrivate,
          botBackfill,
          status: 'waiting',
          blueScore: 0,
          redScore: 0,
          targetScore: cfg.targetScore,
          timeRemainingSec: cfg.durationSec,
          winnerName: null,
          players: new Map(),
          dirtySnapshot: false,
          killSeq: 0,
        };
        rooms.set(code, room);
        joinRoom(player, room);
        return;
      }

      if (type === 'room:join') {
        const rawCode =
          typeof msg.code === 'string' ? msg.code.trim().toUpperCase() : '';
        const room = rooms.get(rawCode);
        if (!room) {
          safeSend(ws, {
            type: 'error',
            message: `Room ${rawCode || '?'} not found.`,
          });
          return;
        }
        joinRoom(player, room);
        return;
      }

      if (type === 'room:quick_match') {
        const openPublic = Array.from(rooms.values()).find(
          (r) =>
            !r.isPrivate &&
            r.players.size < r.maxPlayers &&
            r.status !== 'gameover',
        );
        if (openPublic) {
          joinRoom(player, openPublic);
          return;
        }

        const mode =
          typeof msg.mode === 'string' && VALID_MODES.has(msg.mode)
            ? msg.mode
            : 'ffa';
        const mapId =
          typeof msg.mapId === 'string' && VALID_MAPS.has(msg.mapId)
            ? msg.mapId
            : 'circle';
        const code = generateRoomCode(rooms);
        const cfg = MODE_TARGETS[mode] ?? MODE_TARGETS.ffa;
        const room: ServerRoom = {
          code,
          name: `VECTR Public #${code}`,
          hostId: player.id,
          mode,
          mapId,
          maxPlayers: 8,
          isPrivate: false,
          botBackfill: true,
          status: 'waiting',
          blueScore: 0,
          redScore: 0,
          targetScore: cfg.targetScore,
          timeRemainingSec: cfg.durationSec,
          winnerName: null,
          players: new Map(),
          dirtySnapshot: false,
          killSeq: 0,
        };
        rooms.set(code, room);
        joinRoom(player, room);
        return;
      }

      if (type === 'room:leave') {
        leaveCurrentRoom(player);
        safeSend(ws, { type: 'room:left', rooms: getPublicRooms() });
        return;
      }

      if (!player.roomCode) return;
      const room = rooms.get(player.roomCode);
      if (!room) return;

      if (type === 'room:update') {
        if (room.hostId !== player.id) return;
        if (typeof msg.mode === 'string' && VALID_MODES.has(msg.mode)) {
          room.mode = msg.mode;
          const cfg = MODE_TARGETS[room.mode] ?? MODE_TARGETS.ffa;
          room.targetScore = cfg.targetScore;
          room.timeRemainingSec = cfg.durationSec;
          assignTeamsForRoom(room);
        }
        if (typeof msg.mapId === 'string' && VALID_MAPS.has(msg.mapId)) {
          room.mapId = msg.mapId;
        }
        if (typeof msg.maxPlayers === 'number') {
          room.maxPlayers = Math.round(
            clampNum(msg.maxPlayers, Math.max(2, room.players.size), 10, room.maxPlayers),
          );
        }
        if (typeof msg.botBackfill === 'boolean') {
          room.botBackfill = msg.botBackfill;
        }
        if (typeof msg.isPrivate === 'boolean') {
          room.isPrivate = msg.isPrivate;
        }
        broadcastRoom(room, { type: 'room:state', room: serializeRoomState(room) });
        broadcastPublicRoomList();
        return;
      }

      if (type === 'room:ready') {
        player.ready = Boolean(msg.ready);
        broadcastRoom(room, { type: 'room:state', room: serializeRoomState(room) });
        return;
      }

      if (type === 'room:start') {
        if (room.hostId !== player.id) return;
        startMatchInRoom(room);
        return;
      }

      if (type === 'chat:send') {
        const text = sanitizeText(msg.text, 140, '');
        if (!text) return;
        broadcastRoom(room, {
          type: 'chat:message',
          sender: player.callsign,
          text,
          kind: 'player',
          timestamp: Date.now(),
        });
        return;
      }

      if (type === 'player:state') {
        if (room.status !== 'playing') return;
        player.x = clampNum(msg.x, -160, 160, player.x);
        player.y = clampNum(msg.y, -20, 80, player.y);
        player.z = clampNum(msg.z, -160, 160, player.z);
        player.yaw = clampNum(msg.yaw, -Math.PI * 4, Math.PI * 4, player.yaw);
        player.pitch = clampNum(msg.pitch, -1.6, 1.6, player.pitch);
        player.isSliding = Boolean(msg.isSliding);
        if (typeof msg.weaponId === 'string' && WEAPON_DAMAGE[msg.weaponId]) {
          player.weaponId = msg.weaponId;
        }
        if (typeof msg.weaponSkinId === 'string') {
          player.weaponSkinId = msg.weaponSkinId.slice(0, 24);
        }
        room.dirtySnapshot = true;
        return;
      }

      if (type === 'combat:shot') {
        if (room.status !== 'playing' || !player.alive) return;
        const weaponId =
          typeof msg.weaponId === 'string' && WEAPON_DAMAGE[msg.weaponId]
            ? msg.weaponId
            : player.weaponId;
        const origin = Array.isArray(msg.origin) ? msg.origin.slice(0, 3) : [player.x, player.y, player.z];
        const target = Array.isArray(msg.target) ? msg.target.slice(0, 3) : [player.x, player.y, player.z];
        broadcastRoom(
          room,
          {
            type: 'combat:shot',
            shooterId: player.id,
            weaponId,
            origin,
            target,
            tracerColor: typeof msg.tracerColor === 'string' ? msg.tracerColor.slice(0, 16) : undefined,
          },
          player.id,
        );
        return;
      }

      if (type === 'combat:hit') {
        if (room.status !== 'playing' || !player.alive) return;
        const now = Date.now();
        if (now - player.lastHitAt < 25) return; // Basic anti-flood rate guard
        player.lastHitAt = now;

        const targetId = typeof msg.targetId === 'string' ? msg.targetId : '';
        if (!targetId || targetId === player.id) return;
        const victim = room.players.get(targetId);
        if (!victim || !victim.alive) return;

        // Prevent friendly fire in team modes
        if (TEAM_MODES.has(room.mode) && player.team !== 'none' && player.team === victim.team) {
          return;
        }

        const weaponId =
          typeof msg.weaponId === 'string' && WEAPON_DAMAGE[msg.weaponId]
            ? msg.weaponId
            : player.weaponId;
        const spec = WEAPON_DAMAGE[weaponId] ?? WEAPON_DAMAGE.ak47;
        const headshot = Boolean(msg.headshot);
        const damage = Math.round(spec.damage * (headshot ? spec.headshotMult : 1));

        victim.health = Math.max(0, victim.health - damage);
        room.dirtySnapshot = true;

        broadcastRoom(room, {
          type: 'combat:damaged',
          attackerId: player.id,
          victimId: victim.id,
          damage,
          health: victim.health,
          headshot,
          weaponId,
          attackerPos: [player.x, player.y, player.z],
        });

        if (victim.health <= 0) {
          victim.alive = false;
          victim.deaths += 1;
          victim.streak = 0;
          victim.respawnAt = now + 2200;

          player.kills += 1;
          player.streak += 1;
          if (room.mode === 'gungame') {
            player.gunTier += 1;
          }

          if (TEAM_MODES.has(room.mode)) {
            if (player.team === 'blue') room.blueScore += 1;
            else if (player.team === 'red') room.redScore += 1;
          }

          room.killSeq += 1;
          broadcastRoom(room, {
            type: 'combat:kill',
            seq: room.killSeq,
            killerId: player.id,
            killerName: player.callsign,
            victimId: victim.id,
            victimName: victim.callsign,
            weaponId,
            headshot,
            blueScore: room.blueScore,
            redScore: room.redScore,
            killerKills: player.kills,
            killerStreak: player.streak,
            victimDeaths: victim.deaths,
            respawnDelaySec: 2.2,
          });

          // Check match victory condition
          if (TEAM_MODES.has(room.mode)) {
            if (room.blueScore >= room.targetScore) {
              finishMatchInRoom(room, 'Blue Team');
            } else if (room.redScore >= room.targetScore) {
              finishMatchInRoom(room, 'Crimson Team');
            }
          } else if (player.kills >= room.targetScore) {
            finishMatchInRoom(room, player.callsign);
          }
        }
      }
    });

    ws.on('close', () => {
      leaveCurrentRoom(player);
      clients.delete(id);
    });

    ws.on('error', () => {
      leaveCurrentRoom(player);
      clients.delete(id);
    });
  });
}
