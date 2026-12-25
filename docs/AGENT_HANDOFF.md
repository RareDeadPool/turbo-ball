# Agent Handoff — TurboBall Engineering Foundation

This document describes the **actual implemented codebase** as of `v0.1.0` so Claude can take over visual quality, 3D scene composition, stadium design, lighting, materials, camera work, and UI styling without breaking the engineering or physics foundation.

---

## 1. Project Architecture

TurboBall is a lightweight desktop browser app built with plain JavaScript ES Modules, Vite, Three.js, Rapier 3D (`@dimforge/rapier3d-compat`), HTML, and CSS. No TypeScript and no UI framework are used.

```text
turboball/
├── public/assets/
│   ├── models/          # Empty (.gitkeep) — drop .glb/.gltf here
│   ├── textures/        # Empty (.gitkeep) — drop textures here
│   ├── environments/    # Empty (.gitkeep) — drop HDR/EXR maps here
│   └── audio/           # Empty (.gitkeep) — drop audio here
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
│   │   ├── Lighting.js
│   │   └── Stadium.js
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

Note: `src/vehicles/` and `src/gameplay/` do **not** exist yet because no empty placeholder modules were created.

---

## 2. Module Responsibilities

| File | Responsibility |
| --- | --- |
| `src/main.js` | Finds `#app`, instantiates `Game`, runs async `init()` + `start()`, renders `.error-overlay` on startup failure, attaches `window.beforeunload` and Vite `import.meta.hot.dispose` cleanup, and exposes `window.__TURBOBALL__` in dev mode only. |
| `src/core/Config.js` | Frozen `CONFIG` object for app metadata, renderer options, scene background/fog, camera pose/frustum, lighting rig, stadium visual dimensions/colors, temporary test box appearance, input key bindings, and HUD update interval. Reads `stadium.width` and `stadium.depth` from `PHYSICS_CONFIG.ground`. |
| `src/core/Game.js` | Central orchestrator. Constructs subsystems in order, owns the temporary verification test box (both Rapier body and Three.js mesh), runs fixed-step physics + interpolated render sync, handles `KeyR` reset, pushes HUD metrics, and exposes `getDebugState()` and `dispose()`. |
| `src/core/GameLoop.js` | `requestAnimationFrame` loop with frame delta clamping (`maxFrameDelta = 0.1s`), fixed-timestep accumulator (`1/60s`, max `5` substeps), and `alpha` interpolation factor passed to `onRender(alpha)`. |
| `src/engine/Renderer.js` | Creates `THREE.WebGLRenderer` (`antialias`, `high-performance`, `SRGBColorSpace`, `ACESFilmicToneMapping`, `PCFShadowMap`), appends canvas (`.turboball-canvas`) to `#app`, exposes `setSize({ width, height, pixelRatio })`, `render(scene, camera)`, and `dispose()`. |
| `src/engine/SceneManager.js` | Creates `THREE.Scene` with background color and optional linear `THREE.Fog`, plus four named `THREE.Group` layers: `environment`, `lighting`, `gameplay`, `debug`. Handles `add()`, `remove()`, and recursive `dispose()`. |
| `src/engine/ResizeManager.js` | Tracks `#app` size via both `window.resize` and `ResizeObserver`, clamps `devicePixelRatio` by `maxPixelRatio`, and notifies subscribers with `{ width, height, aspect, pixelRatio }`. |
| `src/scene/Stadium.js` | Temporary visual ground plane (`PlaneGeometry` matching `CONFIG.stadium.width × depth`, rotated to `y = 0`, receiving shadows) plus a `GridHelper` at `y = 0.01`. Exposes `group`, `update(dt)`, and `dispose()`. |
| `src/scene/Lighting.js` | Baseline `HemisphereLight` + shadow-casting `DirectionalLight` (`2048×2048` shadow map, orthographic bounds `±45`). Exposes `group`, `update(dt)`, and `dispose()`. |
| `src/scene/Camera.js` | Owns `THREE.PerspectiveCamera` (`fov: 55`, `near: 0.1`, `far: 300`, initial position `(14, 10, 18)` looking at `(0, 2.2, 0)`). Exposes `getCamera()`, `setPose(position, target)`, `resize({ aspect })`, `update(dt)`, and `dispose()`. |
| `src/physics/PhysicsConfig.js` | Frozen `PHYSICS_CONFIG` (`fixedTimeStep`, `maxSubSteps`, `maxFrameDelta`, `gravity`, `defaults`, `ground`, `testObject`). Zero Three.js or DOM imports. |
| `src/physics/PhysicsWorld.js` | Initializes `@dimforge/rapier3d-compat` once via a shared promise, creates `RAPIER.World`, sets `world.timestep`, builds fixed ground slab (top surface at `y = 0`) and dynamic test box, supports `resetBody()`, `removeBody()`, `step()`, `getBodyState()`, and `dispose()` (`world.free()`). Includes pure-JS `eulerToQuaternion()`. |
| `src/input/InputManager.js` | Keyboard state tracker with named bindings (`accelerate`, `brake`, `steerLeft`, `steerRight`, `boost`, `handbrake`, `resetTest`), ignoring editable form elements and resetting state on `blur` and `visibilitychange`. Provides `isCodeDown`, `isActionDown`, `wasActionJustPressed`, `wasActionJustReleased`, `getSnapshot`, `clearTransitions`, `reset`, and `dispose`. |
| `src/ui/HUD.js` | Minimal diagnostic `<aside class="hud">` displaying status, FPS, physics step count, test body Y height, speed, rigid body count, and `R` reset hint. Receives plain values via `update()`. |
| `src/utils/disposeObject.js` | Traverses an `Object3D` tree and disposes unique geometries, materials, and standard texture maps (`map`, `normalMap`, `roughnessMap`, `metalnessMap`, `aoMap`, `emissiveMap`, `bumpMap`, `displacementMap`, `alphaMap`, `envMap`, `lightMap`). |
| `styles/main.css` | CSS custom properties (`:root`), reset, full-viewport `#app`, `.turboball-canvas`, `.hud`, and `.error-overlay`. |

