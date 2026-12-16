import {
  DailyMission,
  DailyMissionState,
  MissionEvent,
  MissionMetric,
} from '../types/game';

const MISSIONS_STORAGE_KEY = 'vectr_daily_missions_v1';

export const DAILY_SWEEP_BONUS = 100;

interface MissionTemplate {
  id: string;
  title: string;
  description: string;
  metric: MissionMetric;
  target: number;
  reward: number;
  slotGroup: 'precision' | 'victory' | 'combat' | 'style';
}

const MISSION_POOL: MissionTemplate[] = [
  // Slot 1: Precision / Headshots
  {
    id: 'headshots_5',
    title: 'Get 5 Headshots',
    description: 'Land 5 precision headshots on rivals',
    metric: 'headshots',
    target: 5,
    reward: 65,
    slotGroup: 'precision',
  },
  {
    id: 'headshots_10',
    title: 'Get 10 Headshots',
    description: 'Land 10 precision headshots across matches',
    metric: 'headshots',
    target: 10,
    reward: 110,
    slotGroup: 'precision',
  },
  // Slot 2: Match Victory / Completion
  {
    id: 'win_1',
    title: 'Win 1 Match',
    description: 'Finish in 1st place or lead Blue Team to victory',
    metric: 'wins',
    target: 1,
    reward: 90,
    slotGroup: 'victory',
  },
  {
    id: 'matches_2',
    title: 'Complete 2 Matches',
    description: 'Play 2 arena matches to completion in any mode',
    metric: 'matches',
    target: 2,
    reward: 75,
    slotGroup: 'victory',
  },
  // Slot 3: Core Combat
  {
    id: 'kills_15',
    title: 'Score 15 Eliminations',
    description: 'Eliminate 15 rival combatants in any mode',
    metric: 'kills',
    target: 15,
    reward: 70,
    slotGroup: 'combat',
  },
  {
    id: 'kills_25',
    title: 'Score 25 Eliminations',
    description: 'Eliminate 25 rivals across matches',
    metric: 'kills',
    target: 25,
    reward: 115,
    slotGroup: 'combat',
  },
  {
    id: 'damage_1500',
    title: 'Deal 1,500 Damage',
    description: 'Inflict 1,500 total damage to rival combatants',
    metric: 'damage',
    target: 1500,
    reward: 80,
    slotGroup: 'combat',
  },
  // Slot 4: Style / Mobility / Abilities
  {
    id: 'slide_kills_3',
    title: 'Get 3 Slide Eliminations',
    description: 'Eliminate 3 rivals while sliding at high speed',
    metric: 'slideKills',
    target: 3,
    reward: 85,
    slotGroup: 'style',
  },
  {
    id: 'melee_kills_3',
    title: 'Get 3 Melee Eliminations',
    description: 'Finish 3 rivals using Katana, Karambit, Scythe, or War Axe',
    metric: 'meleeKills',
    target: 3,
    reward: 85,
    slotGroup: 'style',
  },
  {
    id: 'streaks_2',
    title: 'Hit Two 3-Kill Streaks',
    description: 'Reach a 3-elimination streak without dying twice',
    metric: 'streaks',
    target: 2,
    reward: 95,
    slotGroup: 'style',
  },
  {
    id: 'supers_2',
    title: 'Unleash 2 Super Attacks',
    description: 'Charge and activate your Super Special Attack twice',
    metric: 'supers',
    target: 2,
    reward: 75,
    slotGroup: 'style',
  },
  {
    id: 'coins_4',
    title: 'Collect 4 Coin Drops',
    description: 'Pick up 4 glowing gold coin drops in the arena',
    metric: 'coinPickups',
    target: 4,
    reward: 70,
    slotGroup: 'style',
  },
];

export function getLocalDateKey(now = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getTimeUntilDailyReset(now = new Date()): string {
  const nextMidnight = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate() + 1,
    0,
    0,
    0,
    0
  );
  const diffMs = Math.max(0, nextMidnight.getTime() - now.getTime());
  const totalMins = Math.floor(diffMs / 60000);
  const hours = Math.floor(totalMins / 60);
  const mins = totalMins % 60;
  return `${hours}h ${mins}m`;
}

