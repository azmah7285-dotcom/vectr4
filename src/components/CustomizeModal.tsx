import React from 'react';
import { Check, RotateCcw, Sparkles, User, X } from 'lucide-react';
import {
  ACCENT_PRESETS,
  DEFAULT_CUSTOMIZATION,
  EMBLEM_OPTIONS,
  HITMARKER_COLORS,
  sanitizeCallsign,
  TRACER_COLORS,
} from '../data/customization';
import { PlayerCustomization } from '../types/game';
import { CrosshairSettingsPanel } from './CrosshairSettingsPanel';
import { PlayerEmblemIcon } from './PlayerEmblemIcon';

interface CustomizeModalProps {
  open: boolean;
  customization: PlayerCustomization;
  onUpdate: (next: PlayerCustomization) => void;
  onClose: () => void;
}

export const CustomizeModal: React.FC<CustomizeModalProps> = ({
  open,
  customization,
  onUpdate,
  onClose,
}) => {
  if (!open) return null;

  const update = (partial: Partial<PlayerCustomization>) => {
    onUpdate({ ...customization, ...partial });
  };

  return (
    <div
      data-ui-panel="true"
      className="fixed inset-0 z-30 bg-slate-950/85 overflow-y-auto overscroll-contain menu-scroll"
      onMouseDown={(e) => e.stopPropagation()}
    >
      <div className="min-h-full w-full flex items-center justify-center p-3 sm:p-4 md:p-6">
        <div className="w-full max-w-4xl bg-slate-950 border border-white/15 rounded-2xl p-5 sm:p-6 shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between gap-4 pb-4 border-b border-white/10">
          <div className="flex items-center gap-3">
            <div
              className="w-10 h-10 rounded-lg border flex items-center justify-center shrink-0"
              style={{
                borderColor: `${customization.accentColor}66`,
                backgroundColor: `${customization.accentColor}18`,
              }}
            >
              <PlayerEmblemIcon
                emblemId={customization.emblemId}
                className="w-5 h-5"
                style={{ color: customization.accentColor }}
              />
            </div>
            <div>
              <h2 className="font-display font-extrabold text-2xl text-white">
                Player Customization
              </h2>
              <p className="text-xs text-slate-400">
                Callsign, emblem, custom crosshair studio, hitmarker & 3D tracer trail
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              onClick={() => onUpdate({ ...DEFAULT_CUSTOMIZATION })}
              className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 border border-white/10 text-xs font-medium text-slate-300 transition-colors cursor-pointer whitespace-nowrap"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset</span>
            </button>
            <button
              onClick={onClose}
              className="p-2 rounded-lg bg-slate-900 hover:bg-slate-800 border border-white/10 text-slate-300 hover:text-white transition-colors cursor-pointer"
              title="Close"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 pt-5">
          {/* Left Column: Identity + Combat FX */}
          <div className="lg:col-span-6 space-y-5">
            {/* Callsign & Emblem */}
            <div className="bg-slate-900/75 border border-white/10 rounded-xl p-4 space-y-4">
              <div className="flex items-center gap-2 text-xs font-semibold text-slate-300">
                <User className="w-3.5 h-3.5 text-amber-400" />
                <span>Identity & Emblem</span>
              </div>

              <div>
                <label className="block text-[11px] text-slate-400 mb-1.5">
                  Arena Callsign (shown in Killfeed, Scoreboard & Chat)
                </label>
                <input
                  type="text"
                  maxLength={16}
                  value={customization.callsign}
                  onChange={(e) => update({ callsign: e.target.value })}
                  onBlur={() =>
                    update({ callsign: sanitizeCallsign(customization.callsign) })
                  }
                  placeholder="Enter callsign..."
                  className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-white/15 focus:border-amber-400 focus:outline-none text-sm font-display font-bold text-white"
                />
              </div>

              <div>
                <div className="text-[11px] text-slate-400 mb-1.5">
                  Tactical Emblem
                </div>
                <div className="grid grid-cols-4 gap-1.5">
                  {EMBLEM_OPTIONS.map((em) => {
                    const active = customization.emblemId === em.id;
                    return (
                      <button
                        key={em.id}
                        onClick={() => update({ emblemId: em.id })}
                        className={`flex flex-col items-center gap-1 py-2 px-1 rounded-lg border text-[11px] transition-colors cursor-pointer ${
                          active
                            ? 'bg-slate-800 border-amber-400 text-white'
                            : 'bg-slate-950/75 border-white/10 text-slate-400 hover:border-white/25 hover:text-slate-200'
                        }`}
                      >
                        <PlayerEmblemIcon
                          emblemId={em.id}
                          className="w-4 h-4"
                          style={{
                            color: active ? customization.accentColor : undefined,
                          }}
                        />
                        <span className="truncate max-w-full">{em.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <div className="text-[11px] text-slate-400 mb-1.5">
                  Profile Accent Color
                </div>
                <div className="flex flex-wrap gap-2">
                  {ACCENT_PRESETS.map((c) => {
                    const active = customization.accentColor === c.hex;
                    return (
                      <button
                        key={c.hex}
                        onClick={() => update({ accentColor: c.hex })}
                        title={c.label}
                        className={`w-7 h-7 rounded-md border flex items-center justify-center transition-transform cursor-pointer ${
                          active
                            ? 'border-white scale-110'
                            : 'border-white/20 hover:scale-105'
                        }`}
                        style={{ backgroundColor: c.hex }}
                      >
                        {active && (
                          <Check
                            className={`w-3.5 h-3.5 ${
                              c.hex === '#f8fafc' || c.hex === '#facc15' || c.hex === '#a3e635'
                                ? 'text-slate-950'
                                : 'text-white'
                            }`}
                          />
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Combat FX: Hitmarker & 3D Bullet Tracers */}
            <div className="bg-slate-900/75 border border-white/10 rounded-xl p-4 space-y-4">
              <div className="flex items-center gap-2 text-xs font-semibold text-slate-300">
                <Sparkles className="w-3.5 h-3.5 text-sky-400" />
                <span>Combat Effects</span>
              </div>

              <div>
                <div className="text-[11px] text-slate-400 mb-1.5">
                  Hitmarker Color (Body Hits)
                </div>
                <div className="flex flex-wrap gap-2">
                  {HITMARKER_COLORS.map((c) => {
                    const active = customization.hitmarkerColor === c.value;
                    return (
                      <button
                        key={c.value}
                        onClick={() => update({ hitmarkerColor: c.value })}
                        className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border text-[11px] font-medium transition-colors cursor-pointer ${
                          active
                            ? 'bg-slate-800 border-amber-400 text-white'
                            : 'bg-slate-950/75 border-white/10 text-slate-400 hover:border-white/25'
                        }`}
                      >
                        <span
                          className="w-2.5 h-2.5 rounded-full shrink-0"
                          style={{ backgroundColor: c.value }}
                        />
                        <span>{c.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <div className="text-[11px] text-slate-400 mb-1.5">
                  3D Bullet Tracer Trail
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                  {TRACER_COLORS.map((c) => {
                    const active = customization.tracerColor === c.value;
                    return (
                      <button
                        key={c.value}
                        onClick={() => update({ tracerColor: c.value })}
                        className={`flex items-center gap-1.5 px-2 py-1.5 rounded-md border text-[11px] font-medium transition-colors cursor-pointer ${
                          active
                            ? 'bg-slate-800 border-sky-400 text-white'
                            : 'bg-slate-950/75 border-white/10 text-slate-400 hover:border-white/25'
                        }`}
                      >
                        <span
                          className="w-2.5 h-2.5 rounded-full shrink-0 border border-white/20"
                          style={{
                            backgroundColor:
                              c.value === 'weapon' ? '#f59e0b' : c.value,
                          }}
                        />
                        <span className="truncate">{c.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>

          {/* Right Column: Live Crosshair Studio */}
          <div className="lg:col-span-6 space-y-4">
            <div className="bg-slate-900/75 border border-white/10 rounded-xl p-4">
              <CrosshairSettingsPanel
                customization={customization}
                weaponAccentColor={customization.accentColor}
                onChange={onUpdate}
              />
            </div>
          </div>
        </div>

        <div className="flex items-center justify-end gap-3 pt-4 mt-5 border-t border-white/10">
          <button
            onClick={onClose}
            className="px-6 py-2.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-display font-bold text-sm transition-colors cursor-pointer"
          >
            Save & Apply
          </button>
        </div>
      </div>
      </div>
    </div>
  );
};
