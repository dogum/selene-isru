import type { SimParams } from "@selene-isru/engine";
import { useEffect, useRef, useState } from "react";
import { PRESETS } from "../presets";
import { TOURS } from "../tours";
import {
  GRAPHICS_EVENT,
  loadGraphicsPrefs,
  publishGraphicsPrefs,
  requestPhotoDownload,
  type GraphicsPrefs,
  type GraphicsTierChoice
} from "../lib/graphics";
import { paramsToUrl } from "../lib/url";
import { useMenu } from "../lib/a11y";
import { useIsMobile } from "../lib/hooks";
import { measuredRidge } from "../lib/ridgeSites";
import { prefetchSiteModels } from "../viewer/assets/modelFiles";
import { polarScene, type PolarScene } from "../viewer/bindings";
import { useStore } from "../state/store";

const EQUATORIAL_EQUIPMENT = [
  ["excavator", "Excavation rover"],
  ["hauler", "Regolith hauler"],
  ["reactor", "MRE reactor"],
  ["castingYard", "Casting yard"],
  ["tanks", "Cryogenic farm"],
  ["station", "Power hub"],
  ["pad", "Landing system"],
  ["habitat", "Surface habitat"]
] as const;

const POLAR_EQUIPMENT = [
  ["excavator", "Polar ice excavator"],
  ["tents", "Sublimation camp"],
  ["receiver", "Receiver + Sabatier"],
  ["tanks", "Polar cryogenic farm"],
  ["towers", "Rim power towers"],
  ["station", "Nuclear power station"],
  ["habitat", "Polar habitat"]
] as const;

/** The site's equipment, which follows its layout and process. */
function equipmentFor(site: string, reducesIlmenite: boolean, scene: PolarScene): ReadonlyArray<readonly [string, string]> {
  if (site === "polar") {
    if (scene === "crater") return POLAR_EQUIPMENT;
    if (scene === "crater-cable") return POLAR_EQUIPMENT.map(([key, label]) => [key, key === "receiver" ? "Substation + Sabatier" : label] as const);
    return [
      ...POLAR_EQUIPMENT.filter(([key]) => key !== "receiver" || scene === "ridge-beam")
        .map(([key, label]) => [key, key === "receiver" ? "Mine beam receiver" : key === "tanks" ? "Ridge plant" : label] as const),
      ["tanker", "Water tanker"],
      ...(scene === "ridge-beam" ? [] : [["mineSupply", scene === "ridge-reactor" ? "Mine reactor" : "Mine substation"] as const])
    ];
  }
  if (site === "ridge") {
    return EQUATORIAL_EQUIPMENT.map(([key, label]) => [key, key === "habitat" ? "Base camp" : key === "station" ? "Base power" : label] as const);
  }
  if (!reducesIlmenite) return EQUATORIAL_EQUIPMENT;
  return EQUATORIAL_EQUIPMENT.flatMap(([key, label]): ReadonlyArray<readonly [string, string]> =>
    key === "reactor"
      ? [["separator", "Ilmenite separation"], [key, "Hydrogen reduction"]]
      : [key === "castingYard" ? ["tailings", "Tailings yard"] : [key, label]]
  );
}

