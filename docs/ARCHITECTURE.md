# Architecture — TurboBall Metro Dome (`v0.3.0`)

## Directory Layout

```text
turboball/
├── public/assets/{models,textures,environments,audio}/  # Reserved (.gitkeep)
├── src/
│   ├── core/
│   │   ├── Config.js         # Centralized visual, camera, lighting, input & HUD config
│   │   ├── Game.js           # Central orchestrator & single PhysicsWorld / loop owner
│   │   └── GameLoop.js       # rAF loop with clamped delta and 1/60s fixed accumulator
│   ├── engine/
│   │   ├── Renderer.js       # Three.js WebGLRenderer wrapper (ACES, sRGB, PCFShadowMap)
│   │   ├── ResizeManager.js  # Viewport / ResizeObserver & DPR clamping
│   │   └── SceneManager.js   # Root THREE.Scene and named layer groups
│   ├── physics/
│   │   ├── ArenaGeometry.js  # Pure-JS curved-bowl mesh, hex cage, sensor & boost specs
│   │   ├── PhysicsConfig.js  # Pure constants: 64x100x24 dome, car, ball, pads, spawns
│   │   └── PhysicsWorld.js   # Single Rapier world, trimesh, sensors, EventQueue, raycasts
│   ├── scene/
│   │   ├── ArenaShell.js     # Floor, curved ramps, glass dome, hex cage, recessed goals
│   │   ├── ArenaStructures.js# 3-tier stands, instanced crowd, arches, LED ribbons, flags, jumbotrons, monument
│   │   ├── ArenaTextures.js  # Procedural CanvasTextures + golden-hour sky dome shader
│   │   ├── BoostPads.js      # 6 large orb pads & 28 small hex floor pads
│   │   ├── Camera.js         # PerspectiveCamera wrapper + OrbitControls
│   │   ├── CitySkyline.js    # Surrounding glass skyscrapers & horizon haze
│   │   ├── GameCamera.js     # Damped Chase camera (Ball Cam / Car Cam, dome-clamped)
│   │   ├── Lighting.js       # Sun, hemisphere, bounce rim, corner floodlights & PMREM IBL
│   │   ├── Materials.js      # Shared PBR material library & safe subtree disposal
│   │   └── Stadium.js        # Metro Dome visual orchestrator (live scoreboard + animations)
│   ├── effects/
│   │   └── GoalEffects.js    # Goal celebration flash light & expanding shockwave ring
│   ├── vehicles/
│   │   ├── Car.js            # Sculpted 4x2x1.4m arcade coupe mesh + dynamic Rapier body
│   │   └── CarController.js  # Dual-ray surface-normal suspension & wall-driving controller
│   ├── gameplay/
│   │   ├── Ball.js           # CCD sphere ball (r=2.0m) with hex metallic texture
│   │   ├── Goal.js           # Non-blocking Rapier goal sensor wrapper (ball-only, latched)
│   │   └── Match.js          # Score tracking, boost pad cooldowns & kickoff resets
│   ├── input/
│   │   └── InputManager.js   # Keyboard actions, preventDefault on game keys, focus resets
│   ├── ui/
│   │   └── HUD.js            # Scoreboard, compact telemetry panel & boost meter
│   ├── utils/
│   │   └── disposeObject.js  # Recursive geometry/material/texture/InstancedMesh disposal
│   └── main.js               # Bootstrap, error boundary, HMR & unload cleanup
├── styles/main.css
├── docs/{ARCHITECTURE.md,DEVELOPMENT.md,AGENT_HANDOFF.md}
├── index.html
├── package.json
└── vite.config.js
```

## Single-Source-of-Truth Arena Geometry

`src/physics/ArenaGeometry.js` has zero `three` or DOM imports and builds:

- **`64 × 100 × 24 m` enclosed dome** centered at `(0, 0, 0)` with `y = 0` playable floor.
- **Continuous perimeter sweep** (`cornerRadius = 12 m`, `floorCurveRadius = 5.5 m`, `ceilingCurveRadius = 6.0 m`, smooth goal-mouth apron taper `4.5 m`).
- **Two recessed tunnel goals** (`18 × 9 × 9 m` at `z = ±50..±59`) with rounded-arch steel portals, interior ribs, rear shutters/nets, and curved rear corners.
- **One watertight inward-oriented trimesh** (`3,264` triangles, `0` NaNs, `0` degenerate triangles) passed to both Rapier (`RAPIER.TriMeshFlags.ORIENTED`) and Three.js (`ArenaShell.js` sub-meshes).
- **Goal sensor specs** (2 cuboids strictly behind each goal line so the full `2.0 m` ball must cross).
- **Boost pad specs** (`6` large `+100` pads + `28` small `+12` pads strictly inside the flat floor).
- **Hexagonal enclosure segments** (exact flat-top honeycomb tiling hugging the curved dome, color-split Blue / Neutral / Orange).

## Physics & Fixed-Timestep Lifecycle

- One shared `PhysicsWorld` (`@dimforge/rapier3d-compat` `0.21.0`) with `EventQueue(true)`.
- `GameLoop` runs `1/60s` fixed steps (clamped frame delta `0.1s`, max `5` substeps).
- Per fixed step:
  1. Capture previous ball & car transforms.
  2. `CarController.fixedUpdate(dt, controls)` performs dual surface-normal raycasts (local-down + angled forward-down), spring-damper ride height, speed-scaled wall adhesion, tangential slope gravity, steering around `N`, boost/jump impulses, and safe ceiling/wall detachment when momentum drops.
  3. `PhysicsWorld.step()` steps world + `EventQueue`.
  4. Capture current transforms for render interpolation (`lerpVectors` / `slerpQuaternions`).
  5. `Match.processSensorEvents()` drains non-blocking goal & boost sensor overlaps (ball-only latched goal triggers; vehicle-only boost pickups).
  6. `Match.fixedUpdate(dt)` ticks boost pad cooldowns and post-goal kickoff resets.

## Scene Layering

- `environment` — `Stadium.group` (sky dome, city skyline, shell, stands/crowd, arches, flags, ribbons, jumbotrons, boost pads)
- `lighting` — `Lighting.group` (hemisphere, sun directional shadows, cool rim bounce, 4 corner floodlights + procedural `PMREMGenerator` environment map)
- `gameplay` — `GoalEffects.group`, `Ball.mesh`, `Car.mesh` (Blue player & Orange opponent stand-in)
- `debug` — reserved for temporary inspection helpers
