# Architecture

This document describes the **actual implemented** TurboBall engineering foundation (`v0.1.0`). Planned future gameplay directories (`src/vehicles/`, `src/gameplay/`) are noted separately and intentionally do not contain empty placeholder files yet.

## Directory Layout

```text
turboball/
├── public/
│   └── assets/
│       ├── models/         # Reserved for 3D models (.glb/.gltf)
│       ├── textures/       # Reserved for texture maps
│       ├── environments/   # Reserved for HDR/EXR environment maps
│       └── audio/          # Reserved for audio assets
├── src/
│   ├── core/
│   │   ├── Config.js       # App, renderer, scene, camera, lighting, stadium, input, HUD config
│   │   ├── Game.js         # Central orchestrator & subsystem lifecycle owner
│   │   └── GameLoop.js     # rAF loop with clamped delta and fixed-step accumulator
│   ├── engine/
│   │   ├── Renderer.js     # WebGLRenderer wrapper and canvas lifecycle
│   │   ├── ResizeManager.js# Viewport/container resize & pixelRatio observer
│   │   └── SceneManager.js # Root THREE.Scene and named top-level layer groups
│   ├── scene/
│   │   ├── Camera.js       # PerspectiveCamera wrapper and resize/pose API
│   │   ├── Lighting.js     # Baseline hemisphere + shadow-casting directional light
│   │   └── Stadium.js      # Temporary ground plane + verification grid
│   ├── physics/
│   │   ├── PhysicsConfig.js# Pure physics constants (no Three.js or DOM imports)
│   │   └── PhysicsWorld.js # Rapier WASM init, World lifecycle, body helpers, step()
│   ├── input/
│   │   └── InputManager.js # Keyboard state, action bindings, per-frame edge states
│   ├── ui/
│   │   └── HUD.js          # Minimal diagnostic overlay fed plain data snapshots
│   ├── utils/
│   │   └── disposeObject.js# Recursive Three.js geometry/material/texture disposal
│   └── main.js             # Entry point, error boundary, HMR/unload disposal
├── styles/
│   └── main.css            # Base reset, full-viewport canvas, CSS variables, HUD & error UI
├── docs/
│   ├── ARCHITECTURE.md
│   ├── DEVELOPMENT.md
│   └── AGENT_HANDOFF.md
├── index.html
├── package.json
├── vite.config.js
└── README.md
```

### Planned Future Directories (Not Yet Created)

- `src/vehicles/` (`Car.js`, `CarController.js`, `VehicleConfig.js`) — arcade vehicle physics and visual assembly
- `src/gameplay/` (`Ball.js`, `Goal.js`, `Match.js`) — ball physics, goal detection, match state machine

## Core Design Boundaries

1. **Physics is isolated from rendering and DOM.**
   - `src/physics/PhysicsConfig.js` and `src/physics/PhysicsWorld.js` have zero imports from `three` or browser DOM APIs.
   - `PhysicsWorld.getBodyState()` returns plain `{ position, rotation, linearVelocity, angularVelocity, speed }` objects.
   - `eulerToQuaternion()` in `PhysicsWorld.js` avoids importing `THREE.Quaternion` or `THREE.Euler` inside the physics layer.

2. **Rendering does not own gameplay logic.**
   - `src/engine/Renderer.js` only renders a `(scene, camera)` pair and handles viewport sizing.
   - `src/scene/*` modules construct visual hierarchies (`group`), expose `update(dt)` hooks, and clean up GPU resources in `dispose()`.
   - `src/core/Game.js` synchronizes physics snapshots to visual meshes using interpolation (`lerpVectors` / `slerpQuaternions`) during `_render(alpha)`.

3. **Coordinate convention & ground alignment.**
   - Right-handed Y-up coordinate system (1 unit = 1 meter).
   - Physics ground slab (`PHYSICS_CONFIG.ground`) has thickness `1` and center at `y = -0.5`, placing the collision surface at exactly **`y = 0`**.
   - Visual ground plane in `Stadium.js` sits at `y = 0` (grid offset `y = 0.01` to avoid z-fighting).

4. **Scene layer organization (`SceneManager.layers`).**
   - `environment` — stadium and ground meshes (`Stadium.group`)
   - `lighting` — light rigs (`Lighting.group`)
   - `gameplay` — future cars, ball, goal sensors/visuals
   - `debug` — temporary verification test box (currently `_testMesh`)

## Initialization Flow

`src/main.js` → `new Game(container)` → `await game.init()` → `game.start()`:

1. `InputManager` binds keyboard/focus listeners using `CONFIG.input.bindings`.
2. `HUD` mounts the diagnostic overlay inside `#app`.
3. `Renderer` creates `THREE.WebGLRenderer` and appends the canvas to `#app`.
4. `SceneManager` creates `THREE.Scene`, fog, and named layer groups.
5. `Camera` creates `THREE.PerspectiveCamera` with initial position and target.
6. `ResizeManager` observes `#app` and `window`, subscribing `renderer.setSize` and `camera.resize` immediately.
7. `Lighting` and `Stadium` are instantiated and added to `lighting` and `environment` layers.
8. `PhysicsWorld.init()` initializes Rapier WASM (idempotent singleton promise) and constructs `RAPIER.World`.
9. Ground plane rigid body/collider and temporary dynamic verification box (physics + mesh) are created.
10. `GameLoop` is configured with `PHYSICS_CONFIG.fixedTimeStep`, `maxSubSteps`, and `maxFrameDelta`.
11. One initial frame is rendered and HUD diagnostics are pushed before `game.start()` begins `requestAnimationFrame`.

## Update & Render Loop

Per `requestAnimationFrame` callback in `GameLoop.js`:

1. Frame delta is clamped to `[0, maxFrameDelta]` (`0.1s`) to prevent simulation spirals after tab switches or pauses.
2. Accumulated time drains in fixed increments of `fixedTimeStep` (`1/60s`), capped at `maxSubSteps` (`5`).
   - Excess accumulator time past `maxSubSteps` is discarded to keep the frame responsive.
   - Each fixed step runs `Game._fixedUpdate(fixedDt)`: saves `_prevTestState`, calls `physics.step()`, reads `_currTestState`.
3. `Game._update(dt)` checks `resetTest` (`KeyR`), clears per-frame input transitions, calls `stadium.update(dt)`, `lighting.update(dt)`, `camera.update(dt)`, and updates the HUD at `CONFIG.hud.updateIntervalSeconds` (`0.1s`).
4. `Game._render(alpha)` interpolates `_testMesh` position and quaternion between `_prevTestState` and `_currTestState` using `alpha = accumulator / fixedTimeStep`, then calls `renderer.render(scene, camera)`.

## Resource Lifecycle & Disposal

- `Game.dispose()` safely tears down even after a partial initialization failure.
- Listeners (`resize`, `ResizeObserver`, `keydown`/`keyup`, `blur`, `visibilitychange`, `beforeunload`) are detached on dispose.
- `SceneManager.dispose()` and `Stadium.dispose()` use `src/utils/disposeObject.js` to dispose geometries, materials, and texture maps without double-disposing shared references.
- `Renderer.dispose()` calls `WebGLRenderer.dispose()` and removes the canvas element.
- `PhysicsWorld.dispose()` calls `world.free()` to release Rapier WASM memory.
- `src/main.js` hooks both `window.beforeunload` and `import.meta.hot.dispose` for clean reload teardown.
