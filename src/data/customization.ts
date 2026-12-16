import {
  CrosshairStyle,
  PlayerCustomization,
  PlayerEmblemId,
} from '../types/game';

const STORAGE_KEY = 'vectr_player_customization_v1';

export const DEFAULT_CUSTOMIZATION: PlayerCustomization = {
  callsign: 'You',
  emblemId: 'crosshair',
  accentColor: '#f59e0b',
  crosshairStyle: 'classic',
  crosshairColor: 'weapon',
  crosshairSize: 1.0,
  crosshairThickness: 2,
  crosshairGap: 0,
  crosshairOpacity: 0.95,
  crosshairCenterDot: true,
  hitmarkerColor: '#ffffff',
  tracerColor: 'weapon',
};

export const EMBLEM_OPTIONS: Array<{ id: PlayerEmblemId; label: string }> = [
  { id: 'crosshair', label: 'Marksman' },
  { id: 'skull', label: 'Reaper' },
  { id: 'flame', label: 'Blaze' },
  { id: 'crown', label: 'Monarch' },
  { id: 'zap', label: 'Volt' },
  { id: 'shield', label: 'Vanguard' },
  { id: 'star', label: 'Apex' },
  { id: 'swords', label: 'Duelist' },
];

export const ACCENT_PRESETS: Array<{ label: string; hex: string }> = [
  { label: 'Amber', hex: '#f59e0b' },
  { label: 'Cyan', hex: '#38bdf8' },
  { label: 'Crimson', hex: '#f43f5e' },
  { label: 'Emerald', hex: '#34d399' },
  { label: 'Violet', hex: '#a855f7' },
  { label: 'Lime', hex: '#a3e635' },
  { label: 'Gold', hex: '#facc15' },
  { label: 'Frost', hex: '#f8fafc' },
];

export const CROSSHAIR_STYLES: Array<{
  id: CrosshairStyle;
  label: string;
  desc: string;
}> = [
  { id: 'classic', label: 'Classic', desc: '4-prong dynamic reticle' },
  { id: 't-shape', label: 'T-Shape', desc: 'Open top sightline' },
  { id: 'dot', label: 'Dot Only', desc: 'Minimal precision center' },
  { id: 'circle', label: 'Ring', desc: 'Dynamic arena ring' },
  { id: 'cross', label: 'Plus', desc: 'Tight fixed cross' },
];

export const CROSSHAIR_COLORS: Array<{ label: string; value: string }> = [
  { label: 'Weapon', value: 'weapon' },
  { label: 'White', value: '#ffffff' },
  { label: 'Cyan', value: '#22d3ee' },
  { label: 'Lime', value: '#a3e635' },
  { label: 'Amber', value: '#f59e0b' },
  { label: 'Crimson', value: '#f43f5e' },
  { label: 'Violet', value: '#c084fc' },
];

export const HITMARKER_COLORS: Array<{ label: string; value: string }> = [
  { label: 'White', value: '#ffffff' },
  { label: 'Crimson', value: '#f43f5e' },
  { label: 'Cyan', value: '#38bdf8' },
  { label: 'Lime', value: '#a3e635' },
  { label: 'Gold', value: '#facc15' },
  { label: 'Violet', value: '#c084fc' },
];

export const TRACER_COLORS: Array<{ label: string; value: string }> = [
  { label: 'Match Weapon', value: 'weapon' },
  { label: 'Cyber Cyan', value: '#22d3ee' },
  { label: 'Crimson', value: '#f43f5e' },
  { label: 'Solar Gold', value: '#facc15' },
  { label: 'Toxic Lime', value: '#a3e635' },
  { label: 'Hyper Violet', value: '#a855f7' },
  { label: 'Hot Pink', value: '#ec4899' },
  { label: 'Arctic White', value: '#f8fafc' },
];

export function sanitizeCallsign(raw: string): string {
  const cleaned = raw.replace(/[^\w\s-]/g, '').trim().slice(0, 16);
  return cleaned.length > 0 ? cleaned : 'You';
}

export function cssHexToNumber(hex: string, fallback: number): number {
  if (!hex || hex === 'weapon') return fallback;
  const parsed = parseInt(hex.replace('#', ''), 16);
  return Number.isFinite(parsed) ? parsed : fallback;
}

export function loadPlayerCustomization(): PlayerCustomization {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_CUSTOMIZATION };
    const parsed = JSON.parse(raw) as Partial<PlayerCustomization>;
    const validStyle = CROSSHAIR_STYLES.some((s) => s.id === parsed.crosshairStyle)
      ? (parsed.crosshairStyle as CrosshairStyle)
      : DEFAULT_CUSTOMIZATION.crosshairStyle;
    const validEmblem = EMBLEM_OPTIONS.some((e) => e.id === parsed.emblemId)
      ? (parsed.emblemId as PlayerEmblemId)
      : DEFAULT_CUSTOMIZATION.emblemId;

    return {
      callsign:
        typeof parsed.callsign === 'string'
          ? sanitizeCallsign(parsed.callsign)
          : DEFAULT_CUSTOMIZATION.callsign,
      emblemId: validEmblem,
      accentColor:
        typeof parsed.accentColor === 'string' && parsed.accentColor.startsWith('#')
          ? parsed.accentColor
          : DEFAULT_CUSTOMIZATION.accentColor,
      crosshairStyle: validStyle,
      crosshairColor:
        typeof parsed.crosshairColor === 'string'
          ? parsed.crosshairColor
          : DEFAULT_CUSTOMIZATION.crosshairColor,
      crosshairSize:
        typeof parsed.crosshairSize === 'number'
          ? Math.max(0.7, Math.min(1.6, parsed.crosshairSize))
          : DEFAULT_CUSTOMIZATION.crosshairSize,
      crosshairThickness:
        typeof parsed.crosshairThickness === 'number'
          ? Math.max(1, Math.min(5, parsed.crosshairThickness))
          : DEFAULT_CUSTOMIZATION.crosshairThickness,
      crosshairGap:
        typeof parsed.crosshairGap === 'number'
          ? Math.max(-4, Math.min(14, parsed.crosshairGap))
          : DEFAULT_CUSTOMIZATION.crosshairGap,
      crosshairOpacity:
        typeof parsed.crosshairOpacity === 'number'
          ? Math.max(0.15, Math.min(1, parsed.crosshairOpacity))
          : DEFAULT_CUSTOMIZATION.crosshairOpacity,
      crosshairCenterDot:
        typeof parsed.crosshairCenterDot === 'boolean'
          ? parsed.crosshairCenterDot
          : DEFAULT_CUSTOMIZATION.crosshairCenterDot,
      hitmarkerColor:
        typeof parsed.hitmarkerColor === 'string' && parsed.hitmarkerColor.startsWith('#')
          ? parsed.hitmarkerColor
          : DEFAULT_CUSTOMIZATION.hitmarkerColor,
      tracerColor:
        typeof parsed.tracerColor === 'string'
          ? parsed.tracerColor
          : DEFAULT_CUSTOMIZATION.tracerColor,
    };
  } catch {
    return { ...DEFAULT_CUSTOMIZATION };
  }
}

export function savePlayerCustomization(config: PlayerCustomization): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(config));
  } catch {
    // Ignore storage quota errors
  }
}
