import { ControlAction, ControlBindings, ControlConfig } from '../types/game';

const CONTROLS_STORAGE_KEY = 'vectr_controls_v1';

export type ControlCategory = 'movement' | 'combat' | 'loadout';

export interface ControlActionMeta {
  action: ControlAction;
  label: string;
  description: string;
  category: ControlCategory;
}

export const CONTROL_ACTION_META: ControlActionMeta[] = [
  {
    action: 'moveForward',
    label: 'Move Forward',
    description: 'Sprint and push forward across the arena',
    category: 'movement',
  },
  {
    action: 'moveBackward',
    label: 'Move Backward',
    description: 'Backpedal and disengage from firefights',
    category: 'movement',
  },
  {
    action: 'moveLeft',
    label: 'Strafe Left',
    description: 'Sidestep left while maintaining aim',
    category: 'movement',
  },
  {
    action: 'moveRight',
    label: 'Strafe Right',
    description: 'Sidestep right while maintaining aim',
    category: 'movement',
  },
  {
    action: 'jump',
    label: 'Jump',
    description: 'Vault obstacles and chain jump pads',
    category: 'movement',
  },
  {
    action: 'slide',
    label: 'Slide / Crouch Boost',
    description: 'Low-profile high-speed slide burst',
    category: 'movement',
  },
  {
    action: 'fire',
    label: 'Fire / Primary Attack',
    description: 'Shoot weapons, draw bow, or swing melee',
    category: 'combat',
  },
  {
    action: 'aim',
    label: 'Aim (ADS) / Weapon Special',
    description: 'Zoom sights, raise shield, or trigger melee dash',
    category: 'combat',
  },
  {
    action: 'reload',
    label: 'Reload',
    description: 'Refill current weapon magazine',
    category: 'combat',
  },
  {
    action: 'superAttack',
    label: 'Super Special Attack',
    description: 'Unleash charged ultimate move at 100%',
    category: 'combat',
  },
  {
    action: 'inspect',
    label: 'Inspect Weapon',
    description: 'Play 3D weapon inspection animation',
    category: 'combat',
  },
  {
    action: 'slot1',
    label: 'Slot 1 · Primary',
    description: 'Equip your primary weapon',
    category: 'loadout',
  },
  {
    action: 'slot2',
    label: 'Slot 2 · Secondary',
    description: 'Equip your sidearm or secondary weapon',
    category: 'loadout',
  },
  {
    action: 'slot3',
    label: 'Slot 3 · Melee',
    description: 'Equip your melee blade or axe',
    category: 'loadout',
  },
  {
    action: 'slot4',
    label: 'Slot 4 · Utility',
    description: 'Equip your shield, shurikens, or grenades',
    category: 'loadout',
  },
  {
    action: 'chat',
    label: 'Arena Chat',
    description: 'Open in-match arena chat input',
    category: 'loadout',
  },
  {
    action: 'pause',
    label: 'Pause Match',
    description: 'Pause gameplay and open quick menu',
    category: 'loadout',
  },
];

export const DEFAULT_BINDINGS: ControlBindings = {
  moveForward: 'KeyW',
  moveBackward: 'KeyS',
  moveLeft: 'KeyA',
  moveRight: 'KeyD',
  jump: 'Space',
  slide: 'ShiftLeft',
  fire: 'Mouse0',
  aim: 'Mouse2',
  reload: 'KeyR',
  superAttack: 'KeyQ',
  inspect: 'KeyI',
  slot1: 'Digit1',
  slot2: 'Digit2',
  slot3: 'Digit3',
  slot4: 'Digit4',
  chat: 'KeyT',
  pause: 'KeyP',
};

export const DEFAULT_CONTROLS: ControlConfig = {
  bindings: { ...DEFAULT_BINDINGS },
  invertY: false,
  toggleAds: false,
  wheelSwitch: true,
};

export interface ControlPreset {
  id: string;
  label: string;
  bindings: ControlBindings;
}

