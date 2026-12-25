# Development Guide — TurboBall Metro Dome (`v0.3.0`)

## Commands

```bash
npm install      # Install dependencies
npm run dev      # Start Vite dev server (default http://localhost:5173)
npm run build    # Build production bundle into dist/
npm run preview  # Serve production build locally
```

## Dependencies

- `three` `^0.188.0` (including `OrbitControls`)
- `@dimforge/rapier3d-compat` `^0.21.0` (inlined base64 WASM — zero extra Vite plugins)
- `vite` `^8.4.6` (devDependency)

## Key Rules

- JavaScript ES Modules only; no TypeScript or UI frameworks.
- Keep `src/physics/` and `src/vehicles/CarController.js` free of `three` and DOM imports.
- All arena dimensions come from `PHYSICS_CONFIG.arena` in [PhysicsConfig.js](file:///c:/Users/Aditya%20Sawant/Documents/turboball/src/physics/PhysicsConfig.js).
- Use `THREE.PCFShadowMap` (not removed `THREE.PCFSoftShadowMap` in Three.js `0.188`).
- Reuse [disposeObject.js](file:///c:/Users/Aditya%20Sawant/Documents/turboball/src/utils/disposeObject.js) for all GPU teardown.
- Original TurboBall assets/branding only — no proprietary Rocket League logos or third-party assets.

## Controls & Debugging

- `WASD` / Arrows: drive & steer; `Shift`: boost; `E`: jump; `Space`: powerslide
- `C`: cycle `Chase` / `Overview` / `Orbit`; `V`: toggle `Ball Cam` / `Car Cam`
- `B`: test kick ball toward Orange goal; `G`: trigger goal celebration burst; `R`: reset kickoff
- In dev mode (`import.meta.env.DEV`), `window.__TURBOBALL__.getDebugState()` returns FPS, camera mode, match scores, boost pad counts, arena triangle count, ball state, player car state (including `grounded` and `surfaceNormal`), and input snapshot.
