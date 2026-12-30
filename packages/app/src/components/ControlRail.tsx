import { useMemo, useRef, useState } from "react";
import { fedSoilType, MARE_SITES, PARAM_META, PHYSICAL_CONSTANTS, fuelsLander, makesLanderFuel, nearTermFission, reactorFleet, simulate, sizeToDemand } from "@selene-isru/engine";
import type { DemandSizing, RefuelResult, SimParams, Warning } from "@selene-isru/engine";
import {
  heapsTailings,
  PLANNER_FIXED_INPUTS,
  groupsForSite,
  isChangedFromDefault,
  isModeChanged,
  matchesModeQuery,
  matchesParamQuery,
  railModeParamsForGroup,
  railParamsForGroup,
  WARNING_PARAM,
  type GroupDef,
  type NumericParamDef
} from "../controls/manifest";
import { GROUP_CAMERA } from "../viewer/bindings";
import { formatQtyProse, formatQtyText } from "../lib/format";
import { canonicalProfileJson, parseSiteProfileText, SAMPLE_POLAR_PROFILE } from "../lib/siteProfile";
import { ICE_RANGE, icePercent, iceRangeResults } from "../lib/ice";
import { MARE_IDS, marePatch, marePosition, percentText } from "../lib/mareSites";
import { NAMED_SOILS, soilName } from "../lib/soil";
import { LANDER_FUELS } from "../lib/landerFuel";
import { useStore } from "../state/store";
import { CoverDose } from "./CoverDose";
import { ParamRow } from "./ParamRow";
import { MEASURED_RIDGES, RIDGE_NAMES, ridgeEarthText, ridgeGroundText, ridgeLightText, ridgePosition } from "../lib/ridgeSites";
import { hasPolarLight, minesSoil } from "../lib/sites";

interface WarnInfo {
  severity: "caution" | "alarm";
  limit: number;
}

function warnedParams(warnings: Warning[]): Map<string, WarnInfo> {
  const map = new Map<string, WarnInfo>();
  for (const w of warnings) {
    const key = WARNING_PARAM[w.id];
    if (key === undefined || w.severity === "info") {
      continue;
    }
    const existing = map.get(key);
    if (existing === undefined || (existing.severity === "caution" && w.severity === "alarm")) {
      map.set(key, { severity: w.severity, limit: w.limit });
    }
  }
  return map;
}

interface ControlGroupsProps {
  /** mobile: one group open at a time */
  exclusive?: boolean;
}

