import React, { useEffect, useRef, useState } from 'react';
import {
  Keyboard,
  Mouse,
  RotateCcw,
  Sliders,
  X,
} from 'lucide-react';
import {
  CONTROL_ACTION_META,
  CONTROL_PRESETS,
  ControlCategory,
  DEFAULT_BINDINGS,
  DEFAULT_CONTROLS,
  formatInputCode,
  mouseButtonToCode,
} from '../data/controls';
import {
  ControlAction,
  ControlConfig,
  PlayerCustomization,
  PlayerSettings,
} from '../types/game';
import { CrosshairSettingsPanel } from './CrosshairSettingsPanel';

interface ControlsModalProps {
  open: boolean;
  controls: ControlConfig;
  settings: PlayerSettings;
  customization: PlayerCustomization;
  onUpdateControls: (next: ControlConfig) => void;
  onUpdateSettings: (partial: Partial<PlayerSettings>) => void;
  onUpdateCustomization: (next: PlayerCustomization) => void;
  onClose: () => void;
}

type FilterTab = 'all' | ControlCategory | 'crosshair';

const FILTER_TABS: Array<{ id: FilterTab; label: string }> = [
  { id: 'all', label: 'All Controls' },
  { id: 'movement', label: 'Movement' },
  { id: 'combat', label: 'Combat' },
  { id: 'loadout', label: 'Loadout & System' },
  { id: 'crosshair', label: 'Crosshair' },
];

const CATEGORY_TITLES: Record<ControlCategory, string> = {
  movement: 'Movement',
  combat: 'Combat & Abilities',
  loadout: 'Loadout & Interface',
};

const CATEGORIES: ControlCategory[] = ['movement', 'combat', 'loadout'];

