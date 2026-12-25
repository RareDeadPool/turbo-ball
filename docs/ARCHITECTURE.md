# Architecture

This document describes the **actual implemented** TurboBall codebase (`v0.2.0`), with Claude's stadium visual package integrated into the engineering foundation.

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
│   │   ├── Config.js       # App, renderer, scene, camera, stadium, input, HUD config
│   │   ├── Game.js         # Central orchestrator & subsystem lifecycle owner
│   │   └── GameLoop.js     # rAF loop with clamped delta and fixed-step accumulator
│   ├── engine/
│   │   ├── Renderer.js     # WebGLRenderer wrapper and canvas lifecycle
│   │   ├── ResizeManager.js# Viewport/container resize & pixelRatio observer
│   │   └── SceneManager.js # Root THREE.Scene and named top-level layer groups
│   ├── scene/
│   │   ├── Camera.js       # PerspectiveCamera wrapper + optional OrbitControls
│   │   ├── Field.js        # Procedural CanvasTexture turf pitch & markings
│   │   ├── GameCamera.js   # Damped arena-clamped chase camera (car + ball)
│   │   ├── Goals.js        # Goal posts, crossbars, floor strips, and line nets
│   │   ├── Lighting.js     # Hemisphere + sun key light + corner floodlight spots
│   │   ├── Materials.js    # Shared PBR materials, unit-box factory, disposeTree helper
│   │   └── Stadium.js      # Full stadium (pitch, goals, walls, stands, arches, towers)
│   ├── effects/
│   │   └── GoalEffects.js  # Goal celebration flash PointLight & expanding RingGeometry
│   ├── physics/
│   │   ├── PhysicsConfig.js# Pure physics & arena collider constants (no Three.js/DOM)
│   │   └── PhysicsWorld.js # Rapier WASM init, World, arena colliders, dynamic bodies
│   ├── input/
│   │   └── InputManager.js # Keyboard state, action bindings, per-frame edge states
│   ├── ui/
│   │   └── HUD.js          # Minimal diagnostic overlay fed plain data snapshots
│   ├── utils/
│   │   └── disposeObject.js# Recursive Three.js geometry/material/texture/InstancedMesh disposal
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
   - `PHYSICS_CONFIG` is the single source of truth for playable dimensions (`60 × 96 m` pitch, `9 m` walls, `16 × 6 × 5 m` goals). `CONFIG.stadium` reads those dimensions directly so visuals and Rapier colliders never drift.

2. **Rendering does not own gameplay logic.**
   - `Stadium.js`, `Field.js`, `Goals.js`, `Lighting.js`, `Materials.js`, and `GoalEffects.js` are purely visual.
   - `PhysicsWorld.createArenaColliders()` builds matching static Rapier box colliders for the floor (extended beneath both goal recesses), side/end walls with goal openings, and goal enclosures.
   - `Game.js` synchronizes physics snapshots to visual meshes using interpolation (`lerpVectors` / `slerpQuaternions`) during `_render(alpha)`.

3. **Coordinate convention & ground alignment.**
   - Right-handed Y-up coordinate system (1 unit = 1 meter), centered at origin `(0, 0, 0)`.
   - Pitch spans `x ∈ [-30, +30]`, `z ∈ [-48, +48]`. Goals sit at `z = +48..+53` (`teamA`, teal) and `z = -48..-53` (`teamB`, coral).
   - Physics floor slab sits at `y = -0.5` with thickness `1`, placing the collision surface at exact **`y = 0`**, matching `Field.js`.
   - Outer wall inner faces sit at `x = ±30` and `z = ±48` (wall thickness `0.4`).

4. **Scene layer organization (`SceneManager.layers`).**
   - `environment` — `Stadium.group` (apron, field, goals, walls, stands, canopies, arches, towers)
   - `lighting` — `Lighting.group` (hemisphere, sun directional light, 4 corner floodlights)
   - `gameplay` — `GoalEffects.group` (plus future cars and ball)
   - `debug` — temporary verification test box (`_testMesh`)

## Initialization Flow

`src/main.js` → `new Game(container)` → `await game.init()` → `game.start()`:

1. `InputManager` binds keyboard/focus listeners using `CONFIG.input.bindings`.
2. `HUD` mounts the diagnostic overlay inside `#app`.
3. `Renderer` creates `THREE.WebGLRenderer` and appends the canvas to `#app`.
4. `SceneManager` creates `THREE.Scene`, sky background (`#b9cbd6`), fog (`150..420`), and named layer groups.
5. `Camera` creates `THREE.PerspectiveCamera` (`fov: 60`, `near: 0.5`, `far: 600`), attaches `OrbitControls`, and `GameCamera` wraps the camera instance for chase mode.
6. `ResizeManager` observes `#app` and `window`, subscribing `renderer.setSize` and `camera.resize` immediately.
7. `Stadium` is built first so its `floodlightAnchors` feed directly into `Lighting`.
8. `GoalEffects` is instantiated and mounted in the `gameplay` layer.
9. `PhysicsWorld.init()` initializes Rapier WASM and creates `RAPIER.World`.
10. `PhysicsWorld.createArenaColliders()` builds static ground, wall, and goal enclosures; `_createTestObject()` spawns the temporary dynamic verification box.
11. `GameLoop` is configured with `PHYSICS_CONFIG.fixedTimeStep`, `maxSubSteps`, and `maxFrameDelta`.
12. One immediate frame is rendered and HUD diagnostics are pushed before `game.start()` begins `requestAnimationFrame`.

## Resource Lifecycle & Disposal

- `disposeObject()` disposes geometries, materials (including arrays), standard texture map slots, and `InstancedMesh` GPU buffers without double-disposing shared references.
- `Materials.disposeTree()` delegates to `disposeObject()` and removes/clears the root group.
- `Game.dispose()` cleanly tears down `GoalEffects`, `Stadium`, `Lighting`, `Camera` (including `OrbitControls.dispose()`), `SceneManager`, `Renderer`, `PhysicsWorld` (`world.free()`), `InputManager`, `ResizeManager`, `GameLoop`, and `HUD`.