export function ControlGroups({ exclusive = false }: ControlGroupsProps): React.JSX.Element {
  const params = useStore((s) => s.params);
  const result = useStore((s) => s.result);
  const [open, setOpen] = useState<Set<string>>(() => new Set(["mission"]));
  const [query, setQuery] = useState("");
  const [changedOnly, setChangedOnly] = useState(false);

  const { site, oxideModel, storageStream, cryoControlMode, polarProfileMode, polarProduct, enableSabatier, refuelDemand, landerFuel, equatorialProcess, ilmFeed, fissionConverter, fissionSiting, cableForm, nLandingZones, tHabitatCoverM, nLandingPads, padMethod, nDustLandingsPerYear, ridgeLocation, mareLocation, polarLayout, minePower, craterSupply, storageType, fissionMassBasis, deliveryLander, soilType, metalUsedKgPerYear } = params;
  // In Custom Site the equipment placed decides the process and layout, so the rail offers neither.
  const customWorkspace = useStore((s) => s.workspaceMode === "custom");
  // Engine-reported streams, joined so the memo only reruns when the set changes.
  const streamKey = result.cryo.inventories.map((inventory) => inventory.stream).sort().join(",");
  const groups = useMemo(() => {
    const visibility = { site, oxideModel, storageStream, cryoControlMode, polarProfileMode, polarProduct, enableSabatier, refuelDemand, landerFuel, equatorialProcess, ilmFeed, fissionConverter, fissionSiting, cableForm, nLandingZones, tHabitatCoverM, nLandingPads, padMethod, nDustLandingsPerYear, ridgeLocation, mareLocation, polarLayout, minePower, craterSupply, storageType, fissionMassBasis, deliveryLander, soilType, metalUsedKgPerYear };
    const activeStreams = new Set(streamKey.split(",").filter(Boolean));
    return groupsForSite(site)
      .filter((group) => !(customWorkspace && ((group.id === "oxygen-process" && equatorialProcess !== "ilmenite") || group.id === "layout")))
      .map((group) => ({ group, defs: railParamsForGroup(group, visibility, activeStreams).filter((def) => !(customWorkspace && PLANNER_FIXED_INPUTS.has(def.key))) }));
  }, [site, oxideModel, storageStream, cryoControlMode, polarProfileMode, polarProduct, enableSabatier, refuelDemand, landerFuel, equatorialProcess, ilmFeed, fissionConverter, fissionSiting, cableForm, nLandingZones, tHabitatCoverM, nLandingPads, padMethod, nDustLandingsPerYear, ridgeLocation, mareLocation, polarLayout, minePower, craterSupply, storageType, fissionMassBasis, deliveryLander, soilType, metalUsedKgPerYear, customWorkspace, streamKey]);
  const warned = useMemo(() => warnedParams(result.warnings), [result.warnings]);

  // A gated-off group's sliders cannot be shown, so they do not count either.
  const gatedOff = (group: GroupDef): boolean => group.gatedBy !== undefined && !params[group.gatedBy];
  const modesFor = (group: GroupDef): Array<keyof SimParams> =>
    railModeParamsForGroup(group, params).filter((key) => !(customWorkspace && PLANNER_FIXED_INPUTS.has(key)));
  const changedCount = groups.reduce(
    (count, { group, defs }) =>
      count +
      (gatedOff(group) ? [] : defs).filter((def) => isChangedFromDefault(params[def.key] as number, def.defaultValue)).length +
      modesFor(group).filter((key) => isModeChanged(params, key)).length,
    0
  );
  const filtering = query.trim().length > 0 || changedOnly;
  const shown = groups.map(({ group, defs }) => ({
    group,
    // A gated-off group (the Sabatier loop switched off) cannot show or use its
    // inputs, so a filter does not count them; its switch can still match.
    defs: filtering
      ? (gatedOff(group) ? [] : defs).filter((def) =>
          matchesParamQuery(def, group.label, query) &&
          (!changedOnly || isChangedFromDefault(params[def.key] as number, def.defaultValue))
        )
      : defs,
    // Selects and switches stay reachable through search and CHANGED too.
    modes: filtering
      ? modesFor(group).filter((key) =>
          matchesModeQuery(key, group.label, query) && (!changedOnly || isModeChanged(params, key))
        )
      : []
  }));
  const matchCount = shown.reduce((count, { defs, modes }) => count + defs.length + modes.length, 0);

  const toggle = (id: string): void => {
    setOpen((prev) => {
      const next = new Set(exclusive ? [] : prev);
      if (prev.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  };

  return (
    <div className="rail-groups">
      <ParameterNameToggle />
      <div className="rail-search" role="search">
        <input
          type="search"
          value={query}
          placeholder="Search inputs"
          aria-label="Search inputs by name, code name, or unit"
          onChange={(event) => setQuery(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Escape" && query.length > 0) {
              // Clearing the search is this key's whole job here.
              event.stopPropagation();
              setQuery("");
            }
          }}
        />
        <button
          type="button"
          className={changedOnly ? "active" : ""}
          aria-pressed={changedOnly}
          title="Show only inputs changed from their defaults"
          onClick={() => setChangedOnly((value) => !value)}
        >
          CHANGED · {changedCount}
        </button>
      </div>
      {filtering && (
        <p className="rail-filter-status mono" role="status">
          {matchCount === 0
            ? changedOnly && query.trim().length === 0
              ? "Every input is at its default."
              : "No inputs match."
            : `${matchCount} input${matchCount === 1 ? "" : "s"} shown`}
        </p>
      )}
      {shown.map(({ group, defs, modes }) =>
        // A group with nothing to adjust in this configuration (the propellant
        // plant while the pole stores water) is left out, not shown empty.
        (filtering
          ? defs.length === 0 && modes.length === 0
          : defs.length === 0 && group.gatedBy === undefined && railModeParamsForGroup(group, params).length === 0) ? null : (
          <RailGroup
            key={group.id}
            group={group}
            defs={defs}
            modes={filtering ? modes : null}
            open={filtering || open.has(group.id)}
            onToggle={() => toggle(group.id)}
            warned={warned}
          />
        )
      )}
    </div>
  );
}

function ParameterNameToggle(): React.JSX.Element {
  const mode = useStore((s) => s.ui.parameterNames);
  const setUi = useStore((s) => s.setUi);

  return (
    <div className="parameter-name-toggle" role="group" aria-label="Input name style">
      <span>INPUT NAMES</span>
      <button
        type="button"
        className={mode === "plain" ? "active" : ""}
        aria-pressed={mode === "plain"}
        onClick={() => setUi({ parameterNames: "plain" })}
      >
        PLAIN
      </button>
      <button
        type="button"
        className={mode === "code" ? "active" : ""}
        aria-pressed={mode === "code"}
        onClick={() => setUi({ parameterNames: "code" })}
      >
        CODE
      </button>
    </div>
  );
}

interface RailGroupProps {
  group: GroupDef;
  /** inputs to show, already filtered for configuration and search */
  defs: NumericParamDef[];
  /** selects and switches to show while filtering; null shows every control */
  modes: ReadonlyArray<keyof SimParams> | null;
  open: boolean;
  onToggle: () => void;
  warned: Map<string, WarnInfo>;
}

function RailGroup({ group, defs, modes, open, onToggle, warned }: RailGroupProps): React.JSX.Element {
  // A filter shows only the controls it counted.
  const customWorkspace = useStore((s) => s.workspaceMode === "custom");
  const showMode = (key: keyof SimParams): boolean =>
    !(customWorkspace && PLANNER_FIXED_INPUTS.has(key)) && (modes === null || modes.includes(key));
  const site = useStore((s) => s.params.site);
  const result = useStore((s) => s.result);
  const enableSabatier = useStore((s) => s.params.enableSabatier);
  const refuelsLanders = useStore((s) => fuelsLander(s.params));
  const setParam = useStore((s) => s.setParam);
  const flyTo = useStore((s) => s.flyTo);

  const readout = group.readout(result);
  const gatedOff = group.gatedBy !== undefined && !enableSabatier;
  const cameraKey = GROUP_CAMERA[site][group.id];

  return (
    <section className={`rail-group ${open ? "open" : ""}`}>
      <div className="rail-group-header">
        <button className="rail-group-toggle" aria-expanded={open} onClick={onToggle}>
          <span className="rail-group-caret">{open ? "▾" : "▸"}</span>
          <span className="rail-group-label">{group.label}</span>
        </button>
        <span className="rail-group-readout num">
          {formatQtyText(readout.value, readout.unit)}
        </span>
        {group.gatedBy !== undefined && showMode(group.gatedBy) && (
          <button
            className={`rail-gate ${enableSabatier ? "on" : ""}`}
            role="switch"
            aria-checked={enableSabatier}
            aria-label="Enable Sabatier loop"
            onClick={() => setParam("enableSabatier", !enableSabatier)}
          >
            <span className="rail-gate-knob" />
          </button>
        )}
        {cameraKey !== undefined && (
          <button
            className="rail-fly"
            title={`Fly camera to ${group.label}`}
            aria-label={`Fly camera to ${group.label}`}
            onClick={() => flyTo(cameraKey)}
          >
            ⌖
          </button>
        )}
      </div>
      {open && !gatedOff && (
        <div className="rail-group-body">
          {group.id === "mission" && site === "ridge" && showMode("ridgeLocation") && <RidgeLocationControls />}
          {group.id === "mission" && site === "equatorial" && showMode("mareLocation") && <MareLocationControls />}
          {group.id === "oxygen-process" && (showMode("equatorialProcess") || showMode("ilmFeed")) && (
            <OxygenProcessControls process={showMode("equatorialProcess")} feed={showMode("ilmFeed")} />
          )}
          {group.id === "extraction-mre" && showMode("soilType") && <SoilControls />}
          {group.id === "extraction-sub" && showMode("polarProduct") && <PolarProductControls />}
          {defs.some((def) => def.key === "chiIce") && <IceRangeNote />}
          {group.id === "layout" && (showMode("polarLayout") || showMode("minePower") || showMode("craterSupply")) && (
            <PlantLayoutControls layout={showMode("polarLayout")} mine={showMode("minePower")} supply={showMode("craterSupply")} />
          )}
          {group.id === "cryo" && (showMode("storageStream") || showMode("cryoControlMode")) && (
            <StorageModeControls stream={showMode("storageStream")} heat={showMode("cryoControlMode")} />
          )}
          {group.id === "campaign" && (showMode("deploymentManifest") || showMode("deliveryLander")) && (
            <CampaignModeControls
              manifest={showMode("deploymentManifest")}
              delivery={showMode("deliveryLander") && refuelsLanders}
            />
          )}
          {group.id === "construction" && defs.some((def) => def.key === "metalUsedKgPerYear") && <MetalNote />}
          {group.id === "site-prep" && (showMode("sitePrepTiming") || showMode("fillSource") || showMode("haulRoad") || showMode("padMethod")) && (
            <SitePrepControls timing={showMode("sitePrepTiming")} fill={showMode("fillSource")} road={showMode("haulRoad")} pad={showMode("padMethod")} />
          )}
          {group.id === "refuel" && (showMode("refuelDemand") || showMode("landerFuel")) && (
            <RefuelModeControls demand={showMode("refuelDemand")} fuel={showMode("landerFuel")} />
          )}
          {group.id === "power" && (showMode("fissionConverter") || showMode("fissionSiting") || showMode("cableForm") || showMode("powerStrings")) && (
            <FissionConverterControls
              converter={showMode("fissionConverter")}
              siting={showMode("fissionSiting")}
              cable={showMode("cableForm")}
              strings={showMode("powerStrings")}
            />
          )}
          {group.id === "power" && showMode("fissionMassBasis") && <ReactorFleetControls />}
          {group.id === "power" && showMode("storageType") && <NightStoreControls />}
          {group.id === "power" && hasPolarLight(site) && showMode("polarProfileMode") && <PolarSiteProfileControls />}
          {defs.map((def) => {
            const w = warned.get(def.key);
            return (
              <ParamRow key={def.key} def={def} warnSeverity={w?.severity} warnLimit={w?.limit} />
            );
          })}
        </div>
      )}
      {open && gatedOff && (
        <div className="rail-group-body rail-group-gated mono">
          SABATIER LOOP OFFLINE — toggle to enable CH₄ production
        </div>
      )}
    </section>
  );
}

function RidgeLocationControls(): React.JSX.Element {
  const location = useStore((s) => s.params.ridgeLocation);
  const imported = useStore((s) => s.params.polarProfileMode === "profile");
  const setParam = useStore((s) => s.setParam);

  return (
    <div className="rail-mode-grid">
      <label>
        <span>LOCATION</span>
        <select value={location} onChange={(event) => setParam("ridgeLocation", event.target.value as typeof location)}>
          {MEASURED_RIDGES.map((ridge) => (
            <option key={ridge} value={ridge}>{RIDGE_NAMES[ridge].toUpperCase()}</option>
          ))}
          <option value="manual">GENERIC RIDGE, SET BY HAND</option>
        </select>
      </label>
      {location === "manual" ? (
        <p className="rail-mode-note">An illustrated ridge, not a real place. Set its sunlight under Power, and its ground temperatures under Extraction and Cryogenics.</p>
      ) : (
        <p className="rail-mode-note">
          {ridgePosition(location)}: {imported ? "sunlight from the imported profile" : ridgeLightText(location)}. {ridgeEarthText(location)}. Surface{" "}
          {ridgeGroundText(location)}, from NASA's Diviner. The ground and skyline are NASA laser altimetry (LOLA)
          {location === "shackleton-rim" ? "" : ", sharpened from photographs of the sunlit ground"}; detail finer than 5 m is generated.
        </p>
      )}
    </div>
  );
}

function MareLocationControls(): React.JSX.Element | null {
  const planning = useStore((s) => s.workspaceMode === "custom");
  const location = useStore((s) => s.params.mareLocation);
  const grade = useStore((s) => s.params.fIlmenite);
  const basalt = useStore((s) => s.params.equatorialProcess === "ilmenite" && s.params.ilmFeed === "basalt");
  const applyPatch = useStore((s) => s.applyPatch);
  const site = location === "manual" ? null : MARE_SITES[location];
  // The planner draws its own flat ground.
  if (planning) return null;

  return (
    <div className="rail-mode-grid">
      <label>
        <span>LOCATION</span>
        <select value={location} onChange={(event) => applyPatch(marePatch(event.target.value as typeof location))}>
          <option value="manual">TYPICAL MARE</option>
          {MARE_IDS.map((id) => (
            <option key={id} value={id}>{MARE_SITES[id].label.toUpperCase()}</option>
          ))}
        </select>
      </label>
      {location === "manual" || site === null ? (
        <p className="rail-mode-note">An illustrated mare, not a real place. Pick an Apollo landing area for its real ground, soil, and night.</p>
      ) : (
        <p className="rail-mode-note">
          {marePosition(location)}, {site.fromLanderKm} km from the Apollo lander, outside NASA's 2 km keep-out. Soil brought home
          holds {percentText(site.fIlmenite)} ilmenite{grade === site.fIlmenite ? "" : `; this case uses ${percentText(grade)}`} and{" "}
          {site.tiO2SoilPct}% titanium dioxide{site.tiO2MapPct < 2 ? ", too little to see from orbit" : `; from orbit this spot reads ${site.tiO2MapPct}%`}.
          The longest night is {site.nightHours} h{site.nightHours > PHYSICAL_CONSTANTS.tNight.value + 5 ? ", stretched by the mountains around it" : ""}.
          Ground from NASA photographs; detail finer than 5 m is generated.
          {basalt && site.fIlmBasalt === null && " No high-titanium basalt was found here, so the crushed basalt feed is hypothetical."}
        </p>
      )}
    </div>
  );
}

function IceRangeNote(): React.JSX.Element {
  const params = useStore((s) => s.params);
  const output = useStore((s) => s.result.excavation.leanIceOutputFraction);
  const [lean, rich] = useMemo(() => iceRangeResults(params), [params]);
  const [low, high] = ICE_RANGE.map(icePercent);
  const size = (result: typeof lean): string =>
    `${formatQtyProse(result.energy.gridPowerW, "W")} and ${formatQtyProse(result.logistics.totalInfraMassKg, "kg")}`;

  return (
    <p className="rail-mode-note">
      NASA's LCROSS impact measured {icePercent(PHYSICAL_CONSTANTS.chiIceLcross.value)} ice in one crater, give or take{" "}
      {icePercent(PHYSICAL_CONSTANTS.chiIceLcrossSigma.value)}. Sized for {low} ice, this plant needs {size(lean)}; for {high}, {size(rich)}.
      {output !== null && output < 1 && ` Built as set, it makes ${Math.round(output * 100)}% of its target if the ice turns out to be ${low}.`}
    </p>
  );
}

function SoilControls(): React.JSX.Element {
  const type = useStore((s) => s.params.soilType);
  const site = useStore((s) => s.params.site);
  const mareLocation = useStore((s) => s.params.mareLocation);
  const fed = useStore((s) => s.result.electrolysis.soil);
  const setParam = useStore((s) => s.setParam);

  return (
    <div className="rail-mode-grid">
      <label>
        <span>SOIL</span>
        <select value={type} onChange={(event) => setParam("soilType", event.target.value as typeof type)}>
          <option value="site">SITE'S OWN: {soilName(fedSoilType({ site, soilType: "site", mareLocation })).toUpperCase()}</option>
          {NAMED_SOILS.map((soil) => (
            <option key={soil} value={soil}>{soilName(soil).toUpperCase()}</option>
          ))}
          <option value="custom">SET BY HAND</option>
        </select>
      </label>
      <p className="rail-mode-note">
        {fed === "custom"
          ? "The oxides, melting heat, viscosity, yield, and efficiency below are used as they stand."
          : "Its oxides, heat, viscosity, yield, and efficiency come with it, and follow the melt temperature. Current efficiency and yield below are quoted for low-titanium mare at 2,200 K; moving one moves this soil in proportion."}
      </p>
    </div>
  );
}

function StorageModeControls({ stream: showStream, heat: showHeat }: { stream: boolean; heat: boolean }): React.JSX.Element {
  const stream = useStore((s) => s.params.storageStream);
  const mode = useStore((s) => s.params.cryoControlMode);
  const setParam = useStore((s) => s.setParam);

  return (
    <div className="rail-mode-grid">
      {showStream && <label>
        <span>STORED STREAM</span>
        <select value={stream} onChange={(event) => setParam("storageStream", event.target.value as typeof stream)}>
          <option value="auto">AUTO BY SITE</option>
          <option value="lox">LIQUID OXYGEN</option>
          <option value="water-ice">WATER ICE</option>
          <option value="liquid-water">LIQUID WATER</option>
          <option value="lh2">LIQUID HYDROGEN</option>
          <option value="lch4">LIQUID METHANE</option>
          <option value="co2-feed">CARBON DIOXIDE FEED</option>
          <option value="custom">CUSTOM CRYOGEN</option>
        </select>
      </label>}
      {showHeat && <label>
        <span>HEAT CONTROL</span>
        <select value={mode} onChange={(event) => setParam("cryoControlMode", event.target.value as typeof mode)}>
          <option value="zero-boiloff">ZERO BOIL-OFF</option>
          <option value="passive">PASSIVE LOSS</option>
          <option value="capacity-limited">CAPACITY LIMITED</option>
        </select>
      </label>}
    </div>
  );
}

function FissionConverterControls({
  converter: showConverter,
  siting: showSiting,
  cable: showCable,
  strings: showStrings
}: { converter: boolean; siting: boolean; cable: boolean; strings: boolean }): React.JSX.Element {
  const converter = useStore((s) => s.params.fissionConverter);
  const strings = useStore((s) => s.params.powerStrings);
  const siting = useStore((s) => s.params.fissionSiting);
  const cableForm = useStore((s) => s.params.cableForm);
  // NASA's near-term units come with their own four strings.
  const nearTerm = useStore((s) => nearTermFission(s.params));
  const setParam = useStore((s) => s.setParam);

  return (
    <div className="rail-mode-grid">
      {showConverter && <label>
        <span>FISSION CONVERTER</span>
        <select value={converter} onChange={(event) => setParam("fissionConverter", event.target.value as typeof converter)}>
          <option value="brayton">CLOSED BRAYTON</option>
          <option value="stirling">FREE-PISTON STIRLING</option>
          <option value="thermoelectric">STATIC THERMOELECTRIC</option>
        </select>
      </label>}
      {showConverter && converter === "stirling" && (
        <p className="rail-mode-note">
          Stirling reaches a larger fraction of Carnot as its temperature ratio widens, with modular convertors that
          gain no economy of scale. NASA&apos;s lunar Stirling designs run hot ends of 850–1,050 K and cold ends of
          420–500 K; set the temperatures to match.
        </p>
      )}
      {showConverter && converter === "thermoelectric" && (
        <p className="rail-mode-note">
          Thermoelectric couples have no moving parts but convert only a few percent of the reactor&apos;s heat, so the
          reactor and radiator grow. NASA&apos;s 2006 lunar study ran SiGe at 1,250 K hot and 750 K cold; set the
          temperatures to match.
        </p>
      )}
      {showSiting && <label>
        <span>REACTOR SITING</span>
        <select value={siting} onChange={(event) => setParam("fissionSiting", event.target.value as typeof siting)}>
          <option value="surface">SURFACE, OWN SHIELD</option>
          <option value="terrain">BEHIND A HILL OR IN A DIP</option>
          <option value="berm">INSIDE A REGOLITH BERM</option>
          <option value="buried">BURIED IN REGOLITH</option>
        </select>
      </label>}
      {showSiting && siting === "buried" && (
        <p className="rail-mode-note">
          Regolith shields the outpost, so separation no longer sizes the shield and the reactor can sit 100 m away, as
          in NASA&apos;s 2008 emplaced design. The excavation fleet digs the hole before the first product; the
          energy to dig it and the crew-assisted installation are not charged.
        </p>
      )}
      {showSiting && siting === "terrain" && (
        <p className="rail-mode-note">
          Natural ground hides the reactor from the outpost, so its shield protects only its own equipment. NASA&apos;s
          2026 dose runs found a 3 m rise or depression enough. The model does not check that the ground is there: all
          six named ridges have some within 325 m, and flat mare needs a crater. Nobody may walk or land where the
          reactor is in sight.
        </p>
      )}
      {showSiting && siting === "berm" && (
        <p className="rail-mode-note">
          A ring of heaped regolith blocks the outpost&apos;s line to the reactor, as in one of four layouts NASA
          compared for a 40 kWe plant. It lets the reactor sit 200 m away without a deep hole, but its delivered shield
          is heavier than a buried reactor&apos;s, and the default ring is several hundred tonnes for the fleet to move
          before the first product.
        </p>
      )}
      {showCable && <label>
        <span>TRANSMISSION</span>
        <select value={cableForm} onChange={(event) => setParam("cableForm", event.target.value as typeof cableForm)}>
          <option value="ac">THREE-PHASE AC</option>
          <option value="dc">BIPOLAR DC</option>
        </select>
      </label>}
      {showStrings && !nearTerm && <label>
        <span>POWER STRINGS</span>
        <select value={strings} onChange={(event) => setParam("powerStrings", event.target.value as typeof strings)}>
          <option value="4x25">4 × 25% (NASA BASELINE)</option>
          <option value="2x50">2 × 50%</option>
          <option value="1x100">1 × 100%</option>
          <option value="3x50">3 × 50%, ONE SPARE</option>
          <option value="4x50">4 × 50%, FULL POWER AFTER A FAILURE</option>
          <option value="2x100">2 × 100%, FULL POWER AFTER A FAILURE</option>
        </select>
      </label>}
    </div>
  );
}

function ReactorFleetControls(): React.JSX.Element {
  const params = useStore((s) => s.params);
  const power = useStore((s) => s.result.power);
  const setParam = useStore((s) => s.setParam);
  const near = params.fissionMassBasis === "nearTerm";
  const other = useMemo(() => simulate({ ...params, fissionMassBasis: near ? "megawatt" : "nearTerm" }).power, [params, near]);
  const { installed, running } = reactorFleet(params);
  const spares = installed - running;

  return (
    <div className="rail-mode-grid">
      <label>
        <span>REACTOR MASSES</span>
        <select value={params.fissionMassBasis} onChange={(event) => setParam("fissionMassBasis", event.target.value as typeof params.fissionMassBasis)}>
          <option value="megawatt">MEGAWATT-CLASS STUDIES</option>
          <option value="nearTerm">NASA NEAR-TERM, 10–100 KW</option>
        </select>
      </label>
      {params.fissionConverter === "thermoelectric" ? (
        <p className="rail-mode-note">NASA&apos;s near-term designs use a Brayton or a Stirling, so a thermoelectric plant keeps the megawatt-class masses.</p>
      ) : (
        <p className="rail-mode-note">
          {running === 1 ? "One reactor carries" : `${running} reactors share`} the load
          {spares > 0 && ` with ${spares} spare`}, {formatQtyProse(power.reactorUnitKwe * 1000, "W")}{installed > 1 && " each"}
          {running > 1 && ", and their doses add, so each needs a heavier shield"}.{" "}
          {power.outputWithReactorDown >= 1
            ? "Losing one costs no power."
            : power.outputWithReactorDown > 0
              ? `Losing one leaves ${Math.round(power.outputWithReactorDown * 100)}% of it.`
              : "Losing it stops the plant."}{" "}
          The fission option would land {formatQtyProse(power.nuclearMassKg, "kg")}; on {near ? "the megawatt-class studies" : "NASA's near-term designs"},{" "}
          {formatQtyProse(other.nuclearMassKg, "kg")}.
        </p>
      )}
    </div>
  );
}

function NightStoreControls(): React.JSX.Element {
  const params = useStore((s) => s.params);
  const power = useStore((s) => s.result.power);
  const setParam = useStore((s) => s.setParam);
  const battery = params.storageType === "battery";
  const other = useMemo(() => simulate({ ...params, storageType: battery ? "fuelCell" : "battery" }).power, [params, battery]);

  return (
    <div className="rail-mode-grid">
      <label>
        <span>SOLAR NIGHT STORE</span>
        <select value={params.storageType} onChange={(event) => setParam("storageType", event.target.value as typeof params.storageType)}>
          <option value="fuelCell">HYDROGEN FUEL CELL</option>
          <option value="battery">LITHIUM-ION BATTERIES</option>
        </select>
      </label>
      <p className="rail-mode-note">
        Riding out {formatQtyProse(power.solarStorageHours, "h")} of dark takes {formatQtyProse(power.solarStorageKg, "kg")} of{" "}
        {battery ? "batteries" : "fuel cells and tanks"}. The whole solar option would land {formatQtyProse(power.solarMassKg, "kg")}; with{" "}
        {battery ? "fuel cells" : "batteries"}, {formatQtyProse(other.solarMassKg, "kg")}. Batteries only win when the dark is hours long, not days.
      </p>
    </div>
  );
}

function OxygenProcessControls({ process: showProcess, feed: showFeed }: { process: boolean; feed: boolean }): React.JSX.Element {
  const process = useStore((s) => s.params.equatorialProcess);
  const feed = useStore((s) => s.params.ilmFeed);
  const setParam = useStore((s) => s.setParam);

  return (
    <div className="rail-mode-grid">
      {showProcess && <label>
        <span>OXYGEN PROCESS</span>
        <select value={process} onChange={(event) => setParam("equatorialProcess", event.target.value as typeof process)}>
          <option value="mre">MOLTEN REGOLITH ELECTROLYSIS</option>
          <option value="ilmenite">ILMENITE H₂ REDUCTION</option>
        </select>
      </label>}
      {showFeed && process === "ilmenite" && (
        <label>
          <span>FEEDSTOCK</span>
          <select value={feed} onChange={(event) => setParam("ilmFeed", event.target.value as typeof feed)}>
            <option value="soil">MARE SOIL</option>
            <option value="basalt">CRUSHED HIGH-TI BASALT</option>
          </select>
        </label>
      )}
      {process === "ilmenite" && (
        <p className="rail-mode-note">
          {feed === "basalt"
            ? "Basalt is mined from under its overburden, crushed and ground to free the ilmenite, and its ilmenite concentrated,"
            : "Soil is sized and its ilmenite concentrated,"}{" "}
          reduced by hydrogen at about 1,000 °C, and the water split. Calibrated to Eagle Engineering's 1988 pilot plant
          design.
        </p>
      )}
    </div>
  );
}

function PolarProductControls(): React.JSX.Element {
  const product = useStore((s) => s.params.polarProduct);
  const sabatier = useStore((s) => s.params.enableSabatier);
  const setParam = useStore((s) => s.setParam);

  return (
    <div className="rail-mode-grid">
      <label>
        <span>POLAR PRODUCT</span>
        <select value={product} onChange={(event) => setParam("polarProduct", event.target.value as typeof product)}>
          <option value="water">STORED WATER</option>
          <option value="propellant">LOX + LH₂ PROPELLANT</option>
        </select>
      </label>
      {sabatier && <p className="rail-mode-note">The Sabatier loop is on, so it sets the products: LOX, methane, and leftover LH₂.</p>}
    </div>
  );
}

function PlantLayoutControls({ layout: showLayout, mine: showMine, supply: showSupply }: { layout: boolean; mine: boolean; supply: boolean }): React.JSX.Element {
  const layout = useStore((s) => s.params.polarLayout);
  const mine = useStore((s) => s.params.minePower);
  const supply = useStore((s) => s.params.craterSupply);
  const ridge = useStore((s) => s.result.ridgePlant);
  const power = useStore((s) => s.result.power);
  const setParam = useStore((s) => s.setParam);

  return (
    <div className="rail-mode-grid">
      {showLayout && (
        <label>
          <span>PROCESSING PLANT</span>
          <select value={layout} onChange={(event) => setParam("polarLayout", event.target.value as typeof layout)}>
            <option value="crater">IN THE CRATER, WITH THE MINE</option>
            <option value="ridge">ON THE SUNLIT RIDGE, BY TANKER</option>
          </select>
        </label>
      )}
      {showMine && ridge !== null && (
        <label>
          <span>MINE POWER</span>
          <select value={mine} onChange={(event) => setParam("minePower", event.target.value as typeof mine)}>
            <option value="cable">CABLE FROM THE RIDGE</option>
            <option value="beam">LASER BEAMS FROM THE RIDGE</option>
            <option value="reactor">ITS OWN REACTOR</option>
          </select>
        </label>
      )}
      {showSupply && ridge === null && (
        <label>
          <span>SOLAR POWER FROM THE RIM</span>
          <select value={supply} onChange={(event) => setParam("craterSupply", event.target.value as typeof supply)}>
            <option value="cable">CABLE DOWN THE CRATER WALL</option>
            <option value="beam">LASER BEAMS</option>
          </select>
        </label>
      )}
      {ridge !== null ? (
        <p className="rail-mode-note">
          {ridge.tankerCount} tankers make {formatQtyText(ridge.tripsPerDay, "1", 3)} trips a day between them. The mine draws{" "}
          {formatQtyText(ridge.minePowerW, "W")}; everything else runs on the ridge. The tankers&rsquo; ice is thawed with electric
          heat, though NASA&rsquo;s study lets sunlight do much of it.
        </p>
      ) : (
        <p className="rail-mode-note">
          The whole plant stands in the dark beside the mine, on a reactor or on solar power from the rim. Solar would land{" "}
          {formatQtyProse(power.solarMassKg, "kg")}, {supply === "cable"
            ? `${formatQtyProse(power.craterCableKg, "kg")} of it the cable`
            : `${formatQtyProse(power.beamHardwareKg, "kg")} of it lasers and receivers`}; a reactor, {formatQtyProse(power.nuclearMassKg, "kg")}.
        </p>
      )}
    </div>
  );
}

function CampaignModeControls({ manifest: showManifest, delivery: showDelivery }: { manifest: boolean; delivery: boolean }): React.JSX.Element {
  const manifest = useStore((s) => s.params.deploymentManifest);
  const delivery = useStore((s) => s.params.deliveryLander);
  const setParam = useStore((s) => s.setParam);

  return (
    <div className="rail-mode-grid">
      {showManifest && <label>
        <span>DEPLOYMENT LANDERS</span>
        <select value={manifest} onChange={(event) => setParam("deploymentManifest", event.target.value as typeof manifest)}>
          <option value="dedicated">DEDICATED (WHOLE LANDERS)</option>
          <option value="shared">SHARED (MASS SHARE)</option>
        </select>
      </label>}
      {showDelivery && <label>
        <span>CARGO AFTER THE FIRST PRODUCT</span>
        <select value={delivery} onChange={(event) => setParam("deliveryLander", event.target.value as typeof delivery)}>
          <option value="expendable">LANDERS USED ONCE</option>
          <option value="refuelled">LANDER REFUELLED HERE</option>
        </select>
      </label>}
      {showDelivery && delivery === "refuelled" && <p className="rail-mode-note">
        Spares and later landings wait in orbit for a reusable lander that burns the plant&apos;s own propellant. The lander&apos;s
        inputs are under Reusable lander.
      </p>}
    </div>
  );
}

/** Names of the metals a plant can leave. */
const METAL_NAMES: Record<string, string> = { Si: "silicon", Ti: "titanium", Al: "aluminium", Fe: "iron", Mg: "magnesium", Ca: "calcium" };

function MetalNote(): React.JSX.Element {
  const metal = useStore((s) => s.result.metal);
  const wanted = useStore((s) => s.params.metalUsedKgPerYear);
  const mix = [...metal.byMetal].sort((a, b) => b.kgPerDay - a.kgPerDay);
  const share = (kgPerDay: number): string => `${Math.round((100 * kgPerDay) / metal.madeKgPerDay)}%`;
  return (
    <p className="rail-mode-note">
      Making oxygen leaves {formatQtyProse(metal.madeKgPerDay, "kg/day")} of metal
      {mix.length > 1 ? `: ${mix.map((flow) => `${METAL_NAMES[flow.metal] ?? flow.metal} ${share(flow.kgPerDay)}`).join(", ")}` : `, all of it ${METAL_NAMES[mix[0]?.metal ?? "Fe"]}`}.{" "}
      {wanted === 0
        ? "It saves nothing until the site has a use for it."
        : `The site uses ${formatQtyProse(metal.usedKgPerYear, "kg/yr")}${metal.usedKgPerYear < wanted ? ", all of it," : ""} in place of ${formatQtyProse(metal.landedSavedKgPerYear, "kg/yr")} of parts from Earth.`}
    </p>
  );
}

function SitePrepControls({ timing: showTiming, fill: showFill, road: showRoad, pad: showPad }: { timing: boolean; fill: boolean; road: boolean; pad: boolean }): React.JSX.Element {
  const fill = useStore((s) => s.params.fillSource);
  const canHeap = useStore((s) => heapsTailings(s.params));
  const tailingsKg = useStore((s) => s.result.sitePrep.tailingsFillKg);
  const timing = useStore((s) => s.params.sitePrepTiming);
  const method = useStore((s) => s.params.padMethod);
  const road = useStore((s) => s.params.haulRoad);
  const savedW = useStore((s) => s.result.excavation.surfaceDriveW);
  const pads = useStore((s) => s.result.sitePrep.landingPads);
  const setParam = useStore((s) => s.setParam);

  return (
    <div className="rail-mode-grid">
      {showTiming && <label>
        <span>SITE WORKS TIMING</span>
        <select value={timing} onChange={(event) => setParam("sitePrepTiming", event.target.value as typeof timing)}>
          <option value="before">BEFORE THE FIRST PRODUCT</option>
          <option value="alongside">ALONGSIDE PRODUCTION</option>
        </select>
      </label>}
      {showFill && canHeap && <label>
        <span>BERM AND COVER FILL</span>
        <select value={fill} onChange={(event) => setParam("fillSource", event.target.value as typeof fill)}>
          <option value="regolith">DUG REGOLITH</option>
          <option value="tailings">PLANT TAILINGS FIRST</option>
        </select>
      </label>}
      {showRoad && <label>
        <span>HAUL ROUTE</span>
        <select value={road} onChange={(event) => setParam("haulRoad", event.target.value as typeof road)}>
          <option value="none">BARE GROUND</option>
          <option value="graded">GRADED SOIL ROAD</option>
        </select>
      </label>}
      {showPad && <label>
        <span>LANDING PAD OUTER RING</span>
        <select value={method} onChange={(event) => setParam("padMethod", event.target.value as typeof method)}>
          <option value="sintered">SINTERED</option>
          <option value="polymer">POLYMER-BOUND SOIL</option>
          <option value="gravel">RAKED GRAVEL</option>
        </select>
      </label>}
      {showTiming && <p className="rail-mode-note">
        The plant&apos;s own excavators cut landing zones, heap berms against rocket ejecta, and pile raw regolith over the
        habitat. {timing === "before" ? "Production waits for them if they outlast commissioning." : "They use only the capacity mining leaves."}
      </p>}
      {showFill && canHeap && tailingsKg > 0 && <p className="rail-mode-note">
        {formatQtyProse(tailingsKg, "kg")} of the fill is tailings the excavators already haul from the plant, so nobody digs it twice.
      </p>}
      {showRoad && <p className="rail-mode-note">
        A road round the haul loop {road === "graded" ? "saves" : "would save"} the excavators {formatQtyProse(savedW, "W")} of
        soft ground and bumps, for {formatQtyProse(PHYSICAL_CONSTANTS.mRoadMachineKg.value, "kg")} of machinery landed to build it.
      </p>}
      {showTiming && <CoverDose />}
      {showPad && pads > 0 && <p className="rail-mode-note">
        A reusable pad&apos;s inner disc is sintered with microwaves. {
          method === "sintered" ? "So is its outer ring: little is landed, but it takes the most energy."
          : method === "polymer" ? "Its outer ring is bound with polymer landed from Earth: fast, but tonnes per pad."
          : "Its outer ring is rock raked from the regolith: little power, but slow."
        }
      </p>}
    </div>
  );
}

function RefuelModeControls({ demand: showDemand, fuel: showFuel }: { demand: boolean; fuel: boolean }): React.JSX.Element {
  const params = useStore((s) => s.params);
  const result = useStore((s) => s.result);
  const setParam = useStore((s) => s.setParam);
  const { refuelDemand: demand, landerFuel } = params;
  const { production, refuel, depot } = result;
  const fuel = LANDER_FUELS[landerFuel].name;
  const otherFuel = landerFuel === "methane" ? "hydrogen" : "methane";
  const other = useMemo(() => (refuel === null ? null : simulate({ ...params, landerFuel: otherFuel }).refuel), [params, refuel, otherFuel]);

  return (
    <div className="rail-mode-grid">
      {showDemand && <label>
        <span>PRODUCT DEMAND</span>
        <select value={demand} onChange={(event) => setParam("refuelDemand", event.target.value as typeof demand)}>
          <option value="none">EVERY KG USEFUL</option>
          <option value="lander">REFUELLED LANDER</option>
          <option value="depot">ORBITING DEPOT</option>
        </select>
      </label>}
      {showFuel && <label>
        <span>LANDER FUEL</span>
        <select value={landerFuel} onChange={(event) => setParam("landerFuel", event.target.value as typeof landerFuel)}>
          <option value="hydrogen">LIQUID HYDROGEN</option>
          <option value="methane">LIQUID METHANE</option>
        </select>
      </label>}
      {!fuelsLander(params) && (
        <p className="rail-mode-note">This plant turns its hydrogen into methane, so it can only refuel a methane lander.</p>
      )}
      {depot !== null && (
        <p className="rail-mode-note">
          Tankers based at the plant lift its {makesLanderFuel(params) ? "propellant" : "oxygen"} to a depot in the staging orbit and burn
          the rest getting there. Each kilogram made saves {depot.leoSavedPerProductKg.toFixed(2)} kg in LEO, against {params.gearRatio} if
          it were used on the surface.
        </p>
      )}
      {refuel !== null && (
        <p className="rail-mode-note">
          A reusable lander based at the plant flies round trips to a staging orbit on oxygen and {fuel}. The campaign credits
          only the propellant it burns{makesLanderFuel(params) ? "" : `; its ${fuel} comes from Earth`}.
          {other !== null &&
            ` It needs ${(refuel.earthPropellantKgPerYear / 1000).toFixed(1)} t/yr of propellant from Earth; a ${otherFuel} lander would need ${(other.earthPropellantKgPerYear / 1000).toFixed(1)}.`}
          {landerFuel === "methane" && makesLanderFuel(params) && production.ch4KgPerDay > 0 &&
            ` Each kilogram of methane takes ${(production.co2ImportedKgPerDay / production.ch4KgPerDay).toFixed(2)} kg of CO₂ from Earth, so landing methane would be lighter.`}
        </p>
      )}
      {showDemand && demand === "lander" && <SizeToDemandControl />}
    </div>
  );
}

/**
 * Sets the plant target from the demand: the engine's sizeToDemand() finds
 * the smallest plant that meets the lander's demand for everything it makes.
 * It runs the engine up to about a hundred times, so only on a click; the change goes
 * through applyPatch, which takes the whole case, and is one undo step.
 *
 * Authored cases only: a Custom Site's output comes from its placed
 * equipment, not the plain model the solver runs, and its inputs belong to
 * the design rather than the authored case applyPatch replaces.
 */
function SizeToDemandControl(): React.JSX.Element | null {
  const params = useStore((s) => s.params);
  const applies = useStore((s) => s.workspaceMode === "authored" && s.result.refuel !== null);
  const applyPatch = useStore((s) => s.applyPatch);
  // The note describes the case it sized; any later edit retires it.
  const [note, setNote] = useState<{ params: SimParams; text: string } | null>(null);
  if (!applies) return null;

  const size = (): void => {
    const sizing = sizeToDemand(params);
    if (sizing === null) return;
    applyPatch({ ...params, targetKgPerDay: sizing.targetKgPerDay });
    const after = useStore.getState();
    setNote({ params: after.params, text: sizingNote(sizing, after.params, after.result.refuel) });
  };

  return (
    <div className="rail-sizing">
      <button type="button" onClick={size} title="Set the plant target to the smallest plant that meets the lander's demand for everything it makes">
        SIZE PLANT TO DEMAND
      </button>
      {note !== null && note.params === params && <p className="rail-mode-note" role="status">{note.text}</p>}
    </div>
  );
}

function sizingNote(sizing: DemandSizing, params: SimParams, refuel: RefuelResult | null): string {
  const target = formatQtyProse(sizing.targetKgPerDay, "kg/day");
  if (sizing.bound === "min") {
    return `Target held at its ${target} minimum: even the smallest plant meets the lander's demand.`;
  }
  if (sizing.bound === "unmet") {
    return `No plant size up to the ${formatQtyProse(PARAM_META.targetKgPerDay.max, "kg/day")} maximum meets the lander's ${sizing.limitedBy} demand; target set to ${target}, which comes closest.`;
  }
  if (minesSoil(params.site)) return `Target set to ${target} of oxygen: the lander burns all of it.`;
  const surplus = refuel === null ? 0 : refuel.surplusKgPerDay;
  const fuel = LANDER_FUELS[params.landerFuel].name;
  const over = params.landerFuel === "methane" ? "other product" : sizing.limitedBy === "hydrogen" ? "oxygen" : "hydrogen";
  return `Target set to ${target} of water: it meets the lander's oxygen${makesLanderFuel(params) ? ` and ${fuel}` : ""} demand${
    surplus > 0 ? `, with ${formatQtyProse(surplus, "kg/day")} of ${over} left over` : ""
  }.`;
}

function PolarSiteProfileControls(): React.JSX.Element {
  const mode = useStore((state) => state.params.polarProfileMode);
  const profile = useStore((state) => state.result.power.siteProfile);
  const setParam = useStore((state) => state.setParam);
  const input = useRef<HTMLInputElement | null>(null);
  const [status, setStatus] = useState("");

  const applyProfile = (payload: string, message: string): void => {
    setParam("polarProfileData", payload);
    setParam("polarProfileMode", "profile");
    setStatus(message);
  };

  const importFile = async (file: File): Promise<void> => {
    try {
      const parsed = parseSiteProfileText(await file.text(), file.name);
      applyProfile(canonicalProfileJson(parsed), `Loaded ${parsed.points.length} profile points`);
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "Profile import failed");
    }
  };

  const downloadTemplate = (): void => {
    const blob = new Blob([JSON.stringify(SAMPLE_POLAR_PROFILE, null, 2)], { type: "application/json" });
    const href = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = href;
    anchor.download = "selene-polar-site-profile.json";
    anchor.click();
    URL.revokeObjectURL(href);
  };

  return (
    <div className="site-profile-control">
      <div className="site-profile-head"><span>POLAR SITE PROFILE</span><strong>{mode === "profile" ? "TIME-RESOLVED" : "SCALAR"}</strong></div>
      <div className="site-profile-actions">
        <button type="button" className={mode === "scalar" ? "active" : ""} onClick={() => setParam("polarProfileMode", "scalar")}>SCALAR</button>
        <button type="button" onClick={() => input.current?.click()}>IMPORT JSON / CSV</button>
        <button type="button" onClick={() => applyProfile(canonicalProfileJson(SAMPLE_POLAR_PROFILE), "Illustrative sample profile loaded")}>USE SAMPLE</button>
        <button type="button" onClick={downloadTemplate}>TEMPLATE</button>
      </div>
      <input ref={input} hidden type="file" accept=".json,.csv,application/json,text/csv" onChange={(event) => {
        const file = event.target.files?.[0];
        if (file !== undefined) void importFile(file);
        event.currentTarget.value = "";
      }} />
      <dl>
        <div><dt>Name</dt><dd>{profile.name}</dd></div>
        <div><dt>Cycle / delivered</dt><dd>{formatQtyText(profile.cycleHours, "h")} · {(profile.averageDeliveredFraction * 100).toFixed(1)}%</dd></div>
        <div><dt>Longest receiver outage</dt><dd>{formatQtyText(profile.longestReceiverOutageHours, "h")}</dd></div>
        <div><dt>Surface range</dt><dd>{profile.minimumSurfaceTemperatureK.toFixed(0)}–{profile.maximumSurfaceTemperatureK.toFixed(0)} K</dd></div>
      </dl>
      {status.length > 0 && <small>{status}</small>}
    </div>
  );
}

export function ControlRail(): React.JSX.Element {
  return (
    <nav className="app-rail" aria-label="Parameter controls">
      <ControlGroups />
    </nav>
  );
}
