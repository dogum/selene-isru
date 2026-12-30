import type { MeasuredPlace } from "../../lib/mareSites";
import type { SiteMode } from "../../lib/sites";
import castingYard from "../../assets/models/casting-yard.glb?url";
import cryogenicFarm from "../../assets/models/cryogenic-farm.glb?url";
import excavator from "../../assets/models/excavator.glb?url";
import habitat from "../../assets/models/habitat.glb?url";
import hauler from "../../assets/models/hauler.glb?url";
import ilmeniteBeneficiation from "../../assets/models/ilmenite-beneficiation.glb?url";
import ilmeniteReduction from "../../assets/models/ilmenite-reduction.glb?url";
import astronaut from "../../assets/crew/astronaut.glb?url";
import cargoLander from "../../assets/crew/cargo-lander.glb?url";
import crewLander from "../../assets/crew/crew-lander.glb?url";
import openRover from "../../assets/crew/open-rover.glb?url";
import pressurizedRover from "../../assets/crew/pressurized-rover.glb?url";
import landingSystem from "../../assets/models/landing-system.glb?url";
import mreReactor from "../../assets/models/mre-reactor.glb?url";
import polarCryogenicFarm from "../../assets/models/polar-cryogenic-farm.glb?url";
import polarExcavator from "../../assets/models/polar-excavator.glb?url";
import polarHabitat from "../../assets/models/polar-habitat.glb?url";
import polarNuclearStation from "../../assets/models/polar-nuclear-station.glb?url";
import polarPowerTowers from "../../assets/models/polar-power-towers.glb?url";
import powerHub from "../../assets/models/power-hub.glb?url";
import receiverPlant from "../../assets/models/receiver-plant.glb?url";
import sublimationCamp from "../../assets/models/sublimation-camp.glb?url";
import connectingRidge from "../../assets/terrain/connecting-ridge.bin?url";
import shackletonRim from "../../assets/terrain/shackleton-rim.bin?url";
import peakNearShackleton from "../../assets/terrain/peak-near-shackleton.bin?url";
import deGerlacheRim from "../../assets/terrain/de-gerlache-rim.bin?url";
import leibnitzBeta from "../../assets/terrain/leibnitz-beta.bin?url";
import malapertMassif from "../../assets/terrain/malapert-massif.bin?url";
import apollo11 from "../../assets/terrain/apollo-11.bin?url";
import apollo12 from "../../assets/terrain/apollo-12.bin?url";
import apollo15 from "../../assets/terrain/apollo-15.bin?url";
import apollo17 from "../../assets/terrain/apollo-17.bin?url";

/** Hero equipment files. No Three.js here, so the shell can start downloads. */
export const MODEL_URLS = {
  castingYard,
  cryogenicFarm,
  excavator,
  habitat,
  hauler,
  ilmeniteBeneficiation,
  ilmeniteReduction,
  landingSystem,
  mreReactor,
  polarCryogenicFarm,
  polarExcavator,
  polarHabitat,
  polarNuclearStation,
  polarPowerTowers,
  powerHub,
  receiverPlant,
  sublimationCamp
} as const;

const SOIL_PLANT = [
  mreReactor,
  cryogenicFarm,
  powerHub,
  excavator,
  hauler,
  landingSystem,
  habitat,
  castingYard
];

export type CrewModel = "astronaut" | "openRover" | "pressurizedRover" | "crewLander" | "cargoLander";

/** Crew, rovers, and landers from the colony game (assets/colony). They load once a site's own models have. */
export const CREW_URLS: Record<CrewModel, string> = { astronaut, openRover, pressurizedRover, crewLander, cargoLander };

export const SITE_MODELS: Record<SiteMode, readonly string[]> = {
  equatorial: SOIL_PLANT,
  ridge: SOIL_PLANT,
  polar: [
    polarCryogenicFarm,
    polarPowerTowers,
    sublimationCamp,
    receiverPlant,
    polarNuclearStation,
    polarHabitat,
    polarExcavator
  ]
};

/** The equatorial plant when it reduces ilmenite: its own two models in place of the reactor and the casting yard. */
export const ILMENITE_MODELS: readonly string[] = [
  ilmeniteBeneficiation,
  ilmeniteReduction,
  ...SOIL_PLANT.filter((url) => url !== mreReactor && url !== castingYard)
];

/** NASA elevation around each named place, written by python/tools/ridge_sites.py and mare_sites.py. */
export const TERRAIN_URLS: Record<MeasuredPlace, string> = {
  "connecting-ridge": connectingRidge,
  "shackleton-rim": shackletonRim,
  "peak-near-shackleton": peakNearShackleton,
  "de-gerlache-rim": deGerlacheRim,
  "leibnitz-beta": leibnitzBeta,
  "malapert-massif": malapertMassif,
  "apollo-11": apollo11,
  "apollo-12": apollo12,
  "apollo-15": apollo15,
  "apollo-17": apollo17
};

const files = new Map<string, Promise<ArrayBuffer>>();

/**
 * A model file's bytes, downloaded once per visit, so going back to a site
 * parses it again but never fetches it again. A failure is not remembered.
 */
export function modelBytes(url: string): Promise<ArrayBuffer> {
  const known = files.get(url);
  if (known !== undefined) {
    return known;
  }
  const pending = fetch(url).then((response) => {
    if (!response.ok) {
      throw new Error(`${response.status} for ${url}`);
    }
    return response.arrayBuffer();
  });
  files.set(url, pending);
  pending.catch(() => files.delete(url));
  return pending;
}

/** Starts a site's downloads before its scene exists to ask for them. */
export function prefetchSiteModels(site: SiteMode, place: MeasuredPlace | null = null, reducesIlmenite = false): void {
  const models = site === "equatorial" && reducesIlmenite ? ILMENITE_MODELS : SITE_MODELS[site];
  for (const url of place === null ? models : [TERRAIN_URLS[place], ...models]) {
    // The scene asks again and reports the failure if there is one.
    modelBytes(url).catch(() => undefined);
  }
}
