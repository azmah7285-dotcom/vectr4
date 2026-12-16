import { WeaponId } from '../types/game';

export type InspectAudioCue =
  | 'bolt'
  | 'mag'
  | 'cylinder'
  | 'blade'
  | 'whoosh'
  | 'spin'
  | 'knock'
  | 'string'
  | 'shake';

export interface InspectCueEvent {
  at: number; // Normalized progress [0..1]
  cue: InspectAudioCue;
}

export interface InspectPose {
  posX: number;
  posY: number;
  posZ: number;
  rotX: number;
  rotY: number;
  rotZ: number;
  boltPull: number;
  magOffsetX: number;
  magOffsetY: number;
  magOffsetZ: number;
  magRotX: number;
  magRotY: number;
  magRotZ: number;
  spinSpeed: number; // Rad/s for spinPart (minigun Z, shuriken Y)
  bowDraw: number; // 0..1 flex & arrow pull for bow
  dualActive: boolean;
  leftPosX: number;
  leftPosY: number;
  leftPosZ: number;
  leftRotX: number;
  leftRotY: number;
  leftRotZ: number;
  rightPosX: number;
  rightPosY: number;
  rightPosZ: number;
  rightRotX: number;
  rightRotY: number;
  rightRotZ: number;
  env: number;
}

export interface InspectConfig {
  duration: number;
  startCue: InspectAudioCue;
  cues: InspectCueEvent[];
}

export function createEmptyInspectPose(): InspectPose {
  return {
    posX: 0,
    posY: 0,
    posZ: 0,
    rotX: 0,
    rotY: 0,
    rotZ: 0,
    boltPull: 0,
    magOffsetX: 0,
    magOffsetY: 0,
    magOffsetZ: 0,
    magRotX: 0,
    magRotY: 0,
    magRotZ: 0,
    spinSpeed: 0,
    bowDraw: 0,
    dualActive: false,
    leftPosX: 0,
    leftPosY: 0,
    leftPosZ: 0,
    leftRotX: 0,
    leftRotY: 0,
    leftRotZ: 0,
    rightPosX: 0,
    rightPosY: 0,
    rightPosZ: 0,
    rightRotX: 0,
    rightRotY: 0,
    rightRotZ: 0,
    env: 0,
  };
}

export function resetInspectPose(p: InspectPose): void {
  p.posX = 0;
  p.posY = 0;
  p.posZ = 0;
  p.rotX = 0;
  p.rotY = 0;
  p.rotZ = 0;
  p.boltPull = 0;
  p.magOffsetX = 0;
  p.magOffsetY = 0;
  p.magOffsetZ = 0;
  p.magRotX = 0;
  p.magRotY = 0;
  p.magRotZ = 0;
  p.spinSpeed = 0;
  p.bowDraw = 0;
  p.dualActive = false;
  p.leftPosX = 0;
  p.leftPosY = 0;
  p.leftPosZ = 0;
  p.leftRotX = 0;
  p.leftRotY = 0;
  p.leftRotZ = 0;
  p.rightPosX = 0;
  p.rightPosY = 0;
  p.rightPosZ = 0;
  p.rightRotX = 0;
  p.rightRotY = 0;
  p.rightRotZ = 0;
  p.env = 0;
}

