import { DEFAULTS, MARE_SITES, PARAM_META } from "./constants";
import { POWER_STRINGS } from "./modules/power";
import { RIDGE_SUNLIGHT } from "./modules/siteProfile";
import type { SimParams, Warning } from "./types";

export interface NormalizedParams {
  params: SimParams;
  warnings: Warning[];
}

const KEYS = Object.keys(PARAM_META) as Array<keyof SimParams>;

export function normalizeParams(input: Partial<SimParams>): NormalizedParams {
  const params: SimParams = { ...DEFAULTS };
  const warnings: Warning[] = [];

  const assign = <K extends keyof SimParams>(key: K, value: SimParams[K]): void => {
    params[key] = value;
  };

  for (const key of KEYS) {
    if (!(key in input)) {
      continue;
    }

    const meta = PARAM_META[key];
    const defaultValue = DEFAULTS[key];
    const raw = input[key];

    if (typeof defaultValue === "number") {
      let next = typeof raw === "number" && Number.isFinite(raw) ? raw : defaultValue;
      const lower = "min" in meta ? meta.min : undefined;
      const upper = "max" in meta ? meta.max : undefined;
      let clamped = false;

      if (typeof lower === "number" && next < lower) {
        next = lower;
        clamped = true;
      }
      if (typeof upper === "number" && next > upper) {
        next = upper;
        clamped = true;
      }
      if (typeof raw !== "number" || !Number.isFinite(raw)) {
        clamped = true;
      }

      assign(key, next as SimParams[typeof key]);
      if (clamped) {
        warnings.push({
          id: "param-clamped",
          severity: "info",
          module: "params",
          message: "Parameter was clamped to its configured bounds.",
          value: typeof raw === "number" && Number.isFinite(raw) ? raw : defaultValue,
          limit: next
        });
      }
      continue;
    }

    if (key === "site") {
      if (raw === "equatorial" || raw === "polar" || raw === "ridge") {
        assign("site", raw);
      } else {
        assign("site", DEFAULTS.site);
        warnings.push({
          id: "param-clamped",
          severity: "info",
          module: "params",
          message: "Parameter was clamped to its configured bounds.",
          value: 0,
          limit: 0
        });
      }
      continue;
    }

    if (key === "storageStream") {
      const options = new Set(["auto", "lox", "water-ice", "liquid-water", "lh2", "lch4", "co2-feed", "custom"]);
      if (typeof raw === "string" && options.has(raw)) {
        assign("storageStream", raw as SimParams["storageStream"]);
      } else {
        assign("storageStream", DEFAULTS.storageStream);
        warnings.push({ id: "param-clamped", severity: "info", module: "params", message: "Parameter was reset to a supported option.", value: 0, limit: 0 });
      }
      continue;
    }

    if (key === "polarProfileMode") {
      if (raw === "scalar" || raw === "profile") {
        assign("polarProfileMode", raw);
      } else {
        assign("polarProfileMode", DEFAULTS.polarProfileMode);
        warnings.push({ id: "param-clamped", severity: "info", module: "params", message: "Parameter was reset to a supported option.", value: 0, limit: 0 });
      }
      continue;
    }

    if (key === "polarProfileData") {
      if (typeof raw === "string" && raw.length <= 100_000) {
        assign("polarProfileData", raw);
      } else {
        assign("polarProfileData", DEFAULTS.polarProfileData);
        warnings.push({ id: "param-clamped", severity: "info", module: "params", message: "Imported profile data exceeded the supported text boundary.", value: 0, limit: 100_000 });
      }
      continue;
    }

    if (key === "polarProduct") {
      if (raw === "water" || raw === "propellant") {
        assign("polarProduct", raw);
      } else {
        assign("polarProduct", DEFAULTS.polarProduct);
        warnings.push({ id: "param-clamped", severity: "info", module: "params", message: "Parameter was reset to a supported option.", value: 0, limit: 0 });
      }
      continue;
    }

    if (key === "polarLayout") {
      if (raw === "crater" || raw === "ridge") {
        assign("polarLayout", raw);
      } else {
        assign("polarLayout", DEFAULTS.polarLayout);
        warnings.push({ id: "param-clamped", severity: "info", module: "params", message: "Parameter was reset to a supported option.", value: 0, limit: 0 });
      }
      continue;
    }

    if (key === "craterSupply") {
      if (raw === "cable" || raw === "beam") {
        assign("craterSupply", raw);
      } else {
        assign("craterSupply", DEFAULTS.craterSupply);
        warnings.push({ id: "param-clamped", severity: "info", module: "params", message: "Parameter was reset to a supported option.", value: 0, limit: 0 });
      }
      continue;
    }

    if (key === "storageType") {
      if (raw === "fuelCell" || raw === "battery") {
        assign("storageType", raw);
      } else {
        assign("storageType", DEFAULTS.storageType);
        warnings.push({ id: "param-clamped", severity: "info", module: "params", message: "Parameter was reset to a supported option.", value: 0, limit: 0 });
      }
      continue;
    }

    if (key === "fissionMassBasis") {
      if (raw === "megawatt" || raw === "nearTerm") {
        assign("fissionMassBasis", raw);
      } else {
        assign("fissionMassBasis", DEFAULTS.fissionMassBasis);
        warnings.push({ id: "param-clamped", severity: "info", module: "params", message: "Parameter was reset to a supported option.", value: 0, limit: 0 });
      }
      continue;
    }

    if (key === "minePower") {
      if (raw === "beam" || raw === "cable" || raw === "reactor") {
        assign("minePower", raw);
      } else {
        assign("minePower", DEFAULTS.minePower);
        warnings.push({ id: "param-clamped", severity: "info", module: "params", message: "Parameter was reset to a supported option.", value: 0, limit: 0 });
      }
      continue;
    }

    if (key === "fissionConverter") {
      if (raw === "brayton" || raw === "stirling" || raw === "thermoelectric") {
        assign("fissionConverter", raw);
      } else {
        assign("fissionConverter", DEFAULTS.fissionConverter);
        warnings.push({ id: "param-clamped", severity: "info", module: "params", message: "Parameter was reset to a supported option.", value: 0, limit: 0 });
      }
      continue;
    }

    if (key === "cableForm") {
      if (raw === "dc" || raw === "ac") {
        assign("cableForm", raw);
      } else {
        assign("cableForm", DEFAULTS.cableForm);
        warnings.push({ id: "param-clamped", severity: "info", module: "params", message: "Parameter was reset to a supported option.", value: 0, limit: 0 });
      }
      continue;
    }

    if (key === "powerStrings") {
      // Own keys only: "toString" or "__proto__" must not pass as a layout.
      if (typeof raw === "string" && Object.prototype.hasOwnProperty.call(POWER_STRINGS, raw)) {
        assign("powerStrings", raw as SimParams["powerStrings"]);
      } else {
        assign("powerStrings", DEFAULTS.powerStrings);
        warnings.push({ id: "param-clamped", severity: "info", module: "params", message: "Parameter was reset to a supported option.", value: 0, limit: 0 });
      }
      continue;
    }

    if (key === "ridgeLocation") {
      if (raw === "manual" || (typeof raw === "string" && Object.prototype.hasOwnProperty.call(RIDGE_SUNLIGHT, raw))) {
        assign("ridgeLocation", raw as SimParams["ridgeLocation"]);
      } else {
        assign("ridgeLocation", DEFAULTS.ridgeLocation);
        warnings.push({ id: "param-clamped", severity: "info", module: "params", message: "Parameter was reset to a supported option.", value: 0, limit: 0 });
      }
      continue;
    }

    if (key === "mareLocation") {
      if (raw === "manual" || (typeof raw === "string" && Object.prototype.hasOwnProperty.call(MARE_SITES, raw))) {
        assign("mareLocation", raw as SimParams["mareLocation"]);
      } else {
        assign("mareLocation", DEFAULTS.mareLocation);
        warnings.push({ id: "param-clamped", severity: "info", module: "params", message: "Parameter was reset to a supported option.", value: 0, limit: 0 });
      }
      continue;
    }

    if (key === "soilType") {
      if (raw === "site" || raw === "lowTiMare" || raw === "highTiMare" || raw === "highlands" || raw === "custom") {
        assign("soilType", raw);
      } else {
        assign("soilType", DEFAULTS.soilType);
        warnings.push({ id: "param-clamped", severity: "info", module: "params", message: "Parameter was reset to a supported option.", value: 0, limit: 0 });
      }
      continue;
    }

    if (key === "fissionSiting") {
      if (raw === "surface" || raw === "terrain" || raw === "berm" || raw === "buried") {
        assign("fissionSiting", raw);
      } else {
        assign("fissionSiting", DEFAULTS.fissionSiting);
        warnings.push({ id: "param-clamped", severity: "info", module: "params", message: "Parameter was reset to a supported option.", value: 0, limit: 0 });
      }
      continue;
    }

    if (key === "ilmFeed") {
      if (raw === "soil" || raw === "basalt") {
        assign("ilmFeed", raw);
      } else {
        assign("ilmFeed", DEFAULTS.ilmFeed);
        warnings.push({ id: "param-clamped", severity: "info", module: "params", message: "Parameter was reset to a supported option.", value: 0, limit: 0 });
      }
      continue;
    }

    if (key === "equatorialProcess") {
      if (raw === "mre" || raw === "ilmenite") {
        assign("equatorialProcess", raw);
      } else {
        assign("equatorialProcess", DEFAULTS.equatorialProcess);
        warnings.push({ id: "param-clamped", severity: "info", module: "params", message: "Parameter was reset to a supported option.", value: 0, limit: 0 });
      }
      continue;
    }

    if (key === "landerFuel") {
      if (raw === "hydrogen" || raw === "methane") {
        assign("landerFuel", raw);
      } else {
        assign("landerFuel", DEFAULTS.landerFuel);
        warnings.push({ id: "param-clamped", severity: "info", module: "params", message: "Parameter was reset to a supported option.", value: 0, limit: 0 });
      }
      continue;
    }

    if (key === "refuelDemand") {
      if (raw === "none" || raw === "lander" || raw === "depot") {
        assign("refuelDemand", raw);
      } else {
        assign("refuelDemand", DEFAULTS.refuelDemand);
        warnings.push({ id: "param-clamped", severity: "info", module: "params", message: "Parameter was reset to a supported option.", value: 0, limit: 0 });
      }
      continue;
    }

    if (key === "padMethod") {
      if (raw === "sintered" || raw === "polymer" || raw === "gravel") {
        assign("padMethod", raw);
      } else {
        assign("padMethod", DEFAULTS.padMethod);
        warnings.push({ id: "param-clamped", severity: "info", module: "params", message: "Parameter was reset to a supported option.", value: 0, limit: 0 });
      }
      continue;
    }

    if (key === "haulRoad") {
      if (raw === "none" || raw === "graded") {
        assign("haulRoad", raw);
      } else {
        assign("haulRoad", DEFAULTS.haulRoad);
        warnings.push({ id: "param-clamped", severity: "info", module: "params", message: "Parameter was reset to a supported option.", value: 0, limit: 0 });
      }
      continue;
    }

    if (key === "fillSource") {
      if (raw === "regolith" || raw === "tailings") {
        assign("fillSource", raw);
      } else {
        assign("fillSource", DEFAULTS.fillSource);
        warnings.push({ id: "param-clamped", severity: "info", module: "params", message: "Parameter was reset to a supported option.", value: 0, limit: 0 });
      }
      continue;
    }

    if (key === "sitePrepTiming") {
      if (raw === "before" || raw === "alongside") {
        assign("sitePrepTiming", raw);
      } else {
        assign("sitePrepTiming", DEFAULTS.sitePrepTiming);
        warnings.push({ id: "param-clamped", severity: "info", module: "params", message: "Parameter was reset to a supported option.", value: 0, limit: 0 });
      }
      continue;
    }

    if (key === "deploymentManifest") {
      if (raw === "dedicated" || raw === "shared") {
        assign("deploymentManifest", raw);
      } else {
        assign("deploymentManifest", DEFAULTS.deploymentManifest);
        warnings.push({ id: "param-clamped", severity: "info", module: "params", message: "Parameter was reset to a supported option.", value: 0, limit: 0 });
      }
      continue;
    }

    if (key === "deliveryLander") {
      if (raw === "expendable" || raw === "refuelled") {
        assign("deliveryLander", raw);
      } else {
        assign("deliveryLander", DEFAULTS.deliveryLander);
        warnings.push({ id: "param-clamped", severity: "info", module: "params", message: "Parameter was reset to a supported option.", value: 0, limit: 0 });
      }
      continue;
    }

    if (key === "cryoControlMode") {
      const options = new Set(["zero-boiloff", "passive", "capacity-limited"]);
      if (typeof raw === "string" && options.has(raw)) {
        assign("cryoControlMode", raw as SimParams["cryoControlMode"]);
      } else {
        assign("cryoControlMode", DEFAULTS.cryoControlMode);
        warnings.push({ id: "param-clamped", severity: "info", module: "params", message: "Parameter was reset to a supported option.", value: 0, limit: 0 });
      }
      continue;
    }

    if (typeof defaultValue === "boolean") {
      if (typeof raw === "boolean") {
        assign(key, raw as SimParams[typeof key]);
      } else {
        assign(key, defaultValue as SimParams[typeof key]);
        warnings.push({
          id: "param-clamped",
          severity: "info",
          module: "params",
          message: "Parameter was clamped to its configured bounds.",
          value: 0,
          limit: 0
        });
      }
    }
  }

  return { params, warnings };
}