---

## 3. Initialization Flow

1. `index.html` loads `/styles/main.css` and module entry `/src/main.js`.
2. `bootstrap()` locates `#app`, constructs `Game`, registers `beforeunload` and Vite HMR `dispose` hooks.
3. `await game.init()` executes in order:
   1. `InputManager` created with `CONFIG.input.bindings`.
   2. `HUD` mounted into `#app`.
   3. `Renderer` created and canvas appended to `#app`.
   4. `SceneManager` created with background, fog, and layer groups.
   5. `Camera` created at initial pose.
   6. `ResizeManager` created and immediately triggers `renderer.setSize(size)` + `camera.resize(size)`.
   7. `Lighting.group` added to `lighting` layer; `Stadium.group` added to `environment` layer.
   8. `await physics.init()` initializes Rapier WASM and creates `RAPIER.World`.
   9. Fixed ground slab created at `(0, -0.5, 0)` (top face at `y = 0`).
   10. Temporary dynamic test box created in physics (`spawnPosition: (0, 8, 0)`) and as a mesh on `debug` layer.
   11. `GameLoop` instantiated.
   12. One immediate `_render(1)` and `_pushHudUpdate()` run, status set to `'Running (Three.js + Rapier)'`.
4. `game.start()` begins the `requestAnimationFrame` loop.

If any step inside `init()` throws, `Game.init()` calls `this.dispose()` before rethrowing so `src/main.js` displays `.error-overlay`.

---

## 4. Rendering Lifecycle

- `ResizeManager` pushes `{ width, height, aspect, pixelRatio }` to both `Renderer.setSize()` and `Camera.resize()` whenever `#app`, window size, or pixel ratio changes. Note `renderer.setSize(width, height, false)` leaves CSS sizing to `.turboball-canvas` (`width: 100%; height: 100%`).
- Each frame, `Game._update(dt)` runs `stadium.update(dt)`, `lighting.update(dt)`, and `camera.update(dt)`, and refreshes HUD metrics every `0.1s`.
- Each frame, `Game._render(alpha)` linearly interpolates test mesh position (`lerpVectors`) and spherically interpolates rotation (`slerpQuaternions`) between `_prevTestState` and `_currTestState`, then calls `renderer.render(sceneManager.scene, camera.getCamera())`.
- Note on shadows: `Renderer.js` uses `THREE.PCFShadowMap` because `THREE.PCFSoftShadowMap` was removed in `three@0.188.0` (using it logs a deprecation warning and falls back to `PCFShadowMap`).

