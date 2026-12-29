import type { IlmeniteResult, MaterialFlow, ProcessBalance, SimParams } from "../types";

interface ProductionLedger {
  regolithKgPerDay: number;
  slagKgPerDay: number;
  o2KgPerDay: number;
  waterKgPerDay: number;
  grossH2KgPerDay: number;
  h2KgPerDay: number;
  co2ImportedKgPerDay: number;
  ch4KgPerDay: number;
  waterRecycleKgPerDay: number;
}

export interface MaterialLedger {
  flows: MaterialFlow[];
  balances: ProcessBalance[];
  maxAbsResidualKgPerDay: number;
}

function balance(id: string, label: string, massInKgPerDay: number, massOutKgPerDay: number): ProcessBalance {
  const rawResidual = massInKgPerDay - massOutKgPerDay;
  // Roundoff grows with the flow: a lean ilmenite plant mines thousands of
  // tonnes a day.
  const toleranceKgPerDay = Math.max(1e-9, 64 * Number.EPSILON * Math.max(Math.abs(massInKgPerDay), Math.abs(massOutKgPerDay)));
  return {
    id,
    label,
    massInKgPerDay,
    massOutKgPerDay,
    residualKgPerDay: Math.abs(rawResidual) < toleranceKgPerDay ? 0 : rawResidual
  };
}

