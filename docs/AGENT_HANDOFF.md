# Agent Handoff — TurboBall (`v0.2.0`)

This document describes the **actual implemented codebase** after integrating Claude's `turboball-visuals` package into the TurboBall engineering foundation.

---

## 1. Project Architecture

Plain JavaScript ES Modules, Vite, Three.js (`0.188.0`), Rapier 3D (`@dimforge/rapier3d-compat` `0.21.0`), HTML, and CSS. No TypeScript, no UI framework, and no separate `demo/` harness.

```text
turboball/
├── public/assets/
│   ├── models/          # Empty (.gitkeep)
│   ├── textures/        # Empty (.gitkeep)
│   ├── environments/    # Empty (.gitkeep)
│   └── audio/           # Empty (.gitkeep)
├── src/
│   ├── core/
│   │   ├── Config.js
│   │   ├── Game.js
│   │   └── GameLoop.js
│   ├── engine/
│   │   ├── Renderer.js
│   │   ├── ResizeManager.js
│   │   └── SceneManager.js
│   ├── scene/
│   │   ├── Camera.js
│   │   ├── Field.js
│   │   ├── GameCamera.js
│   │   ├── Goals.js
│   │   ├── Lighting.js
│   │   ├── Materials.js
│   │   └── Stadium.js
│   ├── effects/
│   │   └── GoalEffects.js
│   ├── physics/
│   │   ├── PhysicsConfig.js
│   │   └── PhysicsWorld.js
│   ├── input/
│   │   └── InputManager.js
│   ├── ui/
│   │   └── HUD.js
│   ├── utils/
│   │   └── disposeObject.js
│   └── main.js
├── styles/main.css
├── docs/
│   ├── ARCHITECTURE.md
│   ├── DEVELOPMENT.md
│   └── AGENT_HANDOFF.md
├── index.html
├── package.json
├── vite.config.js
└── README.md
```

---

## 2. Module Responsibilities

| File | Responsibility |
| --- | --- |
| `src/core/Config.js` | Centralized `CONFIG` merging visual settings (`colors`, `stands`, `lighting`, `camera`, `quality`) while deriving `stadium.field`, `stadium.wall.height`, and `stadium.goal.{width,height,depth}` directly from `PHYSICS_CONFIG`. |
| `src/core/Game.js` | Orchestrates initialization order (`Stadium` before `Lighting`), mounts `GoalEffects`, wires `OrbitControls` and `GameCamera`, builds Rapier arena colliders + test box, runs fixed-step physics + interpolated render loop, handles `R`/`C`/`G` keys, updates HUD, and exposes `getDebugState()` / `dispose()`. |
| `src/core/GameLoop.js` | `requestAnimationFrame` loop with clamped delta (`0.1s`), fixed `1/60s` physics accumulator (max `5` substeps), and render interpolation factor `alpha`. |
| `src/engine/Renderer.js` | `THREE.WebGLRenderer` (`antialias`, `SRGBColorSpace`, `ACESFilmicToneMapping`, `PCFShadowMap`), DPR-aware sizing, and cleanup. |
| `src/engine/SceneManager.js` | Root `THREE.Scene` with `#b9cbd6` sky background, linear fog (`150..420`), and four named layer groups: `environment`, `lighting`, `gameplay`, `debug`. |
| `src/engine/ResizeManager.js` | Observes `#app` and `window`, notifying renderer and camera with `{ width, height, aspect, pixelRatio }`. |
| `src/scene/Materials.js` | Integrated from Claude: shared PBR material set, unit-box factory, and `disposeTree()` delegating to `src/utils/disposeObject.js`. |
| `src/scene/Field.js` | Integrated from Claude: procedural `CanvasTexture` striped turf pitch and field markings sized to `config.field` at `y = 0`. |
| `src/scene/Goals.js` | Integrated from Claude: front/back goal posts, crossbars, floor strip, and line-segment net geometry for `+Z` (`teamA`) and `-Z` (`teamB`). |
| `src/scene/Stadium.js` | Integrated from Claude: concrete apron, pitch, both goals, perimeter boards + glass panels, 4 tiered stands with `InstancedMesh` seats, side canopies/tunnel, overhead arched trusses, and 4 floodlight towers (`floodlightAnchors`). Exposes `group`, `floodlightAnchors`, `update(dt)`, `dispose()`. |
| `src/scene/Lighting.js` | Integrated from Claude: hemisphere fill, shadow-casting sun `DirectionalLight`, and 4 corner floodlight `SpotLight`s anchored at `stadium.floodlightAnchors`. Exposes `group`, `update(dt)`, `dispose()`. |
| `src/scene/Camera.js` | Owns `THREE.PerspectiveCamera` (`fov: 60`, `near: 0.5`, `far: 600`, pose `(62, 52, 82)` → `(0, 0, 0)`) and optional `OrbitControls`. |
| `src/scene/GameCamera.js` | Integrated from Claude: damped arena-clamped chase camera (`update(dt, car, ball)`, `reset()`). |
| `src/effects/GoalEffects.js` | Integrated from Claude: goal flash `PointLight` + expanding `RingGeometry` (`trigger(end)`, `update(dt)`, `dispose()`). |
| `src/physics/PhysicsConfig.js` | Frozen pure constants aligned to `60 × 96 m` pitch, `9 m` walls, and `16 × 6 × 5 m` goals. |
| `src/physics/PhysicsWorld.js` | Rapier init/world wrapper with `createArenaColliders()` (floor extended under goal recesses + 16 static wall/goal colliders) and dynamic box helpers. |
| `src/input/InputManager.js` | Keyboard bindings including `resetTest` (`KeyR`), `toggleCamera` (`KeyC`), `triggerGoalEffect` (`KeyG`), plus future driving actions. |
| `src/ui/HUD.js` | Translucent slate HUD displaying FPS, physics step count, test body Y/speed, rigid body count, camera mode, and interaction hints. |
| `src/utils/disposeObject.js` | Recursive disposal for geometries, materials (including arrays), texture maps, and `InstancedMesh` GPU buffers. |

