import type { SimParams } from "@selene-isru/engine";

/** How the reusable lander's fuel is written: in a sentence, as a formula, and as a stored liquid. */
export const LANDER_FUELS: Record<SimParams["landerFuel"], { name: string; formula: string; liquid: string }> = {
  hydrogen: { name: "hydrogen", formula: "H₂", liquid: "LH₂" },
  methane: { name: "methane", formula: "CH₄", liquid: "LCH₄" }
};