export function TopBar(): React.JSX.Element {
  const site = useStore((s) => s.params.site);
  const ridgeLocation = useStore((s) => s.params.ridgeLocation);
  const equatorialProcess = useStore((s) => s.params.equatorialProcess);
  const workspaceMode = useStore((s) => s.workspaceMode);
  const enterAuthoredSite = useStore((s) => s.enterAuthoredSite);
  const enterCustomSite = useStore((s) => s.enterCustomSite);
  const isMobile = useIsMobile();
  useParamHistoryShortcuts();

  return (
    <header className="topbar">
      <div className="topbar-logo">
        <span className="topbar-mark" aria-hidden="true" />
        SELENE-ISRU
        {!isMobile && <span className="topbar-sub">LUNAR TRADE-SPACE SIMULATOR</span>}
      </div>

      <div className="topbar-site" role="radiogroup" aria-label="Site mode">
        <button
          role="radio"
          aria-checked={workspaceMode === "authored" && site === "equatorial"}
          className={`site-btn ${workspaceMode === "authored" && site === "equatorial" ? "active" : ""}`}
          onPointerEnter={() => prefetchSiteModels("equatorial", null, equatorialProcess === "ilmenite")}
          onClick={() => enterAuthoredSite("equatorial")}
        >
          EQUATORIAL
        </button>
        <button
          role="radio"
          aria-checked={workspaceMode === "authored" && site === "polar"}
          className={`site-btn polar ${workspaceMode === "authored" && site === "polar" ? "active" : ""}`}
          onPointerEnter={() => prefetchSiteModels("polar")}
          onClick={() => enterAuthoredSite("polar")}
        >
          POLAR
        </button>
        <button
          role="radio"
          aria-checked={workspaceMode === "authored" && site === "ridge"}
          className={`site-btn ridge ${workspaceMode === "authored" && site === "ridge" ? "active" : ""}`}
          title="A south polar ridge: soil oxygen, direct Sun, and a crew camp on the same power system"
          onPointerEnter={() => prefetchSiteModels("ridge", measuredRidge({ site: "ridge", ridgeLocation }))}
          onClick={() => enterAuthoredSite("ridge")}
        >
          MOON BASE
        </button>
        <button
          role="radio"
          aria-checked={workspaceMode === "custom"}
          className={`site-btn custom ${workspaceMode === "custom" ? "active" : ""}`}
          onClick={enterCustomSite}
        >
          {isMobile ? "CUSTOM" : "CUSTOM SITE"}
        </button>
      </div>

      <div className="topbar-actions">
        {isMobile ? <MobileMenu /> : <DesktopActions />}
      </div>
    </header>
  );
}

function DesktopActions(): React.JSX.Element {
  const workspaceMode = useStore((state) => state.workspaceMode);

  if (workspaceMode === "custom") {
    return (
      <>
        <CustomViewToggle />
        <GraphicsDropdown />
        <button className="topbar-btn" onClick={() => useStore.getState().setUi({ aboutOpen: true })}>
          ABOUT
        </button>
      </>
    );
  }

  return (
    <>
      <HistoryButtons />
      <LearnButton />
      <BriefButton />
      <EquipmentDropdown />
      <TourDropdown />
      <PresetsDropdown />
      <GraphicsDropdown />
      <ShareButton />
      <button className="topbar-btn" onClick={() => useStore.getState().setUi({ aboutOpen: true })}>
        ABOUT
      </button>
    </>
  );
}

function CustomViewToggle(): React.JSX.Element {
  const viewMode = useStore((state) => state.customSite.viewMode);
  const setCustomViewMode = useStore((state) => state.setCustomViewMode);

  return (
    <div className="custom-view-toggle" role="radiogroup" aria-label="Custom site camera mode">
      <button
        role="radio"
        aria-checked={viewMode === "planner"}
        className={viewMode === "planner" ? "active" : ""}
        onClick={() => setCustomViewMode("planner")}
      >
        PLANNER
      </button>
      <button
        role="radio"
        aria-checked={viewMode === "explore"}
        className={viewMode === "explore" ? "active" : ""}
        onClick={() => setCustomViewMode("explore")}
      >
        EXPLORE
      </button>
    </div>
  );
}

function LearnButton(): React.JSX.Element {
  const active = useStore((s) => s.ui.learningMode);
  const setUi = useStore((s) => s.setUi);

  const toggle = (): void => {
    const next = !active;
    setUi({ learningMode: next });
    if (next) {
      const prefs = loadGraphicsPrefs();
      publishGraphicsPrefs({ ...prefs, brightLighting: true, daylightLock: true });
    }
  };

  return (
    <button
      className={`topbar-btn mode-btn ${active ? "active" : ""}`}
      aria-pressed={active}
      onClick={toggle}
    >
      LEARN
    </button>
  );
}

function BriefButton(): React.JSX.Element {
  return (
    <button
      className="topbar-btn"
      onClick={() => useStore.getState().setUi({ missionBriefOpen: true })}
    >
      BRIEF
    </button>
  );
}