---

## 5. Physics Lifecycle

- Package: `@dimforge/rapier3d-compat` (`0.21.0`), which bundles WASM inline as base64. No Vite WASM plugin is required.
- `RAPIER.init()` is cached in module-level `rapierInitPromise` so re-instantiation or HMR never double-initializes WASM.
- `PhysicsWorld` steps at fixed `PHYSICS_CONFIG.fixedTimeStep = 1 / 60` (`world.timestep = 1 / 60`).
- `GameLoop` runs `0..5` physics steps per animation frame depending on elapsed clamped frame time.
- On tab visibility restore (`document.hidden === false`), `Game` calls `loop.resetTiming()` to avoid timing jumps.
- Pressing `R` (`KeyR`) triggers `Game.resetTestObject()`, resetting position, rotation, linear velocity, and angular velocity on the Rapier body and resetting `_prevTestState` / `_currTestState` to prevent visual interpolation streaks.
- On `Game.dispose()`, `PhysicsWorld.dispose()` calls `world.free()` to release WASM memory.

---

## 6. Existing Dependencies

From `package.json`:

- **Runtime dependencies:**
  - `three`: `0.188.0`
  - `@dimforge/rapier3d-compat`: `0.21.0`
- **Dev dependencies:**
  - `vite`: `8.4.6`

No TypeScript, React, Next.js, ESLint, physics debug-render libraries, or post-processing libraries are installed yet.

---

## 7. Current Implementation Status

**Implemented & Working:**
- Vite + ES Modules setup with zero extra plugins.
- Clean separation between core loop, engine/renderer, scene, pure physics, input, HUD, and disposal utilities.
- Three.js WebGL2 scene with ACES Filmic tone mapping, sRGB output, PCF shadow map, fog, baseline lighting, temporary `120 × 80` ground plane, and verification grid.
- Rapier 3D world with fixed ground plane at `y = 0` and a single tumbling/bouncing dynamic box (`1.5 × 1.5 × 1.5`, spawned at `y = 8`).
- Fixed-timestep physics accumulator with render interpolation.
- Responsive canvas resizing (`window.resize` + `ResizeObserver` + DPR clamping).
- Keyboard input manager with `KeyR` wired to re-drop the test box.
- Minimal diagnostic HUD showing live FPS, physics step count, test box height/speed, and rigid body count.
- Full resource cleanup (`dispose()`, `beforeunload`, `import.meta.hot.dispose`).

**Not Yet Implemented (Intentional):**
- Stadium walls, goals, stands, skybox/IBL, final turf/materials, floodlights.
- Vehicles (`Car`, `CarController`, `VehicleConfig`).
- Ball physics/mesh, goals, scoring, match state machine.
- Camera follow/ball-cam modes or orbit controls.
- Audio system.
- Post-processing pipeline (`EffectComposer`, bloom, etc.).

---

## 8. Files Claude Can Safely Modify

Primary visual collaboration files:
- `src/scene/Stadium.js` — replace placeholder ground/grid with stadium architecture, turf, arena walls visuals, stands, props, etc. (keep `group`, `update(dt)`, and `dispose()` signatures).
- `src/scene/Lighting.js` — stadium floodlights, hemisphere/rim lights, shadow tuning, IBL/PMREM setup (keep `group`, `update(dt)`, and `dispose()` signatures).
- `src/scene/Camera.js` — framing, FOV, camera presets, smooth follow/cinematic hooks (keep `getCamera()`, `setPose()`, `resize()`, `update(dt)`, and `dispose()` signatures).
- `src/engine/Renderer.js` — tone mapping, exposure, shadow settings, or optional post-processing pipeline (keep `domElement`, `setSize()`, `render(scene, camera)`, and `dispose()` signatures).
- `src/core/Config.js` — visual configuration sections (`renderer`, `scene`, `camera`, `lighting`, `stadium`, `testObject`).
- `styles/main.css` — styling, typography, CSS variables, HUD visual treatment, loading/error screens.
- `public/assets/*` — models, textures, HDR/EXR environments, audio files.

