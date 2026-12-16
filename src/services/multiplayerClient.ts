import type {
  GameMode,
  MapId,
  MultiplayerPlayerState,
  MultiplayerRoomState,
  MultiplayerRoomSummary,
  PlayerEmblemId,
  WeaponId,
  WeaponSkinId,
} from '../types/game';

export type ConnectionStatus = 'connecting' | 'connected' | 'disconnected';

export interface PlayerSnapshotDelta {
  id: string;
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
  weaponId: WeaponId;
  weaponSkinId?: WeaponSkinId;
  isSliding: boolean;
  health: number;
  maxHealth: number;
  alive: boolean;
  kills: number;
  deaths: number;
  streak: number;
  team: 'blue' | 'red' | 'none';
}

export interface SnapshotEvent {
  blueScore: number;
  redScore: number;
  timeRemainingSec: number;
  players: PlayerSnapshotDelta[];
}

export interface RemoteShotEvent {
  shooterId: string;
  weaponId: WeaponId;
  origin: [number, number, number];
  target: [number, number, number];
  tracerColor?: string;
}

export interface RemoteDamagedEvent {
  attackerId: string;
  victimId: string;
  damage: number;
  health: number;
  headshot: boolean;
  weaponId: WeaponId;
  attackerPos: [number, number, number];
}

export interface RemoteKillEvent {
  seq: number;
  killerId: string;
  killerName: string;
  victimId: string;
  victimName: string;
  weaponId: WeaponId;
  headshot: boolean;
  blueScore: number;
  redScore: number;
  killerKills: number;
  killerStreak: number;
  victimDeaths: number;
  respawnDelaySec: number;
}

export interface RemoteRespawnEvent {
  playerId: string;
  x: number;
  y: number;
  z: number;
  health: number;
}

export interface RemoteChatEvent {
  sender: string;
  text: string;
  kind: 'player' | 'system';
  timestamp: number;
}

export interface MultiplayerClientHandlers {
  onStatusChange?: (status: ConnectionStatus) => void;
  onWelcome?: (clientId: string, rooms: MultiplayerRoomSummary[]) => void;
  onRoomsList?: (rooms: MultiplayerRoomSummary[]) => void;
  onRoomState?: (room: MultiplayerRoomState | null) => void;
  onMatchStarted?: (room: MultiplayerRoomState) => void;
  onMatchEnded?: (winnerName: string, room: MultiplayerRoomState) => void;
  onSnapshot?: (snapshot: SnapshotEvent) => void;
  onRemoteShot?: (shot: RemoteShotEvent) => void;
  onRemoteDamaged?: (dmg: RemoteDamagedEvent) => void;
  onRemoteKill?: (kill: RemoteKillEvent) => void;
  onRemoteRespawn?: (respawn: RemoteRespawnEvent) => void;
  onChatMessage?: (msg: RemoteChatEvent) => void;
  onError?: (message: string) => void;
}

export interface IdentityHelloPayload {
  callsign: string;
  emblemId: PlayerEmblemId;
  accentColor: string;
  weaponId: WeaponId;
  weaponSkinId?: WeaponSkinId;
}

export class MultiplayerClient {
  private ws: WebSocket | null = null;
  private handlers: MultiplayerClientHandlers;
  private reconnectTimer: number | null = null;
  private disposed = false;
  private status: ConnectionStatus = 'disconnected';
  private clientId: string | null = null;
  private lastIdentity: IdentityHelloPayload | null = null;
  private currentRoom: MultiplayerRoomState | null = null;

  constructor(handlers: MultiplayerClientHandlers) {
    this.handlers = handlers;
  }

  public getClientId(): string | null {
    return this.clientId;
  }

  public getStatus(): ConnectionStatus {
    return this.status;
  }

  public getCurrentRoom(): MultiplayerRoomState | null {
    return this.currentRoom;
  }

