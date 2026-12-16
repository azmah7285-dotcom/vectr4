import { useCallback, useEffect, useRef, useState } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import { ControlsModal } from './components/ControlsModal';
import { CustomizeModal } from './components/CustomizeModal';
import { GameHud } from './components/GameHud';
import { LobbyOverlay } from './components/LobbyOverlay';
import { MissionsModal } from './components/MissionsModal';
import { ShopModal } from './components/ShopModal';
import { loadControlConfig, saveControlConfig } from './data/controls';
import {
  loadPlayerCustomization,
  savePlayerCustomization,
} from './data/customization';
import {
  EconomyState,
  getMapPrice,
  getSkinPrice,
  getWeaponPrice,
  isMapUnlocked,
  isSkinUnlocked,
  isWeaponUnlocked,
  loadEconomyState,
  sanitizeLoadout,
  saveEconomyState,
  STARTER_COINS,
} from './data/economy';
import { GAME_MODE_MAP } from './data/gamemodes';
import {
  applyMissionEvent,
  DAILY_SWEEP_BONUS,
  loadDailyMissions,
  rerollIncompleteMissions,
  saveDailyMissions,
} from './data/missions';
import { MAP_CATALOG, WEAPON_ORDER, WEAPONS } from './data/weapons';
import { soundEngine } from './engine/audio';
import { GameEngine } from './engine/GameEngine';
import { auth, signInAsGuest, signOutUser } from './firebase';
import {
  fetchGlobalLeaderboard,
  fetchRecentMatchHistory,
  loadOrCreateUserProfile,
  recordCompletedMatchToCloud,
  saveUserProfileToCloud,
} from './services/cloudProfile';
import {
  type ConnectionStatus,
  MultiplayerClient,
  type RemoteChatEvent,
} from './services/multiplayerClient';
import {
  CloudUserProfile,
  ControlConfig,
  DailyMission,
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
  WeaponSkinId,
} from './types/game';

const INITIAL_LOADOUT: LoadoutSelection = {
  primary: 'ak47',
  secondary: 'pistol',
  melee: 'katana',
  utility: 'shield',
};

const INITIAL_HUD: HudState = {
  phase: 'lobby',
  mode: 'ffa',
  mapId: 'circle',
  health: 100,
  maxHealth: 100,
  healthRegenerating: false,
  ammo: 30,
  magSize: 30,
  isReloading: false,
  reloadProgress: 0,
  isInspecting: false,
  weaponId: 'ak47',
  loadout: INITIAL_LOADOUT,
  gunTier: 0,
  gunTotalTiers: 17,
  isSliding: false,
  slideCharge: 1,
  speedMps: 0,
  isAds: false,
  weaponCharge: 0,
  shieldActive: false,
  specialLabel: null,
  specialReadyPct: 1,
  superLabel: null,
  superChargePct: 0,
  crosshairSpread: 0.015,
  hitMarker: 'none',
  hitMarkerSeq: 0,
  damageFlash: 0,
  damageDirAngle: 0,
  kills: 0,
  deaths: 0,
  headshots: 0,
  distanceTraveled: 0,
  damageDealt: 0,
  bestStreak: 0,
  streak: 0,
  streakBanner: null,
  timeRemainingSec: 180,
  blueScore: 0,
  redScore: 0,
  targetScore: 25,
  respawnTimer: 0,
  eliminatedBy: null,
  pointerLocked: false,
  killFeed: [],
  floatingDamages: [],
  scoreboard: [],
  winnerName: null,
  chatMessages: [],
  coins: STARTER_COINS,
  matchCoinsEarned: 0,
  coinBreakdown: {
    kills: 0,
    headshots: 0,
    streaks: 0,
    pickups: 0,
    matchBonus: 0,
  },
  coinGainSeq: 0,
  coinGainAmount: 0,
  coinGainLabel: null,
  objectiveStatus: null,
  objectiveAccent: 'neutral',
  playerCarryingFlag: false,
};

function getFullscreenElement(): Element | null {
  const doc = document as Document & { webkitFullscreenElement?: Element | null };
  return doc.fullscreenElement ?? doc.webkitFullscreenElement ?? null;
}

function pickRandomUnlockedMap(
  economy: EconomyState,
  exclude?: MapId
): MapId {
  const unlocked = MAP_CATALOG.map((m) => m.id).filter((id) =>
    isMapUnlocked(id, economy)
  );
  if (unlocked.length === 0) return 'circle';
  const pool =
    exclude && unlocked.length > 1
      ? unlocked.filter((id) => id !== exclude)
      : unlocked;
  return pool[Math.floor(Math.random() * pool.length)];
}