Files that can be touched carefully if coordinated:
- `src/engine/SceneManager.js` — e.g., attaching `scene.environment` for IBL or custom fog/sky setup; keep the existing four layer names (`environment`, `lighting`, `gameplay`, `debug`).
- `src/ui/HUD.js` — visual layout changes, keeping `setStatus()`, `update({...})`, and `dispose()` contracts intact.

Files to avoid modifying for pure visual work (coordinate with engineering first):
- `src/physics/PhysicsWorld.js` and `src/physics/PhysicsConfig.js`
- `src/core/GameLoop.js`
- `src/input/InputManager.js`
- `src/core/Game.js` (except if adding a clean visual hook like passing `renderer` to `Lighting` / `SceneManager` for `PMREMGenerator` environment baking)
- `src/main.js`

---

## 9. Important Constraints Claude Must Preserve

1. **JavaScript ES Modules only** — no TypeScript, no React/Next.js.
2. **Keep dependencies minimal** — do not install heavy frameworks or unnecessary packages.
3. **Preserve module contracts** — `Game.js` expects `group`, `update(dt)`, and `dispose()` on `Stadium` and `Lighting`; `getCamera()`, `resize(size)`, `update(dt)`, and `dispose()` on `Camera`; `domElement`, `setSize(size)`, `render(scene, camera)`, and `dispose()` on `Renderer`.
4. **Keep `y = 0` as the playable ground plane** — Rapier's floor surface sits at exact `y = 0` spanning `PHYSICS_CONFIG.ground.width × depth` (`120 × 80` meters, centered at `(0, 0)`). Any visual field/turf must sit cleanly at `y = 0` and match `CONFIG.stadium.width`/`depth` (or update `PHYSICS_CONFIG.ground` together with engineering).
5. **Keep physics decoupled from Three.js** — do not import `three` into `src/physics/`.
6. **Dispose GPU resources** — new geometries, materials, textures, PMREM targets, and shaders created in `Stadium.js`, `Lighting.js`, or `Renderer.js` must be cleaned up inside `dispose()` (reuse `src/utils/disposeObject.js` where suitable).
7. **Do not break resize handling** — keep `renderer.setSize(width, height, false)` (or equivalent CSS-driven canvas sizing) so `#app` layout and DPR clamping keep working.
8. **Three.js 0.188 compatibility** — use `THREE.PCFShadowMap` (not removed `THREE.PCFSoftShadowMap`).
9. **Respect `debug` vs `environment` layers** — the temporary test box lives on `SceneManager.layers.debug`; do not assume it is permanent.
10. **Keep `npm run build` clean** — verify no missing asset paths, console warnings, or broken ES imports after changes.

---

## 10. How to Run and Test the Project

```bash
# Install dependencies
npm install

# Run dev server (default: http://localhost:5173)
npm run dev

# Production build check
npm run build

# Serve production build locally (default: http://localhost:4173)
npm run preview
```

### Verification Checklist
1. Open the app in a desktop browser; confirm zero console errors/warnings.
2. Confirm the ground plane, grid, and light-blue test box render cleanly with a shadow beneath the box.
3. Confirm the box falls under gravity, bounces/tumbles on the `y = 0` surface, and settles.
4. Confirm HUD `Physics Steps` and `FPS` advance continuously while `Test Body Y` and `Test Speed` update smoothly.
5. Press **`R`** and confirm the box teleports back to `y = 8` and drops again without visual streak artifacts.
6. Resize the browser window and verify the canvas scales smoothly with proper aspect ratio (no stretching or clipping).
7. In dev mode, inspect `window.__TURBOBALL__.getDebugState()` in DevTools if automated verification is needed.
8. Run `npm run build` and confirm `dist/` builds cleanly without errors.