export function materialLedger(
  params: SimParams,
  production: ProductionLedger,
  ilmenite: IlmeniteResult | null = null,
  /** metal sent to the casting shop [kg/day] */
  metalKgPerDay = 0
): MaterialLedger {
  const flows: MaterialFlow[] = [];
  const balances: ProcessBalance[] = [];

  if (ilmenite !== null) {
    // Sizing and separation reject most of the soil; the reactor takes the
    // concentrate's oxygen as water, and electrolysis returns its hydrogen.
    // A basalt mine rejects the layer's soil and oversize before the mill, so
    // only the basalt enters beneficiation.
    const basalt = ilmenite.basaltFedKgPerDay > 0;
    const beneficiationFeedKgPerDay = basalt ? ilmenite.basaltFedKgPerDay : ilmenite.soilKgPerDay;
    const layerRejectKgPerDay = ilmenite.soilKgPerDay - beneficiationFeedKgPerDay;
    flows.push(
      { material: "regolith", from: "terrain", to: "beneficiation", kgPerDay: beneficiationFeedKgPerDay },
      ...(basalt ? [{ material: "layer-rejects", from: "terrain", to: "tailings", kgPerDay: layerRejectKgPerDay }] : []),
      { material: "tailings", from: "beneficiation", to: "tailings", kgPerDay: ilmenite.tailingsKgPerDay - layerRejectKgPerDay },
      { material: "ilmenite-concentrate", from: "beneficiation", to: "reduction", kgPerDay: ilmenite.concentrateKgPerDay },
      { material: "hydrogen", from: "electrolysis", to: "reduction", kgPerDay: ilmenite.hydrogenRecycleKgPerDay },
      { material: "water", from: "reduction", to: "electrolysis", kgPerDay: ilmenite.waterKgPerDay },
      { material: "spent-solids", from: "reduction", to: "tailings", kgPerDay: ilmenite.spentSolidsKgPerDay - metalKgPerDay },
      ...(metalKgPerDay > 0 ? [{ material: "metal", from: "reduction", to: "metal-shop", kgPerDay: metalKgPerDay }] : []),
      { material: "oxygen", from: "electrolysis", to: "product-storage", kgPerDay: production.o2KgPerDay }
    );
    balances.push(
      balance(
        "ilmenite-beneficiation",
        basalt ? "Basalt crushing, grinding, and ilmenite separation" : "Soil sizing and ilmenite separation",
        beneficiationFeedKgPerDay,
        ilmenite.concentrateKgPerDay + (ilmenite.tailingsKgPerDay - layerRejectKgPerDay)
      ),
      balance(
        "ilmenite-reduction",
        "Hydrogen reduction of ilmenite",
        ilmenite.concentrateKgPerDay + ilmenite.hydrogenRecycleKgPerDay,
        ilmenite.spentSolidsKgPerDay + ilmenite.waterKgPerDay
      ),
      balance("water-electrolysis", "Water electrolysis", ilmenite.waterKgPerDay, production.o2KgPerDay + ilmenite.hydrogenRecycleKgPerDay)
    );
  } else if (params.site !== "polar") {
    flows.push(
      { material: "regolith", from: "terrain", to: "mre", kgPerDay: production.regolithKgPerDay },
      { material: "oxygen", from: "mre", to: "product-storage", kgPerDay: production.o2KgPerDay },
      { material: "deoxygenated-regolith", from: "mre", to: "construction", kgPerDay: production.slagKgPerDay - metalKgPerDay },
      ...(metalKgPerDay > 0 ? [{ material: "metal", from: "mre", to: "metal-shop", kgPerDay: metalKgPerDay }] : [])
    );
    balances.push(
      balance(
        "mre-separation",
        "MRE aggregate material split",
        production.regolithKgPerDay,
        production.o2KgPerDay + production.slagKgPerDay
      )
    );
  } else {
    // Mobilized ice that escapes capture leaves as vapor; the rest of the
    // feed is dry tailings.
    const mobilizedWaterKgPerDay = production.regolithKgPerDay * params.chiIce;
    const vaporLossKgPerDay = mobilizedWaterKgPerDay - production.waterKgPerDay;
    const dryTailingsKgPerDay = production.regolithKgPerDay - mobilizedWaterKgPerDay;
    flows.push(
      { material: "icy-regolith", from: "terrain", to: "sublimation", kgPerDay: production.regolithKgPerDay },
      { material: "water", from: "sublimation", to: production.grossH2KgPerDay > 0 ? "electrolysis" : "product-storage", kgPerDay: production.waterKgPerDay },
      { material: "water-vapor", from: "sublimation", to: "uncaptured-loss", kgPerDay: vaporLossKgPerDay },
      { material: "dry-tailings", from: "sublimation", to: "tailings", kgPerDay: dryTailingsKgPerDay }
    );
    balances.push(
      balance(
        "polar-extraction",
        "Polar water extraction",
        production.regolithKgPerDay,
        production.waterKgPerDay + vaporLossKgPerDay + dryTailingsKgPerDay
      )
    );

    if (!params.enableSabatier && production.grossH2KgPerDay > 0) {
      // Propellant mode: every kilogram of water becomes stored O2 and H2.
      flows.push(
        { material: "oxygen", from: "electrolysis", to: "product-storage", kgPerDay: production.o2KgPerDay },
        { material: "hydrogen", from: "electrolysis", to: "product-storage", kgPerDay: production.h2KgPerDay }
      );
      balances.push(
        balance("water-electrolysis", "Water electrolysis", production.waterKgPerDay, production.o2KgPerDay + production.h2KgPerDay)
      );
    }

    if (params.enableSabatier) {
      const h2ConsumedKgPerDay = production.grossH2KgPerDay - production.h2KgPerDay;
      flows.push(
        { material: "oxygen", from: "electrolysis", to: "product-storage", kgPerDay: production.o2KgPerDay },
        { material: "hydrogen", from: "electrolysis", to: "sabatier", kgPerDay: h2ConsumedKgPerDay },
        { material: "hydrogen", from: "electrolysis", to: "product-storage", kgPerDay: production.h2KgPerDay },
        { material: "carbon-dioxide", from: "imported-feed", to: "sabatier", kgPerDay: production.co2ImportedKgPerDay },
        { material: "methane", from: "sabatier", to: "product-storage", kgPerDay: production.ch4KgPerDay },
        { material: "water", from: "sabatier", to: "recycle", kgPerDay: production.waterRecycleKgPerDay }
      );
      balances.push(
        balance(
          "water-electrolysis",
          "Water electrolysis",
          production.waterKgPerDay,
          production.o2KgPerDay + production.grossH2KgPerDay
        ),
        balance(
          "sabatier",
          "Sabatier conversion",
          h2ConsumedKgPerDay + production.co2ImportedKgPerDay,
          production.ch4KgPerDay + production.waterRecycleKgPerDay
        )
      );
    }
  }

  return {
    flows,
    balances,
    maxAbsResidualKgPerDay: balances.reduce(
      (maximum, item) => Math.max(maximum, Math.abs(item.residualKgPerDay)),
      0
    )
  };
}