export default function App() {
  const appRootRef = useRef<HTMLDivElement | null>(null);
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<GameEngine | null>(null);
  const lastResolvedMapRef = useRef<MapId>('circle');

  const [economy, setEconomy] = useState<EconomyState>(() => loadEconomyState());
  const [controls, setControls] = useState<ControlConfig>(() =>
    loadControlConfig()
  );
  const [customization, setCustomization] = useState<PlayerCustomization>(() =>
    loadPlayerCustomization()
  );
  const [missionsState, setMissionsState] = useState<DailyMissionState>(() =>
    loadDailyMissions()
  );
  const [missionToast, setMissionToast] = useState<{
    id: number;
    title: string;
    reward: number;
  } | null>(null);
  const missionToastTimerRef = useRef<number | null>(null);
  const [hud, setHud] = useState<HudState>(() => ({
    ...INITIAL_HUD,
    coins: loadEconomyState().coins,
  }));
  const [selectedMode, setSelectedMode] = useState<GameMode>('ffa');
  const [selectedMap, setSelectedMap] = useState<MapSelection>('circle');
  const [selectedLoadout, setSelectedLoadout] =
    useState<LoadoutSelection>(INITIAL_LOADOUT);
  const [isFullscreen, setIsFullscreen] = useState<boolean>(() =>
    Boolean(getFullscreenElement())
  );
  const [chatOpen, setChatOpen] = useState(false);
  const [chatPrefill, setChatPrefill] = useState('');
  const [shopOpen, setShopOpen] = useState(false);
  const [controlsOpen, setControlsOpen] = useState(false);
  const [customizeOpen, setCustomizeOpen] = useState(false);
  const [missionsOpen, setMissionsOpen] = useState(false);
  const [settings, setSettings] = useState<PlayerSettings>({
    sensitivity: 1.0,
    fov: 90,
    volume: 0.65,
    botCount: 7,
    botDifficulty: 'competitive',
    healthFactor: 1.0,
    autoFullscreen: false,
  });

  // Firebase Auth (Anonymous Guest), Cloud Profile & Global Leaderboard State
  const [authUser, setAuthUser] = useState<{
    uid: string;
    displayName: string;
    isAnonymous: boolean;
  } | null>(null);
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [cloudSyncing, setCloudSyncing] = useState(false);
  const [leaderboardEntries, setLeaderboardEntries] = useState<LeaderboardEntry[]>([]);
  const [matchHistory, setMatchHistory] = useState<MatchHistoryRecord[]>([]);
  const [leaderboardLoading, setLeaderboardLoading] = useState(false);
  const cloudProfileRef = useRef<CloudUserProfile | null>(null);
  const cloudReadyRef = useRef(false);
  const lastCloudHashRef = useRef('');
  const prevPhaseRef = useRef<HudState['phase']>('lobby');
  const autoAnonAttemptedRef = useRef(false);
  const manualSignOutRef = useRef(false);

  // Real-Time WebSocket Multiplayer State
  const mpClientRef = useRef<MultiplayerClient | null>(null);
  const [mpStatus, setMpStatus] = useState<ConnectionStatus>('connecting');
  const [mpClientId, setMpClientId] = useState<string | null>(null);
  const [mpRooms, setMpRooms] = useState<MultiplayerRoomSummary[]>([]);
  const [mpCurrentRoom, setMpCurrentRoom] = useState<MultiplayerRoomState | null>(null);
  const [mpRoomChat, setMpRoomChat] = useState<RemoteChatEvent[]>([]);
  const [mpError, setMpError] = useState<string | null>(null);
  const mpActiveMatchRef = useRef(false);
  const economyRef = useRef(economy);
  const customizationRef = useRef(customization);
  const selectedLoadoutRef = useRef(selectedLoadout);

  useEffect(() => {
    economyRef.current = economy;
    saveEconomyState(economy);
    engineRef.current?.setCoins(economy.coins);
    engineRef.current?.setEquippedSkins(economy.equippedSkins);
  }, [economy]);

  useEffect(() => {
    saveControlConfig(controls);
    engineRef.current?.setControls(controls);
  }, [controls]);

  useEffect(() => {
    customizationRef.current = customization;
    savePlayerCustomization(customization);
    engineRef.current?.setCustomization(customization);
    mpClientRef.current?.sendHello({
      callsign: customization.callsign,
      emblemId: customization.emblemId,
      accentColor: customization.accentColor,
      weaponId: selectedLoadoutRef.current.primary,
    });
  }, [customization]);

  useEffect(() => {
    selectedLoadoutRef.current = selectedLoadout;
  }, [selectedLoadout]);

  useEffect(() => {
    saveDailyMissions(missionsState);
  }, [missionsState]);

  const refreshLeaderboardAndHistory = useCallback(async (uidOverride?: string) => {
    const uid = uidOverride ?? auth.currentUser?.uid;
    if (!uid) return;
    setLeaderboardLoading(true);
    try {
      const [lb, hist] = await Promise.all([
        fetchGlobalLeaderboard(),
        fetchRecentMatchHistory(uid),
      ]);
      setLeaderboardEntries(lb);
      setMatchHistory(hist);
    } catch (err) {
      console.error('Failed to refresh leaderboard/history:', err);
    } finally {
      setLeaderboardLoading(false);
    }
  }, []);

  // Firebase Anonymous Auth listener & cloud profile sync
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      if (!user) {
        setAuthUser(null);
        cloudProfileRef.current = null;
        cloudReadyRef.current = false;
        lastCloudHashRef.current = '';
        setMatchHistory([]);

        if (!autoAnonAttemptedRef.current && !manualSignOutRef.current) {
          autoAnonAttemptedRef.current = true;
          setAuthLoading(true);
          void signInAsGuest()
            .then(() => {
              setAuthError(null);
            })
            .catch((err) => {
              const code =
                typeof err === 'object' && err !== null && 'code' in err
                  ? String((err as { code?: unknown }).code)
                  : '';
              if (
                code === 'auth/admin-restricted-operation' ||
                code === 'auth/operation-not-allowed'
              ) {
                setAuthError(
                  'Enable Anonymous sign-in in Firebase Console (Authentication → Sign-in method) to activate anonymous cloud saves.'
                );
              } else {
                console.error('Anonymous sign-in failed:', err);
              }
            })
            .finally(() => {
              setAuthLoading(false);
            });
        }
        return;
      }

      const fallbackName =
        user.displayName ||
        (customizationRef.current.callsign && customizationRef.current.callsign !== 'You'
          ? customizationRef.current.callsign
          : `Guest-${user.uid.slice(0, 4).toUpperCase()}`);

      setAuthError(null);
      setAuthUser({
        uid: user.uid,
        displayName: fallbackName,
        isAnonymous: user.isAnonymous,
      });

      void (async () => {
        setCloudSyncing(true);
        try {
          const eco = economyRef.current;
          const custom = customizationRef.current;
          const profile = await loadOrCreateUserProfile(user, {
            coins: eco.coins,
            unlockedSkins: eco.unlockedSkins,
            equippedSkins: eco.equippedSkins as Record<string, WeaponSkinId>,
            customization: custom,
          });
          cloudProfileRef.current = profile;
          const syncedHash = JSON.stringify({
            coins: profile.coins,
            unlockedSkins: profile.unlockedSkins,
            equippedSkins: profile.equippedSkins,
            customization: profile.customization,
          });
          lastCloudHashRef.current = syncedHash;
          cloudReadyRef.current = true;

          setEconomy((prev) => ({
            ...prev,
            coins: Math.max(prev.coins, profile.coins),
            unlockedSkins: Array.from(
              new Set<WeaponSkinId>([...prev.unlockedSkins, ...profile.unlockedSkins]),
            ),
            equippedSkins: {
              ...prev.equippedSkins,
              ...(profile.equippedSkins as Partial<Record<WeaponId, WeaponSkinId>>),
            },
          }));
          setCustomization(profile.customization);
          await refreshLeaderboardAndHistory(user.uid);
        } catch (err) {
          console.error('Cloud profile load failed:', err);
        } finally {
          setCloudSyncing(false);
        }
      })();
    });
    return () => unsubscribe();
  }, [refreshLeaderboardAndHistory]);

  // Debounced cloud profile save (never fires on keystrokes/slider drags)
  useEffect(() => {
    if (!authUser || !cloudReadyRef.current || !cloudProfileRef.current) return;
    const nextHash = JSON.stringify({
      coins: economy.coins,
      unlockedSkins: economy.unlockedSkins,
      equippedSkins: economy.equippedSkins,
      customization,
    });
    if (nextHash === lastCloudHashRef.current) return;

    const timer = window.setTimeout(() => {
      const currentProfile = cloudProfileRef.current;
      if (!currentProfile || !auth.currentUser) return;
      const updated: CloudUserProfile = {
        ...currentProfile,
        callsign: customization.callsign,
        coins: economy.coins,
        unlockedSkins: economy.unlockedSkins,
        equippedSkins: economy.equippedSkins as Record<string, WeaponSkinId>,
        customization,
      };
      cloudProfileRef.current = updated;
      lastCloudHashRef.current = nextHash;
      setCloudSyncing(true);
      void saveUserProfileToCloud(updated)
        .catch((err) => console.error('Cloud profile save failed:', err))
        .finally(() => setCloudSyncing(false));
    }, 1800);

    return () => window.clearTimeout(timer);
  }, [authUser, economy, customization]);

  // Record completed match once per match transition into gameover
  useEffect(() => {
    const prevPhase = prevPhaseRef.current;
    prevPhaseRef.current = hud.phase;
    if (prevPhase === 'gameover' || hud.phase !== 'gameover') return;
    const profile = cloudProfileRef.current;
    if (!profile || !auth.currentUser) return;

    const won =
      hud.winnerName === 'You' ||
      hud.winnerName === customizationRef.current.callsign ||
      hud.winnerName === 'Blue Team';

    void (async () => {
      setCloudSyncing(true);
      try {
        const nextProfile = await recordCompletedMatchToCloud(
          {
            ...profile,
            coins: economyRef.current.coins,
            unlockedSkins: economyRef.current.unlockedSkins,
            equippedSkins: economyRef.current.equippedSkins as Record<string, WeaponSkinId>,
            customization: customizationRef.current,
          },
          {
            mode: hud.mode,
            mapId: hud.mapId,
            isMultiplayer: mpActiveMatchRef.current,
            won,
            kills: hud.kills,
            deaths: hud.deaths,
            score: Math.max(hud.kills * 100, hud.damageDealt),
            bestStreak: hud.bestStreak,
            coinsEarned: hud.matchCoinsEarned,
          },
        );
        cloudProfileRef.current = nextProfile;
        await refreshLeaderboardAndHistory(nextProfile.uid);
      } catch (err) {
        console.error('Match cloud recording failed:', err);
      } finally {
        setCloudSyncing(false);
      }
    })();
  }, [
    hud.phase,
    hud.winnerName,
    hud.mode,
    hud.mapId,
    hud.kills,
    hud.deaths,
    hud.damageDealt,
    hud.bestStreak,
    hud.matchCoinsEarned,
    refreshLeaderboardAndHistory,
  ]);

  const handleSignIn = useCallback(async () => {
    manualSignOutRef.current = false;
    setAuthLoading(true);
    setAuthError(null);
    try {
      await signInAsGuest();
    } catch (err) {
      const code =
        typeof err === 'object' && err !== null && 'code' in err
          ? String((err as { code?: unknown }).code)
          : '';
      if (
        code === 'auth/admin-restricted-operation' ||
        code === 'auth/operation-not-allowed'
      ) {
        setAuthError(
          'Enable Anonymous sign-in in Firebase Console (Authentication → Sign-in method) to activate anonymous cloud saves.'
        );
      } else {
        setAuthError('Anonymous sign-in failed. Please try again.');
        console.error('Anonymous sign-in failed:', err);
      }
    } finally {
      setAuthLoading(false);
    }
  }, []);

  const handleSignOut = useCallback(async () => {
    manualSignOutRef.current = true;
    try {
      await signOutUser();
    } catch (err) {
      console.error('Sign out failed:', err);
    }
  }, []);

  const showMissionToast = useCallback((mission: DailyMission) => {
    if (missionToastTimerRef.current) {
      window.clearTimeout(missionToastTimerRef.current);
    }
    setMissionToast({
      id: Date.now() + Math.random(),
      title: mission.title,
      reward: mission.reward,
    });
    soundEngine.playCoin();
    missionToastTimerRef.current = window.setTimeout(() => {
      setMissionToast(null);
      missionToastTimerRef.current = null;
    }, 3800);
  }, []);

  useEffect(() => {
    const syncFs = () => setIsFullscreen(Boolean(getFullscreenElement()));
    document.addEventListener('fullscreenchange', syncFs);
    document.addEventListener('webkitfullscreenchange', syncFs);
    return () => {
      document.removeEventListener('fullscreenchange', syncFs);
      document.removeEventListener('webkitfullscreenchange', syncFs);
    };
  }, []);

  const enterFullscreenSafe = useCallback(() => {
    if (getFullscreenElement()) return;
    const target = (appRootRef.current ?? document.documentElement) as HTMLElement & {
      webkitRequestFullscreen?: () => Promise<void> | void;
    };
    try {
      const req = target.requestFullscreen
        ? target.requestFullscreen()
        : target.webkitRequestFullscreen?.();
      if (req && typeof req.catch === 'function') {
        req.catch(() => {});
      }
    } catch {
      // Ignore if fullscreen is disallowed by host container
    }
  }, []);

  const exitFullscreenSafe = useCallback(() => {
    if (!getFullscreenElement()) return;
    const doc = document as Document & {
      webkitExitFullscreen?: () => Promise<void> | void;
    };
    try {
      const req = doc.exitFullscreen
        ? doc.exitFullscreen()
        : doc.webkitExitFullscreen?.();
      if (req && typeof req.catch === 'function') {
        req.catch(() => {});
      }
    } catch {
      // Ignore
    }
  }, []);

  const toggleFullscreen = useCallback(
    (force?: boolean) => {
      const shouldEnter = force !== undefined ? force : !getFullscreenElement();
      if (shouldEnter) {
        enterFullscreenSafe();
      } else {
        exitFullscreenSafe();
      }
    },
    [enterFullscreenSafe, exitFullscreenSafe]
  );

  useEffect(() => {
    const mount = canvasMountRef.current;
    if (!mount) return;
    const engine = new GameEngine(mount, (nextHud) => {
      setHud(nextHud);
    });
    const initialEco = loadEconomyState();
    engine.setCoins(initialEco.coins);
    engine.setEquippedSkins(initialEco.equippedSkins);
    engine.setControls(loadControlConfig());
    engine.setCustomization(loadPlayerCustomization());
    engine.setOnCoinsEarned((delta) => {
      setEconomy((prev) => ({
        ...prev,
        coins: prev.coins + delta,
      }));
    });
    engine.setOnMissionEvent((event) => {
      setMissionsState((prev) => {
        const { nextState, newlyCompleted } = applyMissionEvent(prev, event);
        if (newlyCompleted.length > 0) {
          showMissionToast(newlyCompleted[newlyCompleted.length - 1]);
        }
        return nextState;
      });
    });
    engine.setMultiplayerBridge({
      onLocalState: (state) => mpClientRef.current?.sendPlayerState(state),
      onLocalShot: (shot) => mpClientRef.current?.sendShot(shot),
      onLocalHit: (hit) => mpClientRef.current?.sendHit(hit),
      onSendChat: (text) => mpClientRef.current?.sendChat(text),
    });
    engineRef.current = engine;
    return () => {
      if (missionToastTimerRef.current) {
        window.clearTimeout(missionToastTimerRef.current);
      }
      engine.dispose();
      engineRef.current = null;
    };
  }, [showMissionToast]);

  // Real-Time WebSocket Multiplayer Client Lifecycle
  useEffect(() => {
    const client = new MultiplayerClient({
      onStatusChange: (status) => setMpStatus(status),
      onWelcome: (id, rooms) => {
        setMpClientId(id);
        setMpRooms(rooms);
      },
      onRoomsList: (rooms) => setMpRooms(rooms),
      onRoomState: (room) => {
        setMpCurrentRoom(room);
        setMpError(null);
        if (!room) {
          setMpRoomChat([]);
        } else if (mpActiveMatchRef.current) {
          engineRef.current?.syncMultiplayerRoom(room);
        }
      },
      onMatchStarted: (room) => {
        mpActiveMatchRef.current = true;
        setMpCurrentRoom(room);
        const safeLoadout = sanitizeLoadout(selectedLoadoutRef.current, economyRef.current);
        setSelectedLoadout(safeLoadout);
        const id = client.getClientId();
        if (id) {
          engineRef.current?.beginMultiplayerMatch(room, id, safeLoadout);
        }
      },
      onMatchEnded: (winnerName, room) => {
        setMpCurrentRoom(room);
        engineRef.current?.handleRemoteMatchEnded(winnerName, room);
      },
      onSnapshot: (snap) => {
        engineRef.current?.applyMultiplayerSnapshot(
          snap.blueScore,
          snap.redScore,
          snap.timeRemainingSec,
          snap.players,
        );
      },
      onRemoteShot: (shot) => engineRef.current?.handleRemoteShot(shot),
      onRemoteDamaged: (dmg) => engineRef.current?.handleRemoteDamaged(dmg),
      onRemoteKill: (kill) => engineRef.current?.handleRemoteKill(kill),
      onRemoteRespawn: (respawn) => engineRef.current?.handleRemoteRespawn(respawn),
      onChatMessage: (msg) => {
        setMpRoomChat((prev) => [...prev.slice(-30), msg]);
        if (mpActiveMatchRef.current) {
          engineRef.current?.pushRemoteChatMessage(msg.sender, msg.text, msg.kind);
        }
      },
      onError: (message) => {
        setMpError(message);
        window.setTimeout(() => setMpError(null), 4000);
      },
    });
    mpClientRef.current = client;
    client.connect({
      callsign: customizationRef.current.callsign,
      emblemId: customizationRef.current.emblemId,
      accentColor: customizationRef.current.accentColor,
      weaponId: selectedLoadoutRef.current.primary,
    });
    return () => {
      client.dispose();
      mpClientRef.current = null;
    };
  }, []);

  const openChat = useCallback((prefill = '') => {
    setChatPrefill(prefill);
    setChatOpen(true);
    engineRef.current?.setChatOpen(true);
  }, []);

  const closeChat = useCallback((relock = false) => {
    setChatOpen(false);
    setChatPrefill('');
    engineRef.current?.setChatOpen(false);
    if (relock) {
      engineRef.current?.requestPointerLockSafe();
    }
  }, []);

  useEffect(() => {
    if (hud.phase !== 'playing') {
      setChatOpen(false);
    }
  }, [hud.phase]);

  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      if (
        hud.phase !== 'playing' ||
        chatOpen ||
        shopOpen ||
        controlsOpen ||
        customizeOpen ||
        missionsOpen
      ) {
        return;
      }

      const chatKey = controls.bindings.chat;
      const enterBoundElsewhere = Object.entries(controls.bindings).some(
        ([action, code]) => action !== 'chat' && code === 'Enter'
      );

      if (e.code === chatKey || (!enterBoundElsewhere && e.code === 'Enter')) {
        e.preventDefault();
        openChat('');
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [
    hud.phase,
    chatOpen,
    shopOpen,
    controlsOpen,
    customizeOpen,
    missionsOpen,
    controls.bindings,
    openChat,
  ]);

  const handleBuyWeapon = useCallback(
    (id: WeaponId) => {
      const price = getWeaponPrice(id);
      if (isWeaponUnlocked(id, economy) || economy.coins < price) return;
      soundEngine.playPurchase();
      setEconomy((prev) => {
        if (isWeaponUnlocked(id, prev) || prev.coins < price) return prev;
        return {
          ...prev,
          coins: prev.coins - price,
          unlockedWeapons: [...prev.unlockedWeapons, id],
        };
      });
      const category = WEAPONS[id].category;
      setSelectedLoadout((prev) => ({
        ...prev,
        [category]: id,
      }));
    },
    [economy]
  );

  const handleBuyMap = useCallback(
    (id: MapId) => {
      const price = getMapPrice(id);
      if (isMapUnlocked(id, economy) || economy.coins < price) return;
      soundEngine.playPurchase();
      setEconomy((prev) => {
        if (isMapUnlocked(id, prev) || prev.coins < price) return prev;
        return {
          ...prev,
          coins: prev.coins - price,
          unlockedMaps: [...prev.unlockedMaps, id],
        };
      });
      setSelectedMap(id);
      lastResolvedMapRef.current = id;
      engineRef.current?.setModeAndMap(selectedMode, id);
    },
    [economy, selectedMode]
  );

  const handleBuySkin = useCallback(
    (skinId: WeaponSkinId, autoEquipWeapon?: WeaponId) => {
      const price = getSkinPrice(skinId);
      if (isSkinUnlocked(skinId, economy) || economy.coins < price) return;
      soundEngine.playPurchase();
      setEconomy((prev) => {
        if (isSkinUnlocked(skinId, prev) || prev.coins < price) return prev;
        const nextEquipped = autoEquipWeapon
          ? { ...prev.equippedSkins, [autoEquipWeapon]: skinId }
          : prev.equippedSkins;
        return {
          ...prev,
          coins: prev.coins - price,
          unlockedSkins: [...prev.unlockedSkins, skinId],
          equippedSkins: nextEquipped,
        };
      });
    },
    [economy]
  );

  const handleEquipSkin = useCallback(
    (weaponId: WeaponId, skinId: WeaponSkinId) => {
      if (!isSkinUnlocked(skinId, economy)) return;
      setEconomy((prev) => {
        if (!isSkinUnlocked(skinId, prev)) return prev;
        return {
          ...prev,
          equippedSkins: {
            ...prev.equippedSkins,
            [weaponId]: skinId,
          },
        };
      });
    },
    [economy]
  );

  const handleEquipSkinAll = useCallback(
    (skinId: WeaponSkinId) => {
      if (!isSkinUnlocked(skinId, economy)) return;
      soundEngine.playInspect();
      setEconomy((prev) => {
        if (!isSkinUnlocked(skinId, prev)) return prev;
        const nextEquipped: Partial<Record<WeaponId, WeaponSkinId>> = {};
        for (const wId of WEAPON_ORDER) {
          nextEquipped[wId] = skinId;
        }
        return {
          ...prev,
          equippedSkins: nextEquipped,
        };
      });
    },
    [economy]
  );

  const handleChangeMode = (mode: GameMode) => {
    setSelectedMode(mode);
    const previewMap =
      selectedMap === 'random' ? lastResolvedMapRef.current : selectedMap;
    engineRef.current?.setModeAndMap(mode, previewMap);
  };

  const handleChangeMap = (map: MapSelection) => {
    if (map === 'random') {
      setSelectedMap('random');
      const rolled = pickRandomUnlockedMap(economy, lastResolvedMapRef.current);
      lastResolvedMapRef.current = rolled;
      engineRef.current?.setModeAndMap(selectedMode, rolled);
      return;
    }
    if (!isMapUnlocked(map, economy)) {
      setShopOpen(true);
      return;
    }
    setSelectedMap(map);
    lastResolvedMapRef.current = map;
    engineRef.current?.setModeAndMap(selectedMode, map);
  };

  const handleToggleRandomMap = (enabled: boolean) => {
    if (enabled) {
      handleChangeMap('random');
    } else {
      const fallback = isMapUnlocked(lastResolvedMapRef.current, economy)
        ? lastResolvedMapRef.current
        : 'circle';
      handleChangeMap(fallback);
    }
  };

  const handleUpdateSettings = (partial: Partial<PlayerSettings>) => {
    setSettings((prev) => ({ ...prev, ...partial }));
    engineRef.current?.updateSettings(partial);
  };

  const handleUpdateControls = useCallback((next: ControlConfig) => {
    setControls(next);
  }, []);

  const handleStartMatch = () => {
    mpActiveMatchRef.current = false;
    engineRef.current?.exitMultiplayerMode();
    let resolvedMap: MapId;
    if (selectedMap === 'random') {
      resolvedMap = pickRandomUnlockedMap(economy, lastResolvedMapRef.current);
    } else {
      resolvedMap = isMapUnlocked(selectedMap, economy)
        ? selectedMap
        : 'circle';
      if (resolvedMap !== selectedMap) {
        setSelectedMap(resolvedMap);
      }
    }
    lastResolvedMapRef.current = resolvedMap;

    const safeLoadout = sanitizeLoadout(selectedLoadout, economy);
    setSelectedLoadout(safeLoadout);
    if (settings.autoFullscreen && GAME_MODE_MAP[selectedMode].skipLoadoutPicker) {
      enterFullscreenSafe();
    }
    engineRef.current?.beginMatchSetup(selectedMode, resolvedMap, safeLoadout);
  };

  const handlePlayVotedMap = (votedMapId: MapId) => {
    mpActiveMatchRef.current = false;
    engineRef.current?.exitMultiplayerMode();
    lastResolvedMapRef.current = votedMapId;
    if (selectedMap !== 'random' && isMapUnlocked(votedMapId, economy)) {
      setSelectedMap(votedMapId);
    }
    const safeLoadout = sanitizeLoadout(selectedLoadout, economy);
    setSelectedLoadout(safeLoadout);
    if (settings.autoFullscreen && GAME_MODE_MAP[selectedMode].skipLoadoutPicker) {
      enterFullscreenSafe();
    }
    engineRef.current?.beginMatchSetup(selectedMode, votedMapId, safeLoadout);
  };

  const handleReturnToLobby = useCallback(() => {
    if (mpActiveMatchRef.current) {
      mpActiveMatchRef.current = false;
      engineRef.current?.exitMultiplayerMode();
    }
    engineRef.current?.returnToLobby();
  }, []);

  const handleConfirmLoadout = () => {
    const safeLoadout = sanitizeLoadout(selectedLoadout, economy);
    setSelectedLoadout(safeLoadout);
    if (settings.autoFullscreen) {
      enterFullscreenSafe();
    }
    engineRef.current?.confirmLoadoutAndDeploy(safeLoadout);
  };

  const handleResumeMatch = () => {
    if (settings.autoFullscreen) {
      enterFullscreenSafe();
    }
    engineRef.current?.resumeMatch();
  };

  const handleLockPointer = () => {
    if (settings.autoFullscreen) {
      enterFullscreenSafe();
    }
    engineRef.current?.requestPointerLockSafe();
  };

  const handleClaimMission = useCallback(
    (missionId: string) => {
      const target = missionsState.missions.find((m) => m.id === missionId);
      if (!target || target.claimed || target.progress < target.target) {
        return;
      }
      soundEngine.playPurchase();
      setMissionsState((prev) => ({
        ...prev,
        missions: prev.missions.map((m) =>
          m.id === missionId ? { ...m, claimed: true } : m
        ),
      }));
      setEconomy((eco) => ({
        ...eco,
        coins: eco.coins + target.reward,
      }));
    },
    [missionsState]
  );

  const handleClaimDailyBonus = useCallback(() => {
    const allDone =
      missionsState.missions.length > 0 &&
      missionsState.missions.every((m) => m.progress >= m.target);
    if (!allDone || missionsState.bonusClaimed) return;
    soundEngine.playPurchase();
    setMissionsState((prev) => ({
      ...prev,
      bonusClaimed: true,
    }));
    setEconomy((eco) => ({
      ...eco,
      coins: eco.coins + DAILY_SWEEP_BONUS,
    }));
  }, [missionsState]);

  const handleClaimAllMissions = useCallback(() => {
    let totalReward = 0;
    const claimableIds = new Set<string>();
    for (const m of missionsState.missions) {
      if (m.progress >= m.target && !m.claimed) {
        totalReward += m.reward;
        claimableIds.add(m.id);
      }
    }
    const allDone =
      missionsState.missions.length > 0 &&
      missionsState.missions.every((m) => m.progress >= m.target);
    const shouldClaimBonus = allDone && !missionsState.bonusClaimed;
    if (shouldClaimBonus) {
      totalReward += DAILY_SWEEP_BONUS;
    }
    if (totalReward <= 0) return;

    soundEngine.playPurchase();
    setMissionsState((prev) => ({
      ...prev,
      missions: prev.missions.map((m) =>
        claimableIds.has(m.id) ? { ...m, claimed: true } : m
      ),
      bonusClaimed: prev.bonusClaimed || shouldClaimBonus,
    }));
    setEconomy((eco) => ({
      ...eco,
      coins: eco.coins + totalReward,
    }));
  }, [missionsState]);

  const handleRerollMissions = useCallback(() => {
    setMissionsState((prev) => rerollIncompleteMissions(prev));
  }, []);

  return (
    <div
      ref={appRootRef}
      className="relative w-full h-full overflow-hidden bg-slate-950"
    >
      <div ref={canvasMountRef} className="w-full h-full" />

      {hud.phase === 'playing' && (
        <GameHud
          hud={hud}
          controls={controls}
          customization={customization}
          missionToast={missionToast}
          isFullscreen={isFullscreen}
          chatOpen={chatOpen}
          chatPrefill={chatPrefill}
          multiplayerRoom={
            mpActiveMatchRef.current && mpCurrentRoom
              ? { code: mpCurrentRoom.code, playerCount: mpCurrentRoom.players.length }
              : null
          }
          onPause={() => engineRef.current?.pauseMatch()}
          onToggleFullscreen={() => toggleFullscreen()}
          onSelectWeapon={(id) => engineRef.current?.switchWeapon(id)}
          onLockPointer={handleLockPointer}
          onOpenChat={() => openChat('')}
          onCloseChat={() => closeChat(true)}
          onSendChat={(text) => engineRef.current?.sendChatMessage(text)}
        />
      )}

      <LobbyOverlay
        hud={hud}
        economy={economy}
        controls={controls}
        customization={customization}
        missionsState={missionsState}
        selectedMode={selectedMode}
        selectedMap={selectedMap}
        selectedLoadout={selectedLoadout}
        settings={settings}
        isFullscreen={isFullscreen}
        authUser={authUser}
        authLoading={authLoading}
        authError={authError}
        cloudSyncing={cloudSyncing}
        mpStatus={mpStatus}
        mpClientId={mpClientId}
        mpRooms={mpRooms}
        mpCurrentRoom={mpCurrentRoom}
        mpRoomChat={mpRoomChat}
        mpError={mpError}
        leaderboardEntries={leaderboardEntries}
        matchHistory={matchHistory}
        leaderboardLoading={leaderboardLoading}
        onToggleFullscreen={toggleFullscreen}
        onChangeMode={handleChangeMode}
        onChangeMap={handleChangeMap}
        onToggleRandomMap={handleToggleRandomMap}
        onChangeLoadout={setSelectedLoadout}
        onUpdateSettings={handleUpdateSettings}
        onUpdateCustomization={setCustomization}
        onStartMatch={handleStartMatch}
        onPlayVotedMap={handlePlayVotedMap}
        onConfirmLoadout={handleConfirmLoadout}
        onResume={handleResumeMatch}
        onReturnToLobby={handleReturnToLobby}
        onOpenShop={() => setShopOpen(true)}
        onOpenControls={() => setControlsOpen(true)}
        onOpenCustomize={() => setCustomizeOpen(true)}
        onOpenMissions={() => setMissionsOpen(true)}
        onClaimMission={handleClaimMission}
        onClaimDailyBonus={handleClaimDailyBonus}
        onClaimAllMissions={handleClaimAllMissions}
        onBuyWeapon={handleBuyWeapon}
        onBuyMap={handleBuyMap}
        onSignIn={() => void handleSignIn()}
        onSignOut={() => void handleSignOut()}
        onMpRefreshRooms={() => mpClientRef.current?.requestRoomList()}
        onMpQuickMatch={(mode, mapId) => mpClientRef.current?.quickMatch(mode, mapId)}
        onMpCreateRoom={(opts) => mpClientRef.current?.createRoom(opts)}
        onMpJoinRoom={(code) => mpClientRef.current?.joinRoom(code)}
        onMpLeaveRoom={() => mpClientRef.current?.leaveRoom()}
        onMpUpdateRoom={(opts) => mpClientRef.current?.updateRoom(opts)}
        onMpToggleReady={(ready) => mpClientRef.current?.setReady(ready)}
        onMpStartMatch={() => mpClientRef.current?.startMatch()}
        onMpSendChat={(text) => mpClientRef.current?.sendChat(text)}
        onRefreshLeaderboard={() => void refreshLeaderboardAndHistory()}
      />

      <ShopModal
        open={shopOpen}
        economy={economy}
        selectedLoadout={selectedLoadout}
        onBuyWeapon={handleBuyWeapon}
        onBuyMap={handleBuyMap}
        onBuySkin={handleBuySkin}
        onEquipSkin={handleEquipSkin}
        onEquipSkinAll={handleEquipSkinAll}
        onClose={() => setShopOpen(false)}
      />

      <ControlsModal
        open={controlsOpen}
        controls={controls}
        settings={settings}
        customization={customization}
        onUpdateControls={handleUpdateControls}
        onUpdateSettings={handleUpdateSettings}
        onUpdateCustomization={setCustomization}
        onClose={() => setControlsOpen(false)}
      />

      <CustomizeModal
        open={customizeOpen}
        customization={customization}
        onUpdate={setCustomization}
        onClose={() => setCustomizeOpen(false)}
      />

      <MissionsModal
        open={missionsOpen}
        missionsState={missionsState}
        coins={economy.coins}
        onClaimMission={handleClaimMission}
        onClaimDailyBonus={handleClaimDailyBonus}
        onClaimAll={handleClaimAllMissions}
        onRerollIncomplete={handleRerollMissions}
        onClose={() => setMissionsOpen(false)}
      />
    </div>
  );
}
