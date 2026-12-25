# Development Guide — TurboBall (`v0.4.0`)

## Commands

```bash
npm install
npm run dev      # Vite dev server (default http://localhost:5173)
npm run build    # Production bundle into dist/
npm run preview  # Serve built bundle locally
```

## Runtime Shortcuts

- `WASD` / Arrows: drive, steer, air pitch/yaw
- `Shift`: boost · `E`: jump · `Q`/`Z`: air roll · `Space`: drift
- `C`: camera mode (`Chase` / `Overview` / `Orbit`) · `V`: `Ball Cam` / `Car Cam`
- `P`: cycle quality preset (`Low` / `Medium` / `High`) · `M`: toggle audio mute
- `B`: test-kick ball · `G`: goal burst · `R`: reset kickoff

## Dev Inspection

In dev mode (`import.meta.env.DEV`), `window.__TURBOBALL__.getDebugState()` returns FPS, active `quality` preset, `drawCalls`, `bodyCount`, `colliderCount`, `arenaTriangles`, `cameraMode`, `ballCam`, `match`, `ball`, and `playerCar` (including `lateralSlip`, live 4-wheel `wheels` compressions, `grounded`, and `surfaceNormal`).

## Engineering Notes

- Keep `src/physics/` and `src/vehicles/CarController.js` free of `three` and DOM imports.
- Colour maps use `THREE.SRGBColorSpace`; normal & roughness maps use `THREE.NoColorSpace`.
- `CarModel` caches shared geometries/materials across Blue and Orange cars; call `disposeSharedCarAssets()` only on full teardown (already wired in `Game.dispose()`).
- Three.js `0.188` requires `THREE.PCFShadowMap` (`PCFSoftShadowMap` was removed).
