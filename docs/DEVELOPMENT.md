# Development Guide

## Prerequisites

- Node.js (tested with `v22.17.1`)
- npm (tested with `10.9.2`)
- Modern desktop browser with WebGL2 and WebAssembly support

## Commands

```bash
# Install dependencies
npm install

# Start Vite dev server (default http://localhost:5173)
npm run dev

# Build production bundle into dist/
npm run build

# Preview the built production bundle (default http://localhost:4173)
npm run preview
```

## Dependencies

Runtime dependencies are intentionally minimal:

- `three` (`^0.188.0`) — 3D rendering engine
- `@dimforge/rapier3d-compat` (`^0.21.0`) — Rapier 3D physics with inlined base64 WASM (requires no extra Vite WASM plugins)

Dev dependencies:

- `vite` (`^8.4.6`) — dev server and ES module bundler

## Coding Conventions

- **JavaScript ES Modules only** — no TypeScript, no React/Next.js, no unnecessary helper libraries.
- **Keep physics pure** — do not import `three`, `window`, or `document` inside `src/physics/`.
- **Centralize tunable constants** — rendering/scene/camera/lighting/UI values belong in `src/core/Config.js`; physics parameters belong in `src/physics/PhysicsConfig.js`.
- **Match collider and visual dimensions** — derive stadium/ground visual sizes from `PHYSICS_CONFIG.ground` (currently bridged in `CONFIG.stadium`) so visuals never drift from collision planes.
- **Clean up what you allocate** — any new Three.js geometry, material, texture, render target, or DOM/event listener must be released in its module's `dispose()` method (reuse `src/utils/disposeObject.js` for object hierarchies).
- **Avoid per-frame allocations** — reuse `THREE.Vector3`, `THREE.Quaternion`, and similar math objects inside hot `_render` / `update` paths (see `Game.js`).
- **Three.js 0.188 note** — `THREE.PCFSoftShadowMap` has been removed in Three.js 0.188; use `THREE.PCFShadowMap` (already configured in `Renderer.js`).

## Runtime Inspection & Controls

- Press **`R`** to reset and re-drop the temporary physics test box.
- In dev mode (`import.meta.env.DEV`), `window.__TURBOBALL__` exposes the active `Game` instance. Call `window.__TURBOBALL__.getDebugState()` in DevTools to inspect:
  - `running`, `frameCount`, `fixedStepCount`, `fps`
  - `bodyCount`, `canvasSize`
  - `testObject` (`position`, `rotation`, `speed`)
  - `input` action snapshot
- `window.__TURBOBALL__` is intentionally **not** exposed in production builds.

## Asset Placement

Place static runtime assets in `public/assets/`:

- `public/assets/models/` — `.glb` / `.gltf` files (served at `/assets/models/...`)
- `public/assets/textures/` — textures (served at `/assets/textures/...`)
- `public/assets/environments/` — HDR/EXR environment maps (served at `/assets/environments/...`)
- `public/assets/audio/` — sound effects / music (served at `/assets/audio/...`)

## Notes for Future Features

- When adding driving controls using `ArrowUp`/`ArrowDown`/`ArrowLeft`/`ArrowRight` or `Space`, consider calling `event.preventDefault()` selectively in `InputManager.js` if browser default behavior interferes.
- When replacing the temporary test box with `src/vehicles/` and `src/gameplay/`, keep physics stepping in `Game._fixedUpdate()` and mesh transform interpolation in `Game._render(alpha)`.
- Keep `src/scene/Stadium.js` visual dimensions synced with physics arena walls/goals once arena collision geometry is added to `PhysicsWorld.js`.
