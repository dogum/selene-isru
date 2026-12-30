import { DEFAULTS, MARE_SITES, PARAM_META, RIDGE_SUNLIGHT, SOILS } from "@selene-isru/engine";
import type { SimParams } from "@selene-isru/engine";
import { setsBeams, setsPolarLight, setsSoil, upgradeLegacyParams } from "./legacyParams";

/**
 * Compact query-string round-trip for scenario sharing (§5).
 * Only non-default params are serialized; parsing tolerates unknown keys and
 * garbage values (the engine clamps on simulate anyway).
 */
/** Inputs that differ from DEFAULTS (float noise ignored), in PARAM_META order. */
export function nonDefaultParams(params: SimParams): Partial<SimParams> {
  const changed: Record<string, SimParams[keyof SimParams]> = {};
  for (const key of Object.keys(PARAM_META) as Array<keyof SimParams>) {
    const value = params[key];
    const fallback = DEFAULTS[key];
    if (value === fallback) {
      continue;
    }
    if (
      typeof value === "number" &&
      typeof fallback === "number" &&
      Math.abs(value - fallback) < 1e-12 * Math.max(1, Math.abs(fallback))
    ) {
      continue;
    }
    changed[key] = value;
  }
  return changed as Partial<SimParams>;
}

export function serializeParams(params: SimParams): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(nonDefaultParams(params))) {
    search.set(key, String(value));
  }
  // Links from before v0.39 have sunlight and no location; say which this is.
  if (params.site === "ridge" && setsPolarLight(Object.fromEntries(search))) {
    search.set("ridgeLocation", params.ridgeLocation);
  }
  // Links from before v0.46 have oxides and no soil; say which this is.
  if (setsSoil(Object.fromEntries(search))) {
    search.set("soilType", params.soilType);
  }
  // Links from before v0.52 tune the beams and name no supply; say which this is.
  if (setsBeams(Object.fromEntries(search))) {
    search.set("craterSupply", params.craterSupply);
  }
  return search.toString();
}

export function parseParams(query: string): Partial<SimParams> {
  // Links made before v0.9 can carry renamed or retired inputs.
  const search = upgradeLegacyParams(Object.fromEntries(new URLSearchParams(query)));
  const patch: Record<string, number | string | boolean> = {};
  for (const key of Object.keys(PARAM_META) as Array<keyof SimParams>) {
    const raw = search[key];
    if (raw === undefined) {
      continue;
    }
    const fallback = DEFAULTS[key];
    if (typeof fallback === "number") {
      const parsed = Number(raw);
      if (Number.isFinite(parsed)) {
        patch[key] = parsed;
      }
    } else if (typeof fallback === "boolean") {
      if (raw === "true" || raw === "false") {
        patch[key] = raw === "true";
      }
    } else if (key === "site") {
      if (raw === "equatorial" || raw === "polar" || raw === "ridge") {
        patch[key] = raw;
      }
    } else if (key === "storageStream") {
      if (["auto", "lox", "water-ice", "liquid-water", "lh2", "lch4", "co2-feed", "custom"].includes(raw)) {
        patch[key] = raw;
      }
    } else if (key === "cryoControlMode") {
      if (["zero-boiloff", "passive", "capacity-limited"].includes(raw)) {
        patch[key] = raw;
      }
    } else if (key === "polarProduct") {
      if (raw === "water" || raw === "propellant") {
        patch[key] = raw;
      }
    } else if (key === "polarLayout") {
      if (raw === "crater" || raw === "ridge") {
        patch[key] = raw;
      }
    } else if (key === "craterSupply") {
      if (raw === "cable" || raw === "beam") {
        patch[key] = raw;
      }
    } else if (key === "storageType") {
      if (raw === "fuelCell" || raw === "battery") {
        patch[key] = raw;
      }
    } else if (key === "fissionMassBasis") {
      if (raw === "megawatt" || raw === "nearTerm") {
        patch[key] = raw;
      }
    } else if (key === "minePower") {
      if (raw === "cable" || raw === "beam" || raw === "reactor") {
        patch[key] = raw;
      }
    } else if (key === "landerFuel") {
      if (raw === "hydrogen" || raw === "methane") {
        patch[key] = raw;
      }
    } else if (key === "refuelDemand") {
      if (raw === "none" || raw === "lander" || raw === "depot") {
        patch[key] = raw;
      }
    } else if (key === "ilmFeed") {
      if (raw === "soil" || raw === "basalt") {
        patch[key] = raw;
      }
    } else if (key === "fissionConverter") {
      if (raw === "brayton" || raw === "stirling" || raw === "thermoelectric") {
        patch[key] = raw;
      }
    } else if (key === "cableForm") {
      if (raw === "dc" || raw === "ac") {
        patch[key] = raw;
      }
    } else if (key === "powerStrings") {
      if (raw === "4x25" || raw === "2x50" || raw === "4x50" || raw === "2x100" || raw === "3x50" || raw === "1x100") {
        patch[key] = raw;
      }
    } else if (key === "ridgeLocation") {
      if (raw === "manual" || Object.prototype.hasOwnProperty.call(RIDGE_SUNLIGHT, raw)) {
        patch[key] = raw;
      }
    } else if (key === "mareLocation") {
      if (raw === "manual" || Object.prototype.hasOwnProperty.call(MARE_SITES, raw)) {
        patch[key] = raw;
      }
    } else if (key === "soilType") {
      if (raw === "site" || raw === "custom" || Object.prototype.hasOwnProperty.call(SOILS, raw)) {
        patch[key] = raw;
      }
    } else if (key === "fissionSiting") {
      if (raw === "surface" || raw === "terrain" || raw === "berm" || raw === "buried") {
        patch[key] = raw;
      }
    } else if (key === "equatorialProcess") {
      if (raw === "mre" || raw === "ilmenite") {
        patch[key] = raw;
      }
    } else if (key === "padMethod") {
      if (raw === "sintered" || raw === "polymer" || raw === "gravel") {
        patch[key] = raw;
      }
    } else if (key === "haulRoad") {
      if (raw === "none" || raw === "graded") {
        patch[key] = raw;
      }
    } else if (key === "fillSource") {
      if (raw === "regolith" || raw === "tailings") {
        patch[key] = raw;
      }
    } else if (key === "sitePrepTiming") {
      if (raw === "before" || raw === "alongside") {
        patch[key] = raw;
      }
    } else if (key === "deploymentManifest") {
      if (raw === "dedicated" || raw === "shared") {
        patch[key] = raw;
      }
    } else if (key === "deliveryLander") {
      if (raw === "expendable" || raw === "refuelled") {
        patch[key] = raw;
      }
    } else if (key === "polarProfileMode") {
      if (raw === "scalar" || raw === "profile") {
        patch[key] = raw;
      }
    } else if (key === "polarProfileData") {
      if (raw.length <= 100_000) {
        patch[key] = raw;
      }
    }
  }
  return patch as Partial<SimParams>;
}

export function paramsToUrl(params: SimParams): string {
  const query = serializeParams(params);
  const base = `${window.location.origin}${window.location.pathname}`;
  return query.length > 0 ? `${base}?${query}` : base;
}
