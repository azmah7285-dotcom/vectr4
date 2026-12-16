import React, { useState } from 'react';
import { Crosshair, RotateCcw, Sun, Moon, Move, Disc } from 'lucide-react';
import {
  CROSSHAIR_COLORS,
  CROSSHAIR_STYLES,
  DEFAULT_CUSTOMIZATION,
} from '../data/customization';
import type { PlayerCustomization } from '../types/game';

interface CrosshairSettingsPanelProps {
  customization: PlayerCustomization;
  weaponAccentColor?: string;
  onChange: (next: PlayerCustomization) => void;
  compact?: boolean;
}

export const CrosshairSettingsPanel: React.FC<CrosshairSettingsPanelProps> = ({
  customization,
  weaponAccentColor = '#38bdf8',
  onChange,
  compact = false,
}) => {
  const [lightBackdrop, setLightBackdrop] = useState(false);
  const [simulateSpread, setSimulateSpread] = useState(false);

  const update = (partial: Partial<PlayerCustomization>) => {
    onChange({ ...customization, ...partial });
  };

  const resetCrosshair = () => {
    onChange({
      ...customization,
      crosshairStyle: DEFAULT_CUSTOMIZATION.crosshairStyle,
      crosshairColor: DEFAULT_CUSTOMIZATION.crosshairColor,
      crosshairSize: DEFAULT_CUSTOMIZATION.crosshairSize,
      crosshairThickness: DEFAULT_CUSTOMIZATION.crosshairThickness,
      crosshairGap: DEFAULT_CUSTOMIZATION.crosshairGap,
      crosshairOpacity: DEFAULT_CUSTOMIZATION.crosshairOpacity,
      crosshairCenterDot: DEFAULT_CUSTOMIZATION.crosshairCenterDot,
    });
  };

  const resolvedColor =
    customization.crosshairColor === 'weapon'
      ? weaponAccentColor
      : customization.crosshairColor;
  const customHexValue =
    customization.crosshairColor === 'weapon'
      ? weaponAccentColor
      : customization.crosshairColor.startsWith('#')
        ? customization.crosshairColor
        : '#ffffff';

  const opacity = Math.max(0.15, Math.min(1, customization.crosshairOpacity ?? 0.95));
  const thickness = Math.max(1, Math.min(5, customization.crosshairThickness));
  const length = Math.round(12 * customization.crosshairSize);
  const motionSpread = simulateSpread ? 11 : 0;
  const gap = Math.max(
    0,
    (customization.crosshairStyle === 'cross' ? 3 : 8) +
      customization.crosshairGap +
      motionSpread,
  );
  const dotSize = Math.max(2, Math.round(thickness + 1.5));
  const ringRadius = Math.max(9, Math.round(13 * customization.crosshairSize + gap * 0.55));
  const isOutlineDark = !lightBackdrop;
  const shadow = isOutlineDark
    ? '0 0 4px rgba(0,0,0,0.95)'
    : '0 0 2px rgba(0,0,0,0.65)';

  return (
    <div className={compact ? 'space-y-3' : 'space-y-4'}>
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-[11px] font-black uppercase tracking-[0.18em] text-cyan-300">
          <Crosshair className="w-3.5 h-3.5" />
          Crosshair Customization
        </div>
        <button
          type="button"
          onClick={resetCrosshair}
          className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-[10px] font-bold text-slate-300 hover:text-white transition-colors"
        >
          <RotateCcw className="w-3 h-3" />
          Reset
        </button>
      </div>

      {/* Real-time interactive reticle preview */}
      <div className="relative rounded-xl overflow-hidden border border-white/15">
        <div
          className={`relative w-full ${compact ? 'h-28' : 'h-36'} flex items-center justify-center transition-colors duration-200 ${
            lightBackdrop
              ? 'bg-gradient-to-b from-sky-200 via-slate-200 to-amber-100'
              : 'bg-gradient-to-b from-[#0b1322] via-[#101a2e] to-[#080d17]'
          }`}
        >
          {/* Subtle arena horizon silhouette */}
          <div
            className={`absolute inset-x-0 bottom-0 h-1/3 border-t ${
              lightBackdrop
                ? 'bg-slate-400/35 border-slate-500/25'
                : 'bg-cyan-950/25 border-white/10'
            }`}
          />
          <div
            className="absolute inset-0 opacity-20 pointer-events-none"
            style={{
              backgroundImage: lightBackdrop
                ? 'linear-gradient(to right, rgba(15,23,42,0.16) 1px, transparent 1px), linear-gradient(to bottom, rgba(15,23,42,0.16) 1px, transparent 1px)'
                : 'linear-gradient(to right, rgba(148,163,184,0.16) 1px, transparent 1px), linear-gradient(to bottom, rgba(148,163,184,0.16) 1px, transparent 1px)',
              backgroundSize: '20px 20px',
            }}
          />

          {/* Live crosshair reticle */}
          <div
            className="relative flex items-center justify-center transition-all duration-75"
            style={{ opacity }}
          >
            {customization.crosshairStyle === 'circle' && (
              <div
                className="rounded-full transition-all duration-75"
                style={{
                  width: ringRadius * 2,
                  height: ringRadius * 2,
                  border: `${thickness}px solid ${resolvedColor}`,
                  boxShadow: shadow,
                }}
              />
            )}

            {(customization.crosshairStyle === 'classic' ||
              customization.crosshairStyle === 't-shape' ||
              customization.crosshairStyle === 'cross') && (
              <>
                {customization.crosshairStyle !== 't-shape' && (
                  <span
                    className="absolute rounded-full transition-all duration-75"
                    style={{
                      width: thickness,
                      height: length,
                      background: resolvedColor,
                      boxShadow: shadow,
                      transform: `translateY(${-(gap + length / 2)}px)`,
                    }}
                  />
                )}
                <span
                  className="absolute rounded-full transition-all duration-75"
                  style={{
                    width: thickness,
                    height: length,
                    background: resolvedColor,
                    boxShadow: shadow,
                    transform: `translateY(${gap + length / 2}px)`,
                  }}
                />
                <span
                  className="absolute rounded-full transition-all duration-75"
                  style={{
                    width: length,
                    height: thickness,
                    background: resolvedColor,
                    boxShadow: shadow,
                    transform: `translateX(${-(gap + length / 2)}px)`,
                  }}
                />
                <span
                  className="absolute rounded-full transition-all duration-75"
                  style={{
                    width: length,
                    height: thickness,
                    background: resolvedColor,
                    boxShadow: shadow,
                    transform: `translateX(${gap + length / 2}px)`,
                  }}
                />
              </>
            )}

            {(customization.crosshairCenterDot ||
              customization.crosshairStyle === 'dot') && (
              <span
                className="rounded-full"
                style={{
                  width:
                    customization.crosshairStyle === 'dot'
                      ? Math.max(4, Math.round(dotSize * 1.45))
                      : dotSize,
                  height:
                    customization.crosshairStyle === 'dot'
                      ? Math.max(4, Math.round(dotSize * 1.45))
                      : dotSize,
                  background: resolvedColor,
                  boxShadow: shadow,
                }}
              />
            )}
          </div>

          {/* Preview controls */}
          <div className="absolute top-2 left-2 flex items-center gap-1">
            <button
              type="button"
              onClick={() => setLightBackdrop((v) => !v)}
              className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-black/60 hover:bg-black/80 border border-white/15 text-[10px] font-bold text-slate-200 transition-colors"
              title="Toggle light or dark arena background"
            >
              {lightBackdrop ? <Moon className="w-3 h-3" /> : <Sun className="w-3 h-3" />}
              {lightBackdrop ? 'Dark' : 'Light'}
            </button>
            <button
              type="button"
              onClick={() => setSimulateSpread((v) => !v)}
              className={`inline-flex items-center gap-1 px-2 py-1 rounded-md border text-[10px] font-bold transition-colors ${
                simulateSpread
                  ? 'bg-cyan-500/30 border-cyan-400/60 text-cyan-200'
                  : 'bg-black/60 hover:bg-black/80 border-white/15 text-slate-200'
              }`}
              title="Simulate moving spread bloom"
            >
              <Move className="w-3 h-3" />
              {simulateSpread ? 'Moving' : 'Still'}
            </button>
          </div>

          <div className="absolute bottom-1.5 right-2 text-[10px] font-mono font-bold px-1.5 py-0.5 rounded bg-black/55 text-slate-300">
            {Math.round(opacity * 100)}% • {thickness.toFixed(1)}px • gap {customization.crosshairGap}
          </div>
        </div>
      </div>

      {/* Style selector */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between text-[11px] font-bold text-slate-300">
          <span>Reticle Style</span>
          <button
            type="button"
            onClick={() => update({ crosshairCenterDot: !customization.crosshairCenterDot })}
            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[10px] font-bold transition-colors ${
              customization.crosshairCenterDot
                ? 'bg-cyan-500/20 border-cyan-400/50 text-cyan-200'
                : 'bg-white/5 border-white/10 text-slate-400 hover:text-white'
            }`}
          >
            <Disc className="w-3 h-3" />
            Center Dot {customization.crosshairCenterDot ? 'ON' : 'OFF'}
          </button>
        </div>
        <div className="grid grid-cols-5 gap-1.5">
          {CROSSHAIR_STYLES.map((style) => {
            const active = customization.crosshairStyle === style.id;
            return (
              <button
                key={style.id}
                type="button"
                onClick={() => update({ crosshairStyle: style.id })}
                className={`py-1.5 px-1 rounded-lg border text-[10px] font-bold text-center transition-all ${
                  active
                    ? 'bg-cyan-500/20 border-cyan-400 text-cyan-200'
                    : 'bg-white/5 border-white/10 text-slate-300 hover:bg-white/10'
                }`}
              >
                {style.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Color swatches + Custom Color Picker */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between text-[11px] font-bold text-slate-300">
          <span>Crosshair Color</span>
          <span className="font-mono text-[10px] text-slate-400 uppercase">
            {customization.crosshairColor === 'weapon'
              ? 'Match Weapon'
              : customization.crosshairColor}
          </span>
        </div>
        <div className="flex items-center flex-wrap gap-1.5">
          {CROSSHAIR_COLORS.map((c) => {
            const active = customization.crosshairColor === c.value;
            return (
              <button
                key={c.value}
                type="button"
                onClick={() => update({ crosshairColor: c.value })}
                title={c.label}
                className={`h-7 px-2 rounded-lg border text-[10px] font-bold flex items-center gap-1.5 transition-all ${
                  active
                    ? 'border-white bg-white/15 text-white ring-1 ring-white/50'
                    : 'border-white/10 bg-white/5 text-slate-300 hover:bg-white/10'
                }`}
              >
                {c.value === 'weapon' ? (
                  <span
                    className="w-3 h-3 rounded-full border border-white/40"
                    style={{
                      background:
                        'conic-gradient(#38bdf8, #a855f7, #f43f5e, #f59e0b, #38bdf8)',
                    }}
                  />
                ) : (
                  <span
                    className="w-3 h-3 rounded-full border border-white/35"
                    style={{ background: c.value }}
                  />
                )}
                {!compact && <span>{c.label}</span>}
              </button>
            );
          })}

          <label
            className="h-7 px-2 rounded-lg border border-white/15 bg-white/5 hover:bg-white/10 text-[10px] font-bold text-slate-200 flex items-center gap-1.5 cursor-pointer transition-colors"
            title="Pick any custom hex color"
          >
            <input
              type="color"
              value={customHexValue}
              onChange={(e) => update({ crosshairColor: e.target.value })}
              className="w-4 h-4 rounded border-0 bg-transparent cursor-pointer p-0"
            />
            <span>Custom</span>
          </label>
        </div>
      </div>

      {/* Sliders: Thickness, Gap, Opacity, Size */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div className="space-y-1">
          <div className="flex justify-between text-[11px] font-bold text-slate-300">
            <span>Thickness</span>
            <span className="font-mono text-cyan-300">
              {customization.crosshairThickness.toFixed(1)} px
            </span>
          </div>
          <input
            type="range"
            min={1}
            max={5}
            step={0.5}
            value={customization.crosshairThickness}
            onChange={(e) =>
              update({ crosshairThickness: parseFloat(e.target.value) })
            }
            className="w-full accent-cyan-400 cursor-pointer"
          />
        </div>

        <div className="space-y-1">
          <div className="flex justify-between text-[11px] font-bold text-slate-300">
            <span>Gap Size</span>
            <span className="font-mono text-cyan-300">
              {customization.crosshairGap} px
            </span>
          </div>
          <input
            type="range"
            min={-4}
            max={14}
            step={1}
            value={customization.crosshairGap}
            onChange={(e) =>
              update({ crosshairGap: parseInt(e.target.value, 10) })
            }
            className="w-full accent-cyan-400 cursor-pointer"
          />
        </div>

        <div className="space-y-1">
          <div className="flex justify-between text-[11px] font-bold text-slate-300">
            <span>Opacity</span>
            <span className="font-mono text-cyan-300">
              {Math.round(opacity * 100)}%
            </span>
          </div>
          <input
            type="range"
            min={0.15}
            max={1}
            step={0.05}
            value={opacity}
            onChange={(e) =>
              update({ crosshairOpacity: parseFloat(e.target.value) })
            }
            className="w-full accent-cyan-400 cursor-pointer"
          />
        </div>

        <div className="space-y-1">
          <div className="flex justify-between text-[11px] font-bold text-slate-300">
            <span>Line Length</span>
            <span className="font-mono text-cyan-300">
              {Math.round(customization.crosshairSize * 100)}%
            </span>
          </div>
          <input
            type="range"
            min={0.7}
            max={1.6}
            step={0.05}
            value={customization.crosshairSize}
            onChange={(e) =>
              update({ crosshairSize: parseFloat(e.target.value) })
            }
            className="w-full accent-cyan-400 cursor-pointer"
          />
        </div>
      </div>
    </div>
  );
};
