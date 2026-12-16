export type WeaponId =
  // Primaries (12)
  | 'ak47'
  | 'smg'
  | 'burst'
  | 'scar'
  | 'lmg'
  | 'minigun'
  | 'shawty'
  | 'sniper'
  | 'rpg'
  | 'gl'
  | 'bow'
  | 'paintball'
  // Secondaries (5)
  | 'pistol'
  | 'revolver'
  | 'deagle'
  | 'duals'
  | 'uzi'
  // Melee (5)
  | 'katana'
  | 'karambit'
  | 'scythe'
  | 'doublescythe'
  | 'waraxe'
  // Utility (5)
  | 'shield'
  | 'shuriken'
  | 'frag'
  | 'flashbang'
  | 'smoke';

export type WeaponCategory = 'primary' | 'secondary' | 'melee' | 'utility';

export type SeasonId = 'winter' | 'spring' | 'summer' | 'autumn';

export type SkinPatternType =
  | 'ice-shards'
  | 'aurora-wave'
  | 'sakura-petals'
  | 'botanical-hex'
  | 'sunburst-stripe'
  | 'tide-ripple'
  | 'autumn-foliage'
  | 'damascus-wave';

export type WeaponSkinId =
  | 'default'
  | 'arctic'
  | 'crimson'
  | 'cobalt'
  | 'emerald'
  | 'amber'
  | 'amethyst'
  | 'gold'
  | 'cyber'
  | 'glacial_fracture'
  | 'aurora_veil'
  | 'sakura_drift'
  | 'verdant_hex'
  | 'solar_flare'
  | 'reef_tide'
  | 'ember_maple'
  | 'harvest_damascus';

export interface WeaponSkinPatternSpec {
  type: SkinPatternType;
  baseHex: string;
  secondaryHex: string;
  accentHex: string;
  repeat?: number;
}

export interface WeaponSkinSpec {
  id: WeaponSkinId;
  name: string;
  finishLabel: string;
  description: string;
  price: number;
  season?: SeasonId;
  pattern?: WeaponSkinPatternSpec;
  swatch: [string, string, string]; // [body, metal, accent] CSS hex for UI preview
  palette: {
    darkPolymer: number;
    woodStock: number;
    tanPolymer: number;
    brushedSteel: number;
    gunmetal: number;
    brassMat: number;
    visorGlass: number;
    accentEmissive: number;
    metalnessBoost?: number;
    roughnessScale?: number;
    emissiveIntensity?: number;
  };
}

export interface LoadoutSelection {
  primary: WeaponId;
  secondary: WeaponId;
  melee: WeaponId;
  utility: WeaponId;
}

export type GameMode =
  | 'ffa'
  | 'duel1v1'
  | 'tdm2v2'
  | 'tdm3v3'
  | 'tdm'
  | 'gungame'
  | 'sniperonly'
  | 'koth'
  | 'killconfirmed'
  | 'ctf';

export type MapId =
  | 'circle'
  | 'backrooms'
  | 'bigcity'
  | 'graveyard'
  | 'factory'
  | 'bridge'
  | 'poolrooms'
  | 'blockarena'
  | 'lava'
  | 'construction'
  | 'docks'
  | 'station'
  | 'crossroads';

export type MapSelection = MapId | 'random';

export type GamePhase = 'lobby' | 'loadout' | 'playing' | 'paused' | 'gameover';

export interface WeaponSpec {
  id: WeaponId;
  name: string;
  shortName: string;
  category: WeaponCategory;
  featureTag: string;
  damage: number;
  headshotMult: number;
  fireRateMs: number;
  burstCount?: number;
  burstIntervalMs?: number;
  spinUpTimeMs?: number; // Minigun wind-up
  chargeTimeMs?: number; // Bow draw time
  gravity?: number; // Projectile gravity (Bow, GL, Paintball, Shuriken)
  bounces?: number; // Grenade Launcher bounces
  lifesteal?: number; // Scythe heal on hit
  lungeSpeed?: number; // Katana forward dash
  knockback?: number; // War Axe / Shield Bash / Rocket jump
  blocksFrontal?: boolean; // Tactical Shield
  magSize: number; // 0 for melee / shield
  reloadTimeMs: number;
  automatic: boolean;
  pellets: number;
  spread: number; // radians
  adsSpread: number;
  recoilPitch: number;
  recoilKickZ: number;
  adsFov: number;
  range: number;
  projectileSpeed: number; // 0 = hitscan
  splashRadius: number;
  moveSpeedMult: number;
  accentColor: string;
  accentHex: number;
}

