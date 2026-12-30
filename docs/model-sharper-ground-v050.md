# v0.50: sharper ground at the ridges

NASA's 5 m maps of the ridges come from laser altimetry, and most of their pixels
are filled in between laser tracks. In 2026 a NASA Goddard team sharpened them with
sunlit photographs from LRO, reading slope from shading
([Bertone et al. 2026](https://doi.org/10.3847/PSJ/ae5b70)). Five of the six named
ridges now use those maps, for the scene and for the sunlight.

This is a conceptual comparison tool. Better maps are still maps.

![1.5 km around two building spots, before and after](screenshots/sharper-ground/hillshade.png)

The orange box is the 480 m the scene draws to scale.

## The question it answers

[v0.39](model-ridge-sites-v039.md) warned that the sunlight might rest on lucky
errors in the ground. Here is the same calculation at the same spots on both maps:

| Ridge | Ground moved (RMS) | Sunlit, before | Sunlit, after | Longest shadow |
|---|---|---|---|---|
| Connecting ridge | 0.71 m | 92.58% | 92.52% | 101 h, same |
| Peak near Shackleton | 0.32 m | 84.98% | 84.98% | 186 h, same |
| de Gerlache rim | 1.19 m | 84.08% | 84.10% | 148 h, same |
| Leibnitz beta plateau | 0.51 m | 78.41% | 78.60% | 309 h to 306 h |
| Malapert massif | 0.99 m | 82.16% | 82.17% | 280 h, same |

**The sunlight holds.** From a 10 m mast the skyline is made of distant ground,
which half a metre does not change. The tool also picked the same five building
spots again.

**At ground level it does not hold.** Half a metre up, de Gerlache rim falls from
79% to 64%, and Connecting ridge rises from 81% to 83%. Small craters and bumps
decide there. The model uses only the mast.

## What moved

- **Solar masses:** Connecting ridge 340 to 341 t, de Gerlache rim 639 to 637 t,
  Leibnitz beta 890 to 877 t. The others move under 0.2%. Fission still wins.
- **Hiding a reactor:** de Gerlache rim's nearest pad out of sight of the plant
  moves from 200 m to 325 m. The others stay put, so "all six within 300 m"
  becomes 325 m.
- **Earth in view:** Malapert massif 78% to 77%. The rest are unchanged.

## How it works

`python/tools/ridge_sites.py` reads the new maps out of the
[Zenodo archive](https://doi.org/10.5281/zenodo.17954508) by byte range: 50 to 80 MB
a ridge instead of 1 to 2 GB. They sit on the same grid as the laser maps, so
nothing else in the method changes. It now also prints the published height error
and the laser-only answer beside the new one. The scene files stay 46 KB each.

## Limits

- **Shackleton rim** is outside the new maps and stays on laser altimetry.
- **The published height error is 2 to 4 cm** at these spots. It comes from
  re-running the method on simulated photographs, so it is not the distance to real
  ground. The 0.3 to 1.2 m between the two maps is the more honest guide.
- Ground that never sees the Sun cannot be sharpened this way.
- Detail finer than 5 m is still generated.