  public connect(identity?: IdentityHelloPayload): void {
    if (identity) {
      this.lastIdentity = identity;
    }
    if (this.ws && (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING)) {
      if (identity && this.ws.readyState === WebSocket.OPEN) {
        this.sendHello(identity);
      }
      return;
    }

    this.disposed = false;
    this.setStatus('connecting');

    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const wsUrl = `${protocol}//${window.location.host}/ws`;

    try {
      const ws = new WebSocket(wsUrl);
      this.ws = ws;

      ws.onopen = () => {
        if (this.disposed) {
          ws.close();
          return;
        }
        this.setStatus('connected');
        if (this.lastIdentity) {
          this.sendHello(this.lastIdentity);
        }
        this.requestRoomList();
      };

      ws.onmessage = (event) => {
        let msg: Record<string, unknown>;
        try {
          msg = JSON.parse(String(event.data)) as Record<string, unknown>;
        } catch {
          return;
        }
        this.handleMessage(msg);
      };

      ws.onclose = () => {
        if (this.ws === ws) {
          this.ws = null;
        }
        this.setStatus('disconnected');
        if (!this.disposed) {
          this.scheduleReconnect();
        }
      };

      ws.onerror = () => {
        // onclose will trigger reconnect cleanly
      };
    } catch {
      this.setStatus('disconnected');
      this.scheduleReconnect();
    }
  }

  private scheduleReconnect(): void {
    if (this.reconnectTimer !== null || this.disposed) return;
    this.reconnectTimer = window.setTimeout(() => {
      this.reconnectTimer = null;
      if (!this.disposed) {
        this.connect();
      }
    }, 2200);
  }

  private setStatus(next: ConnectionStatus): void {
    if (this.status === next) return;
    this.status = next;
    this.handlers.onStatusChange?.(next);
  }