export const ControlsModal: React.FC<ControlsModalProps> = ({
  open,
  controls,
  settings,
  customization,
  onUpdateControls,
  onUpdateSettings,
  onUpdateCustomization,
  onClose,
}) => {
  const [tab, setTab] = useState<FilterTab>('all');
  const [listeningAction, setListeningAction] = useState<ControlAction | null>(
    null
  );
  const [feedback, setFeedback] = useState<string | null>(null);
  const cancelBtnRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (!open) {
      setListeningAction(null);
      setFeedback(null);
    }
  }, [open]);

  // Global keyboard & mouse capture when listening for a new binding
  useEffect(() => {
    if (!open || !listeningAction) return;

    const assignCode = (code: string) => {
      if (code === 'Escape') {
        setListeningAction(null);
        setFeedback('Rebind canceled.');
        return;
      }

      const prevCode = controls.bindings[listeningAction];
      if (prevCode === code) {
        setListeningAction(null);
        setFeedback(null);
        return;
      }

      const nextBindings = { ...controls.bindings };
      const conflictAction = (
        Object.keys(nextBindings) as ControlAction[]
      ).find((act) => act !== listeningAction && nextBindings[act] === code);

      nextBindings[listeningAction] = code;
      const targetMeta = CONTROL_ACTION_META.find(
        (m) => m.action === listeningAction
      );

      if (conflictAction) {
        nextBindings[conflictAction] = prevCode;
        const conflictMeta = CONTROL_ACTION_META.find(
          (m) => m.action === conflictAction
        );
        setFeedback(
          `Bound ${targetMeta?.label ?? listeningAction} to ${formatInputCode(
            code
          )} · Swapped ${conflictMeta?.label ?? conflictAction} to ${formatInputCode(
            prevCode
          )}`
        );
      } else {
        setFeedback(
          `Bound ${targetMeta?.label ?? listeningAction} to ${formatInputCode(
            code
          )}`
        );
      }

      onUpdateControls({
        ...controls,
        bindings: nextBindings,
      });
      setListeningAction(null);
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopPropagation();
      if (e.repeat) return;
      assignCode(e.code);
    };

    const handleMouseDown = (e: MouseEvent) => {
      // Allow clicking the dedicated cancel button without binding LMB
      if (
        cancelBtnRef.current &&
        e.target instanceof Node &&
        cancelBtnRef.current.contains(e.target)
      ) {
        e.preventDefault();
        e.stopPropagation();
        setListeningAction(null);
        setFeedback('Rebind canceled.');
        return;
      }
      e.preventDefault();
      e.stopPropagation();
      assignCode(mouseButtonToCode(e.button));
    };

    const handleContextMenu = (e: MouseEvent) => {
      e.preventDefault();
      e.stopPropagation();
    };

    // Defer listener attachment by one macrotask so the activating click never self-captures
    const timer = window.setTimeout(() => {
      window.addEventListener('keydown', handleKeyDown, true);
      window.addEventListener('mousedown', handleMouseDown, true);
      window.addEventListener('contextmenu', handleContextMenu, true);
    }, 0);

    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('keydown', handleKeyDown, true);
      window.removeEventListener('mousedown', handleMouseDown, true);
      window.removeEventListener('contextmenu', handleContextMenu, true);
    };
  }, [open, listeningAction, controls, onUpdateControls]);

  // Allow Escape to close modal when not actively listening for a binding
  useEffect(() => {
    if (!open || listeningAction) return;
    const handleEsc = (e: KeyboardEvent) => {
      if (e.code === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [open, listeningAction, onClose]);

  if (!open) return null;

  const isPresetActive = (presetBindings: Record<ControlAction, string>) =>
    CONTROL_ACTION_META.every(
      (m) => controls.bindings[m.action] === presetBindings[m.action]
    );

  const customizedCount = CONTROL_ACTION_META.filter(
    (m) => controls.bindings[m.action] !== DEFAULT_BINDINGS[m.action]
  ).length;

  const applyPreset = (
    presetLabel: string,
    presetBindings: Record<ControlAction, string>
  ) => {
    setListeningAction(null);
    onUpdateControls({
      ...controls,
      bindings: { ...presetBindings },
    });
    setFeedback(`Applied ${presetLabel} keybind preset.`);
  };

  const resetAllControls = () => {
    setListeningAction(null);
    onUpdateControls({
      ...DEFAULT_CONTROLS,
      bindings: { ...DEFAULT_BINDINGS },
    });
    setFeedback('Restored all keybinds and mouse options to default.');
  };

  const resetSingleAction = (action: ControlAction) => {
    const defCode = DEFAULT_BINDINGS[action];
    const currentCode = controls.bindings[action];
    if (currentCode === defCode) return;

    const nextBindings = { ...controls.bindings };
    const conflictAction = (
      Object.keys(nextBindings) as ControlAction[]
    ).find((act) => act !== action && nextBindings[act] === defCode);

    nextBindings[action] = defCode;
    if (conflictAction) {
      nextBindings[conflictAction] = currentCode;
    }

    onUpdateControls({
      ...controls,
      bindings: nextBindings,
    });
    const meta = CONTROL_ACTION_META.find((m) => m.action === action);
    setFeedback(
      `Reset ${meta?.label ?? action} to ${formatInputCode(defCode)}.`
    );
  };

  const visibleCategories =
    tab === 'all' ? CATEGORIES : CATEGORIES.filter((c) => c === tab);

  return (
    <div
      data-ui-panel="true"
      className="fixed inset-0 z-30 bg-slate-950/88 overflow-y-auto overscroll-contain menu-scroll"
      onMouseDown={(e) => e.stopPropagation()}
    >
      <div className="min-h-full w-full flex items-center justify-center p-3 sm:p-4 md:p-6">
        <div className="w-full max-w-5xl flex flex-col bg-slate-950 border border-white/15 rounded-2xl shadow-2xl">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 px-5 sm:px-6 py-5 border-b border-white/10 bg-slate-900/70 rounded-t-2xl">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-amber-500/15 border border-amber-400/30 flex items-center justify-center shrink-0">
              <Keyboard className="w-5 h-5 text-amber-400" />
            </div>
            <div>
              <h2 className="font-display font-extrabold text-2xl text-white tracking-tight">
                Settings, Controls & Crosshair
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                Customize keybinds, mouse feel, and real-time crosshair reticle · Saved automatically
                {customizedCount > 0 ? ` · ${customizedCount} customized` : ''}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              onClick={resetAllControls}
              className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 border border-white/10 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
            >
              <RotateCcw className="w-3.5 h-3.5 text-slate-300" />
              <span>Reset Defaults</span>
            </button>

            <button
              onClick={onClose}
              className="p-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white border border-white/10 transition-colors cursor-pointer"
              title="Close Controls"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Presets & Category Filter Bar */}
        <div className="px-6 py-3.5 bg-slate-900/40 border-b border-white/10 flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5">
            {FILTER_TABS.map((t) => {
              const active = tab === t.id;
              return (
                <button
                  key={t.id}
                  onClick={() => setTab(t.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                    active
                      ? 'bg-amber-500 text-slate-950'
                      : 'bg-slate-900 text-slate-300 hover:text-white hover:bg-slate-800 border border-white/10'
                  }`}
                >
                  {t.label}
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] font-medium text-slate-400 mr-1">
              Presets:
            </span>
            {CONTROL_PRESETS.map((preset) => {
              const active = isPresetActive(preset.bindings);
              return (
                <button
                  key={preset.id}
                  onClick={() => applyPreset(preset.label, preset.bindings)}
                  className={`px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                    active
                      ? 'bg-sky-500/20 text-sky-300 border border-sky-400/45'
                      : 'bg-slate-900 text-slate-300 hover:text-white border border-white/10'
                  }`}
                >
                  {preset.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Live Listening / Swap Feedback Strip */}
        {(listeningAction || feedback) && (
          <div
            className={`px-6 py-2.5 border-b text-xs flex items-center justify-between gap-3 ${
              listeningAction
                ? 'bg-amber-500/15 border-amber-400/35 text-amber-200'
                : 'bg-slate-900/80 border-white/10 text-slate-300'
            }`}
          >
            {listeningAction ? (
              <>
                <span className="font-medium">
                  Listening for{' '}
                  <strong className="text-amber-300 font-semibold">
                    {
                      CONTROL_ACTION_META.find(
                        (m) => m.action === listeningAction
                      )?.label
                    }
                  </strong>{' '}
                  — press any key or mouse button (LMB, RMB, MMB, Mouse 4/5), or press Esc to cancel.
                </span>
                <button
                  ref={cancelBtnRef}
                  onClick={() => setListeningAction(null)}
                  className="px-2.5 py-1 rounded bg-slate-900/90 hover:bg-slate-800 text-slate-200 border border-white/15 text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0"
                >
                  Cancel
                </button>
              </>
            ) : (
              <span>{feedback}</span>
            )}
          </div>
        )}

        {/* Main Content Grid: Keybinds List OR Dedicated Crosshair Studio */}
        {tab === 'crosshair' ? (
          <div className="p-5 sm:p-6">
            <div className="max-w-2xl mx-auto bg-slate-900/75 border border-white/10 rounded-xl p-5">
              <CrosshairSettingsPanel
                customization={customization}
                weaponAccentColor={customization.accentColor}
                onChange={onUpdateCustomization}
              />
            </div>
          </div>
        ) : (
        <div className="p-5 sm:p-6 grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Left: Bindable Actions */}
          <div className="lg:col-span-8 space-y-6">
            {visibleCategories.map((category) => {
              const items = CONTROL_ACTION_META.filter(
                (m) => m.category === category
              );
              return (
                <div key={category}>
                  <div className="flex items-center justify-between mb-2.5">
                    <h3 className="text-xs font-semibold text-slate-400 tracking-wide">
                      {CATEGORY_TITLES[category]}
                    </h3>
                    <span className="text-[11px] font-mono-num text-slate-500">
                      {items.length} actions
                    </span>
                  </div>

                  <div className="divide-y divide-white/8 border border-white/10 rounded-xl bg-slate-900/55 overflow-hidden">
                    {items.map((item) => {
                      const code = controls.bindings[item.action];
                      const isListening = listeningAction === item.action;
                      const isModified =
                        code !== DEFAULT_BINDINGS[item.action];

                      return (
                        <div
                          key={item.action}
                          className={`flex items-center justify-between gap-4 px-4 py-3 transition-colors ${
                            isListening
                              ? 'bg-amber-500/12'
                              : 'hover:bg-slate-900/90'
                          }`}
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <span className="text-sm font-semibold text-white">
                                {item.label}
                              </span>
                              {isModified && (
                                <span className="text-[11px] text-amber-400/90 font-medium">
                                  Custom
                                </span>
                              )}
                            </div>
                            <div className="text-xs text-slate-400 truncate mt-0.5">
                              {item.description}
                            </div>
                          </div>

                          <div className="flex items-center gap-2 shrink-0">
                            {isModified && !isListening && (
                              <button
                                onClick={() => resetSingleAction(item.action)}
                                className="p-1.5 rounded-md text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
                                title={`Reset to ${formatInputCode(
                                  DEFAULT_BINDINGS[item.action]
                                )}`}
                              >
                                <RotateCcw className="w-3.5 h-3.5" />
                              </button>
                            )}

                            <button
                              onClick={() => {
                                setFeedback(null);
                                setListeningAction(
                                  isListening ? null : item.action
                                );
                              }}
                              className={`min-w-[116px] px-3.5 py-2 rounded-lg font-mono-num text-xs font-bold border transition-colors cursor-pointer whitespace-nowrap text-center ${
                                isListening
                                  ? 'bg-amber-500 text-slate-950 border-amber-300 shadow-[0_0_16px_rgba(245,158,11,0.35)]'
                                  : isModified
                                  ? 'bg-slate-800 text-amber-300 border-amber-400/40 hover:border-amber-400'
                                  : 'bg-slate-950 text-slate-100 border-white/15 hover:border-white/35'
                              }`}
                            >
                              {isListening
                                ? 'Press key...'
                                : formatInputCode(code)}
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Right: Mouse & Feel Preferences */}
          <div className="lg:col-span-4 space-y-5">
            <div className="bg-slate-900/75 border border-white/10 rounded-xl p-5 space-y-5">
              <div className="flex items-center gap-2 text-sm font-semibold text-white">
                <Mouse className="w-4 h-4 text-amber-400" />
                <span>Mouse & Aim Behavior</span>
              </div>

              <div>
                <div className="flex justify-between text-xs text-slate-300 mb-1.5">
                  <span>Mouse Sensitivity</span>
                  <span className="font-mono-num text-amber-400 font-semibold">
                    {settings.sensitivity.toFixed(2)}x
                  </span>
                </div>
                <input
                  type="range"
                  min={0.3}
                  max={2.4}
                  step={0.05}
                  value={settings.sensitivity}
                  onChange={(e) =>
                    onUpdateSettings({
                      sensitivity: parseFloat(e.target.value),
                    })
                  }
                  className="w-full accent-amber-500 cursor-pointer"
                />
                <div className="flex justify-between text-[11px] font-mono-num text-slate-500 mt-1">
                  <span>0.30x</span>
                  <span>1.00x</span>
                  <span>2.40x</span>
                </div>
              </div>

              <div className="pt-3 border-t border-white/10">
                <div className="flex justify-between text-xs text-slate-300 mb-2">
                  <span>Aim (ADS / Shield) Mode</span>
                  <span className="font-mono-num text-amber-400">
                    {controls.toggleAds ? 'Toggle' : 'Hold'}
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-1 p-1 bg-slate-950 rounded-lg border border-white/10">
                  <button
                    onClick={() =>
                      onUpdateControls({ ...controls, toggleAds: false })
                    }
                    className={`py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                      !controls.toggleAds
                        ? 'bg-amber-500 text-slate-950'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    Hold
                  </button>
                  <button
                    onClick={() =>
                      onUpdateControls({ ...controls, toggleAds: true })
                    }
                    className={`py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                      controls.toggleAds
                        ? 'bg-amber-500 text-slate-950'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    Toggle
                  </button>
                </div>
              </div>

              <div className="pt-3 border-t border-white/10 space-y-3">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <div className="text-xs font-medium text-slate-200">
                      Invert Mouse Y-Axis
                    </div>
                    <div className="text-[11px] text-slate-400">
                      Flip vertical camera look direction
                    </div>
                  </div>
                  <button
                    onClick={() =>
                      onUpdateControls({
                        ...controls,
                        invertY: !controls.invertY,
                      })
                    }
                    className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer shrink-0 ${
                      controls.invertY
                        ? 'bg-amber-500 text-slate-950'
                        : 'bg-slate-800 text-slate-300 hover:text-white border border-white/10'
                    }`}
                  >
                    {controls.invertY ? 'On' : 'Off'}
                  </button>
                </div>

                <div className="flex items-center justify-between gap-3">
                  <div>
                    <div className="text-xs font-medium text-slate-200">
                      Scroll Wheel Swap
                    </div>
                    <div className="text-[11px] text-slate-400">
                      Cycle loadout slots with mouse wheel
                    </div>
                  </div>
                  <button
                    onClick={() =>
                      onUpdateControls({
                        ...controls,
                        wheelSwitch: !controls.wheelSwitch,
                      })
                    }
                    className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer shrink-0 ${
                      controls.wheelSwitch
                        ? 'bg-amber-500 text-slate-950'
                        : 'bg-slate-800 text-slate-300 hover:text-white border border-white/10'
                    }`}
                  >
                    {controls.wheelSwitch ? 'On' : 'Off'}
                  </button>
                </div>
              </div>
            </div>

            <div className="bg-slate-900/75 border border-white/10 rounded-xl p-4">
              <CrosshairSettingsPanel
                customization={customization}
                weaponAccentColor={customization.accentColor}
                onChange={onUpdateCustomization}
                compact
              />
            </div>

            <div className="bg-slate-900/50 border border-white/10 rounded-xl p-4 space-y-2">
              <div className="flex items-center gap-2 text-xs font-semibold text-slate-300">
                <Sliders className="w-3.5 h-3.5 text-sky-400" />
                <span>Rebind Tips</span>
              </div>
              <p className="text-xs text-slate-400 leading-relaxed">
                Assigning a key already used by another action automatically swaps both bindings so nothing is left unbound. Side mouse buttons (Mouse 4 / Mouse 5) are fully supported.
              </p>
            </div>
          </div>
        </div>
        )}

        {/* Footer */}
        <div className="px-5 sm:px-6 py-3.5 border-t border-white/10 bg-slate-900/55 rounded-b-2xl flex items-center justify-between gap-4">
          <span className="text-xs text-slate-400">
            Changes take effect immediately in your next or current match.
          </span>
          <button
            onClick={onClose}
            className="px-5 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-display font-bold text-xs tracking-wide transition-colors cursor-pointer whitespace-nowrap"
          >
            Done
          </button>
        </div>
      </div>
      </div>
    </div>
  );
};