function hashSeed(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

function toMission(tpl: MissionTemplate): DailyMission {
  return {
    id: tpl.id,
    title: tpl.title,
    description: tpl.description,
    metric: tpl.metric,
    target: tpl.target,
    progress: 0,
    reward: tpl.reward,
    claimed: false,
  };
}

export function generateDailyMissions(
  dateKey: string,
  salt = 0
): DailyMission[] {
  const groups: Array<MissionTemplate['slotGroup']> = [
    'precision',
    'victory',
    'combat',
    'style',
  ];

  // For the first daily set (salt === 0), ensure iconic starter missions like
  // 'Get 5 Headshots' and 'Win 1 Match' rotate naturally each day while keeping variety.
  return groups.map((group, idx) => {
    const candidates = MISSION_POOL.filter((t) => t.slotGroup === group);
    if (salt === 0 && (group === 'precision' || group === 'victory')) {
      const seed = hashSeed(`${dateKey}:${group}:${idx}`);
      // Favor 'Get 5 Headshots' and 'Win 1 Match' on even days / default rotation
      const pick = candidates[seed % candidates.length];
      return toMission(pick);
    }
    const seed = hashSeed(`${dateKey}:${group}:${idx}:${salt}`);
    const pick = candidates[seed % candidates.length];
    return toMission(pick);
  });
}

export function createFreshDailyState(dateKey = getLocalDateKey()): DailyMissionState {
  return {
    dateKey,
    missions: generateDailyMissions(dateKey, 0),
    bonusClaimed: false,
    rerollsRemaining: 1,
  };
}

export function loadDailyMissions(): DailyMissionState {
  const today = getLocalDateKey();
  try {
    const raw = window.localStorage.getItem(MISSIONS_STORAGE_KEY);
    if (!raw) return createFreshDailyState(today);
    const parsed = JSON.parse(raw) as Partial<DailyMissionState>;
    if (parsed.dateKey !== today || !Array.isArray(parsed.missions) || parsed.missions.length === 0) {
      return createFreshDailyState(today);
    }
    const validMissions = parsed.missions
      .filter(
        (m): m is DailyMission =>
          Boolean(m) &&
          typeof m.id === 'string' &&
          typeof m.title === 'string' &&
          typeof m.metric === 'string' &&
          typeof m.target === 'number' &&
          m.target > 0
      )
      .map((m) => ({
        ...m,
        progress: Math.max(0, Math.min(m.target, Math.floor(m.progress || 0))),
        reward: Math.max(10, Math.floor(m.reward || 50)),
        claimed: Boolean(m.claimed),
      }));

    if (validMissions.length === 0) {
      return createFreshDailyState(today);
    }

    return {
      dateKey: today,
      missions: validMissions,
      bonusClaimed: Boolean(parsed.bonusClaimed),
      rerollsRemaining:
        typeof parsed.rerollsRemaining === 'number'
          ? Math.max(0, Math.floor(parsed.rerollsRemaining))
          : 1,
    };
  } catch {
    return createFreshDailyState(today);
  }
}

export function saveDailyMissions(state: DailyMissionState): void {
  try {
    window.localStorage.setItem(MISSIONS_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota / privacy restrictions
  }
}

export function applyMissionEvent(
  state: DailyMissionState,
  event: MissionEvent
): { nextState: DailyMissionState; newlyCompleted: DailyMission[] } {
  const today = getLocalDateKey();
  const base =
    state.dateKey === today ? state : createFreshDailyState(today);

  let changed = base !== state;
  const newlyCompleted: DailyMission[] = [];

  const nextMissions = base.missions.map((m) => {
    if (m.progress >= m.target) return m;
    const delta = event[m.metric] ?? 0;
    if (delta <= 0) return m;
    changed = true;
    const nextProgress = Math.min(m.target, m.progress + delta);
    const updated: DailyMission = {
      ...m,
      progress: nextProgress,
    };
    if (nextProgress >= m.target && m.progress < m.target) {
      newlyCompleted.push(updated);
    }
    return updated;
  });

  if (!changed) {
    return { nextState: state, newlyCompleted: [] };
  }

  return {
    nextState: {
      ...base,
      missions: nextMissions,
    },
    newlyCompleted,
  };
}

export function rerollIncompleteMissions(
  state: DailyMissionState
): DailyMissionState {
  if (state.rerollsRemaining <= 0) return state;
  const existingIds = new Set(state.missions.map((m) => m.id));
  const groups: Array<MissionTemplate['slotGroup']> = [
    'precision',
    'victory',
    'combat',
    'style',
  ];

  let anyReplaced = false;
  const nextMissions = state.missions.map((m, idx) => {
    if (m.progress >= m.target || m.claimed) return m;
    const group = groups[idx % groups.length];
    const alternatives = MISSION_POOL.filter(
      (t) => t.slotGroup === group && !existingIds.has(t.id)
    );
    const fallbackPool =
      alternatives.length > 0
        ? alternatives
        : MISSION_POOL.filter((t) => !existingIds.has(t.id));
    if (fallbackPool.length === 0) return m;
    const pick = fallbackPool[Math.floor(Math.random() * fallbackPool.length)];
    existingIds.add(pick.id);
    anyReplaced = true;
    return toMission(pick);
  });

  if (!anyReplaced) return state;

  return {
    ...state,
    missions: nextMissions,
    rerollsRemaining: Math.max(0, state.rerollsRemaining - 1),
  };
}

export function getClaimableMissionCount(state: DailyMissionState): number {
  const missionReady = state.missions.filter(
    (m) => m.progress >= m.target && !m.claimed
  ).length;
  const allComplete =
    state.missions.length > 0 &&
    state.missions.every((m) => m.progress >= m.target);
  return missionReady + (allComplete && !state.bonusClaimed ? 1 : 0);
}

export function getCompletedMissionCount(state: DailyMissionState): number {
  return state.missions.filter((m) => m.progress >= m.target).length;
}
