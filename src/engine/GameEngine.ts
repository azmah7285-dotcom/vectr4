import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { DEFAULT_CONTROLS, mouseButtonToCode } from '../data/controls';
import {
  cssHexToNumber,
  DEFAULT_CUSTOMIZATION,
  sanitizeCallsign,
} from '../data/customization';
import { COIN_REWARDS } from '../data/economy';
import { GAME_MODE_MAP, isTeamMode } from '../data/gamemodes';
import { WEAPON_SKINS } from '../data/skins';
import { GUN_GAME_LADDER, WEAPON_ORDER, WEAPONS } from '../data/weapons';
import {
  ChatMessage,
  CoinBreakdown,
  ControlAction,
  ControlConfig,
  FloatingDamage,
  GameMode,
  GamePhase,
  HudState,
  KillFeedItem,
  LoadoutSelection,
  MapId,
  MissionEvent,
  MultiplayerRoomState,
  PlayerCustomization,
  PlayerSettings,
  ScoreboardEntry,
  WeaponId,
  WeaponSkinId,
} from '../types/game';
import type {
  PlayerSnapshotDelta,
  RemoteDamagedEvent,
  RemoteKillEvent,
  RemoteRespawnEvent,
  RemoteShotEvent,
} from '../services/multiplayerClient';
import {
  ArenaData,
  buildArena,
  raycastColliders,
  resolveHorizontalCollisions,
  sampleFloorHeight,
} from './arena';
import { soundEngine } from './audio';
import { BotActor, createBotActor, disposeBotActor, updateBots } from './bots';
import { RemotePlayerManager } from './remotePlayers';
import {
  createEmptyInspectPose,
  evaluateWeaponInspect,
  getInspectConfig,
  InspectPose,
} from './weaponInspect';
import { createWeaponViewModel, WeaponViewModel } from './weapons3d';

export interface MultiplayerBridge {
  onLocalState: (state: {
    x: number;
    y: number;
    z: number;
    yaw: number;
    pitch: number;
    weaponId: WeaponId;
    isSliding: boolean;
  }) => void;
  onLocalShot: (shot: {
    weaponId: WeaponId;
    origin: [number, number, number];
    target: [number, number, number];
    tracerColor?: string;
  }) => void;
  onLocalHit: (hit: {
    targetId: string;
    weaponId: WeaponId;
    headshot: boolean;
    hitPoint: [number, number, number];
  }) => void;
  onSendChat: (text: string) => void;
}

interface TracerEffect {
  mesh: THREE.Mesh;
  life: number;
  maxLife: number;
}

interface ParticleBurst {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  life: number;
  maxLife: number;
}

interface ShockwaveRing {
  mesh: THREE.Mesh;
  life: number;
  maxLife: number;
  colorHex: number;
}

interface GlowSpriteFx {
  sprite: THREE.Sprite;
  life: number;
  maxLife: number;
  startScale: number;
  endScale: number;
}

type ProjectileKind =
  | 'rpg'
  | 'gl'
  | 'bow'
  | 'paintball'
  | 'shuriken'
  | 'frag'
  | 'flashbang'
  | 'smoke'
  | 'scythe_throw';

interface SmokeCloudFx {
  group: THREE.Group;
  pos: THREE.Vector3;
  radius: number;
  life: number;
  maxLife: number;
}

interface CoinDrop {
  mesh: THREE.Group;
  pos: THREE.Vector3;
  velY: number;
  life: number;
  value: number;
}

interface DogTagDrop {
  mesh: THREE.Group;
  pos: THREE.Vector3;
  team: 'blue' | 'red';
  life: number;
}

interface ShellCasing {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  rotVel: THREE.Vector3;
  life: number;
}

const BALLISTIC_SHELL_WEAPONS = new Set<WeaponId>([
  'ak47',
  'scar',
  'smg',
  'burst',
  'lmg',
  'minigun',
  'shawty',
  'sniper',
  'pistol',
  'deagle',
  'duals',
  'uzi',
]);

interface ActiveProjectile {
  kind: ProjectileKind;
  weaponId: WeaponId;
  mesh: THREE.Mesh;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  gravity: number;
  bouncesLeft: number;
  damage: number;
  headshotMult: number;
  splashRadius: number;
  knockback: number;
  colorHex: number;
  ownerId: string;
  ownerName: string;
  ownerIsPlayer: boolean;
  team: 'blue' | 'red' | 'none';
  life: number;
  boomerangElapsed?: number;
  boomerangReturning?: boolean;
  hitIds?: Set<string>;
  fromSuper?: boolean;
}

const _vecA = new THREE.Vector3();
const _vecB = new THREE.Vector3();
const _vecC = new THREE.Vector3();
const _rayDir = new THREE.Vector3();
const _quat = new THREE.Quaternion();
const _euler = new THREE.Euler(0, 0, 0, 'YXZ');

const PAINTBALL_COLORS = [0xec4899, 0x22d3ee, 0xa3e635, 0xfacc15, 0xa855f7];

const STREAK_LABELS: Record<number, string> = {
  2: 'DOUBLE KILL',
  3: 'TRIPLE KILL',
  4: 'MEGA KILL',
  5: 'RAMPAGE',
  6: 'UNSTOPPABLE',
  8: 'GODLIKE',
};

export class GameEngine {
  private container: HTMLElement;
  private onHudUpdate: (hud: HudState) => void;
  private onCoinsEarned?: (delta: number) => void;
  private onMissionEvent?: (event: MissionEvent) => void;

  private isSoftwareGl: boolean;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private weaponGroupRoot: THREE.Group;
  private pmremEnv: THREE.Texture;

  private keyLight: THREE.DirectionalLight;
  private hemiLight: THREE.HemisphereLight;
  private rimLight: THREE.DirectionalLight;

  private arena: ArenaData | null = null;
  private bots: BotActor[] = [];
  private viewModels: Partial<Record<WeaponId, WeaponViewModel>> = {};
  private tracers: TracerEffect[] = [];
  private particles: ParticleBurst[] = [];
  private shockwaves: ShockwaveRing[] = [];
  private glowSprites: GlowSpriteFx[] = [];
  private smokeClouds: SmokeCloudFx[] = [];
  private projectiles: ActiveProjectile[] = [];
  private coinDrops: CoinDrop[] = [];
  private shells: ShellCasing[] = [];

  private glowSpriteTex: THREE.CanvasTexture;
  private tracerGeo = new THREE.CapsuleGeometry(0.024, 0.94, 4, 8);
  private particleGeo = new THREE.SphereGeometry(0.095, 10, 8);
  private rocketGeo = new THREE.CapsuleGeometry(0.11, 0.26, 8, 16);
  private grenadeGeo = new THREE.SphereGeometry(0.17, 16, 12);
  private paintballGeo = new THREE.SphereGeometry(0.115, 14, 12);
  private arrowGeo = new THREE.CapsuleGeometry(0.022, 0.68, 4, 10);
  private shurikenGeo = new THREE.CylinderGeometry(0.19, 0.19, 0.032, 12);
  private scytheThrowGeo = new THREE.TorusGeometry(0.42, 0.068, 10, 22, Math.PI * 1.35);
  private smokeSphereGeo = new THREE.SphereGeometry(1.65, 16, 12);
  private shockwaveGeo = new THREE.RingGeometry(0.4, 0.75, 32);
  private coinGeo = new THREE.CylinderGeometry(0.32, 0.32, 0.08, 24);
  private coinRimGeo = new THREE.TorusGeometry(0.32, 0.055, 10, 24);
  private shellGeo = new THREE.CapsuleGeometry(0.011, 0.026, 4, 8);
  private shellMat = new THREE.MeshPhysicalMaterial({
    color: 0xfbbf24,
    metalness: 0.9,
    roughness: 0.22,
    clearcoat: 0.35,
  });
  private coinCoreMat = new THREE.MeshPhysicalMaterial({
    color: 0xfbbf24,
    emissive: 0xd97706,
    emissiveIntensity: 0.95,
    metalness: 0.88,
    roughness: 0.16,
    clearcoat: 0.75,
    clearcoatRoughness: 0.12,
  });
  private coinRimMat = new THREE.MeshPhysicalMaterial({
    color: 0xfef08a,
    emissive: 0xf59e0b,
    emissiveIntensity: 0.8,
    metalness: 0.92,
    roughness: 0.12,
    clearcoat: 0.85,
    clearcoatRoughness: 0.1,
  });
  private particleMatCache = new Map<number, THREE.MeshBasicMaterial>();

  // Mode Objective 3D State (KOTH, Kill Confirmed, CTF)
  private objectiveStatus: string | null = null;
  private objectiveAccent: 'neutral' | 'blue' | 'red' | 'amber' = 'neutral';
  private hillGroup: THREE.Group | null = null;
  private hillRingMat: THREE.MeshBasicMaterial | null = null;
  private hillBeamMat: THREE.MeshBasicMaterial | null = null;
  private hillPos = new THREE.Vector3(0, 0, 0);
  private hillRadius = 6.2;
  private hillOwner: 'neutral' | 'blue' | 'red' | 'contested' = 'neutral';
  private blueHillAcc = 0;
  private redHillAcc = 0;
  private hillCoinAcc = 0;

  private dogTags: DogTagDrop[] = [];
  private dogTagGeo = new THREE.SphereGeometry(0.36, 16, 12);
  private dogTagRingGeo = new THREE.TorusGeometry(0.54, 0.062, 10, 24);
  private blueTagMat = new THREE.MeshPhysicalMaterial({
    color: 0x38bdf8,
    emissive: 0x0284c7,
    emissiveIntensity: 1.05,
    metalness: 0.65,
    roughness: 0.18,
    clearcoat: 0.85,
    clearcoatRoughness: 0.12,
  });
  private redTagMat = new THREE.MeshPhysicalMaterial({
    color: 0xfb7185,
    emissive: 0xe11d48,
    emissiveIntensity: 1.05,
    metalness: 0.65,
    roughness: 0.18,
    clearcoat: 0.85,
    clearcoatRoughness: 0.12,
  });

  private blueFlagBase = new THREE.Vector3();
  private redFlagBase = new THREE.Vector3();
  private blueFlagPos = new THREE.Vector3();
  private redFlagPos = new THREE.Vector3();
  private blueFlagGroup: THREE.Group | null = null;
  private redFlagGroup: THREE.Group | null = null;
  private blueFlagPedestal: THREE.Group | null = null;
  private redFlagPedestal: THREE.Group | null = null;
  private blueFlagCarrier: string | null = null;
  private redFlagCarrier: string | null = null;
  private blueFlagDroppedTimer = 0;
  private redFlagDroppedTimer = 0;

  // Game state
  private phase: GamePhase = 'lobby';
  private mode: GameMode = 'ffa';
  private mapId: MapId = 'circle';
  private settings: PlayerSettings = {
    sensitivity: 1.0,
    fov: 90,
    volume: 0.65,
    botCount: 7,
    botDifficulty: 'competitive',
    healthFactor: 1.0,
    autoFullscreen: false,
  };
  private controls: ControlConfig = {
    ...DEFAULT_CONTROLS,
    bindings: { ...DEFAULT_CONTROLS.bindings },
  };
  private customization: PlayerCustomization = { ...DEFAULT_CUSTOMIZATION };

  // Player state & Health Factor
  private playerPos = new THREE.Vector3(0, 0, 18);
  private playerVel = new THREE.Vector3();
  private yaw = 0;
  private pitch = 0;
  private playerAlive = true;
  private playerHealth = 100;
  private maxHealth = 100;
  private lastDamageTakenMs = 0;
  private healthRegenerating = false;
  private respawnTimer = 0;
  private spawnProtectUntilMs = 0;
  private eliminatedBy: string | null = null;
  private eliminatedBannerTimer = 0;
  private playerKills = 0;
  private playerDeaths = 0;
  private playerHeadshots = 0;
  private playerDamageDealt = 0;
  private playerBestStreak = 0;
  private distanceTraveled = 0;
  private playerStreak = 0;
  private streakBanner: string | null = null;
  private streakBannerTimer = 0;

  // Movement & slide (zero jump speed boost)
  private grounded = false;
  private wasGrounded = false;
  private coyoteTimer = 0;
  private jumpBufferTimer = 0;
  private slideBufferTimer = 0;
  private isSliding = false;
  private slideTimer = 0;
  private slideCooldownTimer = 0;
  private slideCharge = 1.0;
  private slideDir = new THREE.Vector3();
  private dashTimer = 0;
  private dashDuration = 0.24;
  private dashDir = new THREE.Vector3();
  private dashSpeed = 0;
  private impulseTimer = 0;
  private dashHitBotIds = new Set<string>();
  private activeDashDamage = 0;
  private activeDashWeapon: WeaponId = 'katana';
  private activeDashColor = 0xffffff;
  private activeDashLifesteal = 0;
  private activeDashGrantUlt = true;
  private dashFovBoost = 0;
  private shotFovKick = 0;
  private dashTrailAcc = 0;
  private jumpPadCooldownMs = 0;
  private botJumpCooldowns = new Map<string, number>();
  private currentEyeHeight = 1.72;
  private cameraRoll = 0;
  private walkBobPhase = 0;
  private landingDip = 0;

  // 4-Slot Loadout & Weapons
  private loadout: LoadoutSelection = {
    primary: 'ak47',
    secondary: 'pistol',
    melee: 'katana',
    utility: 'shield',
  };
  private weaponId: WeaponId = 'ak47';
  private gunTier = 0;
  private ammoMap: Record<WeaponId, number> = {} as Record<WeaponId, number>;
  private isReloading = false;
  private reloadEndMs = 0;
  private nextFireMs = 0;
  private burstRemaining = 0;
  private burstNextShotMs = 0;
  private minigunSpin = 0;
  private bowDrawing = false;
  private bowCharge = 0;
  private paintballIdx = 0;
  private dualToggle = false;
  private dualRecoilLeft = 0;
  private dualRecoilRight = 0;
  private scytheHiddenTimer = 0;
  private superCharge = 0; // Damage-charged Super Special Attack (0..1)
  private isAds = false;
  private fireHeld = false;
  private recoilPitchOffset = 0;
  private recoilZOffset = 0;
  private recoilRollOffset = 0;
  private boltKick = 0;
  private switchRaiseOffset = 0;
  private switchAnimTimer = 0;
  private switchAnimDuration = 0.26;
  private meleeSwingTimer = 0;
  private meleeSwingDuration = 0.22;
  private meleeComboStep = 0;
  private throwAnimTimer = 0;
  private throwAnimDuration = 0.24;
  private airborneAnimOffset = 0;
  private meleeSpecialTimer = 0;
  private meleeSpecialDuration = 0.34;
  private meleeSpecialAnim:
    | 'none'
    | 'scythe_spin'
    | 'katana_dash'
    | 'karambit_cross'
    | 'waraxe_slam' = 'none';
  private specialCooldownEndMs = 0;
  private specialCooldownDurationMs = 1800;
  private inspectTimer = 0;
  private inspectDuration = 2.6;
  private inspectCueIndex = 0;
  private readonly inspectPose: InspectPose = createEmptyInspectPose();
  private muzzleFlashTimer = 0;
  private weaponSwayX = 0;
  private weaponSwayY = 0;

  // Chat & Coin Economy
  private chatOpen = false;
  private chatMessages: ChatMessage[] = [];
  private lastBotChatMs = 0;
  private coins = 25;
  private matchCoinsEarned = 0;
  private coinBreakdown: CoinBreakdown = {
    kills: 0,
    headshots: 0,
    streaks: 0,
    pickups: 0,
    matchBonus: 0,
  };
  private coinGainSeq = 0;
  private coinGainAmount = 0;
  private coinGainLabel: string | null = null;
  private coinGainTimer = 0;

  // Match
  private matchDurationSec = 180;
  private timeRemainingSec = 180;
  private targetScore = 25;
  private blueScore = 0;
  private redScore = 0;
  private winnerName: string | null = null;
  private scoreboardDirty = true;
  private cachedScoreboard: ScoreboardEntry[] = [];

  // Feedback
  private hitMarker: 'none' | 'body' | 'head' = 'none';
  private hitMarkerTimer = 0;
  private hitMarkerSeq = 0;
  private damageFlash = 0;
  private damageDirAngle = 0;
  private killFeed: KillFeedItem[] = [];
  private floatingDamages: Array<FloatingDamage & { worldPos: THREE.Vector3; ttl: number }> = [];
  private nextEventId = 1;

  // Input
  private keys: Record<string, boolean> = {};
  private pointerLocked = false;
  private isDraggingFallback = false;
  private lastPointerX = 0;
  private lastPointerY = 0;

  // Loop
  private frameId = 0;
  private lastTimeMs = performance.now();
  private lastHudPushMs = 0;
  private disposed = false;
  private lobbyOrbitAngle = 0;
  private resizeObserver: ResizeObserver | null = null;

  // Real-Time Online Multiplayer
  private remotePlayers: RemotePlayerManager;
  private mpActive = false;
  private mpLocalId: string | null = null;
  private mpLocalTeam: 'blue' | 'red' | 'none' = 'none';
  private mpBotBackfill = false;
  private mpRoomPlayerCount = 1;
  private mpBridge: MultiplayerBridge | null = null;
  private lastMpSyncMs = 0;

  constructor(container: HTMLElement, onHudUpdate: (hud: HudState) => void) {
    this.container = container;
    this.onHudUpdate = onHudUpdate;

    for (const id of WEAPON_ORDER) {
      this.ammoMap[id] = WEAPONS[id].magSize;
    }

    const glowCanvas = document.createElement('canvas');
    glowCanvas.width = 256;
    glowCanvas.height = 256;
    const gctx = glowCanvas.getContext('2d')!;
    const ggrad = gctx.createRadialGradient(128, 128, 3, 128, 128, 124);
    ggrad.addColorStop(0, 'rgba(255,255,255,1)');
    ggrad.addColorStop(0.18, 'rgba(255,255,255,0.92)');
    ggrad.addColorStop(0.42, 'rgba(255,255,255,0.48)');
    ggrad.addColorStop(0.72, 'rgba(255,255,255,0.12)');
    ggrad.addColorStop(1, 'rgba(255,255,255,0)');
    gctx.fillStyle = ggrad;
    gctx.fillRect(0, 0, 256, 256);
    this.glowSpriteTex = new THREE.CanvasTexture(glowCanvas);
    this.glowSpriteTex.colorSpace = THREE.SRGBColorSpace;

    this.isSoftwareGl = (() => {
      try {
        const gl = document.createElement('canvas').getContext('webgl2');
        if (!gl) return true;
        const ext = gl.getExtension('WEBGL_debug_renderer_info');
        const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
        const gpu = String(gl.getParameter(param));
        gl.getExtension('WEBGL_lose_context')?.loseContext();
        return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
      } catch {
        return true;
      }
    })();

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    this.renderer.setPixelRatio(
      this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 1.5)
    );
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.setSize(
      container.clientWidth || window.innerWidth,
      container.clientHeight || window.innerHeight
    );

    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(
      this.settings.fov,
      (container.clientWidth || window.innerWidth) /
        (container.clientHeight || window.innerHeight),
      0.025,
      380
    );
    this.camera.rotation.order = 'YXZ';

    this.weaponGroupRoot = new THREE.Group();
    this.camera.add(this.weaponGroupRoot);
    this.scene.add(this.camera);

    const pmremGenerator = new THREE.PMREMGenerator(this.renderer);
    this.pmremEnv = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environment = this.pmremEnv;
    pmremGenerator.dispose();

    this.hemiLight = new THREE.HemisphereLight(0x93c5fd, 0x1e293b, 0.85);
    this.scene.add(this.hemiLight);

    this.keyLight = new THREE.DirectionalLight(0xfff4e0, 1.45);
    this.keyLight.position.set(28, 48, 22);
    this.keyLight.castShadow = !this.isSoftwareGl;
    this.keyLight.shadow.mapSize.width = 768;
    this.keyLight.shadow.mapSize.height = 768;
    this.keyLight.shadow.camera.near = 4;
    this.keyLight.shadow.camera.far = 135;
    const d = 54;
    this.keyLight.shadow.camera.left = -d;
    this.keyLight.shadow.camera.right = d;
    this.keyLight.shadow.camera.top = d;
    this.keyLight.shadow.camera.bottom = -d;
    this.keyLight.shadow.bias = -0.0005;
    this.keyLight.shadow.normalBias = 0.02;
    this.scene.add(this.keyLight);

    this.rimLight = new THREE.DirectionalLight(0x38bdf8, 0.45);
    this.rimLight.position.set(-30, 20, -28);
    this.scene.add(this.rimLight);

    for (const id of WEAPON_ORDER) {
      const vm = createWeaponViewModel(id);
      vm.group.visible = id === this.weaponId;
      this.weaponGroupRoot.add(vm.group);
      this.viewModels[id] = vm;
    }

    this.remotePlayers = new RemotePlayerManager(this.scene);

