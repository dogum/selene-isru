# First Light · headless cinematics

This optional Linux tool records a 49-second cut directly from the game modules. It uses the same colony models, ground textures, lighting, camera rigs and production logic. It needs no game save, display or physical GPU. The game and Pages build have no dependency on this folder.

## Render

Use a 64-bit Linux environment with Node 24, Bash, Python 3 with NumPy and SciPy, Mesa EGL and GLES 3 with the llvmpipe driver, and FFmpeg with libx264 and AAC. Allow about 2 GB of free space. From the repository root, run the following.

```sh
cd game
npm ci
cd cinema
npm ci
npm run proof
npm run film
```

The proof writes three JPEGs per shot to `test/`, a transparent title to `title.png` and the 48 kHz stereo effects to `selene.wav`. Check them before rendering every frame. The film command renders 1,176 JPEGs in `frames/` at 1920 × 1080 and encodes `Selene-First-Light.mp4` at 24 fps. Each run replaces its generated outputs. Keep those files out of source control.

## Change the cut

The numbered takes in `scene.js` cover First Light, Argo touchdown, worker dispatch, EVA, the Cruiser and CLV-1, the cryogenic plant and a Kite launch. Two reels start from scripted checkpoints. The second stages a fueled pad and payload so you can capture a launch without waiting through production. The external tracking shots use authored camera positions. Both driving positions use the game's own camera functions. The film hides the HUD.

- Edit the poses and inputs in `scene.js`. Adjust the shot lengths, telemetry and sound cues together in `sfx.py`. The closing title and fades in `render.sh` are timed to this cut.
- To check one camera after bundling, try `W=960 node bundle.cjs 08 09`. Include earlier shots in the same reel to preserve their elapsed time. To render the vertical landing-page photo use `W=1440 H=1540 node bundle.cjs cover`.
- The original effects use synthetic motors, suit contacts, mechanical transients and radio cues timed to the edit. No recorded music, voices or third-party audio are needed.
- `gl.cjs` implements only the native GLES calls exercised by these trusted, pinned game modules. Recheck the proof when changing Three.js, shaders or materials. This is an offline renderer, with CPU rendering, deterministic time steps and a shadow refresh per frame. Render time is independent of browser frame rate.
