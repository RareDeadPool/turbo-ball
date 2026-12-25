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

- `three` (`^0.188.0`) — 3D rendering engine (including `OrbitControls` from `three/addons/controls/OrbitControls.js`)
- `@dimforge/rapier3d-compat` (`^0.21.0`) — Rapier 3D physics with inlined base64 WASM

Dev dependencies:

- `vite` (`^8.4.6`) — dev server and ES module bundler

## Coding Conventions

- **JavaScript ES Modules only** — no TypeScript, no React/Next.js, no unnecessary helper libraries.
- **Keep physics pure** — do not import `three`, `window`, or `document` inside `src/physics/`.
- **Single source of truth for dimensions** — `PHYSICS_CONFIG.ground` and `PHYSICS_CONFIG.arena` drive both `PhysicsWorld.createArenaColliders()` and `CONFIG.stadium`. Note: procedural pitch markings in `src/scene/Field.js` currently use fixed box dimensions (`[32, 14]` and `[22, 6]`), so review them if field dimensions change significantly.
- **Clean up what you allocate** — reuse `src/utils/disposeObject.js` (handles `InstancedMesh`, material arrays, and texture maps).
- **Three.js 0.188 note** — `THREE.PCFSoftShadowMap` has been removed; use `THREE.PCFShadowMap` (already configured in `Renderer.js`).

## Runtime Inspection & Controls

- **Drag / Scroll:** Orbit and zoom around the stadium (`OrbitControls`).
- **`C`:** Toggle `GameCamera` chase preview (currently tracks the test box relative to a stand-in point `(0, 0.6, -18)`).
- **`G`:** Trigger alternating goal celebration effect (`+Z` teal / `-Z` coral).
- **`R`:** Reset and re-drop the temporary physics verification box.
- In dev mode (`import.meta.env.DEV`), `window.__TURBOBALL__.getDebugState()` exposes runtime state (`running`, `frameCount`, `fixedStepCount`, `fps`, `bodyCount`, `arenaColliderCount`, `floodlightCount`, `cameraMode`, `canvasSize`, `stadium`, `testObject`, `goalEffectTime`, `input`).
