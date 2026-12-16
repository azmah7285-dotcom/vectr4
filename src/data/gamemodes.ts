import { GameMode } from '../types/game';
import { GUN_GAME_LADDER } from './weapons';

export interface GameModeSpec {
  id: GameMode;
  label: string;
  shortLabel: string;
  category: 'solo' | 'squad' | 'objective';
  desc: string;
  isTeam: boolean;
  fixedBlueAllies?: number; // excludes player
  fixedRedEnemies?: number;
  targetScore: number;
  durationSec: number;
  skipLoadoutPicker?: boolean;
}

export const GAME_MODES: GameModeSpec[] = [
  {
    id: 'ffa',
    label: 'Free-For-All',
    shortLabel: 'FFA',
    category: 'solo',
    desc: 'Every rival is a target. First to 25 eliminations takes the arena.',
    isTeam: false,
    targetScore: 25,
    durationSec: 180,
  },
  {
    id: 'duel1v1',
    label: '1v1 Duel',
    shortLabel: '1v1',
    category: 'squad',
    desc: 'Pure head-to-head showdown against one rival. First to 5 eliminations wins.',
    isTeam: true,
    fixedBlueAllies: 0,
    fixedRedEnemies: 1,
    targetScore: 5,
    durationSec: 150,
  },
  {
    id: 'tdm2v2',
    label: '2v2 Squad',
    shortLabel: '2v2',
    category: 'squad',
    desc: 'Tight tactical 2v2 skirmish. Push together to 15 team points.',
    isTeam: true,
    fixedBlueAllies: 1,
    fixedRedEnemies: 2,
    targetScore: 15,
    durationSec: 180,
  },
  {
    id: 'tdm3v3',
    label: '3v3 Squad',
    shortLabel: '3v3',
    category: 'squad',
    desc: 'Balanced 3v3 arena clash. First squad to 20 points wins.',
    isTeam: true,
    fixedBlueAllies: 2,
    fixedRedEnemies: 3,
    targetScore: 20,
    durationSec: 180,
  },
  {
    id: 'tdm',
    label: '4v4 Team Battle',
    shortLabel: '4v4 TDM',
    category: 'squad',
    desc: 'Full-scale 4v4 squad warfare. Blue Squad vs Crimson Squad to 25 points.',
    isTeam: true,
    fixedBlueAllies: 3,
    fixedRedEnemies: 4,
    targetScore: 25,
    durationSec: 180,
  },
  {
    id: 'gungame',
    label: 'Gun Game',
    shortLabel: 'Gun Game',
    category: 'solo',
    desc: 'Every elimination upgrades your weapon through all 17 tiers to Katana.',
    isTeam: false,
    targetScore: GUN_GAME_LADDER.length,
    durationSec: 210,
    skipLoadoutPicker: true,
  },
  {
    id: 'sniperonly',
    label: 'Sniper Only',
    shortLabel: 'Snipers',
    category: 'solo',
    desc: 'Sniper rifles & Karambit only. High-precision scope duels to 20 kills.',
    isTeam: false,
    targetScore: 20,
    durationSec: 180,
    skipLoadoutPicker: true,
  },
  {
    id: 'koth',
    label: 'King of the Hill',
    shortLabel: 'KOTH',
    category: 'objective',
    desc: 'Capture and hold the glowing 3D arena zone to reach 100 control points.',
    isTeam: true,
    targetScore: 100,
    durationSec: 210,
  },
  {
    id: 'killconfirmed',
    label: 'Kill Confirmed',
    shortLabel: 'Kill Conf.',
    category: 'objective',
    desc: 'Collect glowing crimson dog tags dropped by rivals to score 20 points.',
    isTeam: true,
    targetScore: 20,
    durationSec: 210,
  },
  {
    id: 'ctf',
    label: 'Capture the Flag',
    shortLabel: 'CTF',
    category: 'objective',
    desc: 'Steal the Crimson Flag and race it back to your Blue pedestal. First to 3.',
    isTeam: true,
    targetScore: 3,
    durationSec: 240,
  },
];

export const GAME_MODE_MAP: Record<GameMode, GameModeSpec> = Object.fromEntries(
  GAME_MODES.map((m) => [m.id, m])
) as Record<GameMode, GameModeSpec>;

export function isTeamMode(mode: GameMode): boolean {
  return GAME_MODE_MAP[mode]?.isTeam ?? false;
}