const INSPECT_CONFIGS: Record<WeaponId, InspectConfig> = {
  // Primaries (12)
  ak47: {
    duration: 2.75,
    startCue: 'mag',
    cues: [
      { at: 0.24, cue: 'mag' },
      { at: 0.64, cue: 'bolt' },
    ],
  },
  scar: {
    duration: 2.7,
    startCue: 'bolt',
    cues: [
      { at: 0.3, cue: 'bolt' },
      { at: 0.68, cue: 'mag' },
    ],
  },
  smg: {
    duration: 2.25,
    startCue: 'bolt',
    cues: [
      { at: 0.28, cue: 'bolt' },
      { at: 0.56, cue: 'whoosh' },
    ],
  },
  burst: {
    duration: 2.55,
    startCue: 'mag',
    cues: [
      { at: 0.25, cue: 'mag' },
      { at: 0.35, cue: 'mag' },
      { at: 0.45, cue: 'bolt' },
    ],
  },
  lmg: {
    duration: 3.05,
    startCue: 'knock',
    cues: [
      { at: 0.28, cue: 'mag' },
      { at: 0.65, cue: 'bolt' },
    ],
  },
  minigun: {
    duration: 2.9,
    startCue: 'spin',
    cues: [
      { at: 0.24, cue: 'spin' },
      { at: 0.58, cue: 'spin' },
    ],
  },
  shawty: {
    duration: 2.5,
    startCue: 'mag',
    cues: [
      { at: 0.48, cue: 'bolt' },
      { at: 0.66, cue: 'bolt' },
    ],
  },
  sniper: {
    duration: 3.1,
    startCue: 'bolt',
    cues: [
      { at: 0.32, cue: 'bolt' },
      { at: 0.54, cue: 'bolt' },
    ],
  },
  rpg: {
    duration: 2.85,
    startCue: 'whoosh',
    cues: [
      { at: 0.34, cue: 'knock' },
      { at: 0.48, cue: 'knock' },
    ],
  },
  gl: {
    duration: 2.75,
    startCue: 'cylinder',
    cues: [
      { at: 0.26, cue: 'cylinder' },
      { at: 0.46, cue: 'cylinder' },
    ],
  },
  bow: {
    duration: 2.65,
    startCue: 'string',
    cues: [
      { at: 0.28, cue: 'string' },
      { at: 0.68, cue: 'whoosh' },
    ],
  },
  paintball: {
    duration: 2.4,
    startCue: 'shake',
    cues: [
      { at: 0.22, cue: 'shake' },
      { at: 0.4, cue: 'shake' },
      { at: 0.64, cue: 'bolt' },
    ],
  },

  // Secondaries (5)
  pistol: {
    duration: 2.25,
    startCue: 'bolt',
    cues: [{ at: 0.32, cue: 'bolt' }],
  },
  revolver: {
    duration: 2.75,
    startCue: 'cylinder',
    cues: [
      { at: 0.24, cue: 'cylinder' },
      { at: 0.64, cue: 'bolt' },
      { at: 0.78, cue: 'whoosh' },
    ],
  },
  deagle: {
    duration: 2.65,
    startCue: 'bolt',
    cues: [
      { at: 0.34, cue: 'bolt' },
      { at: 0.68, cue: 'mag' },
    ],
  },
  duals: {
    duration: 2.55,
    startCue: 'whoosh',
    cues: [
      { at: 0.32, cue: 'whoosh' },
      { at: 0.62, cue: 'bolt' },
    ],
  },
  uzi: {
    duration: 2.2,
    startCue: 'mag',
    cues: [
      { at: 0.26, cue: 'mag' },
      { at: 0.52, cue: 'bolt' },
      { at: 0.66, cue: 'bolt' },
    ],
  },

  // Melee (5)
  katana: {
    duration: 2.85,
    startCue: 'blade',
    cues: [
      { at: 0.34, cue: 'blade' },
      { at: 0.68, cue: 'whoosh' },
    ],
  },
  karambit: {
    duration: 2.4,
    startCue: 'blade',
    cues: [
      { at: 0.26, cue: 'whoosh' },
      { at: 0.54, cue: 'blade' },
    ],
  },
  scythe: {
    duration: 2.95,
    startCue: 'whoosh',
    cues: [
      { at: 0.34, cue: 'blade' },
      { at: 0.66, cue: 'whoosh' },
    ],
  },
  doublescythe: {
    duration: 2.85,
    startCue: 'blade',
    cues: [
      { at: 0.3, cue: 'blade' },
      { at: 0.56, cue: 'whoosh' },
    ],
  },
  waraxe: {
    duration: 2.95,
    startCue: 'whoosh',
    cues: [
      { at: 0.42, cue: 'whoosh' },
      { at: 0.72, cue: 'knock' },
    ],
  },

  // Utility (5)
  shield: {
    duration: 2.45,
    startCue: 'knock',
    cues: [
      { at: 0.34, cue: 'knock' },
      { at: 0.52, cue: 'knock' },
    ],
  },
  shuriken: {
    duration: 2.4,
    startCue: 'spin',
    cues: [
      { at: 0.36, cue: 'whoosh' },
      { at: 0.68, cue: 'blade' },
    ],
  },
  frag: {
    duration: 2.45,
    startCue: 'mag',
    cues: [
      { at: 0.24, cue: 'mag' },
      { at: 0.5, cue: 'whoosh' },
    ],
  },
  flashbang: {
    duration: 2.35,
    startCue: 'mag',
    cues: [
      { at: 0.44, cue: 'whoosh' },
      { at: 0.68, cue: 'mag' },
    ],
  },
  smoke: {
    duration: 2.35,
    startCue: 'shake',
    cues: [
      { at: 0.2, cue: 'shake' },
      { at: 0.38, cue: 'shake' },
      { at: 0.62, cue: 'whoosh' },
    ],
  },
};

