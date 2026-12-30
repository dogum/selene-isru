# Crew, rovers, and landers from the colony game

Five models built for the project's lunar colony game, converted for the simulator:

| File in `packages/app/src/assets/crew/` | Game model | Where it stands |
| --- | --- | --- |
| `astronaut.glb` | the crew suit, with its joints | on foot at every site |
| `open-rover.glb` | CLV-1 open rover | beside the habitat at every site |
| `pressurized-rover.glb` | the crew's six-wheeled cruiser | the Moon Base camp |
| `crew-lander.glb` | ARGO 02 crew lander | the Moon Base pad |
| `cargo-lander.glb` | TERN cargo lander | the equatorial pad |

The game builds these models in code, so there is no Blender file: the source is the game itself,
on the `game/selene-first-light` branch. These files were made from commit `9b1bc73`. To make them again:

```bash
git worktree add ../selene-game 9b1bc73
CHROME_PATH=<chrome> node assets/colony/export.mjs ../selene-game/game          # all five
CHROME_PATH=<chrome> node assets/colony/export.mjs ../selene-game/game openRover # just one
```

`stage.js` runs the game's own builders in a headless browser and writes plain GLBs. `export.mjs` then merges
the parts nothing moves, thins the triangles, and compresses the result with
[glTF Transform](https://gltf-transform.dev) (downloaded by `npx`, not a project dependency). The rovers lose
fasteners a few millimetres across. The crew lander loses its exhaust, which the simulator draws itself.

The scenes load these files after a site's own equipment is on screen, and not at all on Low graphics or in
Custom Site. If one fails to load, the plain lander and rover stay. Placement and the walk are in
`packages/app/src/viewer/dioramas/surfaceCrew.ts`; `surfaceCrewCount` in `bindings.ts` sets how many people are out.
