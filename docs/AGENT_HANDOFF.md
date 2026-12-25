# Agent Handoff — TurboBall Metro Dome (`v0.3.0`)

This document reflects the **actual implemented codebase** after directly building the **Metro Dome** arena inside the existing TurboBall repository (the previously referenced Claude standalone Metro Dome package was unavailable; the earlier `turboball-visuals` package at commit `65393fb` is tagged as `checkpoint/pre-metro-dome`).

---

## 1. Summary of Integration Decisions

1. **Preserved existing foundation:** Kept Vite `8.4.6`, Three.js `0.188.0`, `@dimforge/rapier3d-compat` `0.21.0`, `Game.js`, `GameLoop.js`, `Renderer.js`, `SceneManager.js`, `ResizeManager.js`, `InputManager.js`, and `disposeObject.js`. No duplicate physics world or standalone demo loop was created.
2. **Single-source-of-truth arena geometry:** Created pure-JS [ArenaGeometry.js](file:///c:/Users/Aditya%20Sawant/Documents/turboball/src/physics/ArenaGeometry.js) generating both the watertight inward-oriented Rapier trimesh (`3,264` triangles) and matching Three.js visual sub-meshes (turf floor, dark carbon curved ramps, glass upper walls/dome, recessed goal tunnels).
3. **Dimensions aligned to spec:** `64 × 100 × 24 m` enclosed arena, `12 m` rounded horizontal corners, `5.5 m` concave driveable floor cove, `6.0 m` ceiling cove, `18 × 9 × 9 m` recessed tunnel goals at `z = ±50..±59`, `2.0 m` ball radius, `4 × 2 × 1.4 m` vehicles.
4. **Original branding & golden-hour daytime visual direction:** Inspired by the uploaded DFH Stadium (Daytime) reference composition, using original TurboBall branding (`TURBOBALL`, `METRO DOME`, `APEX DRIVE`, `VOLT ARENA`), hazy golden-amber sky shader, towering glass skyscrapers, Blue (`#1b8cff`) vs Orange (`#f57a1f`) accents, geometric hex-overlay turf, continuous glowing hexagonal safety mesh, scrolling LED ribbon boards, twin live-score jumbotrons, feather flags, hanging pennants, 3-tier instanced spectator crowds, sweeping roof arches, and original midfield sculptural monuments.
5. **Removed superseded modules:** Deleted old flat-box `src/scene/Field.js` and `src/scene/Goals.js` so there is no dead/duplicated arena code.
6. **Real physics entities & sensors:** Implemented modular `src/vehicles/` (`Car.js`, `CarController.js`) and `src/gameplay/` (`Ball.js`, `Goal.js`, `Match.js`) running inside the single existing Rapier `PhysicsWorld` with `EventQueue(true)`.
7. **Procedural IBL without external HDRs:** `Lighting.js` bakes a lightweight `PMREMGenerator` environment map from the arena sky palette for crisp glass, steel, car, and ball reflections.
8. **Input ergonomics:** `InputManager.js` now calls `event.preventDefault()` on `Space` and Arrow keys outside editable elements.

---

## 2. Implemented Module Map

- **Physics (pure JS, zero Three.js/DOM):**
  - `src/physics/PhysicsConfig.js` — arena, ball, vehicle, boost pad & spawn constants.
  - `src/physics/ArenaGeometry.js` — curved bowl trimesh, goal tunnel geometry, exact flat-top honeycomb hex cage, goal sensor specs, 34 boost pad specs.
  - `src/physics/PhysicsWorld.js` — single Rapier world, `createArenaTrimesh()`, `createSensorBox()`, `createSensorCylinder()`, `createDynamicSphere()`, `castRay()`, `drainSensorEvents()`.
- **Scene & Effects:**
  - `src/scene/ArenaTextures.js` — procedural turf/hex, carbon hex, LED ribbon, live jumbotron, ball, skyscraper facade textures + sky dome GLSL shader.
  - `src/scene/Materials.js` — shared PBR material library.
  - `src/scene/ArenaShell.js` — curved floor/ramp/glass/goal meshes, hex wireframe cage, rounded-arch goal portals, tunnel ribs, rear louvers/nets, interior goal lights.
  - `src/scene/ArenaStructures.js` — 3-tier stands, instanced multicoloured crowd, LED ribbons, flags, corner truss towers, sweeping arches, midfield monuments, floodlight towers, overhead light bars, pennants, live-score jumbotrons.
  - `src/scene/CitySkyline.js` — sky dome, distant ground disc, glass skyscrapers with stepped crowns & blinking red aviation beacons.
  - `src/scene/BoostPads.js` — 6 large orb pads + 28 small hex floor pads driven by `Match` active/cooldown state.
  - `src/scene/Lighting.js` — hemisphere, directional sunlit shadows, cool bounce rim light, corner floodlights, procedural `PMREMGenerator` environment.
  - `src/scene/Stadium.js` — visual orchestrator exposing `group`, `floodlightAnchors`, `setBoostPadActive()`, `updateScoreboard()`, `update(dt)`, `dispose()`.
  - `src/scene/Camera.js` & `src/scene/GameCamera.js` — `Chase` (`Ball Cam` / `Car Cam`), `Overview`, and `Orbit` modes.
  - `src/effects/GoalEffects.js` — goal flash light + expanding shockwave ring.
- **Vehicles & Gameplay:**
  - `src/vehicles/Car.js` — 3D arcade coupe mesh (spinning/steering wheels, headlights/taillights, boost flames) + dynamic Rapier box body.
  - `src/vehicles/CarController.js` — dual-ray surface-normal suspension, curved wall/corner driving, tangential slope gravity, boost, jump, powerslide, and safe ceiling/wall detachment when stalled.
  - `src/gameplay/Ball.js` — CCD dynamic sphere (`r = 2.0 m`).
  - `src/gameplay/Goal.js` — latched ball-only non-blocking sensor volume.
  - `src/gameplay/Match.js` — scoring, boost pad cooldowns/respawn, post-goal kickoff reset timer.
- **Core & UI:** `src/core/Config.js`, `src/core/Game.js`, `src/ui/HUD.js`, `styles/main.css`.

---

## 3. Verification Results (`v0.3.0`)

- **Production build (`npm run build`):** Passed cleanly in `558 ms` (`37` modules transformed, zero errors/warnings).
- **Arena topology audit (Node ESM):** `3,264` triangles, `0` NaNs, `0` degenerate triangles; exact bounds `x ∈ [-32, +32]`, `y ∈ [0, 24]`, `z ∈ [-59, +59]`; hex cage vertices: `blue: 520`, `orange: 522`, `neutral: 60`.
- **Wall climb, ceiling detach & floor return (`CarController` + Rapier):**
  - Climbed `+X` curved ramp onto vertical wall (`maxCarX: 31.44`, `nx: -1.00`, `y: 7.66` at `t=2.5s`).
  - Reached upper ceiling cove (`y: 19.14`, `ny: -0.37` at `t=3.5s`), detached cleanly (`grounded: false`) once momentum dropped, fell under gravity, and landed back on the curved cove floor (`x: 26.60`, `y: 0.84`, `ny: 0.97`, `grounded: true`).
- **Rounded corner traversal:** Drove diagonally through `(+X, -Z)` corner (`cMaxX: 31.03`, `cMinZ: -42.83`, `cMaxY: 19.29`, `cEscaped: false`).
- **Ball containment & goal sensor:** Ceiling bounce `maxBallY: 22.30` (below `24 m` roof), side bounce `maxBallX: 30.01` (`32 - 2`), goal tunnel back bounce `minBallZ: -57.05` (`-59 + 2`). Scoring triggered **once** (`goalEvents: 1`, `scores: { blue: 1, orange: 0 }`). Car entering `-Z` goal (`z = -55.87`) produced **`carGoalEvents: 0`**.
- **Boost pad sensors:** All `34` pads registered (`6` large + `28` small); driving pickup fired callbacks, decremented active count (`30` remaining after side drive + small pad check), and respawned all `34` after cooldown.

---

## 4. Remaining Limitations / Next Steps

1. **Live Chrome visual & console inspection:** Automated browser subagent verification was previously blocked because Chrome remote debugging (`DevToolsActivePort`) was unavailable on this machine. Visually confirm lighting balance, hex cage opacity, goal framing, and FPS in your desktop browser at the running Vite URL.
2. **Opponent car AI:** `opponentCar` (`car-orange`) is spawned as a physical vehicle stand-in at kickoff (`z = -34`) with no AI controller yet.
3. **Aerial pitch/roll & dodge flips:** `CarController` supports jump, wall/ceiling driving, boost, powerslide, and gentle air yaw, but does not yet implement double-jumps, flips, or full manual air pitch/roll.
4. **Audio & particle polish:** No Web Audio SFX (engine, boost, ball bounce, goal horn) or boost/goal particle emitters yet.
5. **Bundle size:** `@dimforge/rapier3d-compat` inlines WASM as base64 (`~5.01 MB` minified / `~1.84 MB` gzipped).
6. **Scoreboard/reset polish:** After `goalResetDelay` (`2.4 s`), kickoff resets entities and boost pads automatically; manual score reset or match countdown clock is not yet implemented.