    this.loadArena(this.mapId);
    this.spawnAllBots();

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.bindEvents();
    this.pushHudState(true);
    this.startLoop();
  }

  private bindEvents() {
    window.addEventListener('resize', this.onResize);
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('mousedown', this.onMouseDown);
    window.addEventListener('mouseup', this.onMouseUp);
    window.addEventListener('mousemove', this.onMouseMove);
    window.addEventListener('wheel', this.onWheel, { passive: true });
    window.addEventListener('contextmenu', this.onContextMenu);
    document.addEventListener('pointerlockchange', this.onPointerLockChange);
    document.addEventListener('fullscreenchange', this.onResize);
    document.addEventListener('webkitfullscreenchange', this.onResize);
    this.renderer.domElement.addEventListener('webglcontextlost', this.onContextLost);
    this.renderer.domElement.addEventListener('webglcontextrestored', this.onContextRestored);
    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(() => this.onResize());
      this.resizeObserver.observe(this.container);
    }
  }

  private onContextLost = (e: Event) => {
    e.preventDefault();
  };

  private onContextRestored = () => {
    this.onResize();
  };

  private onContextMenu = (e: MouseEvent) => {
    if (this.phase === 'playing') {
      e.preventDefault();
    }
  };

  private onResize = () => {
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  };

  private onPointerLockChange = () => {
    this.pointerLocked = document.pointerLockElement === this.renderer.domElement;
    if (!this.pointerLocked && this.phase === 'playing') {
      this.fireHeld = false;
      this.bowDrawing = false;
      this.bowCharge = 0;
      this.isAds = false;
      this.keys = {};
      this.pushHudState(true);
    } else {
      this.pushHudState(true);
    }
  };

  public requestPointerLockSafe() {
    try {
      const p = this.renderer.domElement.requestPointerLock?.() as unknown as
        | Promise<void>
        | undefined;
      if (p && typeof p.catch === 'function') {
        p.catch(() => {});
      }
    } catch {
      // Fallback drag-aim works automatically
    }
  }

  private exitPointerLockSafe() {
    try {
      if (document.pointerLockElement) {
        document.exitPointerLock();
      }
    } catch {
      // ignore
    }
  }

  private isActionHeld(action: ControlAction): boolean {
    return Boolean(this.keys[this.controls.bindings[action]]);
  }

  private handleBoundInputDown(code: string, wasDown: boolean) {
    const b = this.controls.bindings;

    if (code === b.pause && !wasDown) {
      this.pauseMatch();
      return;
    }

    if (code === b.jump && !wasDown) {
      this.jumpBufferTimer = 0.14;
    }

    if (code === b.slide && !wasDown) {
      this.slideBufferTimer = 0.18;
      this.tryStartSlide();
    }

    if (code === b.reload && !wasDown) {
      this.startReload();
    }

    if (code === b.inspect && !wasDown) {
      this.triggerInspect();
    }

    if (code === b.superAttack && !wasDown) {
      this.triggerSuperSpecial();
    }

    if (code === b.fire && !wasDown) {
      this.fireHeld = true;
      this.handleTriggerDown();
    }

    if (code === b.aim && !wasDown) {
      const special = this.getSpecialMeta(this.weaponId);
      if (special && special.cooldownMs > 0) {
        this.triggerWeaponSpecial();
      } else {
        this.cancelInspect();
        this.isAds = this.controls.toggleAds ? !this.isAds : true;
      }
    }

    if (this.mode !== 'gungame' && !wasDown) {
      if (this.mode === 'sniperonly') {
        if (code === b.slot1) this.switchWeapon('sniper');
        else if (code === b.slot2 || code === b.slot3) this.switchWeapon('karambit');
      } else {
        if (code === b.slot1) this.switchWeapon(this.loadout.primary);
        else if (code === b.slot2) this.switchWeapon(this.loadout.secondary);
        else if (code === b.slot3) this.switchWeapon(this.loadout.melee);
        else if (code === b.slot4) this.switchWeapon(this.loadout.utility);
      }
    }
  }

  private handleBoundInputUp(code: string) {
    const b = this.controls.bindings;
    if (code === b.fire) {
      this.fireHeld = false;
      this.handleTriggerUp();
    }
    if (code === b.aim && !this.controls.toggleAds) {
      this.isAds = false;
    }
  }

  private onKeyDown = (e: KeyboardEvent) => {
    const targetTag = (e.target as HTMLElement | null)?.tagName;
    if (this.chatOpen || targetTag === 'INPUT' || targetTag === 'TEXTAREA') {
      return;
    }
    if (this.phase !== 'playing') return;

    if (
      e.code === 'Space' ||
      e.code === 'Tab' ||
      e.code === 'ArrowUp' ||
      e.code === 'ArrowDown' ||
      e.code === 'ArrowLeft' ||
      e.code === 'ArrowRight' ||
      e.code === this.controls.bindings.jump ||
      e.code === this.controls.bindings.slide
    ) {
      e.preventDefault();
    }

    const wasDown = Boolean(this.keys[e.code]);
    this.keys[e.code] = true;
    this.handleBoundInputDown(e.code, wasDown);
  };

  private onKeyUp = (e: KeyboardEvent) => {
    this.keys[e.code] = false;
    this.handleBoundInputUp(e.code);
  };

  private onMouseDown = (e: MouseEvent) => {
    if (this.phase !== 'playing' || this.chatOpen) return;
    const target = e.target as HTMLElement | null;
    if (
      target &&
      target !== this.renderer.domElement &&
      target.closest('button, input, textarea, [data-ui-panel="true"]')
    ) {
      return;
    }

    if (!this.pointerLocked) {
      this.requestPointerLockSafe();
    }

    if (e.button === 0) {
      this.isDraggingFallback = true;
      this.lastPointerX = e.clientX;
      this.lastPointerY = e.clientY;
    }

    const code = mouseButtonToCode(e.button);
    const wasDown = Boolean(this.keys[code]);
    this.keys[code] = true;
    this.handleBoundInputDown(code, wasDown);
  };

  private onMouseUp = (e: MouseEvent) => {
    if (e.button === 0) {
      this.isDraggingFallback = false;
    }
    const code = mouseButtonToCode(e.button);
    this.keys[code] = false;
    this.handleBoundInputUp(code);
  };

  private getSpecialMeta(id: WeaponId): { label: string; cooldownMs: number } | null {
    switch (id) {
      case 'scythe':
        return { label: 'Reaper Dash', cooldownMs: 1650 };
      case 'doublescythe':
        return { label: 'Twin Reaper Dash', cooldownMs: 1450 };
      case 'katana':
        return { label: 'Iaido Dash', cooldownMs: 1600 };
      case 'karambit':
        return { label: 'Blink Pounce', cooldownMs: 1300 };
      case 'waraxe':
        return { label: 'Seismic Slam', cooldownMs: 2200 };
      case 'shuriken':
        return { label: '3-Star Fan', cooldownMs: 900 };
      case 'shield':
        return { label: 'Fortress Guard', cooldownMs: 0 };
      default:
        return null;
    }
  }

  private getSuperMeta(id: WeaponId): string {
    switch (id) {
      case 'doublescythe':
        return 'Dual Scythe Throw';
      case 'scythe':
        return 'Crimson Super Dash';
      case 'katana':
        return 'Judgment Cut';
      case 'karambit':
        return 'Shadow Barrage';
      case 'waraxe':
        return 'Meteor Cleave';
      case 'shield':
        return 'Aegis Pulse';
      case 'shuriken':
        return '7-Star Cyclone';
      case 'frag':
        return 'Cluster Barrage';
      case 'flashbang':
        return 'Solar Nova';
      case 'smoke':
        return 'Phantom Mist';
      case 'sniper':
        return 'Rail Piercer';
      case 'rpg':
      case 'gl':
        return 'Triple Salvo';
      case 'bow':
        return 'Arrow Tempest';
      case 'paintball':
        return 'Chroma Splash';
      case 'shawty':
        return "Dragon's Breath";
      case 'duals':
      case 'pistol':
      case 'revolver':
      case 'deagle':
      case 'uzi':
        return 'Deadeye Volley';
      default:
        return 'Overdrive Hail';
    }
  }

  private syncCameraTransform() {
    this.camera.position.set(
      this.playerPos.x,
      this.playerPos.y + this.currentEyeHeight - this.landingDip * 0.6,
      this.playerPos.z
    );
    _euler.set(
      Math.max(-1.48, Math.min(1.48, this.pitch + this.recoilPitchOffset)),
      this.yaw,
      this.cameraRoll,
      'YXZ'
    );
    this.camera.quaternion.setFromEuler(_euler);
    this.camera.updateMatrixWorld(true);
  }

  private handleTriggerDown() {
    if (!this.playerAlive || this.phase !== 'playing' || this.isReloading) return;
    const spec = WEAPONS[this.weaponId];
    if (spec.chargeTimeMs) {
      if (spec.magSize > 0 && this.ammoMap[this.weaponId] <= 0) {
        this.startReload();
        return;
      }
      if (performance.now() >= this.nextFireMs) {
        this.bowDrawing = true;
        this.bowCharge = 0.08;
      }
      return;
    }
    this.tryFire();
  }

  private handleTriggerUp() {
    if (this.bowDrawing && this.weaponId === 'bow') {
      this.bowDrawing = false;
      this.releaseBowArrow();
      this.bowCharge = 0;
    }
  }

  private onMouseMove = (e: MouseEvent) => {
    if (this.phase !== 'playing' || !this.playerAlive || this.chatOpen) return;

    let dx = 0;
    let dy = 0;
    if (this.pointerLocked) {
      dx = e.movementX;
      dy = e.movementY;
    } else if (this.isDraggingFallback) {
      dx = e.clientX - this.lastPointerX;
      dy = e.clientY - this.lastPointerY;
      this.lastPointerX = e.clientX;
      this.lastPointerY = e.clientY;
    } else {
      return;
    }

    // FOV-proportional sensitivity keeps mouse feel consistent across all scopes/ADS zooms
    const baseTan = Math.tan(THREE.MathUtils.degToRad(this.settings.fov * 0.5));
    const curTan = Math.tan(THREE.MathUtils.degToRad(this.camera.fov * 0.5));
    const zoomRatio = baseTan > 0.001 ? curTan / baseTan : 1.0;
    const sens = 0.0021 * this.settings.sensitivity * Math.max(0.22, Math.min(1.15, zoomRatio));
    const ySign = this.controls.invertY ? -1 : 1;
    this.yaw -= dx * sens;
    this.pitch = Math.max(-1.48, Math.min(1.48, this.pitch - dy * sens * ySign));

    const swayMult = this.isAds ? 0.18 : 1.0;
    this.weaponSwayX = THREE.MathUtils.clamp(this.weaponSwayX - dx * 0.0004 * swayMult, -0.045, 0.045);
    this.weaponSwayY = THREE.MathUtils.clamp(this.weaponSwayY + dy * 0.0004 * swayMult * ySign, -0.045, 0.045);
  };

  private onWheel = (e: WheelEvent) => {
    if (
      !this.controls.wheelSwitch ||
      this.phase !== 'playing' ||
      this.mode === 'gungame' ||
      this.chatOpen
    ) {
      return;
    }
    const slots: WeaponId[] =
      this.mode === 'sniperonly'
        ? ['sniper', 'karambit']
        : [
            this.loadout.primary,
            this.loadout.secondary,
            this.loadout.melee,
            this.loadout.utility,
          ];
    const idx = slots.indexOf(this.weaponId);
    const cur = idx === -1 ? 0 : idx;
    const nextIdx = (cur + (e.deltaY > 0 ? 1 : -1) + slots.length) % slots.length;
    this.switchWeapon(slots[nextIdx]);
  };

  public triggerInspect() {
    if (
      this.phase !== 'playing' ||
      !this.playerAlive ||
      this.isReloading ||
      this.bowDrawing ||
      this.meleeSwingTimer > 0 ||
      this.meleeSpecialTimer > 0 ||
      this.throwAnimTimer > 0
    ) {
      return;
    }
    if (this.inspectTimer > 0.15) {
      this.cancelInspect();
      return;
    }
    const cfg = getInspectConfig(this.weaponId);
    this.isAds = false;
    this.inspectDuration = cfg.duration;
    this.inspectTimer = cfg.duration;
    this.inspectCueIndex = 0;
    soundEngine.playInspectCue(cfg.startCue);
    this.pushHudState(true);
  }

  public cancelInspect() {
    if (this.inspectTimer > 0) {
      this.inspectTimer = 0;
      this.inspectCueIndex = 0;
    }
  }

  public setControls(next: ControlConfig) {
    this.controls = {
      ...next,
      bindings: { ...next.bindings },
    };
    this.keys = {};
    this.fireHeld = false;
    this.isAds = false;
  }

  public setCustomization(next: PlayerCustomization) {
    this.customization = {
      ...next,
      callsign: sanitizeCallsign(next.callsign),
    };
    this.scoreboardDirty = true;
    this.pushHudState(true);
  }

  private getPlayerName(): string {
    return sanitizeCallsign(this.customization.callsign);
  }

  private getPlayerTracerHex(fallbackHex: number): number {
    return cssHexToNumber(this.customization.tracerColor, fallbackHex);
  }

  public updateSettings(partial: Partial<PlayerSettings>) {
    const prevBots = this.settings.botCount;
    const prevHp = this.settings.healthFactor;
    this.settings = { ...this.settings, ...partial };
    soundEngine.setVolume(this.settings.volume);
    if (partial.healthFactor !== undefined && partial.healthFactor !== prevHp) {
      this.maxHealth = Math.round(100 * this.settings.healthFactor);
      this.playerHealth = Math.min(this.maxHealth, this.playerHealth);
    }
    if (
      (partial.botCount !== undefined && partial.botCount !== prevBots) ||
      (partial.healthFactor !== undefined && partial.healthFactor !== prevHp)
    ) {
      this.spawnAllBots();
    }
    this.pushHudState(true);
  }

  public setModeAndMap(mode: GameMode, mapId: MapId) {
    const mapChanged = mapId !== this.mapId;
    this.mode = mode;
    this.mapId = mapId;
    if (mapChanged) {
      this.loadArena(mapId);
    }
    this.setupModeObjectives();
    this.spawnAllBots();
    this.pushHudState(true);
  }

  public beginMatchSetup(mode: GameMode, mapId: MapId, initialLoadout: LoadoutSelection) {
    const modeSpec = GAME_MODE_MAP[mode];
    this.mode = mode;
    this.mapId = mapId;
    this.loadout =
      mode === 'sniperonly'
        ? { primary: 'sniper', secondary: 'sniper', melee: 'karambit', utility: 'karambit' }
        : { ...initialLoadout };
    this.loadArena(mapId);
    this.maxHealth = Math.round(100 * this.settings.healthFactor);

    this.playerKills = 0;
    this.playerDeaths = 0;
    this.playerHeadshots = 0;
    this.playerDamageDealt = 0;
    this.playerBestStreak = 0;
    this.distanceTraveled = 0;
    this.playerStreak = 0;
    this.streakBanner = null;
    this.eliminatedBy = null;
    this.eliminatedBannerTimer = 0;
    this.blueScore = 0;
    this.redScore = 0;
    this.winnerName = null;
    this.killFeed = [];
    this.floatingDamages = [];
    this.timeRemainingSec = modeSpec.durationSec;
    this.targetScore = modeSpec.targetScore;

    for (const id of WEAPON_ORDER) {
      this.ammoMap[id] = WEAPONS[id].magSize;
    }
    this.gunTier = 0;
    this.superCharge = 0;
    this.matchCoinsEarned = 0;
    this.coinBreakdown = {
      kills: 0,
      headshots: 0,
      streaks: 0,
      pickups: 0,
      matchBonus: 0,
    };
    this.coinGainAmount = 0;
    this.coinGainLabel = null;
    this.coinGainTimer = 0;
    this.jumpPadCooldownMs = 0;
    this.botJumpCooldowns.clear();
    this.scoreboardDirty = true;
    this.chatOpen = false;
    this.chatMessages = [];

    const modeIntro =
      mode === 'duel1v1'
        ? '1v1 Duel live! First to 5 eliminations claims the arena.'
        : mode === 'sniperonly'
        ? 'Sniper Only live! Sniper & Karambit locked — first to 20 eliminations wins.'
        : mode === 'koth'
        ? 'King of the Hill live! Capture and hold the glowing center zone to 100 points.'
        : mode === 'killconfirmed'
        ? 'Kill Confirmed live! Collect glowing crimson dog tags from fallen rivals to score.'
        : mode === 'ctf'
        ? 'Capture the Flag live! Steal the Crimson Flag and return it to your Blue base.'
        : `${modeSpec.label} live! Launch off cyan jump pads & rack up match coins.`;
    this.pushChatEntry('System', modeIntro, 'system');

    this.setupModeObjectives();
    this.spawnAllBots();
    this.respawnPlayer();

    if (mode === 'gungame') {
      this.switchWeapon(GUN_GAME_LADDER[0], true);
      this.phase = 'playing';
      this.requestPointerLockSafe();
    } else if (mode === 'sniperonly') {
      this.switchWeapon('sniper', true);
      this.phase = 'playing';
      this.requestPointerLockSafe();
    } else {
      this.phase = 'loadout';
      this.exitPointerLockSafe();
    }
    this.pushHudState(true);
  }

  public setCoins(total: number) {
    this.coins = Math.max(0, Math.floor(total));
    this.pushHudState(true);
  }

  public setOnCoinsEarned(cb: (delta: number) => void) {
    this.onCoinsEarned = cb;
  }

  public setOnMissionEvent(cb: (event: MissionEvent) => void) {
    this.onMissionEvent = cb;
  }

  public setMultiplayerBridge(bridge: MultiplayerBridge | null) {
    this.mpBridge = bridge;
  }

  public beginMultiplayerMatch(
    room: MultiplayerRoomState,
    localPlayerId: string,
    initialLoadout: LoadoutSelection,
  ) {
    this.mpActive = true;
    this.mpLocalId = localPlayerId;
    this.mpBotBackfill = room.botBackfill;
    this.mpRoomPlayerCount = room.players.length;
    const localState = room.players.find((p) => p.id === localPlayerId);
    this.mpLocalTeam = localState?.team ?? 'none';

    this.beginMatchSetup(room.mode, room.mapId, initialLoadout);
    this.targetScore = room.targetScore;
    this.timeRemainingSec = room.timeRemainingSec;
    this.blueScore = room.blueScore;
    this.redScore = room.redScore;
    this.remotePlayers.syncFromRoom(room.players, localPlayerId);

    if (localState) {
      this.playerPos.set(localState.x, Math.max(1.7, localState.y), localState.z);
      this.yaw = localState.yaw;
      this.pitch = localState.pitch;
      this.playerHealth = localState.health;
      this.maxHealth = localState.maxHealth;
      this.playerAlive = localState.alive;
    }

    // Enter combat immediately in online matches with equipped primary weapon
    if (this.phase === 'loadout') {
      this.switchWeapon(this.loadout.primary, true);
      this.phase = 'playing';
      this.requestPointerLockSafe();
    }
    this.pushChatEntry(
      'System',
      `Online Room #${room.code} live (${room.players.length} players).`,
      'system',
    );
    this.scoreboardDirty = true;
    this.pushHudState(true);
  }

  public exitMultiplayerMode() {
    this.mpActive = false;
    this.mpLocalId = null;
    this.mpLocalTeam = 'none';
    this.mpBotBackfill = false;
    this.mpRoomPlayerCount = 1;
    this.remotePlayers.clear();
    this.scoreboardDirty = true;
  }

  public syncMultiplayerRoom(room: MultiplayerRoomState) {
    if (!this.mpActive || !this.mpLocalId) return;
    this.mpRoomPlayerCount = room.players.length;
    const localState = room.players.find((p) => p.id === this.mpLocalId);
    if (localState) {
      this.mpLocalTeam = localState.team;
    }
    this.blueScore = room.blueScore;
    this.redScore = room.redScore;
    this.timeRemainingSec = room.timeRemainingSec;
    this.remotePlayers.syncFromRoom(room.players, this.mpLocalId);
    this.scoreboardDirty = true;
  }

  public applyMultiplayerSnapshot(
    blueScore: number,
    redScore: number,
    timeRemainingSec: number,
    deltas: PlayerSnapshotDelta[],
  ) {
    if (!this.mpActive || !this.mpLocalId) return;
    this.blueScore = blueScore;
    this.redScore = redScore;
    this.timeRemainingSec = timeRemainingSec;
    this.remotePlayers.applySnapshot(deltas, this.mpLocalId);
    this.scoreboardDirty = true;
  }

  public handleRemoteShot(shot: RemoteShotEvent) {
    if (!this.mpActive) return;
    const spec = WEAPONS[shot.weaponId] ?? WEAPONS.ak47;
    const start = new THREE.Vector3(shot.origin[0], shot.origin[1], shot.origin[2]);
    const end = new THREE.Vector3(shot.target[0], shot.target[1], shot.target[2]);
    const hex = shot.tracerColor
      ? cssHexToNumber(shot.tracerColor, spec.accentHex)
      : spec.accentHex;
    this.spawnTracer(start, end, hex, 0.11, 1.1);
    this.remotePlayers.triggerRecoil(shot.shooterId);
  }

  public handleRemoteDamaged(dmg: RemoteDamagedEvent) {
    if (!this.mpActive || !this.mpLocalId) return;
    if (dmg.victimId === this.mpLocalId) {
      this.playerHealth = Math.max(0, dmg.health);
      this.damageFlash = Math.min(1, this.damageFlash + 0.65);
      this.damageDirAngle = Math.atan2(
        dmg.attackerPos[0] - this.playerPos.x,
        dmg.attackerPos[2] - this.playerPos.z,
      );
      soundEngine.playInspectCue('knock');
      this.pushHudState(true);
    } else {
      this.remotePlayers.flashHit(dmg.victimId);
    }

    if (dmg.attackerId === this.mpLocalId) {
      this.playerDamageDealt += dmg.damage;
      this.hitMarker = dmg.headshot ? 'head' : 'body';
      this.hitMarkerTimer = 0.18;
      this.hitMarkerSeq += 1;
      soundEngine.playHitMarker(dmg.headshot);
      const actor = this.remotePlayers.getActors().find((a) => a.id === dmg.victimId);
      if (actor) {
        const fxPos = actor.currentPos.clone().add(new THREE.Vector3(0, dmg.headshot ? 1.66 : 1.1, 0));
        this.spawnHitSparks(fxPos, dmg.headshot ? 0xfbbf24 : 0xef4444, 6);
        this.spawnFloatingDamage(fxPos, dmg.damage, dmg.headshot);
      }
    }
  }

  public handleRemoteKill(kill: RemoteKillEvent) {
    if (!this.mpActive || !this.mpLocalId) return;
    this.blueScore = kill.blueScore;
    this.redScore = kill.redScore;
    const killerIsPlayer = kill.killerId === this.mpLocalId;
    const victimIsPlayer = kill.victimId === this.mpLocalId;

    this.killFeed.unshift({
      id: this.nextEventId++,
      killer: kill.killerName,
      victim: kill.victimName,
      weapon: kill.weaponId,
      headshot: kill.headshot,
      killerIsPlayer,
      victimIsPlayer,
      timestamp: performance.now(),
    });
    if (this.killFeed.length > 6) {
      this.killFeed.pop();
    }

    if (killerIsPlayer) {
      this.playerKills = kill.killerKills;
      this.playerStreak = kill.killerStreak;
      this.playerBestStreak = Math.max(this.playerBestStreak, this.playerStreak);
      if (kill.headshot) {
        this.playerHeadshots += 1;
      }
      this.addMatchCoins(COIN_REWARDS.KILL, 'Online Elimination', 'kills');
      if (kill.headshot) {
        this.addMatchCoins(COIN_REWARDS.HEADSHOT_BONUS, 'Headshot Bonus', 'headshots');
      }
      this.onMissionEvent?.({
        kills: 1,
        headshots: kill.headshot ? 1 : 0,
      });
      if (this.playerStreak >= 3) {
        this.streakBanner = `${this.playerStreak}x ONLINE STREAK`;
        this.streakBannerTimer = 2.0;
      }
      soundEngine.playElimination();
    }

    if (victimIsPlayer) {
      this.playerAlive = false;
      this.playerHealth = 0;
      this.playerDeaths = kill.victimDeaths;
      this.playerStreak = 0;
      this.respawnTimer = kill.respawnDelaySec;
      this.eliminatedBy = kill.killerName;
      this.isAds = false;
      this.fireHeld = false;
      soundEngine.playPlayerDeath();
    }

    this.scoreboardDirty = true;
    this.pushHudState(true);
  }

  public handleRemoteRespawn(respawn: RemoteRespawnEvent) {
    if (!this.mpActive || !this.mpLocalId) return;
    if (respawn.playerId === this.mpLocalId) {
      this.playerAlive = true;
      this.playerHealth = respawn.health;
      this.respawnTimer = 0;
      this.eliminatedBy = null;
      this.playerPos.set(respawn.x, Math.max(1.7, respawn.y), respawn.z);
      this.playerVel.set(0, 0, 0);
      this.ammoMap[this.weaponId] = WEAPONS[this.weaponId].magSize;
      this.pushHudState(true);
    }
  }

  public handleRemoteMatchEnded(winnerName: string, room: MultiplayerRoomState) {
    if (!this.mpActive) return;
    this.winnerName = winnerName;
    this.blueScore = room.blueScore;
    this.redScore = room.redScore;
    this.timeRemainingSec = 0;
    this.phase = 'gameover';
    this.fireHeld = false;
    this.isAds = false;
    this.exitPointerLockSafe();

    const won =
      winnerName === this.getPlayerName() ||
      (this.mpLocalTeam === 'blue' && winnerName === 'Blue Team') ||
      (this.mpLocalTeam === 'red' && winnerName === 'Crimson Team');
    const bonus = won ? COIN_REWARDS.MATCH_VICTORY : COIN_REWARDS.MATCH_COMPLETE;
    this.addMatchCoins(bonus, won ? 'Online Victory Bonus' : 'Online Match Bonus', 'matchBonus');
    if (this.matchCoinsEarned > 0) {
      this.onCoinsEarned?.(this.matchCoinsEarned);
    }
    this.onMissionEvent?.({
      matches: 1,
      wins: won ? 1 : 0,
    });
    this.scoreboardDirty = true;
    this.pushHudState(true);
  }

  public pushRemoteChatMessage(sender: string, text: string, kind: 'player' | 'system') {
    this.pushChatEntry(sender, text, kind);
    this.pushHudState(true);
  }

  public setEquippedSkins(skins: Partial<Record<WeaponId, WeaponSkinId>>) {
    for (const id of WEAPON_ORDER) {
      const vm = this.viewModels[id];
      if (!vm) continue;
      const skinId = skins[id];
      const spec = skinId && skinId !== 'default' ? WEAPON_SKINS[skinId] ?? null : null;
      vm.applySkin(spec);
    }
  }

  private addMatchCoins(
    amount: number,
    label: string,
    bucket?: keyof CoinBreakdown
  ) {
    if (amount <= 0) return;
    this.matchCoinsEarned += amount;
    if (bucket) {
      this.coinBreakdown[bucket] += amount;
    }
    this.coinGainSeq += 1;
    this.coinGainAmount = amount;
    this.coinGainLabel = label;
    this.coinGainTimer = 1.8;
    this.pushHudState(true);
  }

  private getParticleMat(colorHex: number): THREE.MeshBasicMaterial {
    let mat = this.particleMatCache.get(colorHex);
    if (!mat) {
      mat = new THREE.MeshBasicMaterial({
        color: colorHex,
        transparent: true,
        opacity: 0.92,
      });
      this.particleMatCache.set(colorHex, mat);
    }
    return mat;
  }

  private spawnCoinDrop(origin: THREE.Vector3) {
    const group = new THREE.Group();
    const disc = new THREE.Mesh(this.coinGeo, this.coinCoreMat);
    disc.rotation.x = Math.PI / 2;
    const rim = new THREE.Mesh(this.coinRimGeo, this.coinRimMat);
    group.add(disc, rim);

    const pos = new THREE.Vector3(origin.x, origin.y + 0.95, origin.z);
    group.position.copy(pos);
    this.scene.add(group);
    this.coinDrops.push({
      mesh: group,
      pos,
      velY: 5.2,
      life: 11.0,
      value: COIN_REWARDS.COIN_PICKUP,
    });
  }

  public setChatOpen(open: boolean) {
    this.chatOpen = open;
    if (open) {
      this.fireHeld = false;
      this.bowDrawing = false;
      this.bowCharge = 0;
      this.isAds = false;
      this.keys = {};
      this.exitPointerLockSafe();
    }
    this.pushHudState(true);
  }

  public sendChatMessage(rawText: string) {
    const trimmed = rawText.trim();
    if (!trimmed) return;

    if (this.mpActive && this.mpBridge) {
      this.mpBridge.onSendChat(trimmed);
      return;
    }

    this.pushChatEntry(this.getPlayerName(), trimmed, 'player');
    const aliveBots = this.bots.filter((b) => b.alive);
    if (aliveBots.length > 0 && performance.now() - this.lastBotChatMs > 1800) {
      this.lastBotChatMs = performance.now();
      const speaker = aliveBots[Math.floor(Math.random() * aliveBots.length)];
      const lower = trimmed.toLowerCase();
      let reply = 'glhf!';
      if (/gg|good game|wp/.test(lower)) reply = 'gg! intense round';
      else if (/nice|shot|clean|cra/.test(lower)) reply = 'ty, watch mid';
      else if (/coin|shop|buy|gold/.test(lower)) reply = 'grab those gold drops!';
      else if (/hi|hello|hey|yo/.test(lower)) reply = 'hey! ready to duel?';
      else {
        const pool = [
          'watch the flank!',
          'pushing center now',
          'nice movement',
          'good luck catching me',
          'stay sharp out there',
        ];
        reply = pool[Math.floor(Math.random() * pool.length)];
      }
      setTimeout(() => {
        if (!this.disposed && this.phase === 'playing') {
          this.pushChatEntry(speaker.name, reply, 'bot');
          this.pushHudState(true);
        }
      }, 420);
    }
    this.pushHudState(true);
  }

  private pushChatEntry(sender: string, text: string, kind: ChatMessage['kind']) {
    this.chatMessages.push({
      id: this.nextEventId++,
      sender,
      text,
      kind,
      timestamp: performance.now(),
    });
    if (this.chatMessages.length > 24) {
      this.chatMessages.shift();
    }
  }

  public confirmLoadoutAndDeploy(loadout: LoadoutSelection) {
    this.loadout = { ...loadout };
    for (const id of WEAPON_ORDER) {
      this.ammoMap[id] = WEAPONS[id].magSize;
    }
    this.switchWeapon(this.loadout.primary, true);
    this.phase = 'playing';
    this.requestPointerLockSafe();
    this.pushHudState(true);
  }

  public resumeMatch() {
    if (this.phase === 'paused' || this.phase === 'playing') {
      this.phase = 'playing';
      this.requestPointerLockSafe();
      this.pushHudState(true);
    }
  }

  public pauseMatch() {
    if (this.phase === 'playing') {
      this.phase = 'paused';
      this.fireHeld = false;
      this.bowDrawing = false;
      this.bowCharge = 0;
      this.isAds = false;
      this.keys = {};
      this.exitPointerLockSafe();
      this.pushHudState(true);
    }
  }

  public returnToLobby() {
    this.phase = 'lobby';
    this.fireHeld = false;
    this.bowDrawing = false;
    this.bowCharge = 0;
    this.minigunSpin = 0;
    this.isAds = false;
    this.eliminatedBy = null;
    this.eliminatedBannerTimer = 0;
    this.keys = {};
    this.exitPointerLockSafe();
    this.pushHudState(true);
  }

  private loadArena(mapId: MapId) {
    if (this.arena) {
      this.scene.remove(this.arena.root);
      this.arena.dispose();
    }
    this.clearEffects();

    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    this.arena = buildArena(mapId, maxAniso);
    this.scene.add(this.arena.root);
    this.applyEnvironmentMood();
  }

  private applyEnvironmentMood() {
    if (!this.arena) return;
    const mapId = this.mapId;

    this.scene.background = new THREE.Color(this.arena.skyColor);
    this.scene.fog = new THREE.FogExp2(
      this.arena.fogColor,
      mapId === 'backrooms' ? 0.028 : mapId === 'graveyard' ? 0.017 : 0.011
    );

    if (mapId === 'backrooms') {
      this.keyLight.color.setHex(0xfff1c2);
      this.keyLight.intensity = 1.1;
      this.hemiLight.color.setHex(0xfde68a);
      this.hemiLight.groundColor.setHex(0x574c31);
      this.hemiLight.intensity = 0.95;
    } else if (mapId === 'poolrooms') {
      this.keyLight.color.setHex(0xffffff);
      this.keyLight.intensity = 1.4;
      this.hemiLight.color.setHex(0xa5f3fc);
      this.hemiLight.groundColor.setHex(0x0e7490);
      this.hemiLight.intensity = 1.0;
    } else if (mapId === 'lava') {
      this.keyLight.color.setHex(0xffedd5);
      this.keyLight.intensity = 1.35;
      this.hemiLight.color.setHex(0xfdba74);
      this.hemiLight.groundColor.setHex(0x9a3412);
      this.hemiLight.intensity = 0.9;
    } else if (mapId === 'bigcity' || mapId === 'bridge' || mapId === 'blockarena') {
      this.keyLight.color.setHex(0xfff7ed);
      this.keyLight.intensity = 1.55;
      this.hemiLight.color.setHex(0x7dd3fc);
      this.hemiLight.groundColor.setHex(0x1e293b);
      this.hemiLight.intensity = 0.9;
    } else if (mapId === 'graveyard') {
      this.keyLight.color.setHex(0xd8b4fe);
      this.keyLight.intensity = 1.15;
      this.hemiLight.color.setHex(0x818cf8);
      this.hemiLight.groundColor.setHex(0x111827);
      this.hemiLight.intensity = 0.85;
    } else if (mapId === 'factory') {
      this.keyLight.color.setHex(0xfed7aa);
      this.keyLight.intensity = 1.35;
      this.hemiLight.color.setHex(0x94a3b8);
      this.hemiLight.groundColor.setHex(0x1e293b);
      this.hemiLight.intensity = 0.88;
    } else if (mapId === 'construction') {
      this.keyLight.color.setHex(0xfffbeb);
      this.keyLight.intensity = 1.55;
      this.hemiLight.color.setHex(0xbae6fd);
      this.hemiLight.groundColor.setHex(0x475569);
      this.hemiLight.intensity = 0.92;
    } else if (mapId === 'docks') {
      this.keyLight.color.setHex(0xfef3c7);
      this.keyLight.intensity = 1.48;
      this.hemiLight.color.setHex(0x7dd3fc);
      this.hemiLight.groundColor.setHex(0x0c4a6e);
      this.hemiLight.intensity = 0.92;
    } else if (mapId === 'station') {
      this.keyLight.color.setHex(0xe0f2fe);
      this.keyLight.intensity = 1.25;
      this.hemiLight.color.setHex(0x94a3b8);
      this.hemiLight.groundColor.setHex(0x0f172a);
      this.hemiLight.intensity = 0.92;
    } else if (mapId === 'crossroads') {
      this.keyLight.color.setHex(0xfffbeb);
      this.keyLight.intensity = 1.6;
      this.hemiLight.color.setHex(0x93c5fd);
      this.hemiLight.groundColor.setHex(0x166534);
      this.hemiLight.intensity = 0.95;
    } else {
      this.keyLight.color.setHex(0xffedd5);
      this.keyLight.intensity = 1.45;
      this.hemiLight.color.setHex(0x93c5fd);
      this.hemiLight.groundColor.setHex(0x0f172a);
      this.hemiLight.intensity = 0.85;
    }
  }

  private spawnAllBots() {
    for (const b of this.bots) {
      this.scene.remove(b.group);
      disposeBotActor(b);
    }
    this.bots = [];
    if (!this.arena) return;

    const spec = GAME_MODE_MAP[this.mode];
    const teamMode = spec.isTeam;
    let totalCount = this.settings.botCount;
    if (this.mpActive) {
      if (!this.mpBotBackfill) {
        return;
      }
      totalCount = Math.max(0, Math.min(4, 5 - this.mpRoomPlayerCount));
      if (totalCount === 0) return;
    }
    let blueAllies = 0;
    if (teamMode) {
      if (!this.mpActive && spec.fixedBlueAllies !== undefined && spec.fixedRedEnemies !== undefined) {
        blueAllies = spec.fixedBlueAllies;
        totalCount = spec.fixedBlueAllies + spec.fixedRedEnemies;
      } else {
        blueAllies = Math.floor(totalCount / 2);
      }
    }

    let blueIdx = 0;
    let redIdx = 0;

    for (let i = 0; i < totalCount; i++) {
      let team: 'blue' | 'red' | 'none' = 'none';
      if (teamMode) {
        team = i < blueAllies ? 'blue' : 'red';
      }
      const pool = teamMode
        ? team === 'blue'
          ? this.arena.blueSpawns
          : this.arena.redSpawns
        : this.arena.spawnPoints;
      const spawnIndex = team === 'blue' ? blueIdx++ : team === 'red' ? redIdx++ : i;
      const sp = pool[spawnIndex % pool.length].clone();
      sp.x += (Math.random() - 0.5) * 1.4;
      sp.z += (Math.random() - 0.5) * 1.4;
      resolveHorizontalCollisions(
        sp,
        0.6,
        1.9,
        this.arena.colliders,
        this.arena.arenaHalfSize,
        this.arena.isCircular,
        this.arena.ramps
      );
      sp.y = sampleFloorHeight(sp.x, sp.z, 0.2, this.arena.colliders, this.arena.ramps);
      const bot = createBotActor(
        i,
        this.mode,
        sp,
        team,
        this.settings.healthFactor
      );
      this.scene.add(bot.group);
      this.bots.push(bot);
    }
    this.scoreboardDirty = true;
  }

  private respawnPlayer() {
    if (!this.arena) return;
    const teamMode = isTeamMode(this.mode);
    const pool = teamMode ? this.arena.blueSpawns : this.arena.spawnPoints;
    let sp = pool[Math.floor(Math.random() * pool.length)];

    // Pick spawn farthest from alive enemies to avoid instant spawn-trapping
    let bestScore = -1;
    for (const candidate of pool) {
      let nearestEnemySq = Infinity;
      for (const bot of this.bots) {
        if (!bot.alive) continue;
        if (teamMode && bot.team === 'blue') continue;
        const dx = candidate.x - bot.position.x;
        const dz = candidate.z - bot.position.z;
        const distSq = dx * dx + dz * dz;
        if (distSq < nearestEnemySq) nearestEnemySq = distSq;
      }
      const jittered = nearestEnemySq === Infinity ? Math.random() : nearestEnemySq + Math.random() * 6;
      if (jittered > bestScore) {
        bestScore = jittered;
        sp = candidate;
      }
    }

    this.playerPos.copy(sp);
    resolveHorizontalCollisions(
      this.playerPos,
      0.65,
      1.9,
      this.arena.colliders,
      this.arena.arenaHalfSize,
      this.arena.isCircular,
      this.arena.ramps
    );
    this.playerPos.y = sampleFloorHeight(
      this.playerPos.x,
      this.playerPos.z,
      0.2,
      this.arena.colliders,
      this.arena.ramps
    );
    this.playerVel.set(0, 0, 0);
    this.maxHealth = Math.round(100 * this.settings.healthFactor);
    this.playerHealth = this.maxHealth;
    this.healthRegenerating = false;
    this.lastDamageTakenMs = performance.now();
    this.spawnProtectUntilMs = performance.now() + 900;
    this.playerAlive = true;
    this.respawnTimer = 0;
    this.isSliding = false;
    this.slideTimer = 0;
    this.slideCooldownTimer = 0;
    this.slideCharge = 1.0;
    this.dashTimer = 0;
    this.impulseTimer = 0;
    this.activeDashDamage = 0;
    this.dashHitBotIds.clear();
    this.currentEyeHeight = 1.72;
    this.cameraRoll = 0;
    this.recoilPitchOffset = 0;
    this.recoilZOffset = 0;
    this.recoilRollOffset = 0;
    this.boltKick = 0;
    this.switchAnimTimer = 0;
    this.meleeSwingTimer = 0;
    this.throwAnimTimer = 0;
    this.airborneAnimOffset = 0;
    this.isReloading = false;
    this.burstRemaining = 0;
    this.minigunSpin = 0;
    this.bowDrawing = false;
    this.bowCharge = 0;
    this.isAds = false;
    this.eliminatedBy = null;
    this.eliminatedBannerTimer = 0;
    this.meleeSpecialTimer = 0;
    this.meleeSpecialAnim = 'none';
    this.ammoMap[this.weaponId] = WEAPONS[this.weaponId].magSize;
    this.yaw =
      Math.hypot(sp.x, sp.z) > 0.5 ? Math.atan2(sp.x, sp.z) : 0;
    this.pitch = 0;
    this.grounded = true;
  }

  public switchWeapon(newId: WeaponId, instant = false) {
    if (this.weaponId === newId && !instant) return;
    this.weaponId = newId;
    this.isReloading = false;
    this.burstRemaining = 0;
    this.minigunSpin = 0;
    this.bowDrawing = false;
    this.bowCharge = 0;
    this.cancelInspect();
    this.meleeSwingTimer = 0;
    this.throwAnimTimer = 0;
    this.meleeSpecialTimer = 0;
    this.meleeSpecialAnim = 'none';
    this.recoilPitchOffset = 0;
    this.recoilZOffset = 0;
    this.recoilRollOffset = 0;
    this.boltKick = 0;
    this.activeDashDamage = 0;
    this.isAds = false;

    const fastDraw =
      newId === 'karambit' ||
      newId === 'pistol' ||
      newId === 'duals' ||
      newId === 'uzi' ||
      newId === 'shuriken' ||
      newId === 'frag' ||
      newId === 'flashbang' ||
      newId === 'smoke';
    const heavyDraw =
      newId === 'lmg' ||
      newId === 'minigun' ||
      newId === 'sniper' ||
      newId === 'rpg' ||
      newId === 'gl' ||
      newId === 'waraxe' ||
      newId === 'shield';
    this.switchAnimDuration = fastDraw ? 0.22 : heavyDraw ? 0.34 : 0.27;
    this.switchAnimTimer = instant ? 0 : this.switchAnimDuration;
    this.switchRaiseOffset = instant ? 0 : -0.22;

    for (const id of WEAPON_ORDER) {
      const vm = this.viewModels[id];
      if (vm) {
        vm.group.visible = id === newId;
        if (id === newId) {
          if (vm.leftPart && id === 'doublescythe') {
            vm.leftPart.position.set(-0.22, 0, 0);
            vm.leftPart.rotation.set(0, 0, 0.08);
          }
          if (vm.rightPart && id === 'doublescythe') {
            vm.rightPart.position.set(0.22, 0, 0);
            vm.rightPart.rotation.set(0, 0, -0.08);
          }
        }
      }
    }
  }

  private tryStartSlide() {
    if (
      !this.playerAlive ||
      !this.grounded ||
      this.isSliding ||
      this.slideCooldownTimer > 0
    ) {
      return;
    }

    const fwdX = -Math.sin(this.yaw);
    const fwdZ = -Math.cos(this.yaw);
    const rightX = Math.cos(this.yaw);
    const rightZ = -Math.sin(this.yaw);

    let mx = 0;
    let mz = 0;
    if (this.isActionHeld('moveForward')) {
      mx += fwdX;
      mz += fwdZ;
    }
    if (this.isActionHeld('moveBackward')) {
      mx -= fwdX;
      mz -= fwdZ;
    }
    if (this.isActionHeld('moveRight')) {
      mx += rightX;
      mz += rightZ;
    }
    if (this.isActionHeld('moveLeft')) {
      mx -= rightX;
      mz -= rightZ;
    }

    if (Math.hypot(mx, mz) < 0.01) {
      mx = fwdX;
      mz = fwdZ;
    } else {
      const len = Math.hypot(mx, mz);
      mx /= len;
      mz /= len;
    }

    this.isSliding = true;
    this.slideTimer = 0.62;
    this.slideBufferTimer = 0;
    this.slideDir.set(mx, 0, mz);
    this.playerVel.x = mx * 18.5;
    this.playerVel.z = mz * 18.5;
    soundEngine.playSlide();
  }

  private startReload() {
    const spec = WEAPONS[this.weaponId];
    if (spec.magSize === 0 || this.isReloading) return;
    if (this.ammoMap[this.weaponId] >= spec.magSize) return;
    this.isReloading = true;
    this.burstRemaining = 0;
    this.bowDrawing = false;
    this.bowCharge = 0;
    this.cancelInspect();
    this.isAds = false;
    this.reloadEndMs = performance.now() + spec.reloadTimeMs;
    soundEngine.playReload();
  }

  private releaseBowArrow() {
    if (!this.playerAlive || this.phase !== 'playing' || this.isReloading) return;
    const spec = WEAPONS.bow;
    if (this.ammoMap.bow <= 0) {
      this.startReload();
      return;
    }
    this.ammoMap.bow -= 1;
    if (this.ammoMap.bow === 0) {
      setTimeout(() => {
        if (this.phase === 'playing' && this.playerAlive) this.startReload();
      }, 140);
    }
    this.spawnProtectUntilMs = 0;

    const charge = Math.max(0.2, Math.min(1, this.bowCharge));
    this.nextFireMs = performance.now() + spec.fireRateMs;
    soundEngine.playShoot('bow', 1.0);
    this.syncCameraTransform();
    const camPos = this.camera.position.clone();
    const baseForward = new THREE.Vector3(0, 0, -1)
      .applyQuaternion(this.camera.quaternion)
      .normalize();
    this.recoilPitchOffset = Math.min(0.14, this.recoilPitchOffset + spec.recoilPitch);
    this.recoilZOffset = Math.min(0.2, this.recoilZOffset + spec.recoilKickZ);
    this.boltKick = 1;

    const speed = 26 + charge * 48;
    const dmg = Math.round(35 + charge * (spec.damage - 35));
    this.spawnProjectile('bow', 'bow', camPos, baseForward, speed, dmg, spec.accentHex);
  }

  private startPlayerDash(
    baseForward: THREE.Vector3,
    speed: number,
    duration: number,
    minLiftY: number,
    combat?: {
      damage: number;
      weapon: WeaponId;
      colorHex: number;
      lifesteal?: number;
      grantUltCharge?: boolean;
    }
  ) {
    // Cancel active slide so slide speed damping never fights dash momentum
    this.isSliding = false;
    this.slideTimer = 0;
    this.slideCooldownTimer = 0.14;

    // Preserve true 3D aim direction so looking up/forward actually launches you through the air
    const clampedY = THREE.MathUtils.clamp(baseForward.y, -0.22, 0.72);
    this.dashDir.set(baseForward.x, clampedY, baseForward.z);
    if (this.dashDir.lengthSq() < 0.001) {
      this.dashDir.set(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
    } else {
      this.dashDir.normalize();
    }

    this.dashSpeed = speed;
    this.dashDuration = duration;
    this.dashTimer = duration;
    this.impulseTimer = duration + 0.36;
    this.dashTrailAcc = 0;
    this.dashFovBoost = Math.max(
      this.dashFovBoost,
      speed >= 65 ? 24 : speed >= 45 ? 16 : 11
    );

    this.playerVel.copy(this.dashDir).multiplyScalar(speed);
    if (this.dashDir.y < 0.12) {
      this.playerVel.y = Math.max(this.playerVel.y, minLiftY);
    }
    this.grounded = false;

    this.dashHitBotIds.clear();
    if (combat) {
      this.activeDashDamage = combat.damage;
      this.activeDashWeapon = combat.weapon;
      this.activeDashColor = combat.colorHex;
      this.activeDashLifesteal = combat.lifesteal ?? 0;
      this.activeDashGrantUlt = combat.grantUltCharge ?? true;
    } else {
      this.activeDashDamage = 0;
      this.activeDashLifesteal = 0;
    }
  }

  private triggerWeaponSpecial() {
    if (!this.playerAlive || this.phase !== 'playing' || this.isReloading) return;
    const meta = this.getSpecialMeta(this.weaponId);
    if (!meta || meta.cooldownMs === 0) return;

    const now = performance.now();
    if (now < this.specialCooldownEndMs) return;

    this.syncCameraTransform();
    const camPos = this.camera.position.clone();
    const baseForward = new THREE.Vector3(0, 0, -1)
      .applyQuaternion(this.camera.quaternion)
      .normalize();

    if (this.weaponId === 'shuriken') {
      const available = Math.min(3, this.ammoMap.shuriken);
      if (available <= 0) {
        this.startReload();
        return;
      }
      this.ammoMap.shuriken -= available;
      if (this.ammoMap.shuriken === 0) {
        setTimeout(() => {
          if (this.phase === 'playing' && this.playerAlive) this.startReload();
        }, 120);
      }
      this.spawnProtectUntilMs = 0;
      this.switchAnimTimer = 0;
      this.throwAnimDuration = 0.24;
      this.throwAnimTimer = 0.24;
      this.specialCooldownDurationMs = meta.cooldownMs;
      this.specialCooldownEndMs = now + meta.cooldownMs;
      soundEngine.playShoot('shuriken', 1.0);
      this.recoilPitchOffset = Math.min(0.12, this.recoilPitchOffset + 0.025);
      this.recoilZOffset = Math.min(0.16, this.recoilZOffset + 0.08);

      const offsets = available === 3 ? [-0.085, 0, 0.085] : available === 2 ? [-0.055, 0.055] : [0];
      const upVec = new THREE.Vector3(0, 1, 0);
      for (const yawOff of offsets) {
        const dir = baseForward.clone().applyAxisAngle(upVec, yawOff).normalize();
        this.spawnProjectile(
          'shuriken',
          'shuriken',
          camPos,
          dir,
          WEAPONS.shuriken.projectileSpeed,
          WEAPONS.shuriken.damage,
          WEAPONS.shuriken.accentHex
        );
      }
      return;
    }

    // Melee special moves (Scythe Reaper Dash, Double Scythe Scissor Cleave, Katana Iaido Dash, Karambit Blink Pounce, War Axe Slam)
    this.spawnProtectUntilMs = 0;
    this.switchAnimTimer = 0;
    this.specialCooldownDurationMs = meta.cooldownMs;
    this.specialCooldownEndMs = now + meta.cooldownMs;
    this.cancelInspect();

    const horizLen = Math.hypot(baseForward.x, baseForward.z) || 1;
    const fwdX = baseForward.x / horizLen;
    const fwdZ = baseForward.z / horizLen;
    let bestHitKind: 'none' | 'body' | 'head' = 'none';

    if (this.weaponId === 'scythe') {
      // Single Scythe RMB: Reaper Dash — crisp short-range tactical lunge (~7m) + vampiric harvest
      this.startPlayerDash(baseForward, 32.0, 0.22, 2.6, {
        damage: 90,
        weapon: 'scythe',
        colorHex: 0xf43f5e,
        lifesteal: 25,
        grantUltCharge: true,
      });
      this.meleeSpecialAnim = 'scythe_spin';
      this.meleeSpecialDuration = 0.28;
      this.meleeSpecialTimer = 0.28;
      soundEngine.playDash();
      this.spawnShockwave(this.playerPos.clone().setY(this.playerPos.y + 0.25), 0xf43f5e);
      this.spawnGlowSprite(camPos.clone().addScaledVector(baseForward, 1.5), 0xf43f5e, 0.9, 2.8, 0.22);
      this.spawnHitSparks(camPos.clone().addScaledVector(baseForward, 1.3), 0xf43f5e, 10);

      for (const bot of this.bots) {
        if (!bot.alive) continue;
        if (isTeamMode(this.mode) && bot.team === 'blue') continue;
        const bCenter = _vecB.set(bot.position.x, bot.position.y + 1.1, bot.position.z);
        const toBot = _vecA.subVectors(bCenter, camPos);
        const dist = toBot.length();
        if (dist <= 6.2 && toBot.normalize().dot(baseForward) > 0.1) {
          this.dashHitBotIds.add(bot.id);
          this.applyDamageToBot(bot, 90, false, 'scythe', 'You', true, true);
          this.spawnHitSparks(bCenter, 0xf43f5e, 10);
          this.spawnFloatingDamage(bCenter, 90, false);
          bestHitKind = 'body';
          const heal = Math.round(25 * this.settings.healthFactor);
          this.playerHealth = Math.min(this.maxHealth, this.playerHealth + heal);
        }
      }
    } else if (this.weaponId === 'doublescythe') {
      // Double Scythe RMB: Twin Reaper Dash — snappy short-mid 3D dash (~8m) + X-cleave lifesteal
      this.startPlayerDash(baseForward, 35.0, 0.24, 2.8, {
        damage: 105,
        weapon: 'doublescythe',
        colorHex: 0xfb7185,
        lifesteal: 28,
        grantUltCharge: true,
      });
      this.meleeComboStep = 0;
      this.meleeSwingDuration = 0.3;
      this.meleeSwingTimer = 0.3;
      soundEngine.playDash();
      const cleavePt = camPos.clone().addScaledVector(baseForward, 2.0);
      this.spawnGlowSprite(cleavePt, 0xfb7185, 1.0, 3.4, 0.24);
      this.spawnHitSparks(cleavePt, 0xfb7185, 12);
      this.spawnShockwave(this.playerPos.clone().setY(this.playerPos.y + 0.24), 0xfb7185);

      for (const bot of this.bots) {
        if (!bot.alive) continue;
        if (isTeamMode(this.mode) && bot.team === 'blue') continue;
        const bCenter = _vecB.set(bot.position.x, bot.position.y + 1.1, bot.position.z);
        const toBot = _vecA.subVectors(bCenter, camPos);
        const dist = toBot.length();
        if (dist <= 6.8 && toBot.normalize().dot(baseForward) > 0.05) {
          this.dashHitBotIds.add(bot.id);
          this.applyDamageToBot(bot, 105, false, 'doublescythe', 'You', true, true);
          this.spawnHitSparks(bCenter, 0xfb7185, 10);
          this.spawnFloatingDamage(bCenter, 105, false);
          bestHitKind = 'body';
          const heal = Math.round(28 * this.settings.healthFactor);
          this.playerHealth = Math.min(this.maxHealth, this.playerHealth + heal);
        }
      }
    } else if (this.weaponId === 'katana') {
      // Katana RMB: Iaido Dash Strike
      this.startPlayerDash(baseForward, 30.0, 0.24, 3.4, {
        damage: 95,
        weapon: 'katana',
        colorHex: 0xa855f7,
        grantUltCharge: true,
      });
      this.meleeSpecialAnim = 'katana_dash';
      this.meleeSpecialDuration = 0.28;
      this.meleeSpecialTimer = 0.28;
      soundEngine.playDash();
      this.spawnHitSparks(camPos.clone().addScaledVector(baseForward, 1.5), 0xa855f7, 10);

      for (const bot of this.bots) {
        if (!bot.alive) continue;
        if (isTeamMode(this.mode) && bot.team === 'blue') continue;
        const bCenter = _vecB.set(bot.position.x, bot.position.y + 1.15, bot.position.z);
        const toBot = _vecA.subVectors(bCenter, camPos);
        const dist = toBot.length();
        if (dist <= 6.2 && toBot.normalize().dot(baseForward) > 0.45) {
          this.dashHitBotIds.add(bot.id);
          const dmg = 95;
          this.applyDamageToBot(bot, dmg, false, 'katana', 'You', true, true);
          this.spawnHitSparks(bCenter, 0xa855f7, 12);
          this.spawnFloatingDamage(bCenter, dmg, false);
          bestHitKind = 'body';
        }
      }
    } else if (this.weaponId === 'karambit') {
      // Karambit RMB: Blink Pounce double cross-slash
      this.startPlayerDash(baseForward, 25.5, 0.2, 3.2, {
        damage: 85,
        weapon: 'karambit',
        colorHex: 0x38bdf8,
        grantUltCharge: true,
      });
      this.meleeSpecialAnim = 'karambit_cross';
      this.meleeSpecialDuration = 0.26;
      this.meleeSpecialTimer = 0.26;
      soundEngine.playDash();

      for (const bot of this.bots) {
        if (!bot.alive) continue;
        if (isTeamMode(this.mode) && bot.team === 'blue') continue;
        const headCenter = _vecB.set(bot.position.x, bot.position.y + 1.55, bot.position.z);
        const toBot = _vecA.subVectors(headCenter, camPos);
        const dist = toBot.length();
        if (dist <= 5.0 && toBot.normalize().dot(baseForward) > 0.5) {
          this.dashHitBotIds.add(bot.id);
          const isHead = toBot.dot(baseForward) > 0.88;
          const dmg = isHead ? 105 : 85;
          this.applyDamageToBot(bot, dmg, isHead, 'karambit', 'You', true, true);
          this.spawnHitSparks(headCenter, 0x38bdf8, 10);
          this.spawnFloatingDamage(headCenter, dmg, isHead);
          bestHitKind = isHead ? 'head' : 'body';
        }
      }
    } else if (this.weaponId === 'waraxe') {
      // War Axe RMB: Seismic Ground Slam AoE shockwave
      this.isSliding = false;
      this.impulseTimer = 0.45;
      this.playerVel.x = fwdX * 14.5;
      this.playerVel.z = fwdZ * 14.5;
      this.playerVel.y = Math.max(this.playerVel.y, 5.2);
      this.grounded = false;
      this.meleeSpecialAnim = 'waraxe_slam';
      this.meleeSpecialDuration = 0.34;
      this.meleeSpecialTimer = 0.34;
      soundEngine.playSlam();

      const slamPos = this.playerPos.clone().addScaledVector(
        new THREE.Vector3(fwdX, 0, fwdZ),
        2.2
      );
      slamPos.y = Math.max(0.18, this.playerPos.y + 0.18);
      this.spawnShockwave(slamPos, 0xfb923c);
      this.spawnHitSparks(slamPos, 0xfb923c, 18);

      const radius = 5.8;
      for (const bot of this.bots) {
        if (!bot.alive) continue;
        if (isTeamMode(this.mode) && bot.team === 'blue') continue;
        const bCenter = _vecB.set(bot.position.x, bot.position.y + 0.9, bot.position.z);
        const d = bCenter.distanceTo(slamPos);
        if (d <= radius) {
          const falloff = 1 - (d / radius) * 0.6;
          const dmg = Math.round(105 * falloff);
          this.applyDamageToBot(bot, dmg, false, 'waraxe', 'You', true, true);
          const push = bCenter.clone().sub(slamPos);
          push.y = 0;
          if (push.lengthSq() > 0.001) push.normalize();
          bot.velocity.x += push.x * 18 * falloff;
          bot.velocity.z += push.z * 18 * falloff;
          bot.velocity.y = Math.max(bot.velocity.y, 8.5 * falloff);
          this.spawnFloatingDamage(bCenter, dmg, false);
          bestHitKind = 'body';
        }
      }
    }

    if (bestHitKind !== 'none') {
      this.hitMarker = bestHitKind;
      this.hitMarkerTimer = 0.2;
      this.hitMarkerSeq += 1;
      soundEngine.playHitMarker(bestHitKind === 'head');
    }
  }

  private triggerSuperSpecial() {
    if (!this.playerAlive || this.phase !== 'playing') return;
    if (this.superCharge < 0.999) {
      return;
    }

    this.superCharge = 0;
    this.onMissionEvent?.({ supers: 1 });
    this.spawnProtectUntilMs = 0;
    this.switchAnimTimer = 0;
    this.cancelInspect();
    this.syncCameraTransform();
    const camPos = this.camera.position.clone();
    const baseForward = new THREE.Vector3(0, 0, -1)
      .applyQuaternion(this.camera.quaternion)
      .normalize();
    const rightVec = new THREE.Vector3(1, 0, 0)
      .applyQuaternion(this.camera.quaternion)
      .normalize();
    const upVec = new THREE.Vector3(0, 1, 0);

    const horizLen = Math.hypot(baseForward.x, baseForward.z) || 1;
    const fwdX = baseForward.x / horizLen;
    const fwdZ = baseForward.z / horizLen;
    const spec = WEAPONS[this.weaponId];
    let bestHitKind: 'none' | 'body' | 'head' = 'none';

    if (this.weaponId === 'doublescythe') {
      // Double Scythe SUPER: Throw BOTH spinning boomerang scythes forward!
      this.scytheHiddenTimer = 0.92;
      this.throwAnimDuration = 0.28;
      this.throwAnimTimer = 0.28;
      soundEngine.playDash();
      this.spawnGlowSprite(camPos.clone().addScaledVector(baseForward, 1.1), 0xfb7185, 0.9, 2.5, 0.26);

      for (const side of [-1, 1] as const) {
        const origin = camPos.clone().addScaledVector(rightVec, side * 0.42);
        const dir = baseForward.clone().addScaledVector(rightVec, -side * 0.045).normalize();
        this.spawnProjectile(
          'scythe_throw',
          'doublescythe',
          origin,
          dir,
          44,
          105,
          0xfb7185,
          true
        );
      }
      return;
    }

    if (this.weaponId === 'scythe') {
      // Single Scythe SUPER: Crimson Super Dash — massive cross-arena hyper-dash (~34m) + 155 DMG harvest & +45 HP lifesteal
      this.startPlayerDash(baseForward, 76.0, 0.48, 5.6, {
        damage: 155,
        weapon: 'scythe',
        colorHex: 0xf43f5e,
        lifesteal: 45,
        grantUltCharge: false,
      });
      this.meleeSpecialAnim = 'scythe_spin';
      this.meleeSpecialDuration = 0.52;
      this.meleeSpecialTimer = 0.52;
      soundEngine.playDash();
      this.spawnShockwave(this.playerPos.clone().setY(this.playerPos.y + 0.24), 0xf43f5e);
      this.spawnShockwave(this.playerPos.clone().setY(this.playerPos.y + 0.65), 0xfb7185);
      this.spawnGlowSprite(camPos.clone().addScaledVector(baseForward, 1.8), 0xf43f5e, 1.5, 4.8, 0.36);
      this.spawnHitSparks(camPos.clone().addScaledVector(baseForward, 1.5), 0xf43f5e, 18);

      for (const bot of this.bots) {
        if (!bot.alive) continue;
        if (isTeamMode(this.mode) && bot.team === 'blue') continue;
        const bCenter = _vecB.set(bot.position.x, bot.position.y + 1.1, bot.position.z);
        const toBot = _vecA.subVectors(bCenter, camPos);
        if (toBot.length() <= 7.2 && toBot.normalize().dot(baseForward) > 0.05) {
          this.dashHitBotIds.add(bot.id);
          this.applyDamageToBot(bot, 145, false, 'scythe', 'You', true, false);
          this.spawnHitSparks(bCenter, 0xf43f5e, 14);
          this.spawnFloatingDamage(bCenter, 145, false);
          if (this.playerAlive) {
            const heal = Math.round(40 * this.settings.healthFactor);
            this.playerHealth = Math.min(this.maxHealth, this.playerHealth + heal);
          }
          bestHitKind = 'body';
        }
      }
      if (bestHitKind !== 'none') {
        this.hitMarker = bestHitKind;
        this.hitMarkerTimer = 0.22;
        this.hitMarkerSeq += 1;
        soundEngine.playHitMarker(false);
      }
      return;
    }

    if (this.weaponId === 'katana') {
      // Katana SUPER: Judgment Cut — 5 wide violet energy blade waves (no dash, leaving Super Dash unique to Single Scythe)
      this.meleeComboStep = 1;
      this.meleeSwingDuration = 0.28;
      this.meleeSwingTimer = 0.28;
      soundEngine.playShoot('katana', 1.0);
      this.spawnGlowSprite(camPos.clone().addScaledVector(baseForward, 2.2), 0xa855f7, 1.4, 4.2, 0.3);
      this.spawnShockwave(this.playerPos.clone().setY(this.playerPos.y + 0.25), 0xa855f7);
      for (const yawOff of [-0.24, -0.12, 0, 0.12, 0.24]) {
        const d = baseForward.clone().applyAxisAngle(upVec, yawOff).normalize();
        const end = camPos.clone().addScaledVector(d, 26);
        this.spawnTracer(camPos.clone().addScaledVector(d, 0.5), end, 0xa855f7, 0.26);
        for (const bot of this.bots) {
          if (!bot.alive) continue;
          if (isTeamMode(this.mode) && bot.team === 'blue') continue;
          const center = _vecB.set(bot.position.x, bot.position.y + 1.2, bot.position.z);
          if (this.distSqPointToRayStep(camPos, d, 26, center) < 1.05 * 1.05) {
            this.applyDamageToBot(bot, 115, false, 'katana', 'You', true, false);
            this.spawnHitSparks(center, 0xa855f7, 12);
            this.spawnFloatingDamage(center, 115, false);
            bestHitKind = 'body';
          }
        }
      }
    } else if (this.weaponId === 'karambit') {
      // Karambit SUPER: Shadow Barrage — instant 5-blade cyan blink slash fan
      this.meleeComboStep = 0;
      this.meleeSwingDuration = 0.24;
      this.meleeSwingTimer = 0.24;
      soundEngine.playDash();
      this.spawnGlowSprite(camPos.clone().addScaledVector(baseForward, 1.5), 0x38bdf8, 1.0, 3.2, 0.24);
      for (const yawOff of [-0.18, -0.09, 0, 0.09, 0.18]) {
        const d = baseForward.clone().applyAxisAngle(upVec, yawOff).normalize();
        const end = camPos.clone().addScaledVector(d, 48);
        this.spawnTracer(camPos.clone().addScaledVector(d, 0.4), end, 0x38bdf8, 0.22);
        for (const bot of this.bots) {
          if (!bot.alive) continue;
          if (isTeamMode(this.mode) && bot.team === 'blue') continue;
          const center = _vecB.set(bot.position.x, bot.position.y + 1.35, bot.position.z);
          if (this.distSqPointToRayStep(camPos, d, 48, center) < 0.8 * 0.8) {
            this.applyDamageToBot(bot, 82, true, 'karambit', 'You', true, false);
            this.spawnHitSparks(center, 0x38bdf8, 10);
            this.spawnFloatingDamage(center, 82, true);
            bestHitKind = 'head';
          }
        }
      }
    } else if (this.weaponId === 'waraxe') {
      this.impulseTimer = 0.55;
      this.playerVel.y = 8.5;
      this.grounded = false;
      this.meleeSpecialAnim = 'waraxe_slam';
      this.meleeSpecialDuration = 0.36;
      this.meleeSpecialTimer = 0.36;
      soundEngine.playSlam();
      const slamPos = this.playerPos.clone().addScaledVector(new THREE.Vector3(fwdX, 0, fwdZ), 2.4);
      slamPos.y = Math.max(0.2, this.playerPos.y + 0.2);
      this.spawnShockwave(slamPos, 0xfb923c);
      this.spawnGlowSprite(slamPos, 0xfb923c, 1.5, 6.0, 0.35);
      this.spawnHitSparks(slamPos, 0xfb923c, 22);
      for (const bot of this.bots) {
        if (!bot.alive) continue;
        if (isTeamMode(this.mode) && bot.team === 'blue') continue;
        const bCenter = _vecB.set(bot.position.x, bot.position.y + 0.9, bot.position.z);
        const d = bCenter.distanceTo(slamPos);
        if (d <= 8.5) {
          const dmg = Math.round(145 * (1 - (d / 8.5) * 0.45));
          this.applyDamageToBot(bot, dmg, false, 'waraxe', 'You', true, false);
          const push = bCenter.clone().sub(slamPos).setY(0).normalize();
          bot.velocity.x += push.x * 22;
          bot.velocity.z += push.z * 22;
          bot.velocity.y = Math.max(bot.velocity.y, 10);
          this.spawnFloatingDamage(bCenter, dmg, false);
          bestHitKind = 'body';
        }
      }
    } else if (this.weaponId === 'shield') {
      soundEngine.playSlam();
      const pulsePos = this.playerPos.clone().addScaledVector(new THREE.Vector3(fwdX, 0, fwdZ), 2.0);
      this.spawnShockwave(pulsePos, 0x60a5fa);
      this.spawnGlowSprite(pulsePos, 0x60a5fa, 1.2, 5.2, 0.32);
      this.playerHealth = Math.min(this.maxHealth, this.playerHealth + Math.round(50 * this.settings.healthFactor));
      for (const bot of this.bots) {
        if (!bot.alive) continue;
        if (isTeamMode(this.mode) && bot.team === 'blue') continue;
        const bCenter = _vecB.set(bot.position.x, bot.position.y + 1.0, bot.position.z);
        if (bCenter.distanceTo(pulsePos) <= 7.5) {
          this.applyDamageToBot(bot, 95, false, 'shield', 'You', true, false);
          const push = bCenter.clone().sub(pulsePos).setY(0).normalize();
          bot.velocity.x += push.x * 20;
          bot.velocity.z += push.z * 20;
          bot.velocity.y = Math.max(bot.velocity.y, 8);
          this.spawnFloatingDamage(bCenter, 95, false);
          bestHitKind = 'body';
        }
      }
    } else if (this.weaponId === 'shuriken') {
      this.throwAnimDuration = 0.26;
      this.throwAnimTimer = 0.26;
      soundEngine.playShoot('shuriken', 1.0);
      for (const yawOff of [-0.24, -0.16, -0.08, 0, 0.08, 0.16, 0.24]) {
        const d = baseForward.clone().applyAxisAngle(upVec, yawOff).normalize();
        this.spawnProjectile('shuriken', 'shuriken', camPos, d, 62, 55, 0x38bdf8, true);
      }
    } else if (this.weaponId === 'frag') {
      this.throwAnimDuration = 0.26;
      this.throwAnimTimer = 0.26;
      soundEngine.playShoot('gl', 1.0);
      for (const yawOff of [-0.14, 0, 0.14]) {
        const d = baseForward.clone().applyAxisAngle(upVec, yawOff).normalize();
        this.spawnProjectile('frag', 'frag', camPos, d, 30, 120, 0xef4444, true);
      }
    } else if (this.weaponId === 'flashbang') {
      this.throwAnimDuration = 0.26;
      this.throwAnimTimer = 0.26;
      soundEngine.playExplosion(0.9);
      const center = camPos.clone().addScaledVector(baseForward, 2.5);
      this.spawnGlowSprite(center, 0xffffff, 2.0, 9.0, 0.42);
      this.spawnShockwave(this.playerPos.clone().setY(0.25), 0xfef08a);
      for (const bot of this.bots) {
        if (!bot.alive) continue;
        if (isTeamMode(this.mode) && bot.team === 'blue') continue;
        const bCenter = _vecB.set(bot.position.x, bot.position.y + 1.1, bot.position.z);
        if (bCenter.distanceTo(this.playerPos) <= 14) {
          bot.stunTimer = 3.0;
          this.applyDamageToBot(bot, 60, false, 'flashbang', 'You', true, false);
          this.spawnFloatingDamage(bCenter, 60, false);
          bestHitKind = 'body';
        }
      }
    } else if (this.weaponId === 'smoke') {
      soundEngine.playBounce();
      this.spawnSmokeCloud(this.playerPos.clone());
      this.playerHealth = Math.min(this.maxHealth, this.playerHealth + Math.round(55 * this.settings.healthFactor));
      this.impulseTimer = 0.45;
      this.playerVel.x += fwdX * 16;
      this.playerVel.z += fwdZ * 16;
      this.playerVel.y = Math.max(this.playerVel.y, 4.0);
      this.grounded = false;
    } else if (this.weaponId === 'sniper') {
      soundEngine.playShoot('sniper', 1.0);
      const endPt = camPos.clone().addScaledVector(baseForward, 220);
      this.spawnTracer(camPos.clone().addScaledVector(baseForward, 0.6), endPt, 0x38bdf8, 0.35);
      for (const bot of this.bots) {
        if (!bot.alive) continue;
        if (isTeamMode(this.mode) && bot.team === 'blue') continue;
        const center = _vecB.set(bot.position.x, bot.position.y + 1.35, bot.position.z);
        if (this.distSqPointToRayStep(camPos, baseForward, 220, center) < 0.9 * 0.9) {
          this.applyDamageToBot(bot, 170, true, 'sniper', 'You', true, false);
          this.spawnHitSparks(center, 0x38bdf8, 14);
          this.spawnFloatingDamage(center, 170, true);
          bestHitKind = 'head';
        }
      }
    } else if (this.weaponId === 'bow') {
      soundEngine.playShoot('bow', 1.0);
      for (const yawOff of [-0.12, -0.06, 0, 0.06, 0.12]) {
        const d = baseForward.clone().applyAxisAngle(upVec, yawOff).normalize();
        this.spawnProjectile('bow', 'bow', camPos, d, 72, 95, 0x2dd4bf, true);
      }
    } else if (this.weaponId === 'rpg' || this.weaponId === 'gl') {
      // Exclusive Triple Salvo for RPG / Grenade Launcher
      soundEngine.playShoot(this.weaponId, 1.0);
      const kind: ProjectileKind = this.weaponId === 'gl' ? 'gl' : 'rpg';
      for (const yawOff of [-0.075, 0, 0.075]) {
        const d = baseForward.clone().applyAxisAngle(upVec, yawOff).normalize();
        this.spawnProjectile(kind, this.weaponId, camPos, d, 48, 86, spec.accentHex, true);
      }
    } else if (this.weaponId === 'paintball') {
      soundEngine.playShoot('paintball', 1.0);
      for (let i = -3; i <= 3; i++) {
        const d = baseForward.clone().applyAxisAngle(upVec, i * 0.045).normalize();
        const c = PAINTBALL_COLORS[(this.paintballIdx + i + 7) % PAINTBALL_COLORS.length];
        this.spawnProjectile('paintball', 'paintball', camPos, d, 68, 56, c, true);
      }
    } else if (this.weaponId === 'shawty') {
      // Dragon's Breath fiery 14-pellet cone
      soundEngine.playShoot('shawty', 1.0);
      this.spawnGlowSprite(camPos.clone().addScaledVector(baseForward, 1.1), 0xf97316, 0.8, 2.8, 0.22);
      for (let p = 0; p < 14; p++) {
        const d = baseForward.clone();
        d.x += (Math.random() - 0.5) * 0.16;
        d.y += (Math.random() - 0.5) * 0.12;
        d.z += (Math.random() - 0.5) * 0.16;
        d.normalize();
        const end = camPos.clone().addScaledVector(d, 48);
        this.spawnTracer(camPos.clone().addScaledVector(d, 0.5), end, 0xfb923c, 0.22);
        for (const bot of this.bots) {
          if (!bot.alive) continue;
          if (isTeamMode(this.mode) && bot.team === 'blue') continue;
          const center = _vecB.set(bot.position.x, bot.position.y + 1.2, bot.position.z);
          if (this.distSqPointToRayStep(camPos, d, 48, center) < 0.72 * 0.72) {
            this.applyDamageToBot(bot, 38, false, 'shawty', 'You', true, false);
            this.spawnHitSparks(center, 0xf97316, 4);
            this.spawnFloatingDamage(center, 38, false);
            bestHitKind = 'body';
          }
        }
      }
    } else if (spec.category === 'secondary') {
      soundEngine.playShoot(this.weaponId, 1.0);
      for (const yawOff of [-0.09, -0.045, 0, 0.045, 0.09]) {
        const d = baseForward.clone().applyAxisAngle(upVec, yawOff).normalize();
        const end = camPos.clone().addScaledVector(d, 140);
        this.spawnTracer(camPos.clone().addScaledVector(d, 0.5), end, spec.accentHex, 0.22);
        for (const bot of this.bots) {
          if (!bot.alive) continue;
          if (isTeamMode(this.mode) && bot.team === 'blue') continue;
          const center = _vecB.set(bot.position.x, bot.position.y + 1.3, bot.position.z);
          if (this.distSqPointToRayStep(camPos, d, 140, center) < 0.72 * 0.72) {
            this.applyDamageToBot(bot, 78, true, this.weaponId, 'You', true, false);
            this.spawnHitSparks(center, spec.accentHex, 8);
            this.spawnFloatingDamage(center, 78, true);
            bestHitKind = 'head';
          }
        }
      }
    } else {
      // Bullet Primaries: Overdrive Hail — 9-round fanned overdrive piercing tracer volley (unique vs RPG rockets)
      soundEngine.playShoot(this.weaponId, 1.0);
      this.recoilPitchOffset = Math.min(0.14, this.recoilPitchOffset + 0.05);
      this.recoilZOffset = Math.min(0.22, this.recoilZOffset + 0.14);
      for (let i = -4; i <= 4; i++) {
        const d = baseForward.clone().applyAxisAngle(upVec, i * 0.032).normalize();
        const end = camPos.clone().addScaledVector(d, 160);
        this.spawnTracer(camPos.clone().addScaledVector(d, 0.5), end, spec.accentHex, 0.24);
        for (const bot of this.bots) {
          if (!bot.alive) continue;
          if (isTeamMode(this.mode) && bot.team === 'blue') continue;
          const center = _vecB.set(bot.position.x, bot.position.y + 1.3, bot.position.z);
          if (this.distSqPointToRayStep(camPos, d, 160, center) < 0.72 * 0.72) {
            this.applyDamageToBot(bot, 68, true, this.weaponId, 'You', true, false);
            this.spawnHitSparks(center, spec.accentHex, 8);
            this.spawnFloatingDamage(center, 68, true);
            bestHitKind = 'head';
          }
        }
      }
    }

    if (bestHitKind !== 'none') {
      this.hitMarker = bestHitKind;
      this.hitMarkerTimer = 0.22;
      this.hitMarkerSeq += 1;
      soundEngine.playHitMarker(bestHitKind === 'head');
    }
  }

  private tryFire() {
    if (!this.playerAlive || this.phase !== 'playing' || this.chatOpen) return;
    const now = performance.now();
    if (now < this.nextFireMs) return;

    const spec = WEAPONS[this.weaponId];
    if (this.isReloading) return;

    // Exact feature: Minigun spin-up gate
    if (spec.spinUpTimeMs && this.minigunSpin < 0.9) {
      return;
    }

    if (spec.magSize > 0 && this.ammoMap[this.weaponId] <= 0) {
      this.startReload();
      return;
    }

    this.cancelInspect();
    this.nextFireMs = now + spec.fireRateMs;

    if (spec.burstCount && spec.burstCount > 1) {
      this.burstRemaining = spec.burstCount - 1;
      this.burstNextShotMs = now + (spec.burstIntervalMs ?? 68);
    }

    this.executeSingleShot();
  }

  private spawnProjectile(
    kind: ProjectileKind,
    weaponId: WeaponId,
    origin: THREE.Vector3,
    dir: THREE.Vector3,
    speed: number,
    damage: number,
    colorHex: number,
    fromSuper = false
  ) {
    const spec = WEAPONS[weaponId];
    let geo: THREE.BufferGeometry = this.rocketGeo;
    if (kind === 'gl' || kind === 'frag' || kind === 'flashbang' || kind === 'smoke') {
      geo = this.grenadeGeo;
    } else if (kind === 'paintball') {
      geo = this.paintballGeo;
    } else if (kind === 'bow') {
      geo = this.arrowGeo;
    } else if (kind === 'shuriken') {
      geo = this.shurikenGeo;
    } else if (kind === 'scythe_throw') {
      geo = this.scytheThrowGeo;
    }

    const mat = new THREE.MeshStandardMaterial({
      color: colorHex,
      emissive: colorHex,
      emissiveIntensity:
        kind === 'paintball' || kind === 'rpg' || kind === 'scythe_throw' ? 1.8 : 0.95,
      roughness: 0.25,
      metalness: kind === 'paintball' ? 0.1 : 0.5,
      side: kind === 'scythe_throw' ? THREE.DoubleSide : THREE.FrontSide,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.copy(origin).addScaledVector(dir, 0.35);
    if (kind === 'bow' || kind === 'rpg') {
      _quat.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
      mesh.quaternion.copy(_quat);
    } else if (kind === 'scythe_throw') {
      mesh.rotation.x = Math.PI / 2;
    }
    this.scene.add(mesh);

    this.projectiles.push({
      kind,
      weaponId,
      mesh,
      pos: mesh.position.clone(),
      vel: dir.clone().multiplyScalar(speed),
      gravity: kind === 'scythe_throw' ? 0 : spec.gravity ?? 0,
      bouncesLeft: kind === 'scythe_throw' ? 0 : spec.bounces ?? 0,
      damage,
      headshotMult: spec.headshotMult,
      splashRadius:
        kind === 'scythe_throw'
          ? 0
          : spec.splashRadius > 0
          ? spec.splashRadius
          : weaponId !== 'rpg' && weaponId !== 'gl' && kind === 'rpg'
          ? 3.8
          : spec.splashRadius,
      knockback: spec.knockback ?? 0,
      colorHex,
      ownerId: 'player',
      ownerName: 'You',
      ownerIsPlayer: true,
      team: isTeamMode(this.mode) ? 'blue' : 'none',
      life: kind === 'gl' || kind === 'frag' ? 1.5 : kind === 'scythe_throw' ? 1.15 : 3.5,
      boomerangElapsed: 0,
      boomerangReturning: false,
      hitIds: kind === 'scythe_throw' ? new Set<string>() : undefined,
      fromSuper,
    });
  }

  private executeSingleShot() {
    if (!this.playerAlive || this.phase !== 'playing' || this.isReloading) return;
    const spec = WEAPONS[this.weaponId];

    if (spec.magSize > 0) {
      if (this.ammoMap[this.weaponId] <= 0) {
        this.burstRemaining = 0;
        this.startReload();
        return;
      }
      this.ammoMap[this.weaponId] -= 1;
      if (this.ammoMap[this.weaponId] === 0) {
        this.burstRemaining = 0;
        setTimeout(() => {
          if (this.phase === 'playing' && this.playerAlive) this.startReload();
        }, 120);
      }
    }

    soundEngine.playShoot(this.weaponId, 1.0);
    this.spawnProtectUntilMs = 0;
    this.syncCameraTransform();
    const camPos = this.camera.position.clone();
    const baseForward = new THREE.Vector3(0, 0, -1)
      .applyQuaternion(this.camera.quaternion)
      .normalize();

    this.switchAnimTimer = 0;
    this.recoilPitchOffset = Math.min(0.16, this.recoilPitchOffset + spec.recoilPitch);
    this.recoilZOffset = Math.min(0.24, this.recoilZOffset + spec.recoilKickZ);
    this.recoilRollOffset =
      (Math.random() - 0.5) * 0.08 + (this.dualToggle ? 0.035 : -0.035);
    this.boltKick = 1;

    const vm = this.viewModels[this.weaponId];
    if (vm && spec.category !== 'melee' && this.weaponId !== 'paintball' && spec.category !== 'utility') {
      vm.muzzleFlash.visible = true;
      vm.muzzleFlash.material.rotation = Math.random() * Math.PI * 2;
      this.muzzleFlashTimer = 0.052;
      // Punchy dynamic FOV kick scaled by weapon weight
      const kickAmt =
        this.weaponId === 'sniper' || this.weaponId === 'rpg' || this.weaponId === 'shawty'
          ? 4.2
          : this.weaponId === 'deagle' || this.weaponId === 'revolver' || this.weaponId === 'gl'
          ? 2.8
          : this.weaponId === 'scar' || this.weaponId === 'lmg' || this.weaponId === 'ak47'
          ? 1.7
          : 1.0;
      this.shotFovKick = Math.min(5.5, this.shotFovKick + kickAmt);
    }

    if (this.weaponId === 'duals') {
      this.dualToggle = !this.dualToggle;
      if (this.dualToggle) this.dualRecoilLeft = 0.085;
      else this.dualRecoilRight = 0.085;
    }

    if (
      this.weaponId === 'shuriken' ||
      this.weaponId === 'frag' ||
      this.weaponId === 'flashbang' ||
      this.weaponId === 'smoke'
    ) {
      this.throwAnimDuration = 0.24;
      this.throwAnimTimer = 0.24;
    }

    if (spec.category === 'melee' || this.weaponId === 'shield') {
      this.meleeComboStep = (this.meleeComboStep + 1) % 2;
      this.meleeSwingDuration =
        spec.fireRateMs <= 260 ? 0.19 : spec.fireRateMs >= 500 ? 0.28 : 0.23;
      this.meleeSwingTimer = this.meleeSwingDuration;
      this.spawnHitSparks(camPos.clone().addScaledVector(baseForward, 1.45), spec.accentHex, 5);
      // Forward dash lunge on Katana & Scythe slashes (without canceling active RMB dash)
      const slashLunge =
        spec.lungeSpeed ??
        (this.weaponId === 'scythe' || this.weaponId === 'doublescythe' ? 16.5 : 0);
      if (slashLunge > 0 && this.dashTimer <= 0) {
        this.isSliding = false;
        this.impulseTimer = 0.26;
        const horizLen = Math.hypot(baseForward.x, baseForward.z) || 1;
        this.playerVel.x = (baseForward.x / horizLen) * Math.max(15.0, slashLunge);
        this.playerVel.z = (baseForward.z / horizLen) * Math.max(15.0, slashLunge);
        if (this.grounded) {
          this.playerVel.y = 3.2;
          this.grounded = false;
        }
      }
    }

    const muzzleWorld = new THREE.Vector3();
    if (vm) {
      vm.muzzlePoint.getWorldPosition(muzzleWorld);
    } else {
      muzzleWorld.copy(this.camera.position);
    }

    // Eject spinning brass shell casing & brief muzzle glow for ballistic guns
    if (BALLISTIC_SHELL_WEAPONS.has(this.weaponId)) {
      const camRight = new THREE.Vector3(1, 0, 0)
        .applyQuaternion(this.camera.quaternion)
        .normalize();
      const camUp = new THREE.Vector3(0, 1, 0)
        .applyQuaternion(this.camera.quaternion)
        .normalize();
      const ejectOrigin = this.isAds
        ? camPos
            .clone()
            .addScaledVector(baseForward, 0.35)
            .addScaledVector(camRight, 0.16)
            .addScaledVector(camUp, -0.06)
        : muzzleWorld.clone().addScaledVector(baseForward, -0.22);
      this.spawnShellCasing(ejectOrigin, camRight, camUp);
      if (!this.isAds && this.weaponId !== 'minigun') {
        this.spawnGlowSprite(muzzleWorld, 0xfef08a, 0.18, 0.48, 0.06);
      }
    }

    // Physical projectile weapons (Rocket Launcher, Grenade Launcher, Paintball, Shuriken, Frag, Flashbang, Smoke)
    if (spec.projectileSpeed > 0) {
      const spread = this.isAds ? spec.adsSpread : spec.spread;
      _rayDir.copy(baseForward);
      if (spread > 0) {
        _rayDir.x += (Math.random() - 0.5) * spread * 2;
        _rayDir.y += (Math.random() - 0.5) * spread * 2;
        _rayDir.z += (Math.random() - 0.5) * spread * 2;
        _rayDir.normalize();
      }

      let colorHex = spec.accentHex;
      if (this.weaponId === 'paintball') {
        colorHex = PAINTBALL_COLORS[this.paintballIdx % PAINTBALL_COLORS.length];
        this.paintballIdx += 1;
      }

      const kind: ProjectileKind =
        this.weaponId === 'gl'
          ? 'gl'
          : this.weaponId === 'paintball'
          ? 'paintball'
          : this.weaponId === 'shuriken'
          ? 'shuriken'
          : this.weaponId === 'frag'
          ? 'frag'
          : this.weaponId === 'flashbang'
          ? 'flashbang'
          : this.weaponId === 'smoke'
          ? 'smoke'
          : 'rpg';
      this.spawnProjectile(
        kind,
        this.weaponId,
        camPos,
        _rayDir,
        spec.projectileSpeed,
        spec.damage,
        colorHex
      );
      return;
    }

    // Scythe / Double Scythe sweeping AoE cleave hits all enemies inside forward arc
    if (this.weaponId === 'scythe' || this.weaponId === 'doublescythe') {
      let bestHitKind: 'none' | 'body' | 'head' = 'none';
      for (const bot of this.bots) {
        if (!bot.alive) continue;
        if (isTeamMode(this.mode) && bot.team === 'blue') continue;
        const bCenter = _vecB.set(bot.position.x, bot.position.y + 1.15, bot.position.z);
        const toBot = _vecA.subVectors(bCenter, camPos);
        const dist = toBot.length();
        if (dist <= spec.range) {
          toBot.normalize();
          if (toBot.dot(baseForward) > 0.34) {
            this.applyDamageToBot(bot, spec.damage, false, this.weaponId, 'You', true);
            this.spawnHitSparks(bCenter, spec.accentHex, 8);
            this.spawnFloatingDamage(bCenter, spec.damage, false);
            bestHitKind = 'body';
            if (spec.lifesteal && this.playerAlive) {
              const heal = Math.round(spec.lifesteal * this.settings.healthFactor);
              this.playerHealth = Math.min(this.maxHealth, this.playerHealth + heal);
            }
          }
        }
      }
      if (this.mpActive && this.mpBridge) {
        const hitCenter = camPos.clone().addScaledVector(baseForward, spec.range * 0.55);
        const remoteHit = this.remotePlayers.checkSphereHit(
          hitCenter,
          spec.range * 0.55,
          this.mpLocalTeam,
          isTeamMode(this.mode),
        );
        if (remoteHit) {
          this.mpBridge.onLocalHit({
            targetId: remoteHit.playerId,
            weaponId: this.weaponId,
            headshot: false,
            hitPoint: [hitCenter.x, hitCenter.y, hitCenter.z],
          });
          bestHitKind = 'body';
        }
      }
      if (bestHitKind !== 'none') {
        this.hitMarker = bestHitKind;
        this.hitMarkerTimer = 0.18;
        this.hitMarkerSeq += 1;
        soundEngine.playHitMarker(false);
      }
      return;
    }

    const spread = this.isAds ? spec.adsSpread : spec.spread;
    let bestHitKind: 'none' | 'body' | 'head' = 'none';

    for (let p = 0; p < spec.pellets; p++) {
      _rayDir.copy(baseForward);
      if (spread > 0) {
        _rayDir.x += (Math.random() - 0.5) * spread * 2;
        _rayDir.y += (Math.random() - 0.5) * spread * 2;
        _rayDir.z += (Math.random() - 0.5) * spread * 2;
        _rayDir.normalize();
      }

      const wallDist = this.arena
        ? raycastColliders(
            camPos,
            _rayDir,
            spec.range,
            this.arena.colliders,
            this.arena.ramps
          )
        : spec.range;

      let closestBot: BotActor | null = null;
      let closestDist = wallDist;
      let isHeadshot = false;

      for (let b = 0; b < this.bots.length; b++) {
        const bot = this.bots[b];
        if (!bot.alive) continue;
        if (isTeamMode(this.mode) && bot.team === 'blue') continue;

        const headCenter = _vecA.set(bot.position.x, bot.position.y + 1.74, bot.position.z);
        const headHit = this.intersectRaySphere(camPos, _rayDir, headCenter, 0.32);
        if (headHit !== null && headHit < closestDist) {
          closestDist = headHit;
          closestBot = bot;
          isHeadshot = true;
        }

        const torsoTop = _vecB.set(bot.position.x, bot.position.y + 1.22, bot.position.z);
        const torsoBot = _vecC.set(bot.position.x, bot.position.y + 0.65, bot.position.z);
        const h1 = this.intersectRaySphere(camPos, _rayDir, torsoTop, 0.45);
        const h2 = this.intersectRaySphere(camPos, _rayDir, torsoBot, 0.43);
        const bodyHit =
          h1 !== null && h2 !== null ? Math.min(h1, h2) : h1 !== null ? h1 : h2;
        if (bodyHit !== null && bodyHit < closestDist) {
          closestDist = bodyHit;
          closestBot = bot;
          isHeadshot = false;
        }
      }

      let remoteHitId: string | null = null;
      if (this.mpActive) {
        const remoteHit = this.remotePlayers.raycastHit(
          camPos,
          _rayDir,
          closestDist,
          this.mpLocalTeam,
          isTeamMode(this.mode),
        );
        if (remoteHit && remoteHit.dist < closestDist) {
          closestDist = remoteHit.dist;
          closestBot = null;
          remoteHitId = remoteHit.playerId;
          isHeadshot = remoteHit.headshot;
        }
      }

      const hitPoint = camPos.clone().addScaledVector(_rayDir, closestDist);

      if (spec.category !== 'melee') {
        const tracerOrigin = this.isAds
          ? camPos.clone().addScaledVector(_rayDir, 0.8)
          : muzzleWorld;
        const heavyCaliber =
          this.weaponId === 'sniper' ||
          this.weaponId === 'deagle' ||
          this.weaponId === 'revolver' ||
          this.weaponId === 'scar' ||
          this.weaponId === 'lmg';
        this.spawnTracer(
          tracerOrigin,
          hitPoint,
          this.getPlayerTracerHex(spec.accentHex),
          this.weaponId === 'sniper' ? 0.26 : heavyCaliber ? 0.13 : 0.095,
          this.weaponId === 'sniper' ? 1.8 : heavyCaliber ? 1.35 : 1.0
        );
        if (this.mpActive && this.mpBridge && p === 0) {
          this.mpBridge.onLocalShot({
            weaponId: this.weaponId,
            origin: [tracerOrigin.x, tracerOrigin.y, tracerOrigin.z],
            target: [hitPoint.x, hitPoint.y, hitPoint.z],
            tracerColor:
              this.customization.tracerColor === 'weapon'
                ? spec.accentColor
                : this.customization.tracerColor,
          });
        }
      }

      if (remoteHitId && this.mpBridge) {
        this.mpBridge.onLocalHit({
          targetId: remoteHitId,
          weaponId: this.weaponId,
          headshot: isHeadshot,
          hitPoint: [hitPoint.x, hitPoint.y, hitPoint.z],
        });
        this.spawnHitSparks(hitPoint, isHeadshot ? 0xfbbf24 : 0xef4444, 6);
        if (isHeadshot) bestHitKind = 'head';
        else if (bestHitKind === 'none') bestHitKind = 'body';
      } else if (closestBot) {
        const dmg = Math.round(spec.damage * (isHeadshot ? spec.headshotMult : 1));
        this.applyDamageToBot(closestBot, dmg, isHeadshot, this.weaponId, 'You', true);
        if (spec.knockback) {
          closestBot.velocity.x += _rayDir.x * spec.knockback;
          closestBot.velocity.z += _rayDir.z * spec.knockback;
          closestBot.velocity.y = Math.max(closestBot.velocity.y, 4.5);
        }
        this.spawnHitSparks(hitPoint, isHeadshot ? 0xfbbf24 : 0xef4444, 6);
        this.spawnFloatingDamage(hitPoint, dmg, isHeadshot);
        if (isHeadshot) bestHitKind = 'head';
        else if (bestHitKind === 'none') bestHitKind = 'body';
      } else if (wallDist < spec.range) {
        this.spawnHitSparks(hitPoint, spec.accentHex, 4);
      }
    }

    if (bestHitKind !== 'none') {
      this.hitMarker = bestHitKind;
      this.hitMarkerTimer = 0.18;
      this.hitMarkerSeq += 1;
      soundEngine.playHitMarker(bestHitKind === 'head');
    }
  }

  private intersectRaySphere(
    origin: THREE.Vector3,
    dir: THREE.Vector3,
    center: THREE.Vector3,
    radius: number
  ): number | null {
    const ocX = origin.x - center.x;
    const ocY = origin.y - center.y;
    const ocZ = origin.z - center.z;
    const b = ocX * dir.x + ocY * dir.y + ocZ * dir.z;
    const c = ocX * ocX + ocY * ocY + ocZ * ocZ - radius * radius;
    const disc = b * b - c;
    if (disc < 0) return null;
    const sq = Math.sqrt(disc);
    const t1 = -b - sq;
    const t2 = -b + sq;
    if (t1 >= 0) return t1;
    if (t2 >= 0) return 0;
    return null;
  }

  private applyDamageToBot(
    bot: BotActor,
    dmg: number,
    headshot: boolean,
    weapon: WeaponId,
    killerName: string,
    killerIsPlayer: boolean,
    grantUltCharge = true
  ) {
    if (!bot.alive) return;
    const dealtDamage = Math.max(0, Math.min(bot.health, dmg));
    bot.health -= dmg;
    bot.hitFlashTimer = 0.1;

    // Alert the bot to whip around & fight back if damaged from behind/flank
    if (bot.health > 0) {
      if (killerIsPlayer) {
        bot.alertPos.copy(this.playerPos);
        bot.alertTimer = 2.6;
      } else {
        const attackerBot = this.bots.find((b) => b.name === killerName);
        if (attackerBot) {
          bot.alertPos.copy(attackerBot.position);
          bot.alertTimer = 2.6;
        }
      }
    }

    if (killerIsPlayer && dealtDamage > 0) {
      const roundedDmg = Math.round(dealtDamage);
      this.playerDamageDealt += roundedDmg;
      if (headshot) {
        this.playerHeadshots += 1;
      }
      this.onMissionEvent?.({
        damage: roundedDmg,
        headshots: headshot ? 1 : 0,
      });
      if (grantUltCharge && this.superCharge < 1) {
        const ultDamageNeeded = 280 * this.settings.healthFactor;
        this.superCharge = Math.min(1, this.superCharge + dealtDamage / Math.max(50, ultDamageNeeded));
      }
    }

    if (bot.health <= 0) {
      bot.health = 0;
      bot.alive = false;
      bot.deathAnimTimer = 0.35;
      bot.respawnTimer = 2.6;
      bot.deaths += 1;
      this.spawnHitSparks(
        new THREE.Vector3(bot.position.x, bot.position.y + 1.1, bot.position.z),
        0xf59e0b,
        14
      );

      this.scoreboardDirty = true;
      this.pushKillFeed(killerName, bot.name, weapon, headshot, killerIsPlayer, false);

      if (this.mode === 'killconfirmed') {
        this.spawnDogTag(bot.position, bot.team === 'blue' ? 'blue' : 'red');
      } else if (this.mode === 'ctf') {
        this.dropFlagIfCarriedBy(bot.id, bot.position);
      }

      if (killerIsPlayer) {
        const dropRoll =
          headshot ||
          this.playerStreak + 1 >= COIN_REWARDS.STREAK_MIN_KILLS ||
          Math.random() < COIN_REWARDS.COIN_DROP_CHANCE;
        if (dropRoll) {
          this.spawnCoinDrop(bot.position);
        }
        this.registerPlayerKill(headshot, weapon);
      } else {
        const killerBot = this.bots.find((b) => b.name === killerName);
        if (killerBot) {
          killerBot.kills += 1;
          killerBot.health = Math.min(killerBot.maxHealth, killerBot.health + 20);
          if (this.mode === 'gungame') {
            killerBot.gunTier += 1;
            if (killerBot.gunTier >= GUN_GAME_LADDER.length) {
              this.endMatch(killerBot.name);
            } else {
              killerBot.weaponId = GUN_GAME_LADDER[killerBot.gunTier];
            }
          }
        }
        if (this.isKillScoreTeamMode()) {
          if (bot.team === 'red') this.blueScore += 1;
          else if (bot.team === 'blue') this.redScore += 1;
          if (this.blueScore >= this.targetScore) this.endMatch(this.getTeamWinnerLabel('blue'));
          if (this.redScore >= this.targetScore) this.endMatch(this.getTeamWinnerLabel('red'));
        } else if (this.isKillScoreSoloMode() && killerBot && killerBot.kills >= this.targetScore) {
          this.endMatch(killerBot.name);
        }
      }
    }
  }

  private isKillScoreTeamMode(): boolean {
    return (
      this.mode === 'duel1v1' ||
      this.mode === 'tdm2v2' ||
      this.mode === 'tdm3v3' ||
      this.mode === 'tdm'
    );
  }

  private isKillScoreSoloMode(): boolean {
    return this.mode === 'ffa' || this.mode === 'sniperonly';
  }

  private getTeamWinnerLabel(side: 'blue' | 'red'): string {
    if (this.mode === 'duel1v1') {
      if (side === 'blue') return 'You';
      return this.bots.find((b) => b.team === 'red')?.name ?? 'Crimson Rival';
    }
    return side === 'blue' ? 'Blue Team' : 'Crimson Team';
  }

  private registerPlayerKill(headshot: boolean, weapon: WeaponId) {
    this.playerKills += 1;
    this.playerStreak += 1;
    if (this.playerStreak > this.playerBestStreak) {
      this.playerBestStreak = this.playerStreak;
    }
    this.onMissionEvent?.({
      kills: 1,
      slideKills: this.isSliding ? 1 : 0,
      meleeKills: WEAPONS[weapon].category === 'melee' ? 1 : 0,
      streaks: this.playerStreak === 3 ? 1 : 0,
    });
    if (this.playerAlive) {
      const syphon = Math.round(20 * this.settings.healthFactor);
      this.playerHealth = Math.min(this.maxHealth, this.playerHealth + syphon);
    }
    soundEngine.playElimination();

    let reward = COIN_REWARDS.KILL;
    this.coinBreakdown.kills += COIN_REWARDS.KILL;
    const parts: string[] = ['Elimination'];
    if (headshot) {
      reward += COIN_REWARDS.HEADSHOT_BONUS;
      this.coinBreakdown.headshots += COIN_REWARDS.HEADSHOT_BONUS;
      parts.push('Headshot');
    }
    if (this.playerStreak >= COIN_REWARDS.STREAK_MIN_KILLS) {
      reward += COIN_REWARDS.STREAK_BONUS;
      this.coinBreakdown.streaks += COIN_REWARDS.STREAK_BONUS;
      parts.push(`${this.playerStreak}x Streak`);
    }
    this.addMatchCoins(reward, parts.join(' + '));

    if (STREAK_LABELS[this.playerStreak]) {
      this.streakBanner = STREAK_LABELS[this.playerStreak];
      this.streakBannerTimer = 2.0;
    } else if (this.playerStreak > 6) {
      this.streakBanner = `${this.playerStreak} KILL STREAK`;
      this.streakBannerTimer = 1.8;
    }

    if (this.mode === 'gungame') {
      this.gunTier += 1;
      if (this.gunTier >= GUN_GAME_LADDER.length) {
        this.endMatch('You');
        return;
      }
      const nextWep = GUN_GAME_LADDER[this.gunTier];
      this.ammoMap[nextWep] = WEAPONS[nextWep].magSize;
      this.switchWeapon(nextWep);
    } else if (this.isKillScoreTeamMode()) {
      this.blueScore += 1;
      if (this.blueScore >= this.targetScore) {
        this.endMatch(this.getTeamWinnerLabel('blue'));
      }
    } else if (this.isKillScoreSoloMode()) {
      if (this.playerKills >= this.targetScore) {
        this.endMatch('You');
      }
    }
  }

  private isShieldBlocking(attackerPos: THREE.Vector3): boolean {
    if (!WEAPONS[this.weaponId].blocksFrontal || !this.isAds) return false;
    const toAtkX = attackerPos.x - this.playerPos.x;
    const toAtkZ = attackerPos.z - this.playerPos.z;
    const len = Math.hypot(toAtkX, toAtkZ);
    if (len < 0.01) return true;
    const fwdX = -Math.sin(this.yaw);
    const fwdZ = -Math.cos(this.yaw);
    const dot = (toAtkX / len) * fwdX + (toAtkZ / len) * fwdZ;
    return dot > 0.25; // Frontal ~150 degree shield cone
  }

  private applyDamageToPlayer(
    dmg: number,
    attackerPos: THREE.Vector3,
    attackerName: string,
    weapon: WeaponId,
    headshot: boolean
  ) {
    if (!this.playerAlive || this.phase !== 'playing') return;
    if (performance.now() < this.spawnProtectUntilMs) return;

    let finalDmg = dmg;
    if (this.isShieldBlocking(attackerPos)) {
      finalDmg = Math.max(1, Math.round(dmg * 0.2));
      soundEngine.playShieldBlock();
    }

    this.playerHealth -= finalDmg;
    this.damageFlash = this.isShieldBlocking(attackerPos) ? 0.25 : 0.85;
    this.lastDamageTakenMs = performance.now();
    this.healthRegenerating = false;

    const dx = attackerPos.x - this.playerPos.x;
    const dz = attackerPos.z - this.playerPos.z;
    const worldAngle = Math.atan2(dx, -dz);
    this.damageDirAngle = worldAngle + this.yaw;

    if (this.playerHealth <= 0) {
      this.playerDeaths += 1;
      this.scoreboardDirty = true;
      this.playerStreak = 0;
      this.streakBanner = null;
      this.streakBannerTimer = 0;
      this.burstRemaining = 0;
      this.bowDrawing = false;
      this.bowCharge = 0;
      this.minigunSpin = 0;
      this.isAds = false;
      this.fireHeld = false;
      this.pushKillFeed(attackerName, 'You', weapon, headshot, false, true);

      if (this.mode === 'killconfirmed') {
        this.spawnDogTag(this.playerPos, 'blue');
      } else if (this.mode === 'ctf') {
        this.dropFlagIfCarriedBy('player', this.playerPos);
      }

      const killerBot = this.bots.find((b) => b.name === attackerName);
      if (killerBot) {
        killerBot.kills += 1;
        if (this.mode === 'gungame') {
          killerBot.gunTier += 1;
          if (killerBot.gunTier >= GUN_GAME_LADDER.length) {
            this.endMatch(killerBot.name);
          } else {
            killerBot.weaponId = GUN_GAME_LADDER[killerBot.gunTier];
          }
        } else if (this.isKillScoreSoloMode() && killerBot.kills >= this.targetScore) {
          this.endMatch(killerBot.name);
        }
      }

      if (this.isKillScoreTeamMode()) {
        this.redScore += 1;
        if (this.redScore >= this.targetScore) {
          this.endMatch(this.getTeamWinnerLabel('red'));
        }
      }

      // Start 2.0s first-person knockdown respawn cooldown (no detached spectator cam)
      if (this.phase === 'playing') {
        soundEngine.playPlayerDeath();
        this.playerHealth = 0;
        this.playerAlive = false;
        this.respawnTimer = 2.0;
        this.damageFlash = 1.0;
        this.eliminatedBy = attackerName;
        this.eliminatedBannerTimer = 2.0;
        this.pushHudState(true);
      }
    }
  }

  private endMatch(winner: string) {
    const playerName = this.getPlayerName();
    const resolvedWinner = winner === 'You' ? playerName : winner;
    const isVictory =
      winner === 'You' ||
      resolvedWinner === playerName ||
      resolvedWinner === 'Blue Team';
    const matchBonus = isVictory
      ? COIN_REWARDS.MATCH_VICTORY
      : COIN_REWARDS.MATCH_COMPLETE;
    this.coinBreakdown.matchBonus += matchBonus;
    this.matchCoinsEarned += matchBonus;

    // Bank all accumulated match coins into the player's wallet at match end
    if (this.matchCoinsEarned > 0) {
      this.coins += this.matchCoinsEarned;
      this.onCoinsEarned?.(this.matchCoinsEarned);
      soundEngine.playCoin();
    }

    this.onMissionEvent?.({
      matches: 1,
      wins: isVictory ? 1 : 0,
    });

    this.winnerName = resolvedWinner;
    this.phase = 'gameover';
    this.fireHeld = false;
    this.bowDrawing = false;
    this.bowCharge = 0;
    this.minigunSpin = 0;
    this.isAds = false;
    this.keys = {};
    this.exitPointerLockSafe();
    this.pushHudState(true);
  }

  private pushKillFeed(
    killer: string,
    victim: string,
    weapon: WeaponId,
    headshot: boolean,
    killerIsPlayer: boolean,
    victimIsPlayer: boolean
  ) {
    const playerName = this.getPlayerName();
    this.killFeed.unshift({
      id: this.nextEventId++,
      killer: killerIsPlayer ? playerName : killer,
      victim: victimIsPlayer ? playerName : victim,
      weapon,
      headshot,
      killerIsPlayer,
      victimIsPlayer,
      timestamp: performance.now(),
    });
    if (this.killFeed.length > 5) {
      this.killFeed.length = 5;
    }
  }

  private spawnFloatingDamage(worldPos: THREE.Vector3, amount: number, headshot: boolean) {
    this.floatingDamages.push({
      id: this.nextEventId++,
      amount,
      headshot,
      x: 50,
      y: 50,
      worldPos: worldPos.clone(),
      ttl: 0.65,
    });
  }

  private spawnTracer(
    from: THREE.Vector3,
    to: THREE.Vector3,
    colorHex: number,
    maxLife = 0.1,
    widthScale = 1.0
  ) {
    const dist = from.distanceTo(to);
    if (dist < 0.2) return;
    if (this.tracers.length >= 24) {
      const oldest = this.tracers.shift()!;
      this.scene.remove(oldest.mesh);
      (oldest.mesh.material as THREE.Material).dispose();
    }
    const mat = new THREE.MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: 0.9,
    });
    const mesh = new THREE.Mesh(this.tracerGeo, mat);
    mesh.position.copy(from).lerp(to, 0.5);
    mesh.scale.set(widthScale, dist, widthScale);
    const dir = _vecA.subVectors(to, from).normalize();
    _quat.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
    mesh.quaternion.copy(_quat);
    this.scene.add(mesh);
    this.tracers.push({ mesh, life: maxLife, maxLife });
  }

  private spawnShellCasing(
    origin: THREE.Vector3,
    rightVec: THREE.Vector3,
    upVec: THREE.Vector3
  ) {
    if (this.shells.length >= 22) {
      const oldest = this.shells.shift()!;
      this.scene.remove(oldest.mesh);
    }
    const mesh = new THREE.Mesh(this.shellGeo, this.shellMat);
    mesh.position.copy(origin);
    mesh.rotation.set(Math.random() * 3, Math.random() * 3, Math.random() * 3);
    const vel = new THREE.Vector3()
      .addScaledVector(rightVec, 2.2 + Math.random() * 1.4)
      .addScaledVector(upVec, 1.5 + Math.random() * 1.1);
    const rotVel = new THREE.Vector3(
      (Math.random() - 0.5) * 24,
      (Math.random() - 0.5) * 24,
      (Math.random() - 0.5) * 24
    );
    this.scene.add(mesh);
    this.shells.push({ mesh, vel, rotVel, life: 0.65 });
  }

  private spawnGlowSprite(
    pos: THREE.Vector3,
    colorHex: number,
    startScale: number,
    endScale: number,
    maxLife = 0.24
  ) {
    if (this.glowSprites.length >= 14) {
      const oldest = this.glowSprites.shift()!;
      this.scene.remove(oldest.sprite);
      oldest.sprite.material.dispose();
    }
    const mat = new THREE.SpriteMaterial({
      map: this.glowSpriteTex,
      color: colorHex,
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const sprite = new THREE.Sprite(mat);
    sprite.position.copy(pos);
    sprite.scale.setScalar(startScale);
    this.scene.add(sprite);
    this.glowSprites.push({ sprite, life: maxLife, maxLife, startScale, endScale });
  }

  private spawnHitSparks(pos: THREE.Vector3, colorHex: number, count: number) {
    this.spawnGlowSprite(pos, colorHex, 0.55, 1.35, 0.16);
    const mat = this.getParticleMat(colorHex);
    const capped = Math.min(count, 10);
    for (let i = 0; i < capped; i++) {
      if (this.particles.length >= 65) {
        const oldest = this.particles.shift()!;
        this.scene.remove(oldest.mesh);
      }
      const mesh = new THREE.Mesh(this.particleGeo, mat);
      mesh.position.copy(pos);
      const vel = new THREE.Vector3(
        (Math.random() - 0.5) * 9,
        Math.random() * 6 + 1.5,
        (Math.random() - 0.5) * 9
      );
      this.scene.add(mesh);
      this.particles.push({ mesh, vel, life: 0.34, maxLife: 0.34 });
    }
  }

  private spawnShockwave(pos: THREE.Vector3, colorHex = 0xfb923c) {
    if (this.shockwaves.length >= 8) {
      const oldest = this.shockwaves.shift()!;
      this.scene.remove(oldest.mesh);
      (oldest.mesh.material as THREE.Material).dispose();
    }
    const mat = new THREE.MeshBasicMaterial({
      color: colorHex,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.85,
    });
    const mesh = new THREE.Mesh(this.shockwaveGeo, mat);
    mesh.position.copy(pos);
    mesh.rotation.x = -Math.PI / 2;
    this.scene.add(mesh);
    this.shockwaves.push({ mesh, life: 0.32, maxLife: 0.32, colorHex });
  }

  private spawnSmokeCloud(pos: THREE.Vector3) {
    const group = new THREE.Group();
    group.position.copy(pos);
    const offsets: [number, number, number, number][] = [
      [0, 1.3, 0, 1.3],
      [-1.5, 1.1, 0.9, 1.05],
      [1.5, 1.1, -0.9, 1.05],
      [0.8, 1.6, 1.4, 1.0],
      [-1.1, 1.5, -1.3, 1.0],
    ];
    for (const [ox, oy, oz, sc] of offsets) {
      const mat = new THREE.MeshStandardMaterial({
        color: 0xcbd5e1,
        roughness: 0.96,
        metalness: 0.0,
        transparent: true,
        opacity: 0.62,
        depthWrite: false,
      });
      const puff = new THREE.Mesh(this.smokeSphereGeo, mat);
      puff.position.set(ox, oy, oz);
      puff.scale.setScalar(sc);
      group.add(puff);
    }
    this.scene.add(group);
    this.smokeClouds.push({
      group,
      pos: pos.clone().setY(pos.y + 1.2),
      radius: 4.4,
      life: 6.5,
      maxLife: 6.5,
    });
  }

  private detonateExplosive(proj: ActiveProjectile) {
    const pos = proj.pos;
    if (proj.kind === 'smoke') {
      soundEngine.playBounce();
      this.spawnSmokeCloud(pos);
      this.spawnShockwave(pos, 0x94a3b8);
      return;
    }

    if (proj.kind === 'flashbang') {
      const distToPlayer = pos.distanceTo(this.playerPos);
      soundEngine.playExplosion(Math.max(0.2, 1 - distToPlayer / 55));
      this.spawnGlowSprite(pos, 0xffffff, 1.8, 8.5, 0.36);
      this.spawnShockwave(pos, 0xfef08a);
      for (const bot of this.bots) {
        if (!bot.alive) continue;
        if (isTeamMode(this.mode) && bot.team === proj.team) continue;
        const bCenter = _vecA.set(bot.position.x, bot.position.y + 1.0, bot.position.z);
        if (bCenter.distanceTo(pos) <= proj.splashRadius) {
          bot.stunTimer = 2.4;
          this.applyDamageToBot(bot, proj.damage, false, proj.weaponId, proj.ownerName, proj.ownerIsPlayer);
          if (proj.ownerIsPlayer) {
            this.hitMarker = 'body';
            this.hitMarkerTimer = 0.2;
            this.hitMarkerSeq += 1;
            soundEngine.playHitMarker(false);
            this.spawnFloatingDamage(bCenter, proj.damage, false);
          }
        }
      }
      return;
    }

    const distToPlayer = pos.distanceTo(this.playerPos);
    soundEngine.playExplosion(Math.max(0.15, 1 - distToPlayer / 55));
    this.spawnHitSparks(pos, proj.colorHex, 18);
    this.spawnGlowSprite(pos, proj.colorHex, 1.4, 5.2, 0.32);
    this.spawnShockwave(pos, proj.colorHex);

    const radius = proj.splashRadius;
    const maxDmg = proj.damage;

    for (const bot of this.bots) {
      if (!bot.alive) continue;
      if (isTeamMode(this.mode) && bot.team === proj.team) continue;
      const bCenter = _vecA.set(bot.position.x, bot.position.y + 1.0, bot.position.z);
      const d = bCenter.distanceTo(pos);
      if (d < radius) {
        const falloff = 1 - (d / radius) * 0.72;
        const dmg = Math.round(maxDmg * falloff);
        this.applyDamageToBot(
          bot,
          dmg,
          false,
          proj.weaponId,
          proj.ownerName,
          proj.ownerIsPlayer,
          !proj.fromSuper
        );
        if (proj.knockback > 0) {
          const pushDir = bCenter.clone().sub(pos).normalize();
          bot.velocity.x += pushDir.x * proj.knockback * falloff;
          bot.velocity.z += pushDir.z * proj.knockback * falloff;
          bot.velocity.y = Math.max(bot.velocity.y, 6.5 * falloff);
        }
        if (proj.ownerIsPlayer) {
          this.hitMarker = 'body';
          this.hitMarkerTimer = 0.18;
          this.hitMarkerSeq += 1;
          soundEngine.playHitMarker(false);
          this.spawnFloatingDamage(bCenter, dmg, false);
        }
      }
    }

    const pCenter = _vecB.set(this.playerPos.x, this.playerPos.y + 1.0, this.playerPos.z);
    const pd = pCenter.distanceTo(pos);
    if (pd < radius && this.playerAlive) {
      const falloff = 1 - pd / radius;
      if (!proj.ownerIsPlayer) {
        const dmg = Math.round(maxDmg * 0.45 * falloff);
        this.applyDamageToPlayer(dmg, pos, proj.ownerName, proj.weaponId, false);
      } else {
        // Rocket / Grenade Jump Knockback Impulse (vertical + directional push)
        const selfDmg = Math.round(16 * falloff);
        this.playerHealth = Math.max(5, this.playerHealth - selfDmg);
        if (proj.knockback > 0) {
          const push = pCenter.clone().sub(pos).normalize();
          this.impulseTimer = 0.65;
          this.playerVel.y = Math.max(this.playerVel.y, proj.knockback * falloff);
          this.playerVel.x += push.x * proj.knockback * 0.65 * falloff;
          this.playerVel.z += push.z * proj.knockback * 0.65 * falloff;
          this.grounded = false;
        }
      }
    }
  }

  private clearEffects() {
    for (const t of this.tracers) {
      this.scene.remove(t.mesh);
      (t.mesh.material as THREE.Material).dispose();
    }
    this.tracers = [];
    for (const p of this.particles) {
      this.scene.remove(p.mesh);
    }
    this.particles = [];
    for (const sh of this.shells) {
      this.scene.remove(sh.mesh);
    }
    this.shells = [];
    for (const s of this.shockwaves) {
      this.scene.remove(s.mesh);
      (s.mesh.material as THREE.Material).dispose();
    }
    this.shockwaves = [];
    for (const g of this.glowSprites) {
      this.scene.remove(g.sprite);
      g.sprite.material.dispose();
    }
    this.glowSprites = [];
    for (const sm of this.smokeClouds) {
      this.scene.remove(sm.group);
      sm.group.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          ((obj as THREE.Mesh).material as THREE.Material).dispose();
        }
      });
    }
    this.smokeClouds = [];
    for (const pr of this.projectiles) {
      this.scene.remove(pr.mesh);
      (pr.mesh.material as THREE.Material).dispose();
    }
    this.projectiles = [];
    for (const drop of this.coinDrops) {
      this.scene.remove(drop.mesh);
    }
    this.coinDrops = [];
    this.clearModeObjectives();
  }

  private disposeGroupResources(group: THREE.Group | null) {
    if (!group) return;
    this.scene.remove(group);
    group.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const mesh = obj as THREE.Mesh;
        mesh.geometry.dispose();
        if (Array.isArray(mesh.material)) {
          mesh.material.forEach((m) => m.dispose());
        } else {
          mesh.material.dispose();
        }
      }
    });
  }

  private clearModeObjectives() {
    this.disposeGroupResources(this.hillGroup);
    this.hillGroup = null;
    this.hillRingMat = null;
    this.hillBeamMat = null;
    this.hillOwner = 'neutral';
    this.blueHillAcc = 0;
    this.redHillAcc = 0;
    this.hillCoinAcc = 0;

    for (const tag of this.dogTags) {
      this.scene.remove(tag.mesh);
    }
    this.dogTags = [];

    this.disposeGroupResources(this.blueFlagGroup);
    this.disposeGroupResources(this.redFlagGroup);
    this.disposeGroupResources(this.blueFlagPedestal);
    this.disposeGroupResources(this.redFlagPedestal);
    this.blueFlagGroup = null;
    this.redFlagGroup = null;
    this.blueFlagPedestal = null;
    this.redFlagPedestal = null;
    this.blueFlagCarrier = null;
    this.redFlagCarrier = null;
    this.blueFlagDroppedTimer = 0;
    this.redFlagDroppedTimer = 0;

    this.objectiveStatus = null;
    this.objectiveAccent = 'neutral';
  }

  private buildFlagPedestal(colorHex: number): THREE.Group {
    const g = new THREE.Group();
    const base = new THREE.Mesh(
      new THREE.CylinderGeometry(1.55, 1.85, 0.22, 28),
      new THREE.MeshPhysicalMaterial({
        color: 0x0f172a,
        metalness: 0.72,
        roughness: 0.28,
        clearcoat: 0.5,
      })
    );
    base.position.y = 0.11;
    g.add(base);

    const ring = new THREE.Mesh(
      new THREE.RingGeometry(1.38, 1.66, 36),
      new THREE.MeshBasicMaterial({
        color: colorHex,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.9,
      })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.24;
    g.add(ring);

    const homeBeam = new THREE.Mesh(
      new THREE.CylinderGeometry(0.18, 0.4, 9, 18, 1, true),
      new THREE.MeshBasicMaterial({
        color: colorHex,
        transparent: true,
        opacity: 0.14,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    homeBeam.position.y = 4.6;
    g.add(homeBeam);
    return g;
  }

  private buildFlagMesh(colorHex: number): THREE.Group {
    const g = new THREE.Group();
    const pole = new THREE.Mesh(
      new THREE.CylinderGeometry(0.055, 0.065, 3.6, 16),
      new THREE.MeshPhysicalMaterial({
        color: 0xe2e8f0,
        metalness: 0.88,
        roughness: 0.18,
        clearcoat: 0.4,
      })
    );
    pole.position.y = 1.8;
    g.add(pole);

    const orb = new THREE.Mesh(
      new THREE.SphereGeometry(0.15, 18, 14),
      new THREE.MeshPhysicalMaterial({
        color: colorHex,
        emissive: colorHex,
        emissiveIntensity: 1.25,
        metalness: 0.35,
        roughness: 0.14,
        clearcoat: 0.9,
      })
    );
    orb.position.y = 3.68;
    g.add(orb);

    const cloth = new THREE.Mesh(
      new RoundedBoxGeometry(1.45, 0.85, 0.065, 3, 0.028),
      new THREE.MeshPhysicalMaterial({
        color: colorHex,
        emissive: colorHex,
        emissiveIntensity: 0.6,
        roughness: 0.36,
        metalness: 0.15,
        clearcoat: 0.45,
      })
    );
    cloth.position.set(0.75, 3.05, 0);
    cloth.name = 'flagCloth';
    g.add(cloth);

    const beacon = new THREE.Mesh(
      new THREE.CylinderGeometry(0.08, 0.08, 16, 8, 1, true),
      new THREE.MeshBasicMaterial({
        color: colorHex,
        transparent: true,
        opacity: 0.28,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    beacon.position.y = 9.5;
    g.add(beacon);

    return g;
  }

  private setupModeObjectives() {
    this.clearModeObjectives();
    if (!this.arena) return;

    if (this.mode === 'koth') {
      const hy = sampleFloorHeight(0, 0, 0.2, this.arena.colliders, this.arena.ramps);
      this.hillPos.set(0, hy, 0);

      const group = new THREE.Group();
      this.hillRingMat = new THREE.MeshBasicMaterial({
        color: 0xfbbf24,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.9,
      });
      const ring = new THREE.Mesh(
        new THREE.RingGeometry(this.hillRadius - 0.35, this.hillRadius, 44),
        this.hillRingMat
      );
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.08;
      group.add(ring);

      const innerDisc = new THREE.Mesh(
        new THREE.CircleGeometry(this.hillRadius - 0.35, 36),
        new THREE.MeshBasicMaterial({
          color: 0xfbbf24,
          transparent: true,
          opacity: 0.09,
          side: THREE.DoubleSide,
          depthWrite: false,
        })
      );
      innerDisc.rotation.x = -Math.PI / 2;
      innerDisc.position.y = 0.05;
      innerDisc.name = 'hillDisc';
      group.add(innerDisc);

      this.hillBeamMat = new THREE.MeshBasicMaterial({
        color: 0xfbbf24,
        transparent: true,
        opacity: 0.16,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const wall = new THREE.Mesh(
        new THREE.CylinderGeometry(this.hillRadius, this.hillRadius, 3.8, 36, 1, true),
        this.hillBeamMat
      );
      wall.position.y = 1.9;
      group.add(wall);

      const spire = new THREE.Mesh(
        new THREE.CylinderGeometry(0.14, 0.24, 18, 10, 1, true),
        this.hillBeamMat
      );
      spire.position.y = 9.0;
      group.add(spire);

      group.position.copy(this.hillPos);
      this.hillGroup = group;
      this.scene.add(group);
      this.objectiveStatus = 'CAPTURE CENTER HILL';
      this.objectiveAccent = 'amber';
    } else if (this.mode === 'killconfirmed') {
      this.objectiveStatus = 'COLLECT CRIMSON TAGS TO SCORE';
      this.objectiveAccent = 'amber';
    } else if (this.mode === 'ctf') {
      const bSp = this.arena.blueSpawns[0] ?? new THREE.Vector3(0, 0, 20);
      const rSp = this.arena.redSpawns[0] ?? new THREE.Vector3(0, 0, -20);
      const by = sampleFloorHeight(bSp.x, bSp.z, 0.2, this.arena.colliders, this.arena.ramps);
      const ry = sampleFloorHeight(rSp.x, rSp.z, 0.2, this.arena.colliders, this.arena.ramps);
      this.blueFlagBase.set(bSp.x, by, bSp.z);
      this.redFlagBase.set(rSp.x, ry, rSp.z);
      this.blueFlagPos.copy(this.blueFlagBase);
      this.redFlagPos.copy(this.redFlagBase);

      this.blueFlagPedestal = this.buildFlagPedestal(0x38bdf8);
      this.blueFlagPedestal.position.copy(this.blueFlagBase);
      this.scene.add(this.blueFlagPedestal);

      this.redFlagPedestal = this.buildFlagPedestal(0xf43f5e);
      this.redFlagPedestal.position.copy(this.redFlagBase);
      this.scene.add(this.redFlagPedestal);

      this.blueFlagGroup = this.buildFlagMesh(0x38bdf8);
      this.blueFlagGroup.position.copy(this.blueFlagPos);
      this.scene.add(this.blueFlagGroup);

      this.redFlagGroup = this.buildFlagMesh(0xf43f5e);
      this.redFlagGroup.position.copy(this.redFlagPos);
      this.scene.add(this.redFlagGroup);

      this.objectiveStatus = 'STEAL CRIMSON FLAG · DEFEND BLUE BASE';
      this.objectiveAccent = 'neutral';
    }
  }

  private spawnDogTag(pos: THREE.Vector3, team: 'blue' | 'red') {
    if (!this.arena) return;
    if (this.dogTags.length >= 24) {
      const oldest = this.dogTags.shift();
      if (oldest) this.scene.remove(oldest.mesh);
    }
    const g = new THREE.Group();
    const mat = team === 'blue' ? this.blueTagMat : this.redTagMat;
    const core = new THREE.Mesh(this.dogTagGeo, mat);
    const ring = new THREE.Mesh(this.dogTagRingGeo, mat);
    g.add(core, ring);

    const floorY = sampleFloorHeight(pos.x, pos.z, 0.2, this.arena.colliders, this.arena.ramps);
    const spawnPos = new THREE.Vector3(pos.x, floorY + 0.95, pos.z);
    g.position.copy(spawnPos);
    this.scene.add(g);
    this.dogTags.push({ mesh: g, pos: spawnPos, team, life: 24 });
  }

  private dropFlagIfCarriedBy(actorId: string, dropPos: THREE.Vector3) {
    if (!this.arena) return;
    const floorY = sampleFloorHeight(
      dropPos.x,
      dropPos.z,
      0.2,
      this.arena.colliders,
      this.arena.ramps
    );
    if (this.redFlagCarrier === actorId) {
      this.redFlagCarrier = null;
      this.redFlagPos.set(dropPos.x, floorY, dropPos.z);
      this.redFlagDroppedTimer = 12;
      if (this.redFlagGroup) this.redFlagGroup.position.copy(this.redFlagPos);
      this.pushChatEntry('System', 'Crimson Flag dropped!', 'system');
    }
    if (this.blueFlagCarrier === actorId) {
      this.blueFlagCarrier = null;
      this.blueFlagPos.set(dropPos.x, floorY, dropPos.z);
      this.blueFlagDroppedTimer = 12;
      if (this.blueFlagGroup) this.blueFlagGroup.position.copy(this.blueFlagPos);
      this.pushChatEntry('System', 'Blue Flag dropped!', 'system');
    }
  }

  private updateModeObjectives(dt: number, nowMs: number) {
    if (!this.arena || this.phase !== 'playing') return;

    if (this.mode === 'koth' && this.hillGroup) {
      const rSq = this.hillRadius * this.hillRadius;
      let blueCount = 0;
      let redCount = 0;
      let playerInHill = false;

      if (this.playerAlive) {
        const dx = this.playerPos.x - this.hillPos.x;
        const dz = this.playerPos.z - this.hillPos.z;
        if (dx * dx + dz * dz <= rSq && Math.abs(this.playerPos.y - this.hillPos.y) < 3.4) {
          blueCount += 1;
          playerInHill = true;
        }
      }

      for (let i = 0; i < this.bots.length; i++) {
        const b = this.bots[i];
        if (!b.alive) continue;
        const dx = b.position.x - this.hillPos.x;
        const dz = b.position.z - this.hillPos.z;
        if (dx * dx + dz * dz <= rSq && Math.abs(b.position.y - this.hillPos.y) < 3.4) {
          if (b.team === 'blue') blueCount += 1;
          else if (b.team === 'red') redCount += 1;
        }
        // Steer most bots to fight for the Hill
        if (i % 4 !== 3) {
          const pdx = b.patrolTarget.x - this.hillPos.x;
          const pdz = b.patrolTarget.z - this.hillPos.z;
          if (pdx * pdx + pdz * pdz > rSq * 0.9) {
            const angle = (i * 1.9 + nowMs * 0.0003) % (Math.PI * 2);
            const dist = 1.6 + (i % 3) * 1.2;
            b.patrolTarget.set(
              this.hillPos.x + Math.cos(angle) * dist,
              this.hillPos.y,
              this.hillPos.z + Math.sin(angle) * dist
            );
          }
        }
      }

      let colorHex = 0xfbbf24;
      if (blueCount > 0 && redCount > 0) {
        this.hillOwner = 'contested';
        colorHex = 0xf59e0b;
        this.objectiveStatus = 'HILL CONTESTED';
        this.objectiveAccent = 'amber';
      } else if (blueCount > 0) {
        this.hillOwner = 'blue';
        colorHex = 0x38bdf8;
        this.objectiveStatus = playerInHill ? 'CAPTURING HILL · +5 PTS/S' : 'BLUE CONTROLS HILL';
        this.objectiveAccent = 'blue';
        this.blueHillAcc += 5 * dt;
        if (this.blueHillAcc >= 1) {
          const pts = Math.floor(this.blueHillAcc);
          this.blueHillAcc -= pts;
          this.blueScore = Math.min(this.targetScore, this.blueScore + pts);
          if (playerInHill) {
            this.hillCoinAcc += pts;
            if (this.hillCoinAcc >= 10) {
              this.hillCoinAcc -= 10;
              this.addMatchCoins(2, 'Hill Control');
            }
          }
          if (this.blueScore >= this.targetScore) {
            this.endMatch('Blue Team');
            return;
          }
        }
      } else if (redCount > 0) {
        this.hillOwner = 'red';
        colorHex = 0xf43f5e;
        this.objectiveStatus = 'CRIMSON CONTROLS HILL';
        this.objectiveAccent = 'red';
        this.redHillAcc += 5 * dt;
        if (this.redHillAcc >= 1) {
          const pts = Math.floor(this.redHillAcc);
          this.redHillAcc -= pts;
          this.redScore = Math.min(this.targetScore, this.redScore + pts);
          if (this.redScore >= this.targetScore) {
            this.endMatch('Crimson Team');
            return;
          }
        }
      } else {
        this.hillOwner = 'neutral';
        colorHex = 0xfbbf24;
        this.objectiveStatus = 'CAPTURE CENTER HILL';
        this.objectiveAccent = 'neutral';
      }

      const pulse = 0.72 + Math.sin(nowMs * 0.006) * 0.2;
      if (this.hillRingMat) {
        this.hillRingMat.color.setHex(colorHex);
        this.hillRingMat.opacity = pulse;
      }
      if (this.hillBeamMat) {
        this.hillBeamMat.color.setHex(colorHex);
        this.hillBeamMat.opacity = this.hillOwner === 'contested' ? 0.24 : 0.14;
      }
      const disc = this.hillGroup.getObjectByName('hillDisc') as THREE.Mesh | undefined;
      if (disc) {
        (disc.material as THREE.MeshBasicMaterial).color.setHex(colorHex);
      }
      return;
    }

    if (this.mode === 'killconfirmed') {
      let activeEnemyTags = 0;
      for (let i = this.dogTags.length - 1; i >= 0; i--) {
        const tag = this.dogTags[i];
        tag.life -= dt;
        tag.mesh.rotation.y += dt * 3.1;
        tag.mesh.position.y = tag.pos.y + Math.sin(nowMs * 0.005 + i) * 0.18;

        let collected = false;
        if (this.playerAlive) {
          const dx = this.playerPos.x - tag.pos.x;
          const dz = this.playerPos.z - tag.pos.z;
          const dy = Math.abs(this.playerPos.y + 0.9 - tag.pos.y);
          if (dx * dx + dz * dz < 4.4 && dy < 2.2) {
            collected = true;
            soundEngine.playPickup();
            if (tag.team === 'red') {
              this.blueScore += 1;
              this.addMatchCoins(3, 'Kill Confirmed');
              this.streakBanner = 'KILL CONFIRMED +1';
              this.streakBannerTimer = 1.1;
              if (this.blueScore >= this.targetScore) {
                this.scene.remove(tag.mesh);
                this.dogTags.splice(i, 1);
                this.endMatch('Blue Team');
                return;
              }
            } else {
              this.addMatchCoins(2, 'Kill Denied');
              this.streakBanner = 'KILL DENIED';
              this.streakBannerTimer = 1.0;
            }
          }
        }

        if (!collected) {
          for (const b of this.bots) {
            if (!b.alive) continue;
            const dx = b.position.x - tag.pos.x;
            const dz = b.position.z - tag.pos.z;
            if (dx * dx + dz * dz < 4.0 && Math.abs(b.position.y + 0.9 - tag.pos.y) < 2.2) {
              collected = true;
              if (b.team === 'blue' && tag.team === 'red') {
                this.blueScore += 1;
                if (this.blueScore >= this.targetScore) {
                  this.scene.remove(tag.mesh);
                  this.dogTags.splice(i, 1);
                  this.endMatch('Blue Team');
                  return;
                }
              } else if (b.team === 'red' && tag.team === 'blue') {
                this.redScore += 1;
                if (this.redScore >= this.targetScore) {
                  this.scene.remove(tag.mesh);
                  this.dogTags.splice(i, 1);
                  this.endMatch('Crimson Team');
                  return;
                }
              }
              break;
            }
          }
        }

        if (collected || tag.life <= 0) {
          this.scene.remove(tag.mesh);
          this.dogTags.splice(i, 1);
        } else if (tag.team === 'red') {
          activeEnemyTags += 1;
        }
      }

      // Guide nearby bots toward active dog tags
      if (this.dogTags.length > 0) {
        for (const b of this.bots) {
          if (!b.alive) continue;
          let nearest: DogTagDrop | null = null;
          let bestSq = 24 * 24;
          for (const tag of this.dogTags) {
            const dx = tag.pos.x - b.position.x;
            const dz = tag.pos.z - b.position.z;
            const dSq = dx * dx + dz * dz;
            if (dSq < bestSq) {
              bestSq = dSq;
              nearest = tag;
            }
          }
          if (nearest) {
            b.patrolTarget.set(nearest.pos.x, nearest.pos.y, nearest.pos.z);
          }
        }
      }

      this.objectiveStatus =
        activeEnemyTags > 0
          ? `COLLECT CRIMSON TAGS (${activeEnemyTags} ACTIVE)`
          : 'ELIMINATE RIVALS & CONFIRM DOG TAGS';
      this.objectiveAccent = activeEnemyTags > 0 ? 'amber' : 'neutral';
      return;
    }

    if (this.mode === 'ctf' && this.blueFlagGroup && this.redFlagGroup) {
      const wave = Math.sin(nowMs * 0.008) * 0.14;
      const bCloth = this.blueFlagGroup.getObjectByName('flagCloth');
      const rCloth = this.redFlagGroup.getObjectByName('flagCloth');
      if (bCloth) bCloth.rotation.y = wave;
      if (rCloth) rCloth.rotation.y = -wave;

      const blueAtHome =
        this.blueFlagCarrier === null &&
        this.blueFlagPos.distanceToSquared(this.blueFlagBase) < 1.5;
      const redAtHome =
        this.redFlagCarrier === null &&
        this.redFlagPos.distanceToSquared(this.redFlagBase) < 1.5;

      // Update Red Flag (target for Blue Team / Player)
      if (this.redFlagCarrier === 'player') {
        if (!this.playerAlive) {
          this.dropFlagIfCarriedBy('player', this.playerPos);
        } else {
          this.redFlagPos.set(
            this.playerPos.x + Math.sin(this.yaw) * 0.85,
            this.playerPos.y + 0.3,
            this.playerPos.z + Math.cos(this.yaw) * 0.85
          );
          this.redFlagGroup.position.copy(this.redFlagPos);
          const dx = this.playerPos.x - this.blueFlagBase.x;
          const dz = this.playerPos.z - this.blueFlagBase.z;
          if (dx * dx + dz * dz < 9.0 && blueAtHome) {
            this.blueScore += 1;
            this.redFlagCarrier = null;
            this.redFlagPos.copy(this.redFlagBase);
            this.redFlagGroup.position.copy(this.redFlagBase);
            soundEngine.playElimination();
            this.addMatchCoins(15, 'Flag Capture');
            this.streakBanner = 'FLAG CAPTURED!';
            this.streakBannerTimer = 2.0;
            this.pushChatEntry('System', 'You captured the Crimson Flag! (+1 Blue)', 'system');
            if (this.blueScore >= this.targetScore) {
              this.endMatch('Blue Team');
              return;
            }
          }
        }
      } else if (this.redFlagCarrier) {
        const carrierBot = this.bots.find((b) => b.id === this.redFlagCarrier);
        if (!carrierBot || !carrierBot.alive) {
          this.dropFlagIfCarriedBy(this.redFlagCarrier, this.redFlagPos);
        } else {
          this.redFlagPos.set(carrierBot.position.x, carrierBot.position.y + 0.45, carrierBot.position.z);
          this.redFlagGroup.position.copy(this.redFlagPos);
          const dx = carrierBot.position.x - this.blueFlagBase.x;
          const dz = carrierBot.position.z - this.blueFlagBase.z;
          if (dx * dx + dz * dz < 9.0 && blueAtHome) {
            this.blueScore += 1;
            this.redFlagCarrier = null;
            this.redFlagPos.copy(this.redFlagBase);
            this.redFlagGroup.position.copy(this.redFlagBase);
            soundEngine.playElimination();
            this.pushChatEntry('System', `${carrierBot.name} captured the Crimson Flag!`, 'system');
            if (this.blueScore >= this.targetScore) {
              this.endMatch('Blue Team');
              return;
            }
          }
        }
      } else {
        if (!redAtHome) {
          this.redFlagDroppedTimer -= dt;
          if (this.redFlagDroppedTimer <= 0) {
            this.redFlagPos.copy(this.redFlagBase);
            this.redFlagGroup.position.copy(this.redFlagBase);
          }
        }
        // Check pickup by player or Blue bot, or return by Red bot
        if (this.playerAlive) {
          const dx = this.playerPos.x - this.redFlagPos.x;
          const dz = this.playerPos.z - this.redFlagPos.z;
          if (dx * dx + dz * dz < 5.5 && Math.abs(this.playerPos.y - this.redFlagPos.y) < 2.6) {
            this.redFlagCarrier = 'player';
            soundEngine.playPickup();
            this.streakBanner = 'CRIMSON FLAG TAKEN!';
            this.streakBannerTimer = 1.6;
            this.pushChatEntry('System', 'You picked up the Crimson Flag! Return to Blue Base!', 'system');
          }
        }
        if (this.redFlagCarrier === null) {
          for (const b of this.bots) {
            if (!b.alive) continue;
            const dx = b.position.x - this.redFlagPos.x;
            const dz = b.position.z - this.redFlagPos.z;
            if (dx * dx + dz * dz < 5.2 && Math.abs(b.position.y - this.redFlagPos.y) < 2.6) {
              if (b.team === 'blue') {
                this.redFlagCarrier = b.id;
                this.pushChatEntry('System', `${b.name} took the Crimson Flag!`, 'system');
                break;
              } else if (b.team === 'red' && !redAtHome) {
                this.redFlagPos.copy(this.redFlagBase);
                this.redFlagGroup.position.copy(this.redFlagBase);
                this.pushChatEntry('System', `${b.name} returned the Crimson Flag!`, 'system');
                break;
              }
            }
          }
        }
      }

      // Update Blue Flag (target for Crimson Team)
      if (this.blueFlagCarrier) {
        const carrierBot = this.bots.find((b) => b.id === this.blueFlagCarrier);
        if (!carrierBot || !carrierBot.alive) {
          this.dropFlagIfCarriedBy(this.blueFlagCarrier, this.blueFlagPos);
        } else {
          this.blueFlagPos.set(carrierBot.position.x, carrierBot.position.y + 0.45, carrierBot.position.z);
          this.blueFlagGroup.position.copy(this.blueFlagPos);
          const dx = carrierBot.position.x - this.redFlagBase.x;
          const dz = carrierBot.position.z - this.redFlagBase.z;
          if (dx * dx + dz * dz < 9.0 && redAtHome) {
            this.redScore += 1;
            this.blueFlagCarrier = null;
            this.blueFlagPos.copy(this.blueFlagBase);
            this.blueFlagGroup.position.copy(this.blueFlagBase);
            this.pushChatEntry('System', `${carrierBot.name} captured the Blue Flag! (+1 Crimson)`, 'system');
            if (this.redScore >= this.targetScore) {
              this.endMatch('Crimson Team');
              return;
            }
          }
        }
      } else {
        if (!blueAtHome) {
          this.blueFlagDroppedTimer -= dt;
          if (this.blueFlagDroppedTimer <= 0) {
            this.blueFlagPos.copy(this.blueFlagBase);
            this.blueFlagGroup.position.copy(this.blueFlagBase);
          } else if (this.playerAlive) {
            const dx = this.playerPos.x - this.blueFlagPos.x;
            const dz = this.playerPos.z - this.blueFlagPos.z;
            if (dx * dx + dz * dz < 5.5 && Math.abs(this.playerPos.y - this.blueFlagPos.y) < 2.6) {
              this.blueFlagPos.copy(this.blueFlagBase);
              this.blueFlagGroup.position.copy(this.blueFlagBase);
              soundEngine.playPickup();
              this.addMatchCoins(5, 'Flag Returned');
              this.streakBanner = 'BLUE FLAG RETURNED!';
              this.streakBannerTimer = 1.4;
              this.pushChatEntry('System', 'You returned the Blue Flag to base!', 'system');
            }
          }
        }
        for (const b of this.bots) {
          if (!b.alive) continue;
          const dx = b.position.x - this.blueFlagPos.x;
          const dz = b.position.z - this.blueFlagPos.z;
          if (dx * dx + dz * dz < 5.2 && Math.abs(b.position.y - this.blueFlagPos.y) < 2.6) {
            if (b.team === 'red') {
              this.blueFlagCarrier = b.id;
              this.pushChatEntry('System', `${b.name} stole the Blue Flag!`, 'system');
              break;
            } else if (b.team === 'blue' && !blueAtHome) {
              this.blueFlagPos.copy(this.blueFlagBase);
              this.blueFlagGroup.position.copy(this.blueFlagBase);
              this.pushChatEntry('System', `${b.name} returned the Blue Flag!`, 'system');
              break;
            }
          }
        }
      }

      // Steer bots toward CTF objectives
      for (let i = 0; i < this.bots.length; i++) {
        const b = this.bots[i];
        if (!b.alive) continue;
        if (b.team === 'blue') {
          if (this.redFlagCarrier === b.id) {
            b.patrolTarget.copy(this.blueFlagBase);
          } else if (this.blueFlagCarrier && i % 2 === 0) {
            b.patrolTarget.copy(this.blueFlagPos);
          } else {
            b.patrolTarget.copy(this.redFlagPos);
          }
        } else if (b.team === 'red') {
          if (this.blueFlagCarrier === b.id) {
            b.patrolTarget.copy(this.redFlagBase);
          } else if (this.redFlagCarrier && i % 2 === 0) {
            b.patrolTarget.copy(this.redFlagPos);
          } else {
            b.patrolTarget.copy(this.blueFlagPos);
          }
        }
      }

      if (this.redFlagCarrier === 'player') {
        this.objectiveStatus = blueAtHome
          ? 'CARRYING CRIMSON FLAG · RETURN TO BLUE BASE'
          : 'CARRYING FLAG · RECOVER BLUE FLAG TO SCORE';
        this.objectiveAccent = blueAtHome ? 'blue' : 'amber';
      } else if (this.blueFlagCarrier) {
        this.objectiveStatus = 'BLUE FLAG STOLEN · INTERCEPT CARRIER';
        this.objectiveAccent = 'red';
      } else if (this.redFlagCarrier) {
        this.objectiveStatus = 'ALLY CARRYING CRIMSON FLAG · ESCORT';
        this.objectiveAccent = 'blue';
      } else {
        this.objectiveStatus = 'STEAL CRIMSON FLAG · DEFEND BLUE BASE';
        this.objectiveAccent = 'neutral';
      }
    }
  }

  private startLoop() {
    const tick = () => {
      if (this.disposed) return;
      const now = performance.now();
      const dt = Math.min(0.05, Math.max(0.001, (now - this.lastTimeMs) / 1000));
      this.lastTimeMs = now;

      this.stepSimulation(dt, now);
      this.renderer.render(this.scene, this.camera);

      if (this.isSoftwareGl) {
        this.afterDraw(tick);
      } else {
        this.frameId = requestAnimationFrame(tick);
      }
    };

    if (this.isSoftwareGl) {
      this.frameId = window.setTimeout(tick, 16);
    } else {
      this.frameId = requestAnimationFrame(tick);
    }
  }

  private afterDraw(cb: () => void) {
    try {
      const gl = this.renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (this.disposed) return;
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          this.frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          this.frameId = window.setTimeout(cb, 80);
        }
      };
      this.frameId = window.setTimeout(poll, 5);
    } catch {
      this.frameId = window.setTimeout(cb, 80);
    }
  }

  private stepSimulation(dt: number, nowMs: number) {
    // Animate Health Pickups & Environment Props in both Lobby preview and live play
    if (this.arena) {
      for (const hp of this.arena.healthPickups) {
        if (!hp.active) {
          hp.respawnTimer -= dt;
          if (hp.respawnTimer <= 0) {
            hp.active = true;
            hp.mesh.visible = true;
          }
        } else {
          hp.mesh.rotation.y += dt * 2.1;
          hp.mesh.position.y = hp.y + 0.85 + Math.sin(nowMs * 0.004 + hp.x) * 0.14;
          hp.ringMesh.scale.setScalar(1 + Math.sin(nowMs * 0.005) * 0.08);
        }
      }
      for (const ap of this.arena.animatedProps) {
        if (ap.kind === 'spinY') {
          ap.mesh.rotation.y += dt * ap.speed;
        } else if (ap.kind === 'spinZ') {
          ap.mesh.rotation.z += dt * ap.speed;
        } else if (ap.kind === 'bob') {
          ap.mesh.position.y = ap.baseY + Math.sin(nowMs * 0.001 * ap.speed + ap.phase) * ap.amp;
        } else if (ap.kind === 'pulseScale') {
          const sc = 1 + Math.sin(nowMs * 0.001 * ap.speed + ap.phase) * ap.amp;
          ap.mesh.scale.setScalar(sc);
        }
      }
      // Animate 3D Cyan Jump Pads
      for (let idx = 0; idx < this.arena.jumpPads.length; idx++) {
        const jp = this.arena.jumpPads[idx];
        jp.ringMesh.rotation.z += dt * 2.4;
        const cycle = (nowMs * 0.0014 + idx * 0.31) % 1;
        jp.chevronMesh.position.y = jp.y + 0.35 + cycle * 1.15;
        const pulse = 0.85 + Math.sin(cycle * Math.PI) * 0.3;
        jp.chevronMesh.scale.setScalar(pulse);
      }
    }

    if (this.phase === 'lobby' || this.phase === 'loadout') {
      this.lobbyOrbitAngle += dt * 0.18;
      const isIndoor =
        this.mapId === 'backrooms' ||
        this.mapId === 'poolrooms' ||
        this.mapId === 'factory' ||
        this.mapId === 'station';
      const radius =
        this.mapId === 'backrooms' ? 30.0 : isIndoor ? 29.0 : 31.5;
      const camY =
        this.mapId === 'backrooms'
          ? 5.2
          : this.mapId === 'poolrooms'
          ? 7.8
          : this.mapId === 'factory' || this.mapId === 'station'
          ? 8.8
          : 15.0;
      this.camera.position.set(
        Math.cos(this.lobbyOrbitAngle) * radius,
        camY,
        Math.sin(this.lobbyOrbitAngle) * radius
      );
      this.camera.lookAt(0, 2.2, 0);
      this.weaponGroupRoot.visible = false;
      return;
    }

    this.weaponGroupRoot.visible = this.phase === 'playing' && this.playerAlive;

    if (this.phase !== 'playing') {
      return;
    }

    // Match timer
    this.timeRemainingSec = Math.max(0, this.timeRemainingSec - dt);
    if (this.timeRemainingSec <= 0) {
      const board = this.buildScoreboard();
      const top = board[0];
      if (isTeamMode(this.mode)) {
        this.endMatch(
          this.blueScore > this.redScore
            ? this.getTeamWinnerLabel('blue')
            : this.redScore > this.blueScore
            ? this.getTeamWinnerLabel('red')
            : 'Draw'
        );
      } else {
        this.endMatch(top ? top.name : 'You');
      }
      return;
    }

    // Out-of-combat Health Regeneration
    if (
      this.playerAlive &&
      this.playerHealth < this.maxHealth &&
      nowMs - this.lastDamageTakenMs > 4000
    ) {
      this.healthRegenerating = true;
      this.playerHealth = Math.min(
        this.maxHealth,
        this.playerHealth + 14 * this.settings.healthFactor * dt
      );
    } else {
      this.healthRegenerating = false;
    }

    // Health Pickup check (Player & injured Bots)
    if (this.arena) {
      if (this.playerAlive && this.playerHealth < this.maxHealth) {
        for (const hp of this.arena.healthPickups) {
          if (!hp.active) continue;
          const dx = this.playerPos.x - hp.x;
          const dz = this.playerPos.z - hp.z;
          const dy = Math.abs(this.playerPos.y - hp.y);
          if (dx * dx + dz * dz < 2.2 && dy < 1.6) {
            hp.active = false;
            hp.respawnTimer = 11.0;
            hp.mesh.visible = false;
            const heal = Math.round(35 * this.settings.healthFactor);
            this.playerHealth = Math.min(this.maxHealth, this.playerHealth + heal);
            soundEngine.playPickup();
            break;
          }
        }
      }
      for (const bot of this.bots) {
        if (!bot.alive || bot.health >= bot.maxHealth * 0.85) continue;
        for (const hp of this.arena.healthPickups) {
          if (!hp.active) continue;
          const dx = bot.position.x - hp.x;
          const dz = bot.position.z - hp.z;
          const dy = Math.abs(bot.position.y - hp.y);
          if (dx * dx + dz * dz < 2.1 && dy < 1.6) {
            hp.active = false;
            hp.respawnTimer = 11.0;
            hp.mesh.visible = false;
            const heal = Math.round(35 * this.settings.healthFactor);
            bot.health = Math.min(bot.maxHealth, bot.health + heal);
            break;
          }
        }
      }
    }

    // Jump Pad Launch check (Player & Bots)
    if (this.arena && this.arena.jumpPads.length > 0) {
      if (this.playerAlive && nowMs >= this.jumpPadCooldownMs) {
        for (const jp of this.arena.jumpPads) {
          const dx = this.playerPos.x - jp.x;
          const dz = this.playerPos.z - jp.z;
          if (
            dx * dx + dz * dz <= jp.radius * jp.radius &&
            Math.abs(this.playerPos.y - jp.y) < 1.5
          ) {
            this.jumpPadCooldownMs = nowMs + 420;
            this.isSliding = false;
            this.slideTimer = 0;
            this.grounded = false;
            this.impulseTimer = 0.85;
            this.playerVel.y = Math.max(this.playerVel.y, jp.boostY);
            const horizSpd = Math.hypot(this.playerVel.x, this.playerVel.z);
            let boostDirX = -Math.sin(this.yaw);
            let boostDirZ = -Math.cos(this.yaw);
            if (horizSpd > 2.5) {
              boostDirX = this.playerVel.x / horizSpd;
              boostDirZ = this.playerVel.z / horizSpd;
            }
            this.playerVel.x += boostDirX * jp.boostFwd;
            this.playerVel.z += boostDirZ * jp.boostFwd;
            this.dashFovBoost = Math.max(this.dashFovBoost, 9);
            soundEngine.playJumpPad();
            const padPos = new THREE.Vector3(jp.x, jp.y + 0.3, jp.z);
            this.spawnShockwave(padPos, 0x22d3ee);
            this.spawnHitSparks(padPos, 0x38bdf8, 8);
            break;
          }
        }
      }

      for (const bot of this.bots) {
        if (!bot.alive) continue;
        const readyAt = this.botJumpCooldowns.get(bot.id) ?? 0;
        if (nowMs < readyAt) continue;
        for (const jp of this.arena.jumpPads) {
          const dx = bot.position.x - jp.x;
          const dz = bot.position.z - jp.z;
          if (
            dx * dx + dz * dz <= jp.radius * jp.radius &&
            Math.abs(bot.position.y - jp.y) < 1.4
          ) {
            this.botJumpCooldowns.set(bot.id, nowMs + 1200);
            bot.velocity.y = Math.max(bot.velocity.y, jp.boostY * 0.92);
            const bSpd = Math.hypot(bot.velocity.x, bot.velocity.z);
            if (bSpd > 0.5) {
              bot.velocity.x += (bot.velocity.x / bSpd) * (jp.boostFwd * 0.7);
              bot.velocity.z += (bot.velocity.z / bSpd) * (jp.boostFwd * 0.7);
            }
            this.spawnShockwave(new THREE.Vector3(jp.x, jp.y + 0.3, jp.z), 0x22d3ee);
            break;
          }
        }
      }
    }

    // Exact Weapon Mechanics: Minigun spin-up & Bow charge draw
    const curSpec = WEAPONS[this.weaponId];
    if (this.weaponId === 'minigun' && !this.isReloading && this.playerAlive) {
      const spinning = this.fireHeld || this.isAds;
      const rate = 1000 / (curSpec.spinUpTimeMs ?? 480);
      if (spinning) {
        this.minigunSpin = Math.min(1, this.minigunSpin + dt * rate);
      } else {
        this.minigunSpin = Math.max(0, this.minigunSpin - dt * 1.4);
      }
      const vm = this.viewModels.minigun;
      if (vm?.spinPart) {
        vm.spinPart.rotation.z += dt * (this.minigunSpin * 34);
      }
    } else {
      this.minigunSpin = Math.max(0, this.minigunSpin - dt * 3);
    }

    if (this.weaponId === 'bow' && this.bowDrawing && !this.isReloading && this.playerAlive) {
      const rate = 1000 / (curSpec.chargeTimeMs ?? 700);
      this.bowCharge = Math.min(1, this.bowCharge + dt * rate);
      const vm = this.viewModels.bow;
      if (vm?.drawPart) {
        vm.drawPart.position.z = -0.04 + this.bowCharge * 0.26;
      }
    } else if (this.inspectTimer <= 0) {
      const vm = this.viewModels.bow;
      if (vm?.drawPart) {
        vm.drawPart.position.z = THREE.MathUtils.damp(vm.drawPart.position.z, -0.04, 18, dt);
      }
    }

    // Burst fire queue
    if (this.burstRemaining > 0 && nowMs >= this.burstNextShotMs) {
      this.burstRemaining -= 1;
      this.burstNextShotMs = nowMs + (curSpec.burstIntervalMs ?? 68);
      this.executeSingleShot();
    }

    // Automatic fire
    if (this.fireHeld && curSpec.automatic) {
      this.tryFire();
    }

    // Reload completion
    if (this.isReloading && nowMs >= this.reloadEndMs) {
      this.isReloading = false;
      this.ammoMap[this.weaponId] = WEAPONS[this.weaponId].magSize;
    }

    // Timers & feedback decay
    if (this.hitMarkerTimer > 0) {
      this.hitMarkerTimer = Math.max(0, this.hitMarkerTimer - dt);
      if (this.hitMarkerTimer === 0) this.hitMarker = 'none';
    }
    if (this.damageFlash > 0) {
      this.damageFlash = Math.max(0, this.damageFlash - dt * 2.2);
    }
    if (this.streakBannerTimer > 0) {
      this.streakBannerTimer = Math.max(0, this.streakBannerTimer - dt);
      if (this.streakBannerTimer === 0) this.streakBanner = null;
    }
    if (this.coinGainTimer > 0) {
      this.coinGainTimer = Math.max(0, this.coinGainTimer - dt);
      if (this.coinGainTimer === 0) this.coinGainLabel = null;
    }
    // Step 3D Spinning Gold Coin Drops
    for (let i = this.coinDrops.length - 1; i >= 0; i--) {
      const drop = this.coinDrops[i];
      drop.life -= dt;
      if (drop.life <= 0) {
        this.scene.remove(drop.mesh);
        this.coinDrops.splice(i, 1);
        continue;
      }

      const floorY = this.arena
        ? sampleFloorHeight(drop.pos.x, drop.pos.z, drop.pos.y, this.arena.colliders, this.arena.ramps)
        : 0;
      drop.velY -= 16 * dt;
      drop.pos.y += drop.velY * dt;
      const hoverY = floorY + 0.62;
      if (drop.pos.y < hoverY) {
        drop.pos.y = hoverY;
        drop.velY = Math.abs(drop.velY) > 1.8 ? Math.abs(drop.velY) * 0.42 : 0;
      }

      let collected = false;
      if (this.playerAlive) {
        const px = this.playerPos.x;
        const py = this.playerPos.y + 0.9;
        const pz = this.playerPos.z;
        const dx = px - drop.pos.x;
        const dy = py - drop.pos.y;
        const dz = pz - drop.pos.z;
        const dist = Math.hypot(dx, dy, dz);
        if (dist < 1.55) {
          collected = true;
          this.addMatchCoins(drop.value, 'Coin Pickup', 'pickups');
          this.onMissionEvent?.({ coinPickups: 1 });
          soundEngine.playCoin();
          this.spawnHitSparks(drop.pos.clone(), 0xfbbf24, 8);
        } else if (dist < 2.4) {
          const pull = (1 - dist / 2.4) * 11.0 * dt;
          drop.pos.x += (dx / dist) * pull;
          drop.pos.y += (dy / dist) * pull;
          drop.pos.z += (dz / dist) * pull;
        }
      }

      if (collected) {
        this.scene.remove(drop.mesh);
        this.coinDrops.splice(i, 1);
        continue;
      }

      drop.mesh.position.set(
        drop.pos.x,
        drop.pos.y + Math.sin(nowMs * 0.006 + i) * 0.1,
        drop.pos.z
      );
      drop.mesh.rotation.y += dt * 3.8;
    }
    if (this.eliminatedBannerTimer > 0) {
      this.eliminatedBannerTimer = Math.max(0, this.eliminatedBannerTimer - dt);
      if (this.eliminatedBannerTimer === 0 && this.playerAlive) {
        this.eliminatedBy = null;
      }
    }

    if (!this.playerAlive) {
      this.respawnTimer -= dt;
      if (this.respawnTimer <= 0) {
        this.respawnPlayer();
      }
    } else {
      this.stepPlayerPhysics(dt);
    }

    // Super Special Attack recharges purely from damage dealt (no passive time regen)
    if (this.scytheHiddenTimer > 0) {
      this.scytheHiddenTimer = Math.max(0, this.scytheHiddenTimer - dt);
    }

    // Step Smoke Clouds
    for (let i = this.smokeClouds.length - 1; i >= 0; i--) {
      const sm = this.smokeClouds[i];
      sm.life -= dt;
      if (sm.life <= 0) {
        this.scene.remove(sm.group);
        sm.group.traverse((obj) => {
          if ((obj as THREE.Mesh).isMesh) {
            ((obj as THREE.Mesh).material as THREE.Material).dispose();
          }
        });
        this.smokeClouds.splice(i, 1);
      } else {
        const fade = Math.min(1, sm.life / 1.4);
        sm.group.rotation.y += dt * 0.25;
        sm.group.traverse((obj) => {
          if ((obj as THREE.Mesh).isMesh) {
            ((obj as THREE.Mesh).material as THREE.MeshStandardMaterial).opacity = 0.62 * fade;
          }
        });
      }
    }

    // Step Mode Objectives (KOTH Hill, Kill Confirmed Tags, CTF Flags)
    this.updateModeObjectives(dt, nowMs);
    if (this.phase !== 'playing') return;

    // Step Bots
    if (this.arena) {
      const botEvents = updateBots(
        this.bots,
        {
          id: 'player',
          team: isTeamMode(this.mode) ? 'blue' : 'none',
          position: this.playerPos,
          velocity: this.playerVel,
          eyeHeight: this.currentEyeHeight,
          alive: this.playerAlive,
          isPlayer: true,
        },
        dt,
        nowMs,
        this.settings.botDifficulty,
        this.settings.healthFactor,
        this.arena.colliders,
        this.arena.ramps,
        this.arena.arenaHalfSize,
        this.arena.isCircular,
        this.arena.spawnPoints,
        this.arena.blueSpawns,
        this.arena.redSpawns,
        this.mode,
        this.smokeClouds,
        this.arena.healthPickups
      );

      for (const ev of botEvents) {
        const distToPlayer = ev.origin.distanceTo(this.playerPos);
        soundEngine.playShoot(ev.weaponId, Math.max(0.08, 1 - distToPlayer / 48));
        this.spawnTracer(ev.origin, ev.targetPos, WEAPONS[ev.weaponId].accentHex, 0.09);

        if (ev.hitTargetId === 'player') {
          this.applyDamageToPlayer(
            ev.damage,
            ev.origin,
            ev.bot.name,
            ev.weaponId,
            ev.hitIsHead
          );
        } else if (ev.hitTargetId) {
          const victimBot = this.bots.find((b) => b.id === ev.hitTargetId);
          if (victimBot) {
            this.applyDamageToBot(
              victimBot,
              ev.damage,
              ev.hitIsHead,
              ev.weaponId,
              ev.bot.name,
              false
            );
          }
        }
      }
    }

    // Step Physical Projectiles (RPG, GL, Bow, Paintball, Shuriken, Frag/Flash/Smoke, Scythe Boomerang)
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const pr = this.projectiles[i];
      pr.life -= dt;
      if (pr.gravity > 0) {
        pr.vel.y -= pr.gravity * dt;
      }

      if (pr.kind === 'scythe_throw') {
        pr.boomerangElapsed = (pr.boomerangElapsed ?? 0) + dt;
        pr.mesh.rotation.z += dt * 26;
        if (!pr.boomerangReturning && pr.boomerangElapsed >= 0.44) {
          pr.boomerangReturning = true;
          pr.hitIds?.clear();
        }
        if (pr.boomerangReturning) {
          const backTarget = _vecB.set(
            this.playerPos.x,
            this.playerPos.y + 1.35,
            this.playerPos.z
          );
          const toPlayer = backTarget.sub(pr.pos);
          if (toPlayer.lengthSq() < 1.35 * 1.35) {
            this.scene.remove(pr.mesh);
            (pr.mesh.material as THREE.Material).dispose();
            this.projectiles.splice(i, 1);
            continue;
          }
          pr.vel.copy(toPlayer.normalize().multiplyScalar(48));
        }
      }

      const speed = pr.vel.length();
      const stepDist = speed * dt;
      const dir = _vecA.copy(pr.vel);
      if (speed > 0.001) dir.divideScalar(speed);

      if (pr.kind === 'shuriken') {
        pr.mesh.rotation.y += dt * 28;
      } else if ((pr.kind === 'bow' || pr.kind === 'rpg') && speed > 0.1) {
        _quat.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
        pr.mesh.quaternion.copy(_quat);
      }

      let removeProj = pr.life <= 0;
      let hitBot: BotActor | null = null;
      let hitBotHead = false;

      if (!removeProj) {
        for (const bot of this.bots) {
          if (!bot.alive || bot.id === pr.ownerId) continue;
          if (isTeamMode(this.mode) && bot.team === pr.team) continue;
          if (pr.kind === 'scythe_throw' && pr.hitIds?.has(bot.id)) continue;

          const headCenter = _vecB.set(bot.position.x, bot.position.y + 1.74, bot.position.z);
          const bodyCenter = _vecC.set(bot.position.x, bot.position.y + 1.0, bot.position.z);
          const hitRad = pr.kind === 'scythe_throw' ? 1.15 : 0.8;
          if (this.distSqPointToRayStep(pr.pos, dir, stepDist, headCenter) < 0.55 * 0.55) {
            hitBot = bot;
            hitBotHead = true;
            if (pr.kind === 'scythe_throw') {
              pr.hitIds?.add(bot.id);
              this.applyDamageToBot(bot, pr.damage, false, pr.weaponId, pr.ownerName, true, !pr.fromSuper);
              this.spawnHitSparks(headCenter, pr.colorHex, 10);
              this.spawnFloatingDamage(headCenter, pr.damage, false);
              if (this.playerAlive) {
                this.playerHealth = Math.min(this.maxHealth, this.playerHealth + Math.round(25 * this.settings.healthFactor));
              }
              this.hitMarker = 'body';
              this.hitMarkerTimer = 0.2;
              this.hitMarkerSeq += 1;
              soundEngine.playHitMarker(false);
              hitBot = null;
              continue;
            }
            break;
          }
          if (this.distSqPointToRayStep(pr.pos, dir, stepDist, bodyCenter) < hitRad * hitRad) {
            if (pr.kind === 'scythe_throw') {
              pr.hitIds?.add(bot.id);
              this.applyDamageToBot(bot, pr.damage, false, pr.weaponId, pr.ownerName, true, !pr.fromSuper);
              this.spawnHitSparks(bodyCenter, pr.colorHex, 10);
              this.spawnFloatingDamage(bodyCenter, pr.damage, false);
              if (this.playerAlive) {
                this.playerHealth = Math.min(this.maxHealth, this.playerHealth + Math.round(25 * this.settings.healthFactor));
              }
              this.hitMarker = 'body';
              this.hitMarkerTimer = 0.2;
              this.hitMarkerSeq += 1;
              soundEngine.playHitMarker(false);
              continue;
            }
            hitBot = bot;
            hitBotHead = false;
            break;
          }
        }
      }

      if (hitBot) {
        if (pr.splashRadius > 0) {
          this.detonateExplosive(pr);
        } else {
          const dmg = Math.round(pr.damage * (hitBotHead ? pr.headshotMult : 1));
          this.applyDamageToBot(
            hitBot,
            dmg,
            hitBotHead,
            pr.weaponId,
            pr.ownerName,
            pr.ownerIsPlayer,
            !pr.fromSuper
          );
          this.spawnHitSparks(pr.pos, pr.colorHex, pr.kind === 'paintball' ? 12 : 7);
          if (pr.ownerIsPlayer) {
            this.hitMarker = hitBotHead ? 'head' : 'body';
            this.hitMarkerTimer = 0.18;
            this.hitMarkerSeq += 1;
            soundEngine.playHitMarker(hitBotHead);
            this.spawnFloatingDamage(pr.pos, dmg, hitBotHead);
          }
        }
        removeProj = true;
      }

      if (!removeProj && !hitBot && pr.ownerIsPlayer && this.mpActive && this.mpBridge) {
        const remoteHit = this.remotePlayers.checkSphereHit(
          pr.pos,
          pr.splashRadius > 0 ? 1.15 : 0.55,
          this.mpLocalTeam,
          isTeamMode(this.mode),
        );
        if (remoteHit) {
          this.mpBridge.onLocalHit({
            targetId: remoteHit.playerId,
            weaponId: pr.weaponId,
            headshot: remoteHit.headshot,
            hitPoint: [pr.pos.x, pr.pos.y, pr.pos.z],
          });
          this.spawnHitSparks(pr.pos, pr.colorHex, pr.kind === 'paintball' ? 12 : 8);
          if (pr.splashRadius > 0) {
            this.detonateExplosive(pr);
          }
          removeProj = true;
        }
      }

      // World collider & floor check (includes ramps so projectiles never vanish inside hollow ramps)
      if (!removeProj && this.arena) {
        const wallHit = raycastColliders(
          pr.pos,
          dir,
          stepDist + 0.25,
          this.arena.colliders,
          this.arena.ramps
        );
        const hitWall = wallHit <= stepDist + 0.2;
        const nextY = pr.pos.y + pr.vel.y * dt;
        const hitFloor = nextY <= 0.15;

        if (hitWall || hitFloor) {
          if (pr.kind === 'scythe_throw') {
            pr.boomerangReturning = true;
            pr.hitIds?.clear();
            pr.pos.addScaledVector(pr.vel, dt * 0.25);
            pr.mesh.position.copy(pr.pos);
          } else if (pr.bouncesLeft > 0) {
            pr.bouncesLeft -= 1;
            soundEngine.playBounce();
            if (hitFloor) {
              pr.pos.y = 0.16;
              pr.vel.y = Math.abs(pr.vel.y) * 0.55;
              pr.vel.x *= 0.75;
              pr.vel.z *= 0.75;
            } else {
              pr.vel.x *= -0.65;
              pr.vel.z *= -0.65;
            }
          } else {
            if (hitWall) pr.pos.addScaledVector(dir, wallHit);
            else pr.pos.y = 0.15;

            if (pr.splashRadius > 0) {
              this.detonateExplosive(pr);
            } else {
              this.spawnHitSparks(pr.pos, pr.colorHex, pr.kind === 'paintball' ? 10 : 5);
            }
            removeProj = true;
          }
        } else {
          pr.pos.addScaledVector(pr.vel, dt);
          pr.mesh.position.copy(pr.pos);
        }
      } else if (!removeProj) {
        pr.pos.addScaledVector(pr.vel, dt);
        pr.mesh.position.copy(pr.pos);
      }

      if (removeProj) {
        if (pr.life <= 0 && pr.splashRadius > 0) {
          this.detonateExplosive(pr);
        }
        this.scene.remove(pr.mesh);
        (pr.mesh.material as THREE.Material).dispose();
        this.projectiles.splice(i, 1);
      }
    }

    // Step Shockwaves
    for (let i = this.shockwaves.length - 1; i >= 0; i--) {
      const s = this.shockwaves[i];
      s.life -= dt;
      if (s.life <= 0) {
        this.scene.remove(s.mesh);
        (s.mesh.material as THREE.Material).dispose();
        this.shockwaves.splice(i, 1);
      } else {
        const t = 1 - s.life / s.maxLife;
        s.mesh.scale.setScalar(1 + t * 9.5);
        (s.mesh.material as THREE.MeshBasicMaterial).opacity = (1 - t) * 0.8;
      }
    }

    // Step Glow Sprites
    for (let i = this.glowSprites.length - 1; i >= 0; i--) {
      const g = this.glowSprites[i];
      g.life -= dt;
      if (g.life <= 0) {
        this.scene.remove(g.sprite);
        g.sprite.material.dispose();
        this.glowSprites.splice(i, 1);
      } else {
        const t = 1 - g.life / g.maxLife;
        const sc = g.startScale + (g.endScale - g.startScale) * t;
        g.sprite.scale.setScalar(sc);
        g.sprite.material.opacity = (1 - t) * 0.9;
      }
    }

    // Step Tracers
    for (let i = this.tracers.length - 1; i >= 0; i--) {
      const t = this.tracers[i];
      t.life -= dt;
      if (t.life <= 0) {
        this.scene.remove(t.mesh);
        (t.mesh.material as THREE.Material).dispose();
        this.tracers.splice(i, 1);
      } else {
        (t.mesh.material as THREE.MeshBasicMaterial).opacity = (t.life / t.maxLife) * 0.85;
      }
    }

    // Step Particles
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.scene.remove(p.mesh);
        this.particles.splice(i, 1);
      } else {
        p.vel.y -= 18 * dt;
        p.mesh.position.addScaledVector(p.vel, dt);
        p.mesh.scale.setScalar(p.life / p.maxLife);
      }
    }

    // Step Ejected Brass Shell Casings
    for (let i = this.shells.length - 1; i >= 0; i--) {
      const sh = this.shells[i];
      sh.life -= dt;
      if (sh.life <= 0) {
        this.scene.remove(sh.mesh);
        this.shells.splice(i, 1);
      } else {
        sh.vel.y -= 14 * dt;
        sh.mesh.position.addScaledVector(sh.vel, dt);
        sh.mesh.rotation.x += sh.rotVel.x * dt;
        sh.mesh.rotation.y += sh.rotVel.y * dt;
        sh.mesh.rotation.z += sh.rotVel.z * dt;
      }
    }

    // Floating damage numbers projection
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    for (let i = this.floatingDamages.length - 1; i >= 0; i--) {
      const fd = this.floatingDamages[i];
      fd.ttl -= dt;
      if (fd.ttl <= 0) {
        this.floatingDamages.splice(i, 1);
        continue;
      }
      fd.worldPos.y += dt * 1.4;
      _vecA.copy(fd.worldPos).project(this.camera);
      fd.x = ((_vecA.x + 1) / 2) * 100;
      fd.y = ((-_vecA.y + 1) / 2) * 100;
      if (_vecA.z > 1 || w === 0 || h === 0) {
        fd.x = -100;
      }
    }

    this.remotePlayers.update(dt);
    this.updateCameraAndWeapon(dt, nowMs);

    if (this.mpActive && this.mpBridge && this.phase === 'playing' && nowMs - this.lastMpSyncMs >= 50) {
      this.lastMpSyncMs = nowMs;
      this.mpBridge.onLocalState({
        x: this.playerPos.x,
        y: this.playerPos.y,
        z: this.playerPos.z,
        yaw: this.yaw,
        pitch: this.pitch,
        weaponId: this.weaponId,
        isSliding: this.isSliding,
      });
    }

    if (nowMs - this.lastHudPushMs >= 50) {
      this.lastHudPushMs = nowMs;
      this.pushHudState(false);
    }
  }

  private stepPlayerPhysics(dt: number) {
    if (!this.arena) return;
    const spec = WEAPONS[this.weaponId];
    const prevPosX = this.playerPos.x;
    const prevPosY = this.playerPos.y;
    const prevPosZ = this.playerPos.z;

    if (this.dashTimer > 0) {
      this.dashTimer = Math.max(0, this.dashTimer - dt);
      if (this.dashTimer === 0) {
        this.activeDashDamage = 0;
      }
    }
    if (this.impulseTimer > 0) {
      this.impulseTimer = Math.max(0, this.impulseTimer - dt);
    }

    if (this.slideCooldownTimer > 0) {
      this.slideCooldownTimer = Math.max(0, this.slideCooldownTimer - dt);
    }
    if (this.slideBufferTimer > 0) {
      this.slideBufferTimer = Math.max(0, this.slideBufferTimer - dt);
    }

    const slideKeyHeld = this.isActionHeld('slide');

    if (this.isSliding) {
      this.slideTimer -= dt;
      this.slideCharge = Math.max(0, this.slideTimer / 0.62);
      if (this.slideTimer <= 0 || (!slideKeyHeld && this.slideTimer < 0.36)) {
        this.isSliding = false;
        this.slideCooldownTimer = 0.14;
      }
    } else {
      this.slideCharge = Math.min(1.0, 1.0 - this.slideCooldownTimer / 0.14);
      if (this.slideBufferTimer > 0 && this.grounded && this.dashTimer <= 0) {
        this.tryStartSlide();
      }
    }

    const fwdX = -Math.sin(this.yaw);
    const fwdZ = -Math.cos(this.yaw);
    const rightX = Math.cos(this.yaw);
    const rightZ = -Math.sin(this.yaw);

    let wishX = 0;
    let wishZ = 0;
    if (this.isActionHeld('moveForward')) {
      wishX += fwdX;
      wishZ += fwdZ;
    }
    if (this.isActionHeld('moveBackward')) {
      wishX -= fwdX;
      wishZ -= fwdZ;
    }
    if (this.isActionHeld('moveRight')) {
      wishX += rightX;
      wishZ += rightZ;
    }
    if (this.isActionHeld('moveLeft')) {
      wishX -= rightX;
      wishZ -= rightZ;
    }

    const wishLen = Math.hypot(wishX, wishZ);
    if (wishLen > 0.001) {
      wishX /= wishLen;
      wishZ /= wishLen;
    }

    const adsMult = this.isAds ? (this.weaponId === 'shield' ? 0.72 : 0.65) : 1.0;
    const minigunSlow = this.weaponId === 'minigun' ? 1 - this.minigunSpin * 0.22 : 1.0;
    const bowSlow = this.bowDrawing ? 0.78 : 1.0;
    const maxWalkSpeed = 10.6 * spec.moveSpeedMult * adsMult * minigunSlow * bowSlow;

    if (this.dashTimer > 0) {
      // True high-speed 3D Dash propulsion along dashDir with crisp speed & trail sparks
      const progress = this.dashTimer / Math.max(0.01, this.dashDuration);
      const speedCurve = progress > 0.2 ? 1.0 : 0.65 + progress * 1.75;
      const activeSpeed = this.dashSpeed * speedCurve;
      this.playerVel.x = this.dashDir.x * activeSpeed + wishX * 2.0;
      this.playerVel.z = this.dashDir.z * activeSpeed + wishZ * 2.0;
      if (this.dashDir.y > 0.08) {
        this.playerVel.y = Math.max(this.playerVel.y, this.dashDir.y * activeSpeed);
      }
      this.dashTrailAcc += dt;
      if (this.dashTrailAcc >= 0.045) {
        this.dashTrailAcc = 0;
        const trailPos = new THREE.Vector3(
          this.playerPos.x - this.dashDir.x * 0.6,
          this.playerPos.y + 1.0,
          this.playerPos.z - this.dashDir.z * 0.6
        );
        this.spawnHitSparks(trailPos, this.activeDashColor || 0xf43f5e, 3);
      }
    } else if (this.isSliding && this.grounded) {
      const t = Math.max(0, this.slideTimer / 0.62);
      const slideSpeed = 12.0 + t * 6.5;
      const targetVx = this.slideDir.x * slideSpeed + wishX * 2.2;
      const targetVz = this.slideDir.z * slideSpeed + wishZ * 2.2;
      this.playerVel.x = THREE.MathUtils.damp(this.playerVel.x, targetVx, 8.0, dt);
      this.playerVel.z = THREE.MathUtils.damp(this.playerVel.z, targetVz, 8.0, dt);
    } else if (this.grounded) {
      const targetVx = wishX * maxWalkSpeed;
      const targetVz = wishZ * maxWalkSpeed;
      const accel = wishLen > 0 ? 15.0 : 12.5;
      this.playerVel.x = THREE.MathUtils.damp(this.playerVel.x, targetVx, accel, dt);
      this.playerVel.z = THREE.MathUtils.damp(this.playerVel.z, targetVz, accel, dt);
    } else {
      // Zero jump speed boost on normal jumps, while preserving dash / rocket-jump carry
      const airControl = 4.5;
      this.playerVel.x += wishX * maxWalkSpeed * airControl * dt;
      this.playerVel.z += wishZ * maxWalkSpeed * airControl * dt;
      const horiz = Math.hypot(this.playerVel.x, this.playerVel.z);
      if (horiz > maxWalkSpeed) {
        if (this.impulseTimer > 0) {
          const damped = THREE.MathUtils.damp(horiz, maxWalkSpeed, 4.2, dt);
          const scale = damped / horiz;
          this.playerVel.x *= scale;
          this.playerVel.z *= scale;
        } else {
          this.playerVel.x = (this.playerVel.x / horiz) * maxWalkSpeed;
          this.playerVel.z = (this.playerVel.z / horiz) * maxWalkSpeed;
        }
      }
    }

    if (this.grounded) this.coyoteTimer = 0.1;
    else this.coyoteTimer = Math.max(0, this.coyoteTimer - dt);

    if (this.jumpBufferTimer > 0) {
      this.jumpBufferTimer = Math.max(0, this.jumpBufferTimer - dt);
      if (this.coyoteTimer > 0) {
        this.playerVel.y = 10.6;
        this.grounded = false;
        this.coyoteTimer = 0;
        this.jumpBufferTimer = 0;
        if (this.isSliding) {
          this.isSliding = false;
          this.slideCooldownTimer = 0.14;
        }
        const horiz = Math.hypot(this.playerVel.x, this.playerVel.z);
        if (horiz > maxWalkSpeed && this.impulseTimer <= 0) {
          this.playerVel.x = (this.playerVel.x / horiz) * maxWalkSpeed;
          this.playerVel.z = (this.playerVel.z / horiz) * maxWalkSpeed;
        }
      }
    }

    const grav = this.dashTimer > 0 ? 2.0 : 28.5;
    this.playerVel.y -= grav * dt;

    // Sub-step fast dash/slide motion so the camera never tunnels into walls, crates, or ramps
    const horizStep = Math.hypot(this.playerVel.x * dt, this.playerVel.z * dt);
    const subSteps = Math.max(1, Math.min(4, Math.ceil(horizStep / 0.28)));
    const subDt = dt / subSteps;
    const actorHeight = this.isSliding ? 1.15 : 1.9;

    for (let s = 0; s < subSteps; s++) {
      this.playerPos.x += this.playerVel.x * subDt;
      this.playerPos.y += this.playerVel.y * subDt;
      this.playerPos.z += this.playerVel.z * subDt;

      resolveHorizontalCollisions(
        this.playerPos,
        0.54,
        actorHeight,
        this.arena.colliders,
        this.arena.arenaHalfSize,
        this.arena.isCircular,
        this.arena.ramps
      );
    }

    // Active Dash sweep hit detection so moving through rivals slices them along the dash path
    if (this.dashTimer > 0 && this.activeDashDamage > 0) {
      const pCenter = _vecA.set(this.playerPos.x, this.playerPos.y + 1.1, this.playerPos.z);
      let dashHit = false;
      for (const bot of this.bots) {
        if (!bot.alive || this.dashHitBotIds.has(bot.id)) continue;
        if (isTeamMode(this.mode) && bot.team === 'blue') continue;
        const bCenter = _vecB.set(bot.position.x, bot.position.y + 1.1, bot.position.z);
        if (pCenter.distanceTo(bCenter) <= 3.1) {
          this.dashHitBotIds.add(bot.id);
          this.applyDamageToBot(
            bot,
            this.activeDashDamage,
            false,
            this.activeDashWeapon,
            'You',
            true,
            this.activeDashGrantUlt
          );
          this.spawnHitSparks(bCenter, this.activeDashColor, 10);
          this.spawnFloatingDamage(bCenter, this.activeDashDamage, false);
          if (this.activeDashLifesteal > 0 && this.playerAlive) {
            const heal = Math.round(this.activeDashLifesteal * this.settings.healthFactor);
            this.playerHealth = Math.min(this.maxHealth, this.playerHealth + heal);
          }
          dashHit = true;
        }
      }
      if (dashHit) {
        this.hitMarker = 'body';
        this.hitMarkerTimer = 0.2;
        this.hitMarkerSeq += 1;
        soundEngine.playHitMarker(false);
      }
    }

    // Prevent alive bots from clipping directly into the player's camera (bots yield more during active dash)
    const botPushShare = this.dashTimer > 0 ? 0.88 : 0.5;
    const playerPushShare = 1 - botPushShare;
    for (let i = 0; i < this.bots.length; i++) {
      const bot = this.bots[i];
      if (!bot.alive) continue;
      if (Math.abs(this.playerPos.y - bot.position.y) >= 1.7) continue;
      const dx = this.playerPos.x - bot.position.x;
      const dz = this.playerPos.z - bot.position.z;
      const distSq = dx * dx + dz * dz;
      const minSep = 0.78;
      if (distSq < minSep * minSep && distSq > 0.0001) {
        const dist = Math.sqrt(distSq);
        const overlap = minSep - dist;
        const nx = dx / dist;
        const nz = dz / dist;
        this.playerPos.x += nx * overlap * playerPushShare;
        this.playerPos.z += nz * overlap * playerPushShare;
        bot.position.x -= nx * overlap * botPushShare;
        bot.position.z -= nz * overlap * botPushShare;
      }
    }

    resolveHorizontalCollisions(
      this.playerPos,
      0.54,
      actorHeight,
      this.arena.colliders,
      this.arena.arenaHalfSize,
      this.arena.isCircular,
      this.arena.ramps
    );

    const floorY = sampleFloorHeight(
      this.playerPos.x,
      this.playerPos.z,
      this.playerPos.y,
      this.arena.colliders,
      this.arena.ramps
    );
    this.wasGrounded = this.grounded;
    if (this.playerPos.y <= floorY) {
      if (!this.wasGrounded && this.playerVel.y < -4) {
        this.landingDip = Math.min(0.08, Math.abs(this.playerVel.y) * 0.005);
      }
      this.playerPos.y = floorY;
      this.playerVel.y = 0;
      this.grounded = true;
    } else {
      this.grounded = false;
    }

    if (this.phase === 'playing' && this.playerAlive) {
      const stepDist = Math.hypot(
        this.playerPos.x - prevPosX,
        this.playerPos.y - prevPosY,
        this.playerPos.z - prevPosZ
      );
      if (stepDist > 0 && stepDist < 25) {
        this.distanceTraveled += stepDist;
      }
    }
  }

  private distSqPointToRayStep(
    origin: THREE.Vector3,
    dir: THREE.Vector3,
    stepLen: number,
    point: THREE.Vector3
  ): number {
    const px = point.x - origin.x;
    const py = point.y - origin.y;
    const pz = point.z - origin.z;
    const t = Math.max(0, Math.min(stepLen, px * dir.x + py * dir.y + pz * dir.z));
    const cx = px - dir.x * t;
    const cy = py - dir.y * t;
    const cz = pz - dir.z * t;
    return cx * cx + cy * cy + cz * cz;
  }

  private updateCameraAndWeapon(dt: number, nowMs: number) {
    const targetEye = !this.playerAlive ? 0.38 : this.isSliding ? 0.88 : 1.72;
    this.currentEyeHeight = THREE.MathUtils.damp(this.currentEyeHeight, targetEye, 18, dt);

    const strafeInput =
      (this.isActionHeld('moveRight') ? 1 : 0) -
      (this.isActionHeld('moveLeft') ? 1 : 0);
    const targetRoll = !this.playerAlive
      ? 0.42
      : -strafeInput * 0.025 + (this.isSliding ? 0.065 : 0);
    this.cameraRoll = THREE.MathUtils.damp(this.cameraRoll, targetRoll, 14, dt);

    this.recoilPitchOffset = THREE.MathUtils.damp(this.recoilPitchOffset, 0, 14, dt);
    this.recoilZOffset = THREE.MathUtils.damp(this.recoilZOffset, 0, 15, dt);
    this.recoilRollOffset = THREE.MathUtils.damp(this.recoilRollOffset, 0, 16, dt);
    this.boltKick = THREE.MathUtils.damp(this.boltKick, 0, 22, dt);
    this.switchRaiseOffset = THREE.MathUtils.damp(this.switchRaiseOffset, 0, 14, dt);
    this.landingDip = THREE.MathUtils.damp(this.landingDip, 0, 12, dt);
    this.weaponSwayX = THREE.MathUtils.damp(this.weaponSwayX, 0, 10, dt);
    this.weaponSwayY = THREE.MathUtils.damp(this.weaponSwayY, 0, 10, dt);

    const airTarget = !this.grounded
      ? THREE.MathUtils.clamp(-this.playerVel.y * 0.0045, -0.05, 0.055)
      : 0;
    this.airborneAnimOffset = THREE.MathUtils.damp(this.airborneAnimOffset, airTarget, 10, dt);

    if (this.muzzleFlashTimer > 0) {
      this.muzzleFlashTimer = Math.max(0, this.muzzleFlashTimer - dt);
      const vm = this.viewModels[this.weaponId];
      if (vm && this.muzzleFlashTimer === 0) {
        vm.muzzleFlash.visible = false;
      }
    }

    const spec = WEAPONS[this.weaponId];
    this.dashFovBoost = THREE.MathUtils.damp(
      this.dashFovBoost,
      this.dashTimer > 0 ? 14 : 0,
      this.dashTimer > 0 ? 18 : 8,
      dt
    );
    this.shotFovKick = THREE.MathUtils.damp(this.shotFovKick, 0, 18, dt);
    const slideFovBoost = this.isSliding ? 7 : 0;
    const bowZoom = this.bowDrawing ? -this.bowCharge * 12 : 0;
    const targetFov = this.isAds
      ? spec.adsFov + this.shotFovKick * 0.45
      : this.settings.fov + slideFovBoost + this.dashFovBoost + this.shotFovKick + bowZoom;
    if (Math.abs(this.camera.fov - targetFov) > 0.05) {
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, targetFov, 15, dt);
      this.camera.updateProjectionMatrix();
    }

    this.syncCameraTransform();

    const hideForScope = this.isAds && this.weaponId === 'sniper';
    this.weaponGroupRoot.visible =
      this.phase === 'playing' && this.playerAlive && !hideForScope;

    const horizSpeed = Math.hypot(this.playerVel.x, this.playerVel.z);
    if (this.grounded && horizSpeed > 0.8 && !this.isSliding) {
      this.walkBobPhase += dt * horizSpeed * 1.15;
    }
    const breathe = Math.sin(nowMs * 0.0026);
    const bobAmp = this.isAds ? 0.002 : horizSpeed > 0.8 ? 0.014 : 0;
    const bobX =
      Math.cos(this.walkBobPhase) * bobAmp +
      (horizSpeed <= 0.8 && !this.isAds ? breathe * 0.0025 : 0);
    const bobY =
      Math.abs(Math.sin(this.walkBobPhase)) * bobAmp * 1.3 +
      (horizSpeed <= 0.8 && !this.isAds ? Math.cos(nowMs * 0.0026) * 0.003 : 0);
    const strideRoll =
      this.grounded && horizSpeed > 0.8 && !this.isAds && !this.isSliding
        ? Math.sin(this.walkBobPhase) * 0.022
        : 0;

    // Weapon Switch Equip Progress
    let switchPosX = 0;
    let switchPosY = 0;
    let switchPosZ = 0;
    let switchRotX = 0;
    let switchRotY = 0;
    let switchRotZ = 0;
    let switchRem = 0;
    if (this.switchAnimTimer > 0) {
      this.switchAnimTimer = Math.max(0, this.switchAnimTimer - dt);
      const u = 1 - this.switchAnimTimer / Math.max(0.01, this.switchAnimDuration);
      const eased = 1 - Math.pow(1 - u, 3);
      switchRem = 1 - eased;
      switchPosX = switchRem * 0.085;
      switchPosY = -switchRem * 0.28;
      switchPosZ = switchRem * 0.14;
      if (this.weaponId === 'karambit') {
        switchRotX = -switchRem * 0.45;
        switchRotZ = switchRem * Math.PI * 2;
      } else if (this.weaponId === 'katana') {
        switchRotX = switchRem * 0.35;
        switchRotY = -switchRem * 0.82;
        switchRotZ = switchRem * 0.92;
      } else if (
        this.weaponId === 'scythe' ||
        this.weaponId === 'doublescythe' ||
        this.weaponId === 'waraxe'
      ) {
        switchRotX = -switchRem * 0.78;
        switchRotY = switchRem * 0.35;
        switchRotZ = switchRem * 0.55;
      } else if (
        this.weaponId === 'shuriken' ||
        this.weaponId === 'frag' ||
        this.weaponId === 'flashbang' ||
        this.weaponId === 'smoke'
      ) {
        switchRotX = -switchRem * 0.65;
        switchRotZ = -switchRem * 0.42;
      } else {
        switchRotX = switchRem * 0.38;
        switchRotY = -switchRem * 0.28;
        switchRotZ = -switchRem * 0.34;
      }
    }

    // Attack Thrust Offsets
    let attackPosX = 0;
    let attackPosY = 0;
    let attackPosZ = 0;

    if (this.meleeSwingTimer > 0) {
      const t = 1 - this.meleeSwingTimer / Math.max(0.01, this.meleeSwingDuration);
      const arc = Math.sin(t * Math.PI);
      if (this.weaponId === 'shield') {
        attackPosX = -arc * 0.12;
        attackPosZ = -arc * 0.26;
      } else if (this.weaponId === 'waraxe') {
        attackPosY = t < 0.28 ? (t / 0.28) * 0.08 : 0.08 - ((t - 0.28) / 0.72) * 0.16;
        attackPosZ = t >= 0.28 ? -Math.sin(((t - 0.28) / 0.72) * Math.PI) * 0.18 : 0.05;
      } else {
        attackPosZ = -arc * 0.18;
      }
    } else if (this.throwAnimTimer > 0) {
      const t = 1 - this.throwAnimTimer / Math.max(0.01, this.throwAnimDuration);
      attackPosZ =
        t < 0.22
          ? (t / 0.22) * 0.11
          : 0.11 - Math.sin(((t - 0.22) / 0.78) * Math.PI) * 0.28;
      attackPosY = t < 0.22 ? (t / 0.22) * 0.06 : 0.06 - ((t - 0.22) / 0.78) * 0.14;
    }

    const vm = this.viewModels[this.weaponId];
    // Unique per-weapon 3D Inspection Animation (triggered via inspect keybind)
    const inspectActive =
      this.inspectTimer > 0 &&
      !this.isReloading &&
      this.meleeSpecialTimer <= 0 &&
      this.meleeSwingTimer <= 0 &&
      this.throwAnimTimer <= 0 &&
      this.switchAnimTimer <= 0;
    let inspectPosX = 0;
    let inspectPosY = 0;
    let inspectPosZ = 0;
    let inspectRotX = 0;
    let inspectRotY = 0;
    let inspectRotZ = 0;
    let inspectBoltPull = 0;
    if (inspectActive) {
      this.inspectTimer = Math.max(0, this.inspectTimer - dt);
      const inspectCfg = getInspectConfig(this.weaponId);
      const u = 1 - this.inspectTimer / Math.max(0.01, this.inspectDuration);
      while (
        this.inspectCueIndex < inspectCfg.cues.length &&
        u >= inspectCfg.cues[this.inspectCueIndex].at
      ) {
        soundEngine.playInspectCue(inspectCfg.cues[this.inspectCueIndex].cue);
        this.inspectCueIndex += 1;
      }

      const baseHipX = vm ? vm.hipPos[0] : 0.23;
      evaluateWeaponInspect(this.weaponId, u, baseHipX, this.inspectPose);
      inspectPosX = this.inspectPose.posX;
      inspectPosY = this.inspectPose.posY;
      inspectPosZ = this.inspectPose.posZ;
      inspectRotX = this.inspectPose.rotX;
      inspectRotY = this.inspectPose.rotY;
      inspectRotZ = this.inspectPose.rotZ;
      inspectBoltPull = this.inspectPose.boltPull;
    }

    // Multi-stage 3D Reload Animation (per weapon class)
    let reloadPosX = 0;
    let reloadPosY = 0;
    let reloadPosZ = 0;
    let reloadRotX = 0;
    let reloadRotY = 0;
    let reloadRotZ = 0;
    const reloadProg =
      this.isReloading && spec.reloadTimeMs > 0
        ? Math.max(
            0,
            Math.min(1, 1 - (this.reloadEndMs - nowMs) / Math.max(1, spec.reloadTimeMs))
          )
        : 0;
    const reloadEnv = this.isReloading
      ? Math.sin(Math.min(1, reloadProg / 0.14) * Math.PI * 0.5) *
        Math.sin(Math.min(1, (1 - reloadProg) / 0.14) * Math.PI * 0.5)
      : 0;

    if (this.weaponId === 'duals' && vm?.leftPart && vm?.rightPart) {
      this.dualRecoilLeft = THREE.MathUtils.damp(this.dualRecoilLeft, 0, 18, dt);
      this.dualRecoilRight = THREE.MathUtils.damp(this.dualRecoilRight, 0, 18, dt);
      const flipL = switchRem * Math.PI * 1.4;
      const flipR = switchRem * Math.PI * 1.8;
      if (this.isReloading) {
        const dropL = Math.sin(Math.min(1, reloadProg / 0.75) * Math.PI);
        const dropR = Math.sin(
          Math.max(0, Math.min(1, (reloadProg - 0.12) / 0.78)) * Math.PI
        );
        const spinL = reloadProg > 0.55 ? ((reloadProg - 0.55) / 0.45) * Math.PI * 2 : 0;
        const spinR = reloadProg > 0.62 ? ((reloadProg - 0.62) / 0.38) * Math.PI * 2 : 0;
        vm.leftPart.position.x = THREE.MathUtils.damp(vm.leftPart.position.x, -0.21, 18, dt);
        vm.leftPart.position.y = -dropL * 0.24;
        vm.leftPart.position.z = dropL * 0.08;
        vm.leftPart.rotation.x = -dropL * 0.85 + spinL;
        vm.leftPart.rotation.y = dropL * 0.4;
        vm.leftPart.rotation.z = THREE.MathUtils.damp(vm.leftPart.rotation.z, 0, 18, dt);
        vm.rightPart.position.x = THREE.MathUtils.damp(vm.rightPart.position.x, 0.21, 18, dt);
        vm.rightPart.position.y = -dropR * 0.24;
        vm.rightPart.position.z = dropR * 0.08;
        vm.rightPart.rotation.x = -dropR * 0.85 + spinR;
        vm.rightPart.rotation.y = -dropR * 0.4;
        vm.rightPart.rotation.z = THREE.MathUtils.damp(vm.rightPart.rotation.z, 0, 18, dt);
      } else if (inspectActive && this.inspectPose.dualActive) {
        vm.leftPart.position.x = THREE.MathUtils.damp(
          vm.leftPart.position.x,
          -0.21 + this.inspectPose.leftPosX,
          16,
          dt
        );
        vm.leftPart.position.y = THREE.MathUtils.damp(
          vm.leftPart.position.y,
          this.inspectPose.leftPosY,
          16,
          dt
        );
        vm.leftPart.position.z = THREE.MathUtils.damp(
          vm.leftPart.position.z,
          this.inspectPose.leftPosZ,
          16,
          dt
        );
        vm.leftPart.rotation.set(
          this.inspectPose.leftRotX,
          this.inspectPose.leftRotY,
          this.inspectPose.leftRotZ
        );
        vm.rightPart.position.x = THREE.MathUtils.damp(
          vm.rightPart.position.x,
          0.21 + this.inspectPose.rightPosX,
          16,
          dt
        );
        vm.rightPart.position.y = THREE.MathUtils.damp(
          vm.rightPart.position.y,
          this.inspectPose.rightPosY,
          16,
          dt
        );
        vm.rightPart.position.z = THREE.MathUtils.damp(
          vm.rightPart.position.z,
          this.inspectPose.rightPosZ,
          16,
          dt
        );
        vm.rightPart.rotation.set(
          this.inspectPose.rightRotX,
          this.inspectPose.rightRotY,
          this.inspectPose.rightRotZ
        );
      } else {
        vm.leftPart.position.x = THREE.MathUtils.damp(vm.leftPart.position.x, -0.21, 18, dt);
        vm.leftPart.position.y = THREE.MathUtils.damp(vm.leftPart.position.y, 0, 18, dt);
        vm.leftPart.position.z = this.dualRecoilLeft;
        vm.leftPart.rotation.x = this.dualRecoilLeft * 2.4 + flipL;
        vm.leftPart.rotation.y = THREE.MathUtils.damp(vm.leftPart.rotation.y, 0, 18, dt);
        vm.leftPart.rotation.z = THREE.MathUtils.damp(vm.leftPart.rotation.z, 0, 18, dt);
        vm.rightPart.position.x = THREE.MathUtils.damp(vm.rightPart.position.x, 0.21, 18, dt);
        vm.rightPart.position.y = THREE.MathUtils.damp(vm.rightPart.position.y, 0, 18, dt);
        vm.rightPart.position.z = this.dualRecoilRight;
        vm.rightPart.rotation.x = this.dualRecoilRight * 2.4 + flipR;
        vm.rightPart.rotation.y = THREE.MathUtils.damp(vm.rightPart.rotation.y, 0, 18, dt);
        vm.rightPart.rotation.z = THREE.MathUtils.damp(vm.rightPart.rotation.z, 0, 18, dt);
      }
    }
    if ((this.weaponId === 'doublescythe' || this.weaponId === 'scythe') && vm) {
      const hidden = this.scytheHiddenTimer > 0;
      if (vm.leftPart) vm.leftPart.visible = !hidden;
      if (vm.rightPart) vm.rightPart.visible = !hidden;
      if (!vm.leftPart && !vm.rightPart) {
        vm.group.visible = this.weaponId === 'scythe' && !hidden;
      }
      if (this.weaponId === 'doublescythe' && vm.leftPart && vm.rightPart && !hidden) {
        if (this.meleeSwingTimer > 0) {
          const t = 1 - this.meleeSwingTimer / Math.max(0.01, this.meleeSwingDuration);
          const arc = Math.sin(t * Math.PI);
          if (this.meleeComboStep === 0) {
            vm.leftPart.position.set(-0.22 + arc * 0.16, arc * 0.04, -arc * 0.14);
            vm.leftPart.rotation.set(-arc * 1.15, arc * 0.72, 0.08 - arc * 0.92);
            vm.rightPart.position.set(0.22 - arc * 0.16, arc * 0.04, -arc * 0.14);
            vm.rightPart.rotation.set(-arc * 1.15, -arc * 0.72, -0.08 + arc * 0.92);
          } else {
            const arcL = Math.sin(Math.min(1, t * 1.25) * Math.PI);
            const arcR = Math.sin(Math.max(0, (t - 0.18) / 0.82) * Math.PI);
            vm.leftPart.position.set(-0.22 - arcL * 0.06, 0, -arcL * 0.18);
            vm.leftPart.rotation.set(-arcL * 1.35, -arcL * 0.55, 0.08 + arcL * 0.65);
            vm.rightPart.position.set(0.22 + arcR * 0.06, 0, -arcR * 0.18);
            vm.rightPart.rotation.set(-arcR * 1.35, arcR * 0.55, -0.08 - arcR * 0.65);
          }
        } else if (inspectActive && this.inspectPose.dualActive) {
          vm.leftPart.position.x = THREE.MathUtils.damp(
            vm.leftPart.position.x,
            this.inspectPose.leftPosX,
            16,
            dt
          );
          vm.leftPart.position.y = THREE.MathUtils.damp(
            vm.leftPart.position.y,
            this.inspectPose.leftPosY,
            16,
            dt
          );
          vm.leftPart.position.z = THREE.MathUtils.damp(
            vm.leftPart.position.z,
            this.inspectPose.leftPosZ,
            16,
            dt
          );
          vm.leftPart.rotation.set(
            this.inspectPose.leftRotX,
            this.inspectPose.leftRotY,
            this.inspectPose.leftRotZ
          );
          vm.rightPart.position.x = THREE.MathUtils.damp(
            vm.rightPart.position.x,
            this.inspectPose.rightPosX,
            16,
            dt
          );
          vm.rightPart.position.y = THREE.MathUtils.damp(
            vm.rightPart.position.y,
            this.inspectPose.rightPosY,
            16,
            dt
          );
          vm.rightPart.position.z = THREE.MathUtils.damp(
            vm.rightPart.position.z,
            this.inspectPose.rightPosZ,
            16,
            dt
          );
          vm.rightPart.rotation.set(
            this.inspectPose.rightRotX,
            this.inspectPose.rightRotY,
            this.inspectPose.rightRotZ
          );
        } else {
          const sFlip = switchRem * 0.9;
          vm.leftPart.position.x = THREE.MathUtils.damp(vm.leftPart.position.x, -0.22, 18, dt);
          vm.leftPart.position.y = THREE.MathUtils.damp(vm.leftPart.position.y, 0, 18, dt);
          vm.leftPart.position.z = THREE.MathUtils.damp(vm.leftPart.position.z, 0, 18, dt);
          vm.leftPart.rotation.x = THREE.MathUtils.damp(vm.leftPart.rotation.x, -sFlip, 18, dt);
          vm.leftPart.rotation.y = THREE.MathUtils.damp(vm.leftPart.rotation.y, 0, 18, dt);
          vm.leftPart.rotation.z = THREE.MathUtils.damp(vm.leftPart.rotation.z, 0.08 + sFlip, 18, dt);

          vm.rightPart.position.x = THREE.MathUtils.damp(vm.rightPart.position.x, 0.22, 18, dt);
          vm.rightPart.position.y = THREE.MathUtils.damp(vm.rightPart.position.y, 0, 18, dt);
          vm.rightPart.position.z = THREE.MathUtils.damp(vm.rightPart.position.z, 0, 18, dt);
          vm.rightPart.rotation.x = THREE.MathUtils.damp(vm.rightPart.rotation.x, -sFlip, 18, dt);
          vm.rightPart.rotation.y = THREE.MathUtils.damp(vm.rightPart.rotation.y, 0, 18, dt);
          vm.rightPart.rotation.z = THREE.MathUtils.damp(vm.rightPart.rotation.z, -0.08 - sFlip, 18, dt);
        }
      }
    }

    // Bow flexing limbs & arrow pull, Shuriken finger spin, Minigun inspect/reload spin, Super-ready chargePart pulse & Bolt/Mag animations
    if (this.weaponId === 'bow' && vm?.limbTop && vm?.limbBot) {
      const effectiveDraw = this.bowDrawing
        ? this.bowCharge
        : inspectActive
        ? this.inspectPose.bowDraw
        : 0;
      const targetFlex = effectiveDraw * 0.24;
      vm.limbTop.rotation.x = THREE.MathUtils.damp(vm.limbTop.rotation.x, targetFlex, 18, dt);
      vm.limbBot.rotation.x = THREE.MathUtils.damp(vm.limbBot.rotation.x, -targetFlex, 18, dt);
      if (inspectActive && vm.drawPart) {
        vm.drawPart.position.z = THREE.MathUtils.damp(
          vm.drawPart.position.z,
          -0.04 + effectiveDraw * 0.26,
          18,
          dt
        );
      }
    }
    if (this.weaponId === 'shuriken' && vm?.spinPart) {
      vm.spinPart.rotation.y +=
        dt * (this.isReloading ? 26 : inspectActive ? this.inspectPose.spinSpeed : 2.2);
    }
    if (this.weaponId === 'minigun' && (inspectActive || this.isReloading) && vm?.spinPart) {
      vm.spinPart.rotation.z +=
        dt * (this.isReloading ? 7.5 : this.inspectPose.spinSpeed);
    }
    if (vm?.chargePart) {
      const pulse = this.superCharge >= 0.999 ? 1 + Math.sin(nowMs * 0.012) * 0.16 : 1;
      vm.chargePart.scale.setScalar(pulse);
    }
    if (!this.isReloading && vm?.boltPart && vm.boltRestZ !== undefined) {
      vm.boltPart.position.z = vm.boltRestZ + this.boltKick * 0.065 + inspectBoltPull;
    }
    if (!this.isReloading && vm?.magPart && vm.magRestPos) {
      const magTx = vm.magRestPos[0] + (inspectActive ? this.inspectPose.magOffsetX : 0);
      const magTy = vm.magRestPos[1] + (inspectActive ? this.inspectPose.magOffsetY : 0);
      const magTz = vm.magRestPos[2] + (inspectActive ? this.inspectPose.magOffsetZ : 0);
      const magRx = inspectActive ? this.inspectPose.magRotX : 0;
      const magRy = inspectActive ? this.inspectPose.magRotY : 0;
      const magRz = inspectActive ? this.inspectPose.magRotZ : 0;
      const dampRate = inspectActive ? 22 : 18;
      vm.magPart.position.x = THREE.MathUtils.damp(vm.magPart.position.x, magTx, dampRate, dt);
      vm.magPart.position.y = THREE.MathUtils.damp(vm.magPart.position.y, magTy, dampRate, dt);
      vm.magPart.position.z = THREE.MathUtils.damp(vm.magPart.position.z, magTz, dampRate, dt);
      vm.magPart.rotation.x = THREE.MathUtils.damp(vm.magPart.rotation.x, magRx, dampRate, dt);
      vm.magPart.rotation.y = THREE.MathUtils.damp(vm.magPart.rotation.y, magRy, dampRate, dt);
      vm.magPart.rotation.z = THREE.MathUtils.damp(vm.magPart.rotation.z, magRz, dampRate, dt);
    }

    if (this.isReloading) {
      const isThrowable =
        this.weaponId === 'frag' ||
        this.weaponId === 'flashbang' ||
        this.weaponId === 'smoke' ||
        this.weaponId === 'shuriken';
      const isShellFed = this.weaponId === 'shawty' || this.weaponId === 'gl';
      const isRevolver = this.weaponId === 'revolver';
      const isRpg = this.weaponId === 'rpg';
      const isBow = this.weaponId === 'bow';

      if (isThrowable) {
        // Reach down to belt pouch, pull fresh grenade/shuriken up with pin-check flourish
        const dip = Math.sin(Math.min(1, reloadProg / 0.65) * Math.PI);
        const readySnap =
          reloadProg > 0.65
            ? Math.sin(((reloadProg - 0.65) / 0.35) * Math.PI)
            : 0;
        reloadPosX = -dip * 0.06;
        reloadPosY = -dip * 0.28 + readySnap * 0.05;
        reloadPosZ = dip * 0.06 - readySnap * 0.04;
        reloadRotX = -dip * 0.65 + readySnap * 0.25;
        reloadRotY = dip * 0.35;
        reloadRotZ = dip * 0.55 - readySnap * 0.35;
      } else if (isShellFed) {
        // Tilt shotgun/GL up, feed 3 rhythmic shells, then pump/rack bolt
        const shellPulse =
          reloadProg > 0.14 && reloadProg < 0.74
            ? Math.abs(Math.sin(((reloadProg - 0.14) / 0.6) * Math.PI * 3))
            : 0;
        const pumpPulse =
          reloadProg >= 0.76 && reloadProg <= 0.94
            ? Math.sin(((reloadProg - 0.76) / 0.18) * Math.PI)
            : 0;
        reloadPosX = reloadEnv * -0.06;
        reloadPosY = reloadEnv * -0.06 + shellPulse * 0.024 - pumpPulse * 0.015;
        reloadPosZ = reloadEnv * 0.04 + pumpPulse * 0.045;
        reloadRotX = reloadEnv * 0.44 + shellPulse * 0.11 - pumpPulse * 0.12;
        reloadRotY = reloadEnv * 0.36;
        reloadRotZ = reloadEnv * -0.48;
        if (vm?.boltPart && vm.boltRestZ !== undefined) {
          vm.boltPart.position.z = vm.boltRestZ + pumpPulse * 0.095;
        }
      } else if (isRevolver) {
        // Flick cylinder open left, tilt up to eject brass, snap shut with wrist flick
        const cylOut =
          reloadProg < 0.22
            ? reloadProg / 0.22
            : reloadProg < 0.72
            ? 1
            : Math.max(0, 1 - (reloadProg - 0.72) / 0.14);
        const snapFlick =
          reloadProg >= 0.76 && reloadProg <= 0.94
            ? Math.sin(((reloadProg - 0.76) / 0.18) * Math.PI)
            : 0;
        reloadPosX = reloadEnv * -0.05;
        reloadPosY = reloadEnv * -0.05 + snapFlick * 0.025;
        reloadPosZ = reloadEnv * 0.04;
        reloadRotX =
          reloadEnv * (reloadProg < 0.45 ? 0.52 : -0.22) + snapFlick * 0.18;
        reloadRotY = reloadEnv * 0.42;
        reloadRotZ = reloadEnv * -0.68 + snapFlick * 0.75;
        if (vm?.magPart && vm.magRestPos) {
          vm.magPart.position.set(
            vm.magRestPos[0] - cylOut * 0.075,
            vm.magRestPos[1] - cylOut * 0.025,
            vm.magRestPos[2]
          );
          vm.magPart.rotation.z = cylOut * 0.65;
        }
      } else if (isRpg || isBow) {
        const seatBump =
          reloadProg >= 0.56 && reloadProg <= 0.76
            ? Math.sin(((reloadProg - 0.56) / 0.2) * Math.PI)
            : 0;
        reloadPosX = reloadEnv * -0.04;
        reloadPosY = reloadEnv * -0.11 + seatBump * 0.03;
        reloadPosZ = reloadEnv * 0.05 + seatBump * 0.06;
        reloadRotX = reloadEnv * (isRpg ? 0.48 : -0.35) + seatBump * 0.15;
        reloadRotY = reloadEnv * 0.34;
        reloadRotZ = reloadEnv * -0.32;
      } else if (this.weaponId === 'duals') {
        reloadPosY = reloadEnv * -0.08;
        reloadRotX = reloadEnv * -0.16;
      } else {
        // Mag-fed Rifle / SMG / Sniper / Pistol / LMG / Minigun:
        // 1) Cant weapon  2) Eject mag downward  3) Slap fresh mag home  4) Rack charging handle/slide
        const ejectDrop =
          reloadProg < 0.14
            ? 0
            : reloadProg < 0.36
            ? (reloadProg - 0.14) / 0.22
            : reloadProg < 0.54
            ? 1
            : reloadProg < 0.72
            ? 1 - (reloadProg - 0.54) / 0.18
            : 0;
        const slapBump =
          reloadProg >= 0.68 && reloadProg <= 0.78
            ? Math.sin(((reloadProg - 0.68) / 0.1) * Math.PI)
            : 0;
        const rackPull =
          reloadProg >= 0.79 && reloadProg <= 0.94
            ? Math.sin(((reloadProg - 0.79) / 0.15) * Math.PI)
            : 0;

        reloadPosX = reloadEnv * -0.055;
        reloadPosY = reloadEnv * -0.065 + slapBump * 0.032 - rackPull * 0.012;
        reloadPosZ = reloadEnv * 0.035 + rackPull * 0.04;
        reloadRotX =
          reloadEnv * 0.24 - ejectDrop * 0.14 + slapBump * 0.18 - rackPull * 0.12;
        reloadRotY = reloadEnv * 0.44;
        reloadRotZ = reloadEnv * -0.54 - slapBump * 0.1 + rackPull * 0.14;

        if (vm?.magPart && vm.magRestPos) {
          const easedDrop = ejectDrop * ejectDrop * (3 - 2 * ejectDrop);
          vm.magPart.position.set(
            vm.magRestPos[0] - easedDrop * 0.04,
            vm.magRestPos[1] - easedDrop * 0.26,
            vm.magRestPos[2] + easedDrop * 0.045
          );
          vm.magPart.rotation.x = easedDrop * 0.38;
          vm.magPart.rotation.z = -easedDrop * 0.24;
        }
        if (vm?.boltPart && vm.boltRestZ !== undefined) {
          vm.boltPart.position.z = vm.boltRestZ + rackPull * 0.095;
        }
      }
    }

    const hipPos = vm ? vm.hipPos : ([0.23, -0.21, -0.44] as [number, number, number]);
    const adsPos = vm ? vm.adsPos : ([0, -0.06, -0.42] as [number, number, number]);
    const dashZ = this.dashTimer > 0 ? -0.08 : 0;

    const targetX =
      (this.isAds ? adsPos[0] : hipPos[0] + bobX) +
      this.weaponSwayX +
      switchPosX +
      attackPosX +
      inspectPosX +
      reloadPosX;
    const targetY =
      (this.isAds ? adsPos[1] : hipPos[1] - bobY) +
      this.switchRaiseOffset +
      switchPosY +
      attackPosY +
      inspectPosY +
      reloadPosY -
      this.landingDip +
      this.airborneAnimOffset +
      this.weaponSwayY;
    const targetZ =
      (this.isAds ? adsPos[2] : hipPos[2]) +
      this.recoilZOffset +
      switchPosZ +
      attackPosZ +
      inspectPosZ +
      reloadPosZ +
      dashZ;

    this.weaponGroupRoot.position.x = THREE.MathUtils.damp(
      this.weaponGroupRoot.position.x,
      targetX,
      inspectActive ? 14 : 20,
      dt
    );
    this.weaponGroupRoot.position.y = THREE.MathUtils.damp(
      this.weaponGroupRoot.position.y,
      targetY,
      inspectActive ? 14 : 20,
      dt
    );
    this.weaponGroupRoot.position.z = THREE.MathUtils.damp(
      this.weaponGroupRoot.position.z,
      targetZ,
      inspectActive ? 14 : 22,
      dt
    );

    if (this.meleeSpecialTimer > 0) {
      this.meleeSpecialTimer = Math.max(0, this.meleeSpecialTimer - dt);
      const t = 1 - this.meleeSpecialTimer / Math.max(0.01, this.meleeSpecialDuration);
      if (this.meleeSpecialAnim === 'scythe_spin') {
        this.weaponGroupRoot.rotation.set(
          -Math.sin(t * Math.PI) * 0.45,
          t * Math.PI * 2.2,
          -1.25 * Math.sin(t * Math.PI)
        );
      } else if (this.meleeSpecialAnim === 'katana_dash') {
        this.weaponGroupRoot.rotation.set(
          -0.4 * Math.sin(t * Math.PI),
          Math.sin(t * Math.PI) * 1.6 - 0.6,
          1.35 * Math.sin(t * Math.PI)
        );
      } else if (this.meleeSpecialAnim === 'karambit_cross') {
        this.weaponGroupRoot.rotation.set(
          -Math.sin(t * Math.PI * 2) * 0.9,
          Math.sin(t * Math.PI) * 1.1,
          Math.cos(t * Math.PI * 2) * 0.9
        );
      } else if (this.meleeSpecialAnim === 'waraxe_slam') {
        this.weaponGroupRoot.rotation.set(
          t < 0.35 ? 0.85 * (t / 0.35) : 0.85 - ((t - 0.35) / 0.65) * 2.15,
          0,
          0
        );
      }
      if (this.meleeSpecialTimer === 0) {
        this.meleeSpecialAnim = 'none';
      }
    } else if (this.meleeSwingTimer > 0) {
      this.meleeSwingTimer = Math.max(0, this.meleeSwingTimer - dt);
      const t = 1 - this.meleeSwingTimer / Math.max(0.01, this.meleeSwingDuration);
      const arc = Math.sin(t * Math.PI);
      if (this.weaponId === 'katana') {
        if (this.meleeComboStep === 0) {
          this.weaponGroupRoot.rotation.set(-arc * 1.15, arc * 0.85, arc * 0.72);
        } else {
          this.weaponGroupRoot.rotation.set(-0.28 * arc, (t - 0.5) * -2.15, -1.12 * arc);
        }
      } else if (this.weaponId === 'scythe') {
        const dir = this.meleeComboStep === 0 ? 1 : -1;
        this.weaponGroupRoot.rotation.set(-0.42 * arc, (t - 0.5) * 2.1 * dir, 1.05 * arc * dir);
      } else if (this.weaponId === 'doublescythe') {
        this.weaponGroupRoot.rotation.set(-0.24 * arc, 0, (this.meleeComboStep === 0 ? 1 : -1) * 0.16 * arc);
      } else if (this.weaponId === 'karambit') {
        const dir = this.meleeComboStep === 0 ? 1 : -1;
        this.weaponGroupRoot.rotation.set(-arc * 1.05, dir * arc * 0.85, dir * t * Math.PI * 2);
      } else if (this.weaponId === 'waraxe') {
        this.weaponGroupRoot.rotation.set(
          t < 0.28 ? (t / 0.28) * 0.72 : 0.72 - ((t - 0.28) / 0.72) * 2.18,
          0,
          t >= 0.28 ? 0.18 * Math.sin(((t - 0.28) / 0.72) * Math.PI) : 0
        );
      } else if (this.weaponId === 'shield') {
        this.weaponGroupRoot.rotation.set(arc * 0.18, arc * 0.46, -arc * 0.2);
      } else {
        this.weaponGroupRoot.rotation.set(-arc * 1.2, arc * 0.7, arc * 0.5);
      }
    } else if (this.throwAnimTimer > 0) {
      this.throwAnimTimer = Math.max(0, this.throwAnimTimer - dt);
      const t = 1 - this.throwAnimTimer / Math.max(0.01, this.throwAnimDuration);
      if (t < 0.22) {
        const w = t / 0.22;
        this.weaponGroupRoot.rotation.set(w * 0.55, -w * 0.2, w * 0.22);
      } else {
        const f = (t - 0.22) / 0.78;
        this.weaponGroupRoot.rotation.set(
          0.55 - Math.sin(f * Math.PI) * 1.55,
          -0.2 + Math.sin(f * Math.PI) * 0.35,
          0.22 - Math.sin(f * Math.PI) * 0.55
        );
      }
    } else if (this.switchAnimTimer > 0) {
      this.weaponGroupRoot.rotation.set(switchRotX, switchRotY, switchRotZ);
    } else if (inspectActive) {
      this.weaponGroupRoot.rotation.x = THREE.MathUtils.damp(
        this.weaponGroupRoot.rotation.x,
        inspectRotX,
        16,
        dt
      );
      this.weaponGroupRoot.rotation.y = THREE.MathUtils.damp(
        this.weaponGroupRoot.rotation.y,
        inspectRotY,
        16,
        dt
      );
      this.weaponGroupRoot.rotation.z = THREE.MathUtils.damp(
        this.weaponGroupRoot.rotation.z,
        inspectRotZ,
        16,
        dt
      );
    } else if (this.isReloading) {
      this.weaponGroupRoot.rotation.x = THREE.MathUtils.damp(
        this.weaponGroupRoot.rotation.x,
        reloadRotX,
        18,
        dt
      );
      this.weaponGroupRoot.rotation.y = THREE.MathUtils.damp(
        this.weaponGroupRoot.rotation.y,
        reloadRotY,
        18,
        dt
      );
      this.weaponGroupRoot.rotation.z = THREE.MathUtils.damp(
        this.weaponGroupRoot.rotation.z,
        reloadRotZ,
        18,
        dt
      );
    } else {
      const sprintBlend =
        horizSpeed > 6.5 && this.grounded && !this.isAds && !this.isSliding
          ? Math.max(0, 1 - this.recoilZOffset * 10)
          : 0;
      const targetRotX =
        this.recoilPitchOffset * (this.isAds ? 0.9 : 1.4) +
        this.airborneAnimOffset * 1.4 -
        sprintBlend * 0.07;
      const targetRotY =
        -this.weaponSwayX * (this.isAds ? 1.0 : 2.5) + sprintBlend * 0.1;
      const targetRotZ =
        (this.isAds
          ? 0
          : this.dashTimer > 0
          ? -0.18
          : this.isSliding
          ? -0.32
          : strideRoll - sprintBlend * 0.14) + this.recoilRollOffset;
      this.weaponGroupRoot.rotation.x = THREE.MathUtils.damp(
        this.weaponGroupRoot.rotation.x,
        targetRotX,
        16,
        dt
      );
      this.weaponGroupRoot.rotation.y = THREE.MathUtils.damp(
        this.weaponGroupRoot.rotation.y,
        targetRotY,
        16,
        dt
      );
      this.weaponGroupRoot.rotation.z = THREE.MathUtils.damp(
        this.weaponGroupRoot.rotation.z,
        targetRotZ,
        14,
        dt
      );
    }
  }

  private buildScoreboard(): ScoreboardEntry[] {
    if (!this.scoreboardDirty && this.cachedScoreboard.length > 0) {
      return this.cachedScoreboard;
    }
    const list: ScoreboardEntry[] = [
      {
        id: 'player',
        name: this.getPlayerName(),
        team: this.mpActive
          ? this.mpLocalTeam
          : isTeamMode(this.mode)
            ? 'blue'
            : 'none',
        kills: this.playerKills,
        deaths: this.playerDeaths,
        isPlayer: true,
        gunTier: this.gunTier,
      },
      ...this.remotePlayers.getActors().map((rp) => ({
        id: rp.id,
        name: rp.callsign,
        team: rp.team,
        kills: rp.kills,
        deaths: rp.deaths,
        isPlayer: false,
        gunTier: rp.gunTier,
      })),
      ...this.bots.map((b) => ({
        id: b.id,
        name: b.name,
        team: b.team,
        kills: b.kills,
        deaths: b.deaths,
        isPlayer: false,
        gunTier: b.gunTier,
      })),
    ];
    list.sort((a, b) => b.kills - a.kills || a.deaths - b.deaths);
    this.cachedScoreboard = list;
    this.scoreboardDirty = false;
    return list;
  }

  private pushHudState(force: boolean) {
    if (this.disposed && !force) return;
    const spec = WEAPONS[this.weaponId];
    const now = performance.now();
    const reloadProgress =
      this.isReloading && spec.reloadTimeMs > 0
        ? Math.max(0, Math.min(1, 1 - (this.reloadEndMs - now) / spec.reloadTimeMs))
        : 0;

    const horizSpeed = Math.hypot(this.playerVel.x, this.playerVel.z);
    const spreadBase = this.isAds ? spec.adsSpread : spec.spread;
    const dynamicSpread = spreadBase + Math.min(0.04, horizSpeed * 0.0014);

    const activeFeed = this.killFeed.filter((k) => now - k.timestamp < 6500);
    const weaponCharge =
      this.weaponId === 'bow'
        ? this.bowCharge
        : this.weaponId === 'minigun'
        ? this.minigunSpin
        : 0;

    const special = this.getSpecialMeta(this.weaponId);
    const specialReadyPct =
      special && special.cooldownMs > 0
        ? Math.max(
            0,
            Math.min(
              1,
              1 - (this.specialCooldownEndMs - now) / Math.max(1, this.specialCooldownDurationMs)
            )
          )
        : 1;

    this.onHudUpdate({
      phase: this.phase,
      mode: this.mode,
      mapId: this.mapId,
      health: Math.max(0, Math.round(this.playerHealth)),
      maxHealth: this.maxHealth,
      healthRegenerating: this.healthRegenerating,
      ammo: this.ammoMap[this.weaponId],
      magSize: spec.magSize,
      isReloading: this.isReloading,
      reloadProgress,
      isInspecting: this.inspectTimer > 0 && !this.isReloading,
      weaponId: this.weaponId,
      loadout: { ...this.loadout },
      gunTier: this.gunTier,
      gunTotalTiers: GUN_GAME_LADDER.length,
      isSliding: this.isSliding,
      slideCharge: this.slideCharge,
      speedMps: Math.round(horizSpeed * 10) / 10,
      isAds: this.isAds,
      weaponCharge,
      shieldActive: this.weaponId === 'shield' && this.isAds,
      specialLabel: special ? special.label : null,
      specialReadyPct,
      superLabel: this.getSuperMeta(this.weaponId),
      superChargePct: this.superCharge,
      crosshairSpread: dynamicSpread,
      hitMarker: this.hitMarker,
      hitMarkerSeq: this.hitMarkerSeq,
      damageFlash: this.damageFlash,
      damageDirAngle: this.damageDirAngle,
      kills: this.playerKills,
      deaths: this.playerDeaths,
      headshots: this.playerHeadshots,
      distanceTraveled: Math.round(this.distanceTraveled * 10) / 10,
      damageDealt: this.playerDamageDealt,
      bestStreak: this.playerBestStreak,
      streak: this.playerStreak,
      streakBanner: this.streakBanner,
      timeRemainingSec: Math.ceil(this.timeRemainingSec),
      blueScore: this.blueScore,
      redScore: this.redScore,
      targetScore: this.targetScore,
      respawnTimer: Math.max(0, Math.ceil(this.respawnTimer * 10) / 10),
      eliminatedBy: this.eliminatedBy,
      pointerLocked: this.pointerLocked,
      killFeed: activeFeed,
      floatingDamages: this.floatingDamages.map(({ id, amount, headshot, x, y }) => ({
        id,
        amount,
        headshot,
        x,
        y,
      })),
      scoreboard: this.buildScoreboard(),
      winnerName: this.winnerName,
      chatMessages: this.chatMessages.slice(-18),
      coins: this.coins,
      matchCoinsEarned: this.matchCoinsEarned,
      coinBreakdown: { ...this.coinBreakdown },
      coinGainSeq: this.coinGainSeq,
      coinGainAmount: this.coinGainAmount,
      coinGainLabel: this.coinGainLabel,
      objectiveStatus: this.objectiveStatus,
      objectiveAccent: this.objectiveAccent,
      playerCarryingFlag: this.redFlagCarrier === 'player',
    });
  }

  public dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);

    window.removeEventListener('resize', this.onResize);
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('mousedown', this.onMouseDown);
    window.removeEventListener('mouseup', this.onMouseUp);
    window.removeEventListener('mousemove', this.onMouseMove);
    window.removeEventListener('wheel', this.onWheel);
    window.removeEventListener('contextmenu', this.onContextMenu);
    document.removeEventListener('pointerlockchange', this.onPointerLockChange);
    document.removeEventListener('fullscreenchange', this.onResize);
    document.removeEventListener('webkitfullscreenchange', this.onResize);
    this.renderer.domElement.removeEventListener('webglcontextlost', this.onContextLost);
    this.renderer.domElement.removeEventListener('webglcontextrestored', this.onContextRestored);
    this.resizeObserver?.disconnect();

    this.exitPointerLockSafe();
    this.clearEffects();
    this.remotePlayers.dispose();

    for (const id of WEAPON_ORDER) {
      this.viewModels[id]?.dispose();
    }
    for (const b of this.bots) {
      disposeBotActor(b);
    }
    if (this.arena) {
      this.arena.dispose();
    }

    this.glowSpriteTex.dispose();
    this.tracerGeo.dispose();
    this.particleGeo.dispose();
    this.rocketGeo.dispose();
    this.grenadeGeo.dispose();
    this.paintballGeo.dispose();
    this.arrowGeo.dispose();
    this.shurikenGeo.dispose();
    this.scytheThrowGeo.dispose();
    this.smokeSphereGeo.dispose();
    this.shockwaveGeo.dispose();
    this.coinGeo.dispose();
    this.coinRimGeo.dispose();
    this.shellGeo.dispose();
    this.shellMat.dispose();
    this.coinCoreMat.dispose();
    this.coinRimMat.dispose();
    this.dogTagGeo.dispose();
    this.dogTagRingGeo.dispose();
    this.blueTagMat.dispose();
    this.redTagMat.dispose();
    for (const mat of this.particleMatCache.values()) {
      mat.dispose();
    }
    this.particleMatCache.clear();
    this.pmremEnv.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
