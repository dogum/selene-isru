# The real Moon · survey notes

Connecting ridge and Taurus–Littrow each give you **2.4 × 2.4 km at true scale**. The ground beneath your wheels is a 481 × 481 lattice of elevations at 5 m intervals. The same triangles support your boots, the grader and utility fittings. The old campaign and Open colony retain their original terrain.

| Local origin | Ground product | Relative elevation across the square |
|---|---|---|
| Connecting ridge, 89.451609° S, 222.806765° E | [NASA Goddard LOLA Site 01](https://pgda.gsfc.nasa.gov/data/LOLA_5mpp/Site01/Site01_final_adj_5mpp_surf.tif), with a sharper centre | −333.42 to +3.46 m |
| Taurus–Littrow, 20.192652° N, 30.914557° E | [NASA LROC NAC stereo DTM](https://pds.mcp.nasa.gov/data/store/img/lunar_reconnaissance_orbiter/pds4/lroc/lro-l-lroc-5-rdr/LROLRC_2001/DATA/SDP/NAC_DTM/APOLLO17/NAC_DTM_APOLLO17.TIF) | −35.58 to +278.24 m |

The second origin is 4,050 m east and 50 m north of the Apollo 17 lander. The two local coordinate frames retain the rotations in Selene’s source plates. The scene’s negative Z direction is a map reference. Use the marked waypoints for navigation.

## Measurements and gameplay choices

- **Close ground.** All 9,409 central posts on each 480 m square are preserved from the simulator data. At the pole these incorporate the [Bertone et al. shape-from-shading enhancement](https://doi.org/10.3847/PSJ/ae5b70). Relative to the wider DEM, central differences are 0.79 m RMS on the ridge and 0.006 m at Taurus–Littrow. A 60 m transition blends out the difference at the boundary. Heights use the mean of the central 120 m square as datum. The 2 cm encoding increment describes storage precision only.
- **Skyline.** The outer scenery uses the simulator's 56 bands of peak sight angles in 240 directions around a mast 10 m above datum. The real DEM replaces the inner bands. Outside the playable area, a skirt blends the square into the more distant angular records. The horizon out to 300 km fits inside a 3.5 km radius. Heights preserve the sight angles on these rings. From a different viewpoint, the distant hills have exaggerated parallax. The near ground can obscure part of the view. Stars, Earth’s apparent size, fine grit, rocks and sub-grid surface texture are art.
- **The ice run.** The game brings the challenge of a reference 5.2 km haul to a 960 m trip along +X. The actual ground drops about 139 m and the steepest five-metre interval has a 34.4% grade. The cold zone is an authored resource and lighting scenario on that measured slope. Its permanently dark core extends 145 m from the destination, fading to daylight by 300 m. Neither permanent shadow nor ice at these coordinates is a NASA finding. The 40 K floor temperature represents a cold trap. The surrounding terrain itself has no artificial pit.
- **Light.** Terrain tests the visible sky against five points 10–120 m toward the Sun, sampling a 46 cm observer above the original DEM. A higher solar array can see over a lip. Grading affects the local mesh but does not rebuild the horizon atlas. Headlamps remain independent of direct sunlight. Rock scattering and distant surface simplification follow the camera. Active earthworks and cable routes retain full ground resolution.

## Clocks, temperatures and uncertainty

Connecting ridge plays the 8,304 hourly fractions in the simulator’s `lightConnectingRidge` record in order. This is a reconstructed worst-storage year beginning at 2037.31, derived from the 10 m horizon and orbital geometry. At 1× each hour takes 0.58 seconds, or 80 minutes 16 seconds for the whole repeating record. A fresh shift starts at hour 2,520. The last 35% of a sample blends into the next for the picture and power. The longest run below half Sun lasts 58 seconds. A low animated Sun supplies local shadows. Its path is illustrative. The annual chronology determines available light, so a higher panel cannot cancel night.

The Apollo site has a different clock. A 325-second day and an 80-second night stand in for the lunar day and a roughly 384-hour design night. This asymmetric compression gives a new factory a chance to recover. Neither map adds cold damage or a new crew survival timer.

Diviner anchors the displayed surface estimate. It moves with illumination between 65 and 231 K on the ridge, toward 40 K (−233 °C) in Frost Hollow, and from 95 to 385 K on the mare. It is a game approximation without subsurface conduction or thermal inertia. LCROSS's 5.6 ± 2.9 wt% water at Cabeus informs the synthetic polar grade. Survey ranges describe possible results on that patch. Drilling consumes a finite reserve. See [PROCESS.md](PROCESS.md) for chemistry and the trade-offs in each factory.

## Rebuild and check

From the game directory, place the two linked GeoTIFFs in a temporary directory under the names `nasa.tif` and `apollo.tif`. Copy `connecting-ridge.bin` and `apollo-17.bin` from `packages/app/src/assets/terrain` in Selene main at `9e234952ed694b6a34384ca2e546a4a5930a2f2c` into the same directory. Use Python 3.11+ with Pillow, NumPy and SciPy.

```sh
python baking/relief.py /path/to/inputs
node relief.test.mjs
```

The script checks all four source digests, samples the native map projections and packs each height or angle as a signed prediction error. The browser decodes the results locally. No simulator code, web service or live terrain request is required. The test checks the original central posts and sight-line maxima, total triangulated area, grading across the old grid boundary, wheel contact and restoration of the original landscape.
