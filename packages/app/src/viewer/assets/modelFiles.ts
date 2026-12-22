import type { SiteMode } from "../../lib/sites";
import castingYard from "../../assets/models/casting-yard.glb?url";
import cryogenicFarm from "../../assets/models/cryogenic-farm.glb?url";
import excavator from "../../assets/models/excavator.glb?url";
import habitat from "../../assets/models/habitat.glb?url";
import hauler from "../../assets/models/hauler.glb?url";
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

/** Hero equipment files. No Three.js here, so the shell can start downloads. */
export const MODEL_URLS = {
  castingYard,
  cryogenicFarm,
  excavator,
  habitat,
  hauler,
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
export function prefetchSiteModels(site: SiteMode): void {
  for (const url of SITE_MODELS[site]) {
    // The scene asks again and reports the failure if there is one.
    modelBytes(url).catch(() => undefined);
  }
}
