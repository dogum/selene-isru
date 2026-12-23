# Ilmenite plant

This directory is the editable source for the two halves of the equatorial site's hydrogen-reduction plant:

- **Beneficiation** (`ilmenite-beneficiation`): receiving hopper, inclined belt, vibrating screens, magnetic drum separator, concentrate bin, and the crusher and mill a basalt feed needs.
- **Reduction** (`ilmenite-reduction`): bucket elevator, three stacked fluidized beds, cyclone, condenser with its radiators, water tank, electrolyzer stacks, hydrogen blower and heater, and the skip for spent solids.

The arrangement follows the process in Eagle Engineering's 1988 lunar oxygen pilot-plant design, which the model's ilmenite equations are calibrated to. Vessel, frame, and pipe sizes are illustrative.

Rebuild both from the repository root:

```sh
pnpm asset:ilmenite
```

Each asset gets an editable `.blend` here and a meshopt-compressed GLB in `packages/app/src/assets/models/`; `asset-metrics.json` holds the measured sizes. Blender 5.2 LTS is the reference exporter. The `bpy` wheel also runs the script, but it has no meshopt encoder, so its GLBs are uncompressed: use it for previews, not for the checked-in files.

Runtime control points: `ILM_ScreenDeck`, `ILM_SeparatorDrum`, `ILM_MillRoot`, and `ILM_MillShell` on the first, and `ILM_Stack_01` to `ILM_Stack_06`, `ILM_BlowerFan`, and `ILM_GaugeNeedle` on the second. The simulator also drives the `ILM_HotMelt` and `ILM_StatusLight` materials. Run `pnpm asset:audit` after a rebuild to check bounds, hierarchy, pivots, and budgets.

All geometry and materials are original, generated from Blender primitives, and released under CC0-1.0. No external mesh, texture, font, or paid tool is used.