export function getInspectConfig(weaponId: WeaponId): InspectConfig {
  return INSPECT_CONFIGS[weaponId];
}

function clamp01(x: number): number {
  return x < 0 ? 0 : x > 1 ? 1 : x;
}

function smooth(x: number): number {
  const c = clamp01(x);
  return c * c * (3 - 2 * c);
}

function pulse(u: number, start: number, end: number): number {
  if (u <= start || u >= end) return 0;
  return Math.sin(((u - start) / (end - start)) * Math.PI);
}

function windowSmooth(u: number, inStart: number, inEnd: number, outStart: number, outEnd: number): number {
  return Math.min(smooth((u - inStart) / (inEnd - inStart)), smooth((outEnd - u) / (outEnd - outStart)));
}

/**
 * Evaluates a unique, zero-allocation 3D inspection pose for every weapon at
 * normalized progress `u` in [0, 1].
 */
export function evaluateWeaponInspect(
  weaponId: WeaponId,
  u: number,
  baseHipX: number,
  out: InspectPose
): void {
  resetInspectPose(out);

  const env = Math.min(smooth(u / 0.14), smooth((1 - u) / 0.16));
  out.env = env;

  switch (weaponId) {
    // =========================================================================
    // PRIMARIES (12)
    // =========================================================================
    case 'ak47': {
      // Classic curved-mag rock check + right-side charging handle pull
      const magPeek = windowSmooth(u, 0.16, 0.25, 0.36, 0.45);
      const flip = smooth((u - 0.46) / 0.18);
      const bolt = pulse(u, 0.62, 0.78);
      out.posX = env * (-baseHipX * 0.58 + flip * 0.03);
      out.posY = env * (0.068 - magPeek * 0.015 + Math.sin(u * Math.PI * 2) * 0.01);
      out.posZ = env * (0.065 + bolt * 0.025);
      out.rotX = env * (0.22 - magPeek * 0.14 + bolt * 0.14);
      out.rotY = env * (0.86 * (1 - flip) + -0.84 * flip);
      out.rotZ = env * (0.42 * (1 - flip) + -0.52 * flip - magPeek * 0.18);
      out.magOffsetY = -magPeek * 0.075;
      out.magOffsetZ = magPeek * 0.025;
      out.magRotX = magPeek * 0.32;
      out.boltPull = bolt * 0.078;
      break;
    }

    case 'scar': {
      // Tactical high-rail presentation + left-side charging handle snap + right showcase
      const bolt = pulse(u, 0.26, 0.42);
      const flip = smooth((u - 0.48) / 0.2);
      out.posX = env * (-baseHipX * 0.62);
      out.posY = env * (0.085 - bolt * 0.014);
      out.posZ = env * (0.075 + bolt * 0.02);
      out.rotX = env * (0.08 + Math.sin(u * Math.PI) * 0.12 - bolt * 0.08);
      out.rotY = env * (1.12 * (1 - flip) + -0.72 * flip);
      out.rotZ = env * (0.18 * (1 - flip) + -0.34 * flip);
      out.boltPull = bolt * 0.07;
      out.magOffsetY = -pulse(u, 0.66, 0.78) * 0.025;
      break;
    }

    case 'smg': {
      // Fast agile slap-check + crisp wrist barrel-roll flourish
      const slap = pulse(u, 0.24, 0.38);
      const roll = smooth((u - 0.48) / 0.34) * Math.PI * 2;
      out.posX = env * (-baseHipX * 0.54);
      out.posY = env * (0.075 + slap * 0.028);
      out.posZ = env * (0.085 - slap * 0.02);
      out.rotX = env * (0.16 + slap * 0.22);
      out.rotY = env * (0.78 - smooth((u - 0.42) / 0.24) * 1.15);
      out.rotZ = env * 0.25 + roll;
      out.boltPull = slap * 0.068;
      break;
    }

    case 'burst': {
      // 3-click burst fire-selector check + optic tilt + crisp bolt peek
      const click1 = pulse(u, 0.22, 0.3);
      const click2 = pulse(u, 0.32, 0.4);
      const click3 = pulse(u, 0.42, 0.54);
      const flip = smooth((u - 0.56) / 0.2);
      const clicks = click1 + click2 + click3;
      out.posX = env * (-baseHipX * 0.58);
      out.posY = env * (0.078 + clicks * 0.012);
      out.posZ = env * 0.07;
      out.rotX = env * (0.28 - flip * 0.16 + clicks * 0.07);
      out.rotY = env * (0.72 * (1 - flip) + -0.88 * flip);
      out.rotZ = env * (0.58 * (1 - flip) + -0.42 * flip - clicks * 0.14);
      out.boltPull = click3 * 0.06;
      break;
    }

    case 'lmg': {
      // Heavy 75-rd box-mag weight heft + top feed-tray & bolt inspection
      const heft = pulse(u, 0.18, 0.42);
      const flip = smooth((u - 0.46) / 0.22);
      const bolt = pulse(u, 0.64, 0.8);
      out.posX = env * (-baseHipX * 0.48);
      out.posY = env * (0.045 - heft * 0.045 + Math.sin(u * Math.PI * 2) * 0.014);
      out.posZ = env * (0.04 + bolt * 0.03);
      out.rotX = env * (0.14 + heft * 0.24 - bolt * 0.12);
      out.rotY = env * (0.68 * (1 - flip) + -0.58 * flip);
      out.rotZ = env * (0.34 * (1 - flip) + -0.44 * flip);
      out.magOffsetY = -heft * 0.035;
      out.magRotZ = heft * 0.14;
      out.boltPull = bolt * 0.075;
      break;
    }

    case 'minigun': {
      // Brace chassis, elevate rotary barrels across view, dramatic test rev-up with vibration
      const rev = windowSmooth(u, 0.2, 0.44, 0.62, 0.84);
      const vib = rev * Math.sin(u * Math.PI * 46);
      out.posX = env * (-baseHipX * 0.42) + vib * 0.005;
      out.posY = env * (0.095 + rev * 0.025) + vib * 0.004;
      out.posZ = env * (0.05 - rev * 0.03);
      out.rotX = env * (0.28 + rev * 0.14);
      out.rotY = env * (0.52 - smooth((u - 0.55) / 0.28) * 0.35);
      out.rotZ = env * (-0.22 + rev * 0.18) + vib * 0.03;
      out.spinSpeed = 4.5 + rev * 30;
      break;
    }

    case 'shawty': {
      // Side-saddle shell showcase followed by authoritative slow pump-action rack
      const flip = smooth((u - 0.38) / 0.16);
      const pump = pulse(u, 0.5, 0.74);
      out.posX = env * (-baseHipX * 0.55);
      out.posY = env * (0.06 + pump * 0.025);
      out.posZ = env * (0.065 + pump * 0.045);
      out.rotX = env * (0.16 * (1 - flip) + (0.32 - pump * 0.22) * flip);
      out.rotY = env * (1.02 * (1 - flip) + -0.42 * flip);
      out.rotZ = env * (0.52 * (1 - flip) + -0.36 * flip);
      out.boltPull = pump * 0.105;
      break;
    }

    case 'sniper': {
      // Slow poised optic glint sweep + deliberate bolt-lift chamber check
      const boltOpen = windowSmooth(u, 0.3, 0.4, 0.5, 0.6);
      const flip = smooth((u - 0.62) / 0.2);
      out.posX = env * (-baseHipX * 0.6);
      out.posY = env * (0.075 - boltOpen * 0.015);
      out.posZ = env * (0.055 + boltOpen * 0.02);
      out.rotX = env * (0.12 + Math.sin(u * Math.PI) * 0.14 + boltOpen * 0.1);
      out.rotY = env * (0.94 * (1 - flip) + -0.82 * flip);
      out.rotZ = env * (0.38 * (1 - flip) + -0.46 * flip - boltOpen * 0.22);
      out.boltPull = boltOpen * 0.095;
      break;
    }

    case 'rpg': {
      // Swing tube forward-left to inspect protruding rocket warhead + double warhead tap
      const tap1 = pulse(u, 0.32, 0.42);
      const tap2 = pulse(u, 0.46, 0.56);
      const taps = tap1 + tap2;
      const rearCheck = smooth((u - 0.58) / 0.2);
      out.posX = env * (-baseHipX * 0.52);
      out.posY = env * (0.055 + taps * 0.016);
      out.posZ = env * (0.08 - taps * 0.02);
      out.rotX = env * (0.24 - rearCheck * 0.32 + taps * 0.08);
      out.rotY = env * (0.95 - rearCheck * 1.45);
      out.rotZ = env * (0.28 - rearCheck * 0.52);
      out.magOffsetZ = taps * 0.032;
      out.magRotX = taps * 0.14;
      break;
    }

    case 'gl': {
      // Tilt breech diagonally + indexed 6-chamber revolving drum spin
      const spinWindow = smooth((u - 0.22) / 0.46);
      const flip = smooth((u - 0.62) / 0.2);
      const indexedSpin =
        spinWindow * Math.PI * 2 + Math.sin(spinWindow * Math.PI * 12) * 0.06;
      out.posX = env * (-baseHipX * 0.55);
      out.posY = env * (0.072 + Math.sin(u * Math.PI * 2) * 0.012);
      out.posZ = env * 0.065;
      out.rotX = env * (0.26 - flip * 0.14);
      out.rotY = env * (0.88 * (1 - flip) + -0.76 * flip);
      out.rotZ = env * (0.48 * (1 - flip) + -0.45 * flip);
      out.magRotZ = indexedSpin;
      break;
    }

    case 'bow': {
      // Raise bow center, pull taut half-draw test (flexing limbs & arrow), ease off, admire riser
      const draw = windowSmooth(u, 0.22, 0.44, 0.58, 0.72);
      const admire = smooth((u - 0.68) / 0.18);
      out.posX = env * (-baseHipX * 0.58);
      out.posY = env * (0.06 + draw * 0.025);
      out.posZ = env * (0.05 - draw * 0.045);
      out.rotX = env * (0.1 + draw * 0.08);
      out.rotY = env * (0.42 - draw * 0.38 - admire * 0.65);
      out.rotZ = env * (0.26 - draw * 0.22 + admire * 0.42);
      out.bowDraw = draw * 0.78;
      break;
    }

    case 'paintball': {
      // Double energetic hopper shake + rear HPA air-tank glance & bolt check
      const shakeEnv = windowSmooth(u, 0.16, 0.22, 0.46, 0.52);
      const shake = shakeEnv * Math.sin(u * Math.PI * 18);
      const tankCheck = smooth((u - 0.52) / 0.2);
      const bolt = pulse(u, 0.62, 0.76);
      out.posX = env * (-baseHipX * 0.52) + shake * 0.036;
      out.posY = env * (0.07 + Math.abs(shake) * 0.02);
      out.posZ = env * 0.06;
      out.rotX = env * (0.16 + tankCheck * 0.28);
      out.rotY = env * (0.42 * (1 - tankCheck) + -0.92 * tankCheck);
      out.rotZ = env * (-0.15 * tankCheck) + shake * 0.36;
      out.boltPull = bolt * 0.055;
      break;
    }

    // =========================================================================
    // SECONDARIES (5)
    // =========================================================================
    case 'pistol': {
      // Crisp tactical slide press-check + close-up dual-flank look
      const press = pulse(u, 0.26, 0.46);
      const flip = smooth((u - 0.5) / 0.2);
      out.posX = env * (-baseHipX * 0.62);
      out.posY = env * (0.075 - press * 0.01);
      out.posZ = env * (0.095 + press * 0.018);
      out.rotX = env * (0.24 + press * 0.12 - flip * 0.12);
      out.rotY = env * (0.88 * (1 - flip) + -0.82 * flip);
      out.rotZ = env * (0.42 * (1 - flip) + -0.46 * flip);
      out.boltPull = press * 0.052;
      break;
    }

    case 'revolver': {
      // Swing cylinder out left -> rapid free-spin -> cowboy wrist-snap shut -> trigger-guard twirl
      const cylOut = windowSmooth(u, 0.16, 0.24, 0.6, 0.67);
      const spinPhase = smooth((u - 0.22) / 0.4);
      const snap = pulse(u, 0.62, 0.72);
      const twirl = smooth((u - 0.74) / 0.2) * Math.PI * 2;
      out.posX = env * (-baseHipX * 0.58);
      out.posY = env * (0.072 + snap * 0.025 + pulse(u, 0.74, 0.94) * 0.03);
      out.posZ = env * 0.085;
      out.rotX = env * (0.22 - snap * 0.14) - twirl;
      out.rotY = env * (0.72 * (1 - smooth((u - 0.66) / 0.14)));
      out.rotZ = env * (-0.58 * cylOut + snap * 0.85);
      out.magOffsetX = -cylOut * 0.072;
      out.magOffsetY = -cylOut * 0.02;
      out.magRotZ = cylOut * 0.65 + spinPhase * Math.PI * 10;
      break;
    }

    case 'deagle': {
      // Dramatic heavy hand-cannon raise, full slow slide rack, chrome light sweep
      const rack = pulse(u, 0.28, 0.5);
      const sweep = smooth((u - 0.52) / 0.24);
      out.posX = env * (-baseHipX * 0.56);
      out.posY = env * (0.082 - rack * 0.022);
      out.posZ = env * (0.09 + rack * 0.032);
      out.rotX = env * (0.3 - rack * 0.18);
      out.rotY = env * (0.98 * (1 - sweep) + -0.92 * sweep);
      out.rotZ = env * (0.48 * (1 - sweep) + -0.54 * sweep);
      out.boltPull = rack * 0.078;
      break;
    }

    case 'duals': {
      // Counter-rotating gunfighter spins + brief X-cross muzzle salute + flare back
      out.dualActive = true;
      const spin = smooth((u - 0.14) / 0.42) * Math.PI * 2;
      const cross = windowSmooth(u, 0.54, 0.64, 0.74, 0.86);
      out.posY = env * 0.055;
      out.posZ = env * 0.065;
      out.rotX = env * 0.12;
      out.leftPosX = env * 0.06 + cross * 0.07;
      out.leftPosY = env * 0.03 + cross * 0.02;
      out.leftPosZ = env * 0.04;
      out.leftRotX = spin + cross * 0.25;
      out.leftRotY = env * 0.55 - cross * 1.05;
      out.leftRotZ = -cross * 0.42;

      out.rightPosX = -(env * 0.06 + cross * 0.07);
      out.rightPosY = env * 0.03 + cross * 0.02;
      out.rightPosZ = env * 0.04;
      out.rightRotX = -spin + cross * 0.25;
      out.rightRotY = -(env * 0.55 - cross * 1.05);
      out.rightRotZ = cross * 0.42;
      break;
    }

    case 'uzi': {
      // Sideways gang tilt + extended stick-mag tap + double rapid top-bolt zip
      const magTap = pulse(u, 0.22, 0.36);
      const zip1 = pulse(u, 0.48, 0.6);
      const zip2 = pulse(u, 0.62, 0.74);
      const zips = zip1 + zip2;
      out.posX = env * (-baseHipX * 0.56);
      out.posY = env * (0.065 + magTap * 0.024);
      out.posZ = env * (0.085 + zips * 0.015);
      out.rotX = env * (0.2 + magTap * 0.14);
      out.rotY = env * (0.82 - smooth((u - 0.44) / 0.22) * 1.15);
      out.rotZ = env * (1.12 - smooth((u - 0.44) / 0.22) * 1.65);
      out.magOffsetY = magTap * 0.026;
      out.boltPull = zips * 0.062;
      break;
    }

    // =========================================================================
    // MELEE (5)
    // =========================================================================
    case 'katana': {
      // Iaido horizontal blade sighting (glide edge past eye) + crisp chiburi flick
      const glide = smooth((u - 0.16) / 0.44);
      const chiburi = pulse(u, 0.66, 0.84);
      out.posX = env * (-baseHipX * 0.75 + glide * 0.22 + chiburi * 0.14);
      out.posY = env * (0.09 - chiburi * 0.08);
      out.posZ = env * (0.075 - chiburi * 0.05);
      out.rotX = env * (0.28 + Math.sin(glide * Math.PI) * 0.16 - chiburi * 0.85);
      out.rotY = env * (1.28 - glide * 0.72 - chiburi * 0.95);
      out.rotZ = env * (1.18 - glide * 0.28 - chiburi * 1.45);
      break;
    }

    case 'karambit': {
      // Iconic continuous 3-revolution finger-ring karambit whirl & crisp reverse-grip catch
      const spin = smooth(Math.min(1, u / 0.84)) * Math.PI * 6;
      const orbit = Math.sin(u * Math.PI * 6) * env;
      const catchSnap = pulse(u, 0.82, 0.94);
      out.posX = env * (-baseHipX * 0.64) + orbit * 0.018;
      out.posY = env * (0.085 + catchSnap * 0.022) + Math.cos(u * Math.PI * 6) * env * 0.014;
      out.posZ = env * (0.09 - catchSnap * 0.025);
      out.rotX = env * (0.24 - catchSnap * 0.22);
      out.rotY = env * (0.72 + Math.sin(u * Math.PI) * 0.26);
      out.rotZ = spin;
      break;
    }

    case 'scythe': {
      // Sweeping 360° diagonal reaper figure-8 twirl + dramatic crescent-blade showcase
      const twirl = smooth((u - 0.12) / 0.44) * Math.PI * 2;
      const pose = windowSmooth(u, 0.52, 0.64, 0.78, 0.9);
      out.posX = env * (-baseHipX * 0.62) + Math.sin(twirl) * env * 0.07;
      out.posY = env * (0.075 + pose * 0.03) + Math.cos(twirl) * env * 0.03;
      out.posZ = env * (0.07 + pose * 0.04);
      out.rotX = env * (0.24 + Math.sin(twirl) * 0.45 - pose * 0.12);
      out.rotY = env * (0.45 - pose * 1.15) + twirl;
      out.rotZ = env * (0.35 + pose * 0.45) + Math.sin(twirl) * 0.65;
      break;
    }

    case 'doublescythe': {
      // Crossed twin crescents in X-lock salute -> rapid outward counter-spins -> twin guard
      out.dualActive = true;
      const xLock = windowSmooth(u, 0.14, 0.26, 0.42, 0.5);
      const spin = smooth((u - 0.48) / 0.36) * Math.PI * 2;
      out.posY = env * 0.05;
      out.posZ = env * 0.05;
      out.rotX = env * 0.15;

      out.leftPosX = -0.22 + xLock * 0.14 + (1 - xLock) * env * 0.06;
      out.leftPosY = env * 0.04 + xLock * 0.03;
      out.leftPosZ = env * 0.05;
      out.leftRotX = env * 0.24 - xLock * 0.35;
      out.leftRotY = env * 0.42 + xLock * 0.55 + spin;
      out.leftRotZ = 0.08 - xLock * 0.78 + env * 0.22;

      out.rightPosX = 0.22 - xLock * 0.14 - (1 - xLock) * env * 0.06;
      out.rightPosY = env * 0.04 + xLock * 0.03;
      out.rightPosZ = env * 0.05;
      out.rightRotX = env * 0.24 - xLock * 0.35;
      out.rightRotY = -(env * 0.42 + xLock * 0.55 + spin);
      out.rightRotZ = -0.08 + xLock * 0.78 - env * 0.22;
      break;
    }

    case 'waraxe': {
      // Broad blade admiration -> heavy vertical end-over-end toss flip -> weighty catch dip
      const admire = windowSmooth(u, 0.12, 0.24, 0.36, 0.44);
      const flipPhase = smooth((u - 0.4) / 0.32);
      const tossArc = pulse(u, 0.4, 0.72);
      const catchDip = pulse(u, 0.7, 0.88);
      out.posX = env * (-baseHipX * 0.55);
      out.posY = env * 0.06 + tossArc * 0.13 - catchDip * 0.075;
      out.posZ = env * 0.06 - tossArc * 0.03;
      out.rotX = env * (0.22 - catchDip * 0.24) - flipPhase * Math.PI * 2;
      out.rotY = env * (0.92 * admire + 0.22 * (1 - admire));
      out.rotZ = env * (0.48 * admire - catchDip * 0.16);
      break;
    }

    // =========================================================================
    // UTILITY (5)
    // =========================================================================
    case 'shield': {
      // Swing armor open -> double metallic knuckle-knock test -> visor tilt check
      const knock1 = pulse(u, 0.32, 0.44);
      const knock2 = pulse(u, 0.5, 0.62);
      const knocks = knock1 + knock2;
      const visorPeek = windowSmooth(u, 0.64, 0.74, 0.82, 0.92);
      out.posX = env * (-baseHipX * 0.38);
      out.posY = env * (0.045 + visorPeek * 0.04);
      out.posZ = env * (0.05 - knocks * 0.035);
      out.rotX = env * (0.14 - knocks * 0.12 + visorPeek * 0.16);
      out.rotY = env * (0.58 - visorPeek * 0.42);
      out.rotZ = env * (-0.18 + knocks * 0.12 + visorPeek * 0.14);
      break;
    }

    case 'shuriken': {
      // Blistering fingertip whirl + playful vertical flip-toss + crisp catch
      const tossArc = pulse(u, 0.34, 0.68);
      const flip = smooth((u - 0.34) / 0.34) * Math.PI * 2;
      const catchDip = pulse(u, 0.66, 0.8);
      out.posX = env * (-baseHipX * 0.62);
      out.posY = env * 0.085 + tossArc * 0.16 - catchDip * 0.045;
      out.posZ = env * (0.09 - tossArc * 0.03);
      out.rotX = env * 0.46 + flip;
      out.rotY = env * 0.35;
      out.rotZ = env * Math.sin(u * Math.PI * 2) * 0.25;
      out.spinSpeed = 28 + tossArc * 18;
      break;
    }

    case 'frag': {
      // Pin-ring inspection wiggle + upward somersault lob-toss + cushioned palm catch
      const wiggle = windowSmooth(u, 0.18, 0.24, 0.36, 0.42) * Math.sin(u * Math.PI * 24);
      const tossArc = pulse(u, 0.46, 0.76);
      const flip = smooth((u - 0.46) / 0.3) * Math.PI * 2;
      const catchDip = pulse(u, 0.74, 0.88);
      out.posX = env * (-baseHipX * 0.64);
      out.posY = env * 0.08 + tossArc * 0.18 - catchDip * 0.055;
      out.posZ = env * (0.1 - tossArc * 0.02);
      out.rotX = env * 0.26 - flip;
      out.rotY = env * 0.65 + wiggle * 0.18;
      out.rotZ = env * 0.22 + wiggle * 0.26;
      break;
    }

    case 'flashbang': {
      // Horizontal vent-port inspection + sleek 2-revolution baton twirl
      const twirl = smooth((u - 0.42) / 0.38) * Math.PI * 4;
      const sideHold = windowSmooth(u, 0.14, 0.24, 0.38, 0.46);
      out.posX = env * (-baseHipX * 0.62);
      out.posY = env * (0.085 + pulse(u, 0.42, 0.8) * 0.035);
      out.posZ = env * 0.095;
      out.rotX = env * (0.32 * sideHold + 0.14);
      out.rotY = env * (0.85 * sideHold + 0.3 * (1 - sideHold));
      out.rotZ = env * (1.25 * sideHold) + twirl;
      break;
    }

    case 'smoke': {
      // Double chemical-charge canister shake + valve tilt + neat end-over-end palm flip
      const shakeEnv = windowSmooth(u, 0.14, 0.2, 0.44, 0.5);
      const shake = shakeEnv * Math.sin(u * Math.PI * 16);
      const flipArc = pulse(u, 0.58, 0.84);
      const flip = smooth((u - 0.58) / 0.26) * Math.PI * 2;
      out.posX = env * (-baseHipX * 0.6);
      out.posY = env * 0.075 + shake * 0.045 + flipArc * 0.12;
      out.posZ = env * 0.09;
      out.rotX = env * (0.28 + shake * 0.16) + flip;
      out.rotY = env * 0.52;
      out.rotZ = env * (0.25 - shake * 0.14);
      break;
    }
  }
}
