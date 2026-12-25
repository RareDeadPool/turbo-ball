# Development Guide — TurboBall (`v0.5.0`)

## Commands

```bash
npm install
npm run dev      # Vite dev server (default http://localhost:5173)
npm run build    # Production bundle into dist/
npm run preview  # Serve built bundle locally
```

## External Dodge Challenger GT Asset

Place a `.glb` model at `public/assets/models/dodge_challenger_gt.glb`.
`src/vehicles/VehicleAssetLoader.js` probes the URL with `HEAD`, rejects missing/HTML SPA fallback responses cleanly, normalizes scale to `4.45 m` length (`+Z` forward), grounds wheels, locates separate wheel meshes for suspension/steering/spin pivots, upgrades PBR clearcoat/glass materials while preserving original textures, and clones team paint variants (`#126be0` Blue / `#dc2e1e` Torch Red).

## Key Physics Tuning (`src/physics/PhysicsConfig.js`)

- `dodgeWindow`: `1.2 s`
- `forwardDodgeImpulse`: `19.5`
- `frontFlipTorque`: `12.8 rad/s`
- `flipDuration`: `0.62 s`
- `airControlStrength`: `1.0`
- `flipRecoveryStrength`: `7.5`
- `landingRecovery`: `0.12 s`
- `flipCooldown`: `0.1 s`

## Dev Inspection

In dev mode (`import.meta.env.DEV`), `window.__TURBOBALL__.getDebugState()` exposes `playerCar.assetSource`, `hasAnimatedWheels`, `state` (`grounded`/`jumping`/`airborne`/`dodging`/`recovering`/`landing`), `dodgeAvailable`, `flipCount`, `wheels`, `lateralSlip`, `ball`, `match`, `quality`, `drawCalls`, and `fps`.
