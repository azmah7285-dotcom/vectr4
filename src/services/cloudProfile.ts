import type { User } from 'firebase/auth';
import {
  addDoc,
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  type Timestamp,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import { DEFAULT_CUSTOMIZATION, sanitizeCallsign } from '../data/customization';
import type {
  CareerStats,
  CloudUserProfile,
  GameMode,
  LeaderboardEntry,
  MapId,
  MatchHistoryRecord,
  PlayerCustomization,
  WeaponSkinId,
} from '../types/game';

export interface LocalProfileSnapshot {
  coins: number;
  unlockedSkins: WeaponSkinId[];
  equippedSkins: Record<string, WeaponSkinId>;
  customization: PlayerCustomization;
  stats?: CareerStats;
}

export interface CompletedMatchInput {
  mode: GameMode;
  mapId: MapId;
  isMultiplayer: boolean;
  won: boolean;
  kills: number;
  deaths: number;
  score: number;
  bestStreak: number;
  coinsEarned: number;
}

const VALID_MODES: Set<string> = new Set([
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

function clampInt(val: number, min: number, max: number): number {
  if (!Number.isFinite(val)) return min;
  return Math.max(min, Math.min(max, Math.round(val)));
}

function cleanDisplayName(raw: string | null | undefined, fallback: string): string {
  const cleaned = (raw || fallback || 'Player')
    .replace(/[^\w\s.-]/g, '')
    .trim()
    .slice(0, 24);
  return cleaned.length > 0 ? cleaned : 'Player';
}

export function computeSkillRating(stats: CareerStats): number {
  const raw =
    stats.totalWins * 120 +
    stats.totalKills * 12 +
    stats.bestStreak * 15 -
    stats.totalDeaths * 2;
  return clampInt(raw, 0, 1000000);
}

function sanitizeCustomizationForCloud(c: PlayerCustomization): PlayerCustomization {
  return {
    callsign: sanitizeCallsign(c.callsign),
    emblemId: c.emblemId || DEFAULT_CUSTOMIZATION.emblemId,
    accentColor:
      typeof c.accentColor === 'string' && c.accentColor.startsWith('#')
        ? c.accentColor.slice(0, 16)
        : DEFAULT_CUSTOMIZATION.accentColor,
    crosshairStyle: c.crosshairStyle || DEFAULT_CUSTOMIZATION.crosshairStyle,
    crosshairColor:
      typeof c.crosshairColor === 'string'
        ? c.crosshairColor.slice(0, 16)
        : DEFAULT_CUSTOMIZATION.crosshairColor,
    crosshairSize: Math.max(0.7, Math.min(1.6, Number(c.crosshairSize) || 1)),
    crosshairThickness: Math.max(1, Math.min(5, Number(c.crosshairThickness) || 2)),
    crosshairGap: Math.max(-4, Math.min(14, Number(c.crosshairGap) || 0)),
    crosshairOpacity: Math.max(0.15, Math.min(1, Number(c.crosshairOpacity) || 0.95)),
    crosshairCenterDot: Boolean(c.crosshairCenterDot),
    hitmarkerColor:
      typeof c.hitmarkerColor === 'string' && c.hitmarkerColor.startsWith('#')
        ? c.hitmarkerColor.slice(0, 16)
        : DEFAULT_CUSTOMIZATION.hitmarkerColor,
    tracerColor:
      typeof c.tracerColor === 'string'
        ? c.tracerColor.slice(0, 16)
        : DEFAULT_CUSTOMIZATION.tracerColor,
  };
}

function sanitizeEquippedSkins(
  skins: Record<string, WeaponSkinId>,
): Record<string, WeaponSkinId> {
  const out: Record<string, WeaponSkinId> = {};
  const entries = Object.entries(skins).slice(0, 20);
  for (const [k, v] of entries) {
    if (k && typeof v === 'string') {
      out[k] = v;
    }
  }
  return out;
}

export async function loadOrCreateUserProfile(
  user: User,
  local: LocalProfileSnapshot,
): Promise<CloudUserProfile> {
  const uid = user.uid;
  const userPath = `users/${uid}`;
  const userRef = doc(db, 'users', uid);

  let snap;
  try {
    snap = await getDoc(userRef);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, userPath);
  }

  const defaultStats: CareerStats = local.stats ?? {
    totalKills: 0,
    totalDeaths: 0,
    totalWins: 0,
    totalMatches: 0,
    bestStreak: 0,
  };

  if (snap.exists()) {
    const data = snap.data();
    const mergedUnlocked = Array.from(
      new Set<WeaponSkinId>([
        'default',
        ...(Array.isArray(data.unlockedSkins) ? (data.unlockedSkins as WeaponSkinId[]) : []),
        ...local.unlockedSkins,
      ]),
    ).slice(0, 80);

    const cloudCustom = (data.customization ?? {}) as Partial<PlayerCustomization>;
    const mergedCustomization = sanitizeCustomizationForCloud({
      ...DEFAULT_CUSTOMIZATION,
      ...local.customization,
      ...cloudCustom,
    });

    const profile: CloudUserProfile = {
      uid,
      displayName: cleanDisplayName(data.displayName as string | undefined, user.displayName || 'Player'),
      callsign: sanitizeCallsign((data.callsign as string | undefined) || mergedCustomization.callsign),
      coins: clampInt(Math.max(Number(data.coins) || 0, local.coins), 0, 10000000),
      unlockedSkins: mergedUnlocked,
      equippedSkins: sanitizeEquippedSkins({
        ...local.equippedSkins,
        ...((data.equippedSkins as Record<string, WeaponSkinId>) || {}),
      }),
      customization: mergedCustomization,
      totalKills: clampInt(Number(data.totalKills) || 0, 0, 1000000),
      totalDeaths: clampInt(Number(data.totalDeaths) || 0, 0, 1000000),
      totalWins: clampInt(Number(data.totalWins) || 0, 0, 100000),
      totalMatches: clampInt(Number(data.totalMatches) || 0, 0, 200000),
      bestStreak: clampInt(Number(data.bestStreak) || 0, 0, 500),
      role: 'player',
    };

    // Ensure public leaderboard entry exists and stays synced
    await upsertLeaderboardCard(profile);
    return profile;
  }

  const initialCallsign =
    local.customization.callsign && local.customization.callsign !== 'You'
      ? sanitizeCallsign(local.customization.callsign)
      : sanitizeCallsign(user.displayName?.split(' ')[0] || 'Player');

  const initialCustomization = sanitizeCustomizationForCloud({
    ...local.customization,
    callsign: initialCallsign,
  });

  const unlockedSkins = Array.from(
    new Set<WeaponSkinId>(['default', ...local.unlockedSkins]),
  ).slice(0, 80);

  const equippedSkins = sanitizeEquippedSkins(local.equippedSkins);

  const newProfile: CloudUserProfile = {
    uid,
    displayName: cleanDisplayName(user.displayName, initialCallsign),
    callsign: initialCallsign,
    coins: clampInt(local.coins, 0, 10000000),
    unlockedSkins,
    equippedSkins,
    customization: initialCustomization,
    totalKills: clampInt(defaultStats.totalKills, 0, 1000000),
    totalDeaths: clampInt(defaultStats.totalDeaths, 0, 1000000),
    totalWins: clampInt(defaultStats.totalWins, 0, 100000),
    totalMatches: clampInt(defaultStats.totalMatches, 0, 200000),
    bestStreak: clampInt(defaultStats.bestStreak, 0, 500),
    role: 'player',
  };

  try {
    await setDoc(userRef, {
      ...newProfile,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, userPath);
  }

  await upsertLeaderboardCard(newProfile);
  return newProfile;
}

export async function saveUserProfileToCloud(
  profile: CloudUserProfile,
): Promise<void> {
  const userPath = `users/${profile.uid}`;
  const userRef = doc(db, 'users', profile.uid);
  const sanitizedCustom = sanitizeCustomizationForCloud(profile.customization);
  const callsign = sanitizeCallsign(sanitizedCustom.callsign);

  try {
    await updateDoc(userRef, {
      displayName: cleanDisplayName(profile.displayName, callsign),
      callsign,
      coins: clampInt(profile.coins, 0, 10000000),
      unlockedSkins: Array.from(new Set<WeaponSkinId>(['default', ...profile.unlockedSkins])).slice(
        0,
        80,
      ),
      equippedSkins: sanitizeEquippedSkins(profile.equippedSkins),
      customization: sanitizedCustom,
      totalKills: clampInt(profile.totalKills, 0, 1000000),
      totalDeaths: clampInt(profile.totalDeaths, 0, 1000000),
      totalWins: clampInt(profile.totalWins, 0, 100000),
      totalMatches: clampInt(profile.totalMatches, 0, 200000),
      bestStreak: clampInt(profile.bestStreak, 0, 500),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, userPath);
  }

  await upsertLeaderboardCard({
    ...profile,
    callsign,
    customization: sanitizedCustom,
  });
}

export async function upsertLeaderboardCard(
  profile: CloudUserProfile,
): Promise<void> {
  const lbPath = `leaderboard/${profile.uid}`;
  const lbRef = doc(db, 'leaderboard', profile.uid);
  const rating = computeSkillRating(profile);

  const payload = {
    uid: profile.uid,
    callsign: sanitizeCallsign(profile.customization.callsign || profile.callsign),
    emblemId: String(profile.customization.emblemId || 'crosshair').slice(0, 24),
    accentColor: (profile.customization.accentColor || '#f59e0b').slice(0, 16),
    isPublic: true,
    totalKills: clampInt(profile.totalKills, 0, 1000000),
    totalDeaths: clampInt(profile.totalDeaths, 0, 1000000),
    totalWins: clampInt(profile.totalWins, 0, 100000),
    totalMatches: clampInt(profile.totalMatches, 0, 200000),
    bestStreak: clampInt(profile.bestStreak, 0, 500),
    rating,
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(lbRef, payload, { merge: true });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, lbPath);
  }
}

export async function recordCompletedMatchToCloud(
  profile: CloudUserProfile,
  match: CompletedMatchInput,
): Promise<CloudUserProfile> {
  const uid = profile.uid;
  const matchesPath = `users/${uid}/matches`;
  const mode: GameMode = VALID_MODES.has(match.mode) ? match.mode : 'ffa';

  const updatedProfile: CloudUserProfile = {
    ...profile,
    totalKills: clampInt(profile.totalKills + Math.max(0, match.kills), 0, 1000000),
    totalDeaths: clampInt(profile.totalDeaths + Math.max(0, match.deaths), 0, 1000000),
    totalWins: clampInt(profile.totalWins + (match.won ? 1 : 0), 0, 100000),
    totalMatches: clampInt(profile.totalMatches + 1, 0, 200000),
    bestStreak: clampInt(Math.max(profile.bestStreak, match.bestStreak), 0, 500),
  };

  try {
    await addDoc(collection(db, 'users', uid, 'matches'), {
      uid,
      mode,
      mapId: String(match.mapId || 'circle').slice(0, 32),
      isMultiplayer: Boolean(match.isMultiplayer),
      won: Boolean(match.won),
      kills: clampInt(match.kills, 0, 500),
      deaths: clampInt(match.deaths, 0, 500),
      score: clampInt(match.score, 0, 50000),
      bestStreak: clampInt(match.bestStreak, 0, 200),
      coinsEarned: clampInt(match.coinsEarned, 0, 10000),
      playedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, matchesPath);
  }

  await saveUserProfileToCloud(updatedProfile);
  return updatedProfile;
}

export async function fetchGlobalLeaderboard(): Promise<LeaderboardEntry[]> {
  const lbPath = 'leaderboard';
  try {
    const q = query(
      collection(db, 'leaderboard'),
      where('isPublic', '==', true),
      limit(50),
    );
    const snap = await getDocs(q);
    const rows: LeaderboardEntry[] = [];
    snap.forEach((docSnap) => {
      const d = docSnap.data();
      rows.push({
        uid: String(d.uid || docSnap.id),
        callsign: String(d.callsign || 'Player'),
        emblemId: (d.emblemId || 'crosshair') as LeaderboardEntry['emblemId'],
        accentColor: String(d.accentColor || '#f59e0b'),
        isPublic: true,
        totalKills: Number(d.totalKills) || 0,
        totalDeaths: Number(d.totalDeaths) || 0,
        totalWins: Number(d.totalWins) || 0,
        totalMatches: Number(d.totalMatches) || 0,
        bestStreak: Number(d.bestStreak) || 0,
        rating: Number(d.rating) || 0,
      });
    });

    rows.sort((a, b) => {
      if (b.rating !== a.rating) return b.rating - a.rating;
      if (b.totalWins !== a.totalWins) return b.totalWins - a.totalWins;
      return b.totalKills - a.totalKills;
    });

    return rows.slice(0, 25);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, lbPath);
  }
}

export async function fetchRecentMatchHistory(
  uid: string,
): Promise<MatchHistoryRecord[]> {
  const matchesPath = `users/${uid}/matches`;
  try {
    const q = query(
      collection(db, 'users', uid, 'matches'),
      where('uid', '==', uid),
      limit(20),
    );
    const snap = await getDocs(q);
    const rows: MatchHistoryRecord[] = [];
    snap.forEach((docSnap) => {
      const d = docSnap.data();
      const ts = d.playedAt as Timestamp | undefined;
      rows.push({
        id: docSnap.id,
        uid: String(d.uid || uid),
        mode: (d.mode || 'ffa') as GameMode,
        mapId: (d.mapId || 'circle') as MapId,
        isMultiplayer: Boolean(d.isMultiplayer),
        won: Boolean(d.won),
        kills: Number(d.kills) || 0,
        deaths: Number(d.deaths) || 0,
        score: Number(d.score) || 0,
        bestStreak: Number(d.bestStreak) || 0,
        coinsEarned: Number(d.coinsEarned) || 0,
        playedAtMs: ts && typeof ts.toMillis === 'function' ? ts.toMillis() : Date.now(),
      });
    });

    rows.sort((a, b) => b.playedAtMs - a.playedAtMs);
    return rows.slice(0, 15);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, matchesPath);
  }
}