export interface KillFeedItem {
  id: number;
  killer: string;
  victim: string;
  weapon: WeaponId;
  headshot: boolean;
  killerIsPlayer: boolean;
  victimIsPlayer: boolean;
  timestamp: number;
}

export interface FloatingDamage {
  id: number;
  amount: number;
  headshot: boolean;
  x: number; // normalized screen 0..100
  y: number; // normalized screen 0..100
}

export interface ScoreboardEntry {
  id: string;
  name: string;
  team: 'blue' | 'red' | 'none';
  kills: number;
  deaths: number;
  isPlayer: boolean;
  gunTier: number;
}

export interface PlayerSettings {
  sensitivity: number; // 0.3 .. 2.5
  fov: number; // 75 .. 110
  volume: number; // 0 .. 1
  botCount: number; // 4 .. 10
  botDifficulty: 'casual' | 'competitive' | 'cracked';
  healthFactor: 0.5 | 1.0 | 1.5 | 2.0;
  autoFullscreen: boolean;
}

export type ControlAction =
  | 'moveForward'
  | 'moveBackward'
  | 'moveLeft'
  | 'moveRight'
  | 'jump'
  | 'slide'
  | 'fire'
  | 'aim'
  | 'reload'
  | 'superAttack'
  | 'inspect'
  | 'slot1'
  | 'slot2'
  | 'slot3'
  | 'slot4'
  | 'chat'
  | 'pause';

export type ControlBindings = Record<ControlAction, string>;

export interface ControlConfig {
  bindings: ControlBindings;
  invertY: boolean;
  toggleAds: boolean;
  wheelSwitch: boolean;
}

export type CrosshairStyle = 'classic' | 'dot' | 't-shape' | 'circle' | 'cross';

export type PlayerEmblemId =
  | 'crosshair'
  | 'skull'
  | 'flame'
  | 'crown'
  | 'zap'
  | 'shield'
  | 'star'
  | 'swords';

export interface PlayerCustomization {
  callsign: string;
  emblemId: PlayerEmblemId;
  accentColor: string;
  crosshairStyle: CrosshairStyle;
  crosshairColor: string; // 'weapon' or CSS hex
  crosshairSize: number; // 0.7 .. 1.6
  crosshairThickness: number; // 1 .. 5
  crosshairGap: number; // -4 .. 14
  crosshairOpacity: number; // 0.15 .. 1.0
  crosshairCenterDot: boolean;
  hitmarkerColor: string; // CSS hex
  tracerColor: string; // 'weapon' or CSS hex
}

export interface CareerStats {
  totalKills: number;
  totalDeaths: number;
  totalWins: number;
  totalMatches: number;
  bestStreak: number;
}

export interface CloudUserProfile extends CareerStats {
  uid: string;
  displayName: string;
  callsign: string;
  coins: number;
  unlockedSkins: WeaponSkinId[];
  equippedSkins: Record<string, WeaponSkinId>;
  customization: PlayerCustomization;
  role: 'player';
}

export interface MatchHistoryRecord {
  id: string;
  uid: string;
  mode: GameMode;
  mapId: MapId;
  isMultiplayer: boolean;
  won: boolean;
  kills: number;
  deaths: number;
  score: number;
  bestStreak: number;
  coinsEarned: number;
  playedAtMs: number;
}

export interface LeaderboardEntry {
  uid: string;
  callsign: string;
  emblemId: PlayerEmblemId;
  accentColor: string;
  isPublic: boolean;
  totalKills: number;
  totalDeaths: number;
  totalWins: number;
  totalMatches: number;
  bestStreak: number;
  rating: number;
}