  private send(payload: unknown): void {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(payload));
    }
  }

  private handleMessage(msg: Record<string, unknown>): void {
    const type = msg.type;
    if (type === 'welcome') {
      this.clientId = String(msg.clientId || '');
      const rooms = Array.isArray(msg.rooms) ? (msg.rooms as MultiplayerRoomSummary[]) : [];
      this.handlers.onWelcome?.(this.clientId, rooms);
      return;
    }
    if (type === 'rooms:list') {
      const rooms = Array.isArray(msg.rooms) ? (msg.rooms as MultiplayerRoomSummary[]) : [];
      this.handlers.onRoomsList?.(rooms);
      return;
    }
    if (type === 'room:joined' || type === 'room:state') {
      const room = (msg.room as MultiplayerRoomState) ?? null;
      this.currentRoom = room;
      this.handlers.onRoomState?.(room);
      return;
    }
    if (type === 'room:left') {
      this.currentRoom = null;
      this.handlers.onRoomState?.(null);
      if (Array.isArray(msg.rooms)) {
        this.handlers.onRoomsList?.(msg.rooms as MultiplayerRoomSummary[]);
      }
      return;
    }
    if (type === 'match:started') {
      const room = msg.room as MultiplayerRoomState;
      this.currentRoom = room;
      this.handlers.onMatchStarted?.(room);
      return;
    }
    if (type === 'match:ended') {
      const room = msg.room as MultiplayerRoomState;
      this.currentRoom = room;
      this.handlers.onMatchEnded?.(String(msg.winnerName || 'Winner'), room);
      return;
    }
    if (type === 'players:snapshot') {
      const snapshot: SnapshotEvent = {
        blueScore: Number(msg.blueScore) || 0,
        redScore: Number(msg.redScore) || 0,
        timeRemainingSec: Number(msg.timeRemainingSec) || 0,
        players: Array.isArray(msg.players) ? (msg.players as PlayerSnapshotDelta[]) : [],
      };
      if (this.currentRoom) {
        const byId = new Map<string, PlayerSnapshotDelta>(
          snapshot.players.map((p) => [p.id, p]),
        );
        const mergedPlayers: MultiplayerPlayerState[] = this.currentRoom.players.map((p) => {
          const delta = byId.get(p.id);
          return delta ? { ...p, ...delta } : p;
        });
        this.currentRoom = {
          ...this.currentRoom,
          blueScore: snapshot.blueScore,
          redScore: snapshot.redScore,
          timeRemainingSec: snapshot.timeRemainingSec,
          players: mergedPlayers,
        };
      }
      this.handlers.onSnapshot?.(snapshot);
      return;
    }
    if (type === 'combat:shot') {
      this.handlers.onRemoteShot?.({
        shooterId: String(msg.shooterId || ''),
        weaponId: (msg.weaponId || 'ak47') as WeaponId,
        origin: (msg.origin as [number, number, number]) || [0, 0, 0],
        target: (msg.target as [number, number, number]) || [0, 0, 0],
        tracerColor: typeof msg.tracerColor === 'string' ? msg.tracerColor : undefined,
      });
      return;
    }
    if (type === 'combat:damaged') {
      this.handlers.onRemoteDamaged?.({
        attackerId: String(msg.attackerId || ''),
        victimId: String(msg.victimId || ''),
        damage: Number(msg.damage) || 0,
        health: Number(msg.health) || 0,
        headshot: Boolean(msg.headshot),
        weaponId: (msg.weaponId || 'ak47') as WeaponId,
        attackerPos: (msg.attackerPos as [number, number, number]) || [0, 0, 0],
      });
      return;
    }
    if (type === 'combat:kill') {
      this.handlers.onRemoteKill?.({
        seq: Number(msg.seq) || Date.now(),
        killerId: String(msg.killerId || ''),
        killerName: String(msg.killerName || 'Player'),
        victimId: String(msg.victimId || ''),
        victimName: String(msg.victimName || 'Player'),
        weaponId: (msg.weaponId || 'ak47') as WeaponId,
        headshot: Boolean(msg.headshot),
        blueScore: Number(msg.blueScore) || 0,
        redScore: Number(msg.redScore) || 0,
        killerKills: Number(msg.killerKills) || 0,
        killerStreak: Number(msg.killerStreak) || 0,
        victimDeaths: Number(msg.victimDeaths) || 0,
        respawnDelaySec: Number(msg.respawnDelaySec) || 2.2,
      });
      return;
    }
    if (type === 'player:respawned') {
      this.handlers.onRemoteRespawn?.({
        playerId: String(msg.playerId || ''),
        x: Number(msg.x) || 0,
        y: Number(msg.y) || 1.7,
        z: Number(msg.z) || 0,
        health: Number(msg.health) || 100,
      });
      return;
    }
    if (type === 'chat:message') {
      this.handlers.onChatMessage?.({
        sender: String(msg.sender || 'System'),
        text: String(msg.text || ''),
        kind: msg.kind === 'player' ? 'player' : 'system',
        timestamp: Number(msg.timestamp) || Date.now(),
      });
      return;
    }
    if (type === 'error') {
      this.handlers.onError?.(String(msg.message || 'Multiplayer error'));
    }
  }

  public sendHello(identity: IdentityHelloPayload): void {
    this.lastIdentity = identity;
    this.send({ type: 'hello', ...identity });
  }

  public requestRoomList(): void {
    this.send({ type: 'rooms:list' });
  }

  public createRoom(opts: {
    name: string;
    mode: GameMode;
    mapId: MapId;
    maxPlayers: number;
    isPrivate: boolean;
    botBackfill: boolean;
  }): void {
    this.send({ type: 'room:create', ...opts });
  }

  public joinRoom(code: string): void {
    this.send({ type: 'room:join', code: code.trim().toUpperCase() });
  }

  public quickMatch(mode: GameMode, mapId: MapId): void {
    this.send({ type: 'room:quick_match', mode, mapId });
  }

  public leaveRoom(): void {
    this.send({ type: 'room:leave' });
    this.currentRoom = null;
    this.handlers.onRoomState?.(null);
  }

  public updateRoom(opts: {
    mode?: GameMode;
    mapId?: MapId;
    maxPlayers?: number;
    botBackfill?: boolean;
    isPrivate?: boolean;
  }): void {
    this.send({ type: 'room:update', ...opts });
  }

  public setReady(ready: boolean): void {
    this.send({ type: 'room:ready', ready });
  }

  public startMatch(): void {
    this.send({ type: 'room:start' });
  }

  public sendPlayerState(state: {
    x: number;
    y: number;
    z: number;
    yaw: number;
    pitch: number;
    weaponId: WeaponId;
    weaponSkinId?: WeaponSkinId;
    isSliding: boolean;
  }): void {
    this.send({ type: 'player:state', ...state });
  }

  public sendShot(shot: {
    weaponId: WeaponId;
    origin: [number, number, number];
    target: [number, number, number];
    tracerColor?: string;
  }): void {
    this.send({ type: 'combat:shot', ...shot });
  }

  public sendHit(hit: {
    targetId: string;
    weaponId: WeaponId;
    headshot: boolean;
    hitPoint?: [number, number, number];
  }): void {
    this.send({ type: 'combat:hit', ...hit });
  }

  public sendChat(text: string): void {
    this.send({ type: 'chat:send', text });
  }

  public dispose(): void {
    this.disposed = true;
    if (this.reconnectTimer !== null) {
      window.clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.ws) {
      this.ws.close();
      this.ws = null;
    }
  }
}