export const CONTROL_PRESETS: ControlPreset[] = [
  {
    id: 'standard',
    label: 'Standard (WASD)',
    bindings: { ...DEFAULT_BINDINGS },
  },
  {
    id: 'esdf',
    label: 'Competitive (ESDF)',
    bindings: {
      moveForward: 'KeyE',
      moveBackward: 'KeyD',
      moveLeft: 'KeyS',
      moveRight: 'KeyF',
      jump: 'Space',
      slide: 'KeyA',
      fire: 'Mouse0',
      aim: 'Mouse2',
      reload: 'KeyR',
      superAttack: 'KeyW',
      inspect: 'KeyG',
      slot1: 'Digit1',
      slot2: 'Digit2',
      slot3: 'Digit3',
      slot4: 'Digit4',
      chat: 'KeyT',
      pause: 'KeyP',
    },
  },
  {
    id: 'arrows',
    label: 'Left-Handed (Arrows)',
    bindings: {
      moveForward: 'ArrowUp',
      moveBackward: 'ArrowDown',
      moveLeft: 'ArrowLeft',
      moveRight: 'ArrowRight',
      jump: 'ShiftRight',
      slide: 'ControlRight',
      fire: 'Mouse0',
      aim: 'Mouse2',
      reload: 'Numpad0',
      superAttack: 'Enter',
      inspect: 'KeyI',
      slot1: 'Numpad1',
      slot2: 'Numpad2',
      slot3: 'Numpad3',
      slot4: 'Numpad4',
      chat: 'KeyT',
      pause: 'KeyP',
    },
  },
];

export function mouseButtonToCode(button: number): string {
  return `Mouse${button}`;
}

export function formatInputCode(code: string): string {
  if (!code) return 'Unbound';

  switch (code) {
    case 'Mouse0':
      return 'LMB';
    case 'Mouse1':
      return 'MMB';
    case 'Mouse2':
      return 'RMB';
    case 'Mouse3':
      return 'Mouse 4';
    case 'Mouse4':
      return 'Mouse 5';
    case 'Space':
      return 'Space';
    case 'ShiftLeft':
      return 'L-Shift';
    case 'ShiftRight':
      return 'R-Shift';
    case 'ControlLeft':
      return 'L-Ctrl';
    case 'ControlRight':
      return 'R-Ctrl';
    case 'AltLeft':
      return 'L-Alt';
    case 'AltRight':
      return 'R-Alt';
    case 'ArrowUp':
      return 'Up';
    case 'ArrowDown':
      return 'Down';
    case 'ArrowLeft':
      return 'Left';
    case 'ArrowRight':
      return 'Right';
    case 'Backquote':
      return '`';
    case 'Minus':
      return '-';
    case 'Equal':
      return '=';
    case 'BracketLeft':
      return '[';
    case 'BracketRight':
      return ']';
    case 'Backslash':
      return '\\';
    case 'Semicolon':
      return ';';
    case 'Quote':
      return "'";
    case 'Comma':
      return ',';
    case 'Period':
      return '.';
    case 'Slash':
      return '/';
    case 'CapsLock':
      return 'Caps';
    case 'Tab':
      return 'Tab';
    case 'Enter':
      return 'Enter';
    case 'Backspace':
      return 'Bksp';
    default:
      break;
  }

  if (code.startsWith('Key') && code.length === 4) {
    return code.slice(3);
  }
  if (code.startsWith('Digit') && code.length === 6) {
    return code.slice(5);
  }
  if (code.startsWith('Numpad')) {
    return `Num ${code.slice(6)}`;
  }
  if (code.startsWith('Mouse')) {
    const idx = parseInt(code.slice(5), 10);
    return Number.isFinite(idx) ? `Mouse ${idx + 1}` : code;
  }
  return code;
}

export function loadControlConfig(): ControlConfig {
  try {
    const raw = localStorage.getItem(CONTROLS_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_CONTROLS, bindings: { ...DEFAULT_BINDINGS } };
    const parsed = JSON.parse(raw) as Partial<ControlConfig>;
    const nextBindings: ControlBindings = { ...DEFAULT_BINDINGS };
    if (parsed.bindings && typeof parsed.bindings === 'object') {
      for (const meta of CONTROL_ACTION_META) {
        const val = parsed.bindings[meta.action];
        if (typeof val === 'string' && val.length > 0 && val !== 'Escape') {
          nextBindings[meta.action] = val;
        }
      }
    }
    return {
      bindings: nextBindings,
      invertY: Boolean(parsed.invertY),
      toggleAds: Boolean(parsed.toggleAds),
      wheelSwitch:
        typeof parsed.wheelSwitch === 'boolean' ? parsed.wheelSwitch : true,
    };
  } catch {
    return { ...DEFAULT_CONTROLS, bindings: { ...DEFAULT_BINDINGS } };
  }
}

export function saveControlConfig(config: ControlConfig): void {
  try {
    localStorage.setItem(CONTROLS_STORAGE_KEY, JSON.stringify(config));
  } catch {
    // Ignore storage quota / privacy mode errors
  }
}