export interface MultiplayerPlayerState {
  id: string;
  callsign: string;
  emblemId: PlayerEmblemId;
  accentColor: string;
  team: 'blue' | 'red' | 'none';
  weaponId: WeaponId;
  weaponSkinId?: WeaponSkinId;
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
  isSliding: boolean;
  health: number;
  maxHealth: number;
  alive: boolean;
  kills: number;
  deaths: number;
  streak: number;
  gunTier: number;
  ready: boolean;
  isHost: boolean;
}

export interface MultiplayerRoomSummary {
  code: string;
  name: string;
  hostCallsign: string;
  mode: GameMode;
  mapId: MapId;
  playerCount: number;
  maxPlayers: number;
  status: 'waiting' | 'playing' | 'gameover';
  isPrivate: boolean;
  botBackfill: boolean;
}

export interface MultiplayerRoomState extends MultiplayerRoomSummary {
  hostId: string;
  blueScore: number;
  redScore: number;
  targetScore: number;
  timeRemainingSec: number;
  winnerName: string | null;
  players: MultiplayerPlayerState[];
}

export type MissionMetric =
  | 'kills'
  | 'headshots'
  | 'wins'
  | 'matches'
  | 'slideKills'
  | 'meleeKills'
  | 'streaks'
  | 'damage'
  | 'coinPickups'
  | 'supers';

export interface DailyMission {
  id: string;
  title: string;
  description: string;
  metric: MissionMetric;
  target: number;
  progress: number;
  reward: number;
  claimed: boolean;
}

export interface DailyMissionState {
  dateKey: string;
  missions: DailyMission[];
  bonusClaimed: boolean;
  rerollsRemaining: number;
}

export interface MissionEvent {
  kills?: number;
  headshots?: number;
  wins?: number;
  matches?: number;
  slideKills?: number;
  meleeKills?: number;
  streaks?: number;
  damage?: number;
  coinPickups?: number;
  supers?: number;
}

export interface ChatMessage {
  id: number;
  sender: string;
  text: string;
  kind: 'player' | 'bot' | 'system';
  timestamp: number;
}

export interface CoinBreakdown {
  kills: number;
  headshots: number;
  streaks: number;
  pickups: number;
  matchBonus: number;
}

export interface HudState {
  phase: GamePhase;
  mode: GameMode;
  mapId: MapId;
  health: number;
  maxHealth: number;
  healthRegenerating: boolean;
  ammo: number;
  magSize: number;
  isReloading: boolean;
  reloadProgress: number; // 0..1
  isInspecting: boolean;
  weaponId: WeaponId;
  loadout: LoadoutSelection;
  gunTier: number;
  gunTotalTiers: number;
  isSliding: boolean;
  slideCharge: number; // 0..1
  speedMps: number;
  isAds: boolean;
  weaponCharge: number; // 0..1 for Bow draw or Minigun spin-up
  shieldActive: boolean; // True when raising Shield
  specialLabel: string | null; // Active RMB special move name
  specialReadyPct: number; // 0..1 readiness for RMB special move
  superLabel: string | null; // Active Q/E Super Special Attack name
  superChargePct: number; // 0..1 slow-charging super bar
  crosshairSpread: number;
  hitMarker: 'none' | 'body' | 'head';
  hitMarkerSeq: number;
  damageFlash: number; // 0..1
  damageDirAngle: number;
  kills: number;
  deaths: number;
  headshots: number;
  distanceTraveled: number; // meters
  damageDealt: number;
  bestStreak: number;
  streak: number;
  streakBanner: string | null;
  timeRemainingSec: number;
  blueScore: number;
  redScore: number;
  targetScore: number;
  objectiveStatus: string | null;
  objectiveAccent: 'neutral' | 'blue' | 'red' | 'amber';
  playerCarryingFlag: boolean;
  respawnTimer: number; // > 0 when dead
  eliminatedBy: string | null;
  pointerLocked: boolean;
  killFeed: KillFeedItem[];
  floatingDamages: FloatingDamage[];
  scoreboard: ScoreboardEntry[];
  winnerName: string | null;
  chatMessages: ChatMessage[];
  coins: number;
  matchCoinsEarned: number;
  coinBreakdown: CoinBreakdown;
  coinGainSeq: number;
  coinGainAmount: number;
  coinGainLabel: string | null;
}
