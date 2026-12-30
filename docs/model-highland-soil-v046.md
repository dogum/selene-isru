# v0.46: a soil for each site

The Moon Base stands on highlands, but until now its reactors melted mare
soil. Its presets carried rough highland oxides, a plain `?site=ridge` link did
not, and in both cases the yield, current efficiency, melting heat, and shell
loss were mare's. This release gives every site a named soil that brings all of
them.

This is a conceptual comparison tool. Nothing here is a validated reactor, and
nobody has sampled the polar ridges.

## What a soil brings

`soilType` picks the soil: the site's own (highlands on the ridges, low-titanium
mare at the equator), any of the three below, or hand-set oxides. Compositions
are averages of Apollo and Luna soils from Schreiner's 2015 MIT thesis
([hdl:1721.1/98589](https://dspace.mit.edu/handle/1721.1/98589)).

| | Low-Ti mare | High-Ti mare | Highlands | Source |
|---|---|---|---|---|
| SiO2 / TiO2 / Al2O3 [wt%] | 45.1 / 2.9 / 13.1 | 41.0 / 8.5 / 12.4 | 44.9 / 0.5 / 25.1 | Fig. 2-2 |
| FeO / MgO / CaO [wt%] | 17.0 / 9.9 / 10.7 | 16.6 / 8.9 / 11.4 | 6.2 / 7.5 / 14.9 | Fig. 2-2 |
| Melting heat [kJ/kg] | 458 | 449 | 479 | Table 2.5 |
| Yield at 2,200 K [kg O2/kg] | 0.262 | 0.242 | 0.368 | Fig. 2-21 |
| Current efficiency at 2,200 K | 0.718 | 0.709 | 0.816 | Fig. 2-21 |
| Shell loss against mare | 1 | 1 | 1.16 | Fig. 3-11 |
| Melt viscosity | JSC-1A | JSC-1A | Stillwater anorthosite | Morrison et al. 2016 |

**Yield and efficiency follow the melt temperature**, on straight lines through
points read from Figure 2-21, level beyond them. Highlands lose half their yield
if the melt is run below 2,000 K. The two inputs `fExtract` and `etaCurrent` are
quoted for low-titanium mare at 2,200 K; moving one moves every named soil in
proportion. Hand-set soil reads them as they stand.

**The easiest oxide goes first.** The model used to take the same share of every
oxide the voltage could reach. The cell now empties iron oxide, then titanium,
then silica, then alumina, and stops at the yield. A mare melt stops inside the
silica and never touches its alumina. A highland melt has little iron, so 31% of
its oxygen comes from alumina, at a higher voltage.

![The Moon Base soil in the rail and the Mass panel](screenshots/highland-soil/moon-base-soil.png)

> v0.47 replaced the 1973 fit with a later one that also holds below 90 K: see
> [`model-measured-temperatures-v047.md`](model-measured-temperatures-v047.md).

**Heat capacity is measured where it can be.** Below 350 K it is Hemingway et
al.'s 1973 fit to Apollo soils; above, the thesis's Table 2.2 to 1,500 K and a
constant for the melt. It replaces an uncited curve and its scale input,
`cpRegMelt`. Melting mare soil from 250 K now takes 2.91 MJ/kg, from 2.58.

## What moved

| Case | Before | After |
|---|---|---|
| Equator, 1 t/day | 24.69 kWh/kg, 1,029 kW, 51.7 t | 24.76 kWh/kg, 1,032 kW, 51.8 t |
| Moon Base, 1 t/day | 24.69 kWh/kg, 1,057 kW, 52.4 t | 24.96 kWh/kg, 1,068 kW, 52.6 t |
| Moon Base, soil dug | 3,803 kg/day | 2,714 kg/day |
| Moon Base Phase 2, 100 kg/day | 131 kW, 9.1 t | 135 kW, 9.2 t |

At the equator the reaction costs 0.95 kWh/kg less, because alumina, magnesia, and
lime stay in the slag, and heating the soil costs 0.36 more. The total barely
moves: the cell still runs at its 5 V floor, so what the reaction no longer takes
leaves as heat. At the Moon Base
the plant digs 29% less soil and melts less of it, and spends that saving on
alumina's higher voltage and a leakier shell.

## Checks

- **Chandrayaan-3.** The only highland soil measured on the surface this far
  south, 69.4°S, has 26.1% alumina and 14.4% iron plus magnesium oxide
  ([ISRO](https://www.isro.gov.in/Ch3_Alpha_Particle_X-ray_Spectrometer.html)).
  The highlands soil here has 25.1% and 13.7%.
- **The study's own reactors.** They were designed for high-titanium mare, and
  the benchmark now feeds the model that soil. Energy stays within 5% of the
  study and the highland shell loss within 4%.

## Limits

- Averages of returned samples, none of them polar. Polar soil may differ and may
  hold some ice.
- Yield and efficiency are the study's calculation from one assumed efficiency per
  oxide. No reactor has shown them.
- The viscosity stands in for lunar highland melt with a terrestrial anorthosite,
  measured below 1,900 K and extrapolated. It only sets the drain check.
- Hand-set soil uses mare's heat capacity, and takes `fExtract` of its own oxygen
  at any temperature.
- Shell loss still does not follow the melt temperature. The slag's density stays
  one shared input.
- Dust, digging force, and the soil's look in the scene do not change with it.

## Saved cases

A case saved with its own oxides keeps them as hand-set soil, and so does any
saved Moon Base case. A case that only held the old mare defaults takes the
site's soil. A plain Moon Base link now melts highlands. `cpRegMelt` is dropped.