function EquipmentDropdown(): React.JSX.Element {
  const site = useStore((s) => s.params.site);
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement | null>(null);

  useMenu(ref, open, setOpen);

  const reducesIlmenite = useStore((s) => s.result.ilmenite !== null);
  const scene = useStore((s) => polarScene(s.params));
  const equipment = equipmentFor(site, reducesIlmenite, scene);

  return (
    <div className="presets" ref={ref}>
      <button className="topbar-btn" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        ASSETS ▾
      </button>
      {open && (
        <div className="presets-menu" role="menu">
          {equipment.map(([key, label]) => (
            <button
              key={key}
              role="menuitem"
              className="presets-item"
              onClick={() => {
                const store = useStore.getState();
                store.setUi({ selectedAsset: key });
                store.flyTo(key);
                setOpen(false);
              }}
            >
              {label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function GraphicsDropdown(): React.JSX.Element {
  const [open, setOpen] = useState(false);
  const [prefs, setPrefs] = useState<GraphicsPrefs>(() => loadGraphicsPrefs());
  const ref = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    document.body.classList.toggle("selene-photo-mode", prefs.photoMode);
  }, [prefs.photoMode]);

  useEffect(() => {
    const onGraphics = (event: Event): void => {
      setPrefs((event as CustomEvent<GraphicsPrefs>).detail);
    };
    window.addEventListener(GRAPHICS_EVENT, onGraphics);
    return () => window.removeEventListener(GRAPHICS_EVENT, onGraphics);
  }, []);

  useMenu(ref, open, setOpen);

  const update = (patch: Partial<GraphicsPrefs>): void => {
    const next = { ...prefs, ...patch };
    setPrefs(next);
    publishGraphicsPrefs(next);
  };

  return (
    <div className="presets" ref={ref}>
      <button className="topbar-btn" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        GRAPHICS ▾
      </button>
      {open && (
        <div className="presets-menu graphics-menu" role="menu">
          <label className="graphics-row">
            <span>Tier</span>
            <select
              value={prefs.tier}
              onChange={(e) => update({ tier: e.target.value as GraphicsTierChoice })}
              aria-label="Graphics tier"
            >
              <option value="auto">Auto</option>
              <option value="low">Low</option>
              <option value="medium">Medium</option>
              <option value="high">High</option>
              <option value="ultra">Ultra</option>
            </select>
          </label>
          <label className="graphics-check">
            <input type="checkbox" checked={prefs.bloom} onChange={(e) => update({ bloom: e.target.checked })} />
            Bloom
          </label>
          <label className="graphics-check">
            <input
              type="checkbox"
              checked={prefs.brightLighting}
              onChange={(e) => update({ brightLighting: e.target.checked })}
            />
            Readability fill
          </label>
          <label className="graphics-check">
            <input
              type="checkbox"
              checked={prefs.daylightLock}
              onChange={(e) => update({ daylightLock: e.target.checked })}
            />
            Daylight lock
          </label>
          <label className="graphics-check">
            <input type="checkbox" checked={prefs.hud} onChange={(e) => update({ hud: e.target.checked })} />
            Dev HUD
          </label>
          <label className="graphics-check">
            <input
              type="checkbox"
              checked={prefs.photoMode}
              onChange={(e) => update({ photoMode: e.target.checked })}
            />
            Photo mode
          </label>
          <button className="presets-item" onClick={() => requestPhotoDownload()}>
            Download PNG
          </button>
        </div>
      )}
    </div>
  );
}

function TourDropdown(): React.JSX.Element {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement | null>(null);
  const startTour = useStore((s) => s.startTour);

  useMenu(ref, open, setOpen);

  return (
    <div className="presets" ref={ref}>
      <button className="topbar-btn" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        TOURS ▾
      </button>
      {open && (
        <div className="presets-menu" role="menu">
          {TOURS.map((tour) => (
            <button
              key={tour.id}
              role="menuitem"
              className="presets-item"
              onClick={() => {
                startTour(tour.id);
                setOpen(false);
              }}
            >
              {tour.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/**
 * A preset picked mid-tour ends the tour first, so the user's own case comes
 * back and the preset lands one undo step after it.
 */
function applyPreset(patch: Partial<SimParams>): void {
  const store = useStore.getState();
  if (store.tour.activeId !== null) {
    store.stopTour();
  }
  useStore.getState().applyPatch(patch);
}

function isTextEntry(target: EventTarget | null): boolean {
  if (target instanceof HTMLTextAreaElement || target instanceof HTMLSelectElement) return true;
  if (target instanceof HTMLElement && target.isContentEditable) return true;
  // Sliders and checkboxes have no undo of their own; typed fields do.
  return target instanceof HTMLInputElement && !["range", "checkbox", "radio", "button"].includes(target.type);
}

/** Ctrl/Cmd+Z, Ctrl/Cmd+Shift+Z, and Ctrl+Y step through authored cases. */
function useParamHistoryShortcuts(): void {
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent): void => {
      const store = useStore.getState();
      // Custom Site binds the same keys to its own design history.
      if (store.workspaceMode !== "authored" || isTextEntry(event.target) || !(event.metaKey || event.ctrlKey)) {
        return;
      }
      const key = event.key.toLowerCase();
      if (key === "z") {
        event.preventDefault();
        if (event.shiftKey) store.redoParams();
        else store.undoParams();
      } else if (key === "y" && event.ctrlKey) {
        event.preventDefault();
        store.redoParams();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);
}

function HistoryButtons(): React.JSX.Element {
  const canUndo = useStore((s) => s.paramHistory.past.length > 0 || s.tour.activeId !== null);
  const canRedo = useStore((s) => s.paramHistory.future.length > 0);
  return (
    <div className="undo-controls" role="group" aria-label="Case history">
      <button
        type="button"
        className="topbar-btn"
        disabled={!canUndo}
        onClick={() => useStore.getState().undoParams()}
        aria-label="Undo last change"
        title="Undo last change (Ctrl+Z)"
      >
        ↶
      </button>
      <button
        type="button"
        className="topbar-btn"
        disabled={!canRedo}
        onClick={() => useStore.getState().redoParams()}
        aria-label="Redo"
        title="Redo (Ctrl+Shift+Z)"
      >
        ↷
      </button>
    </div>
  );
}

function PresetsDropdown(): React.JSX.Element {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement | null>(null);

  useMenu(ref, open, setOpen);

  return (
    <div className="presets" ref={ref}>
      <button className="topbar-btn" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        PRESETS ▾
      </button>
      {open && (
        <div className="presets-menu" role="menu">
          {PRESETS.map((p) => (
            <button
              key={p.id}
              role="menuitem"
              className="presets-item"
              onClick={() => {
                applyPreset(p.patch);
                setOpen(false);
              }}
            >
              {p.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export function ShareButton(): React.JSX.Element {
  const [copied, setCopied] = useState(false);
  return (
    <button
      className={`topbar-btn ${copied ? "copied" : ""}`}
      onClick={() => {
        const url = paramsToUrl(useStore.getState().params);
        void navigator.clipboard.writeText(url).then(() => {
          setCopied(true);
          setTimeout(() => setCopied(false), 1400);
        });
      }}
    >
      {copied ? "COPIED" : "SHARE"}
    </button>
  );
}

function MobileMenu(): React.JSX.Element {
  const [open, setOpen] = useState(false);
  const [prefs, setPrefs] = useState<GraphicsPrefs>(() => loadGraphicsPrefs());
  const ref = useRef<HTMLDivElement | null>(null);
  const site = useStore((s) => s.params.site);
  const reducesIlmenite = useStore((s) => s.result.ilmenite !== null);
  const scene = useStore((s) => polarScene(s.params));
  const workspaceMode = useStore((s) => s.workspaceMode);
  const viewMode = useStore((s) => s.customSite.viewMode);
  const learningMode = useStore((s) => s.ui.learningMode);
  const canUndo = useStore((s) => s.paramHistory.past.length > 0 || s.tour.activeId !== null);
  const canRedo = useStore((s) => s.paramHistory.future.length > 0);

  useEffect(() => {
    document.body.classList.toggle("selene-photo-mode", prefs.photoMode);
  }, [prefs.photoMode]);

  useEffect(() => {
    const onGraphics = (event: Event): void => {
      setPrefs((event as CustomEvent<GraphicsPrefs>).detail);
    };
    window.addEventListener(GRAPHICS_EVENT, onGraphics);
    return () => window.removeEventListener(GRAPHICS_EVENT, onGraphics);
  }, []);

  const updateGraphics = (patch: Partial<GraphicsPrefs>): void => {
    const next = { ...prefs, ...patch };
    setPrefs(next);
    publishGraphicsPrefs(next);
  };

  useMenu(ref, open, setOpen);

  return (
    <div className="presets" ref={ref}>
      <button className="topbar-btn" aria-label="Menu" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        ⋯
      </button>
      {open && (
        <div className="presets-menu" role="menu">
          {workspaceMode === "custom" ? (
            <>
              <div className="presets-section">VIEW</div>
              {(["planner", "explore"] as const).map((mode) => (
                <button
                  key={mode}
                  role="menuitemradio"
                  aria-checked={viewMode === mode}
                  className="presets-item"
                  onClick={() => {
                    useStore.getState().setCustomViewMode(mode);
                    setOpen(false);
                  }}
                >
                  {mode === "planner"
                    ? "Planner review — top down"
                    : "Explore — orbit"}{viewMode === mode ? " ✓" : ""}
                </button>
              ))}
            </>
          ) : (
            <>
              <div className="presets-section">TOURS</div>
              {TOURS.map((tour) => (
                <button
                  key={tour.id}
                  role="menuitem"
                  className="presets-item"
                  onClick={() => {
                    useStore.getState().startTour(tour.id);
                    setOpen(false);
                  }}
                >
                  {tour.label}
                </button>
              ))}
              <div className="presets-section">ASSETS</div>
              {equipmentFor(site, reducesIlmenite, scene).map(([key, label]) => (
                <button
                  key={key}
                  role="menuitem"
                  className="presets-item"
                  onClick={() => {
                    const store = useStore.getState();
                    store.setUi({ selectedAsset: key });
                    store.flyTo(key);
                    setOpen(false);
                  }}
                >
                  {label}
                </button>
              ))}
              <div className="presets-section">PRESETS</div>
              {PRESETS.map((p) => (
                <button
                  key={p.id}
                  role="menuitem"
                  className="presets-item"
                  onClick={() => {
                    applyPreset(p.patch);
                    setOpen(false);
                  }}
                >
                  {p.label}
                </button>
              ))}
            </>
          )}
          <div className="presets-section">APP</div>
          {workspaceMode === "authored" && (
            <>
              <button
                role="menuitem"
                className="presets-item"
                disabled={!canUndo}
                onClick={() => {
                  useStore.getState().undoParams();
                  setOpen(false);
                }}
              >
                Undo last change
              </button>
              <button
                role="menuitem"
                className="presets-item"
                disabled={!canRedo}
                onClick={() => {
                  useStore.getState().redoParams();
                  setOpen(false);
                }}
              >
                Redo
              </button>
              <button
                role="menuitem"
                className="presets-item"
                onClick={() => {
                  const store = useStore.getState();
                  const next = !store.ui.learningMode;
                  store.setUi({ learningMode: next });
                  if (next) {
                    publishGraphicsPrefs({ ...loadGraphicsPrefs(), brightLighting: true, daylightLock: true });
                  }
                  setOpen(false);
                }}
              >
                Learning mode — {learningMode ? "on" : "off"}
              </button>
              <button
                role="menuitem"
                className="presets-item"
                onClick={() => {
                  useStore.getState().setUi({ missionBriefOpen: true });
                  setOpen(false);
                }}
              >
                Mission brief
              </button>
              <button
                role="menuitem"
                className="presets-item"
                onClick={() => {
                  useStore.getState().setUi({ mobileTab: "study", sheetDetent: "full" });
                  setOpen(false);
                }}
              >
                Trade study
              </button>
              <button
                role="menuitem"
                className="presets-item"
                onClick={() => {
                  const url = paramsToUrl(useStore.getState().params);
                  void navigator.clipboard.writeText(url);
                  setOpen(false);
                }}
              >
                Share — copy link
              </button>
            </>
          )}
          <button
            role="menuitem"
            className="presets-item"
            onClick={() => {
              useStore.getState().setUi({ aboutOpen: true });
              setOpen(false);
            }}
          >
            About
          </button>
          <div className="presets-section">GRAPHICS</div>
          <button
            role="menuitem"
            className="presets-item"
            onClick={() => updateGraphics({ tier: prefs.tier === "auto" ? "medium" : "auto" })}
          >
            Tier — {prefs.tier}
          </button>
          <button
            role="menuitem"
            className="presets-item"
            onClick={() => updateGraphics({ bloom: !prefs.bloom })}
          >
            Bloom — {prefs.bloom ? "on" : "off"}
          </button>
          <button
            role="menuitem"
            className="presets-item"
            onClick={() => updateGraphics({ daylightLock: !prefs.daylightLock })}
          >
            Daylight lock — {prefs.daylightLock ? "on" : "off"}
          </button>
          <button
            role="menuitem"
            className="presets-item"
            onClick={() => updateGraphics({ photoMode: !prefs.photoMode })}
          >
            Photo mode — {prefs.photoMode ? "on" : "off"}
          </button>
          <button role="menuitem" className="presets-item" onClick={() => requestPhotoDownload()}>
            Download PNG
          </button>
        </div>
      )}
    </div>
  );
}