---

## 3. Changes Made During Integration

- Kept repo versions (`three@0.188.0`, `vite@8.4.6`, `@dimforge/rapier3d-compat@0.21.0`) instead of Claude's standalone `demo/` versions (`three@0.170.0`, `vite@6.4.1`).
- Did **not** import Claude's standalone `demo/` harness or duplicate `VisualConfig.js`; visual constants were consolidated into `src/core/Config.js` with dimensions sourced from `PHYSICS_CONFIG`.
- Updated `PHYSICS_CONFIG` and added `PhysicsWorld.createArenaColliders()` so physics matches the `60 × 96 m` pitch, `9 m` walls, and `16 × 6 × 5 m` goals exactly (`17` static colliders total across ground + walls + goal enclosures).
- Updated camera frustum (`near: 0.5`, `far: 600`, `fov: 60`) and fog (`150..420`, `#b9cbd6`) so the full stadium is visible without clipping.
- Extended `src/utils/disposeObject.js` to dispose `InstancedMesh` buffers and `extraMaterials`; `Materials.disposeTree()` reuses it.
- Added `update(_dt)` hooks on `Stadium` and `Lighting` plus `group.name` identifiers for scene graph consistency.
- Wired `OrbitControls` (in `Camera.js`), `GameCamera` chase toggle (`KeyC`), and `GoalEffects` trigger (`KeyG`).

---

## 4. Files Claude Can Safely Modify

- `src/scene/Stadium.js`, `src/scene/Field.js`, `src/scene/Goals.js`, `src/scene/Materials.js`
- `src/scene/Lighting.js`
- `src/scene/Camera.js`, `src/scene/GameCamera.js`
- `src/effects/GoalEffects.js`
- `src/engine/Renderer.js`
- `src/core/Config.js` (visual sections; do not decouple `stadium.field`, `wall.height`, or `goal.{width,height,depth}` from `PHYSICS_CONFIG`)
- `styles/main.css` and `public/assets/*`

---

## 5. Constraints to Preserve

1. JavaScript ES Modules only; no TypeScript or UI framework.
2. Keep `src/physics/` free of `three` and DOM imports.
3. Preserve `Stadium` initialization before `Lighting` (due to `floodlightAnchors`).
4. Keep `y = 0` as the playable pitch plane and preserve `60 × 96`, `9 m` wall, `16 × 6 × 5 m` goal alignment with `PHYSICS_CONFIG` (or coordinate collider changes).
5. Preserve `dispose()` cleanup for all geometries, materials, textures, lights, and `InstancedMesh` instances.
6. Use `THREE.PCFShadowMap` (not removed `THREE.PCFSoftShadowMap` in Three.js `0.188`).
7. Keep `npm run build` clean.

---

## 6. How to Run and Test

```bash
npm install
npm run dev
npm run build
npm run preview
```

Press **`C`** to toggle chase camera, **`G`** to trigger alternating goal effects, **`R`** to drop the test box again, and drag/scroll to orbit around the stadium.
