import { lazy } from "react";

const load = {
  energy: () => import("./EnergySankey"),
  mass: () => import("./MassManifest"),
  power: () => import("./PowerTrade"),
  campaign: () => import("./CampaignPanel"),
  study: () => import("./TradeStudyPanel")
};

/** The analysis panels and their chart library, loaded after the site itself. */
export const EnergySankey = lazy(async () => ({ default: (await load.energy()).EnergySankey }));
export const MassManifest = lazy(async () => ({ default: (await load.mass()).MassManifest }));
export const PowerTrade = lazy(async () => ({ default: (await load.power()).PowerTrade }));
export const CampaignPanel = lazy(async () => ({ default: (await load.campaign()).CampaignPanel }));
export const TradeStudyPanel = lazy(async () => ({ default: (await load.study()).TradeStudyPanel }));

export function preloadPanels(): void {
  for (const panel of Object.values(load)) {
    panel().catch(() => undefined);
  }
}
