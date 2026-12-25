# Agent Handoff — TurboBall (`v0.7.0`)

Rollback checkpoints: `checkpoint/pre-v07-rl-graphics` (`fc5a749`), `checkpoint/pre-v05-dodge-flip` (`7ffe86b`), `checkpoint/pre-aaa-upgrade` (`b6dcaad`), `checkpoint/pre-metro-dome` (`65393fb`).

## Additions in `v0.7.0` (3D Detail & Visual Realism Pass)

- **Car Livery, Engine Bay & Boost Light (`src/vehicles/CarModel.js`, `src/scene/PBRTextures.js`, `src/vehicles/Car.js`):** `11,836` tris — dynamic racing shard livery `CanvasTexture` with box UVs, twin carbon racing stripes, exposed rear engine bay (twin red valve covers, braided chrome intake runners, machined cap), perforated hexagonal cooling grilles, central glowing rocket thruster bell + twin upper exhaust pipes, **additive plasma boost plume + real-time rear `PointLight`** illuminating 3D grass behind the car, and deep concave 10-spoke machined alloy rims.
- **Armored 3D Tech-Ball (`src/gameplay/BallModel.js`, `src/scene/PBRTextures.js`):** `5,604` tris, `45` sub-meshes — brushed weathered ivory-silver hexagon armor plates + dark olive-gunmetal pentagon plates with paired scratch/rivet PBR maps, plus **12 machined bezel rings & alternating amber/cyan glowing power-node lenses**.
- **3D Instanced Grass Field (`src/scene/GrassField.js`):** `6,400` protruding curved grass blade tufts in **1 draw call**, colored to match pitch mowing stripes & team zones while keeping kickoff markings crisp.
- **Goal Buttresses & Wall Chevrons (`src/scene/ArenaShell.js`, `src/scene/ArenaStructures.js`):** Shared beveled `ExtrudeGeometry` hex-clad armor wing buttresses flanking both goals, sloped LED shoulder bars, overhead header light bars, and glowing directional chevron wall arrows (`>>>`).
- **Broadcast HUD (`src/ui/HUD.js`, `styles/main.css`):** Circular SVG radial Boost Dial bottom-right, `BALL CAM` / `CAR CAM` bottom-left pill (`PRESS V TO TOGGLE`), deeper sky zenith contrast (`#2c4c72`).

## Verification Results (`v0.7.0`)

- **`npm run build`:** Passed cleanly in `464 ms` (`66` modules, zero errors/warnings; `dist/assets/index-DgOLBajG.js` `5,262.66 kB` / `1,935.21 kB` gzipped).
- **Scene-graph & asset audit (Node ESM):** `grassCount: 6400`, `instanced: 13` (`12,201` total instances), `stadiumMeshes: 728`, `carTris: 11,836`, `hasBoostLight: true`, `ballSubMeshes: 45`, `ballTris: 5,604`, `V7_DISPOSE_OK`.

---

## Additions in `v0.6.0` (Rocket League Realism Pass)

- **Physics-Driven 1v1 Bot AI (`src/vehicles/BotAI.js`):** Drives the Torch Red Challenger through the same `CarController` & Rapier physics (no cheating/teleporting): kickoff rush, ball-to-goal attack alignment, danger defense rotation, and timed jump/flip strikes.
- **8-Directional Dodge Flips (`src/vehicles/CarController.js`):** Neutral `Space x2` or `W` = Front Flip; `S` = Back Flip; `A`/`D` = Left/Right Side Flip; `W/S + A/D` = Diagonal Flip.
- **Full Match Loop (`src/gameplay/Match.js`):** `3-2-1-GO!` kickoff countdown (locks cars until `GO!`), `5:00` countdown clock, golden-goal **Overtime** (`OT +0:00`), match-end winner callout, and `R` full restart.
- **Ball Drop Ring, Ground Contact Shadows & Team Chevrons (`src/effects/ArenaIndicators.js`):** Height-scaled ball projection ring on the turf, soft radial contact shadows under the ball & both cars, and floating team chevrons.
- **Supersonic Feedback (`src/core/Game.js`, `styles/main.css`):** Crossing `39 m/s` triggers boom burst, camera punch, twin rear-tire supersonic ribbon trails, and subtle radial edge speed lines.
- **Multi-Layered Goal Explosion (`src/effects/GoalEffects.js`, `Game.triggerGoalEffect`):** Expanding translucent shockwave dome sphere + bright ring + point light flash + **radial physics knockback blast** on nearby cars + stadium horn.
- **Broadcast HUD (`src/ui/HUD.js`, `styles/main.css`):** Top-center score/clock bar, bold center callouts (`3 / 2 / 1 / GO! / POWER SHOT! / BLUE SCORES! / OVERTIME!`), supersonic glow boost meter, and countdown beeps in `AudioManager.js`.

## Verification Results (`v0.6.0`)

- **`npm run build`:** Passed cleanly in `640 ms` (`65` modules, zero errors/warnings; `dist/assets/index-BZafRb7c.js` `5,254.97 kB` / `1,932.63 kB` gzipped).
- **1v1 realism test (Node ESM + Rapier):**
  - Countdown/OT: `[2, 1, 0, -1]`, `enteredOT: true`, clock `"+0:00"`.
  - Bot AI kickoff & strike: `botStartZ: -34` → `botEndZ: 45`, `botTouchedBall: true`, ball entered Blue goal (`z: 54.83`, speed `21.98 m/s`).
  - Directional flips: `front { vx: 0, vz: -19.49 }`, `back { vx: 0, vz: +19.49 }`, `right { vx: +19.49, vz: 0 }`, `left { vx: -19.49, vz: 0 }`.
  - Goal explosion sphere + ring verified (`goalBlastSphereAndRing: true`).

---

## 1. Vehicle Asset Status

- **Supplied `.glb` status:** No `.glb`/`.gltf`/`.obj`/`.fbx` Dodge Challenger GT file exists in `public/assets/models/`, `Downloads`, `Documents`, or `Desktop` yet (3 product reference photos were supplied).
- **GLTF Loader Adapter Ready:** `src/vehicles/VehicleAssetLoader.js` (`GLTFLoader`) automatically loads `/assets/models/dodge_challenger_gt.glb` if placed there, probes via `HEAD` (ignoring Vite HTML fallbacks), normalizes scale (`4.45 m`) & orientation (`+Z` forward), discovers separate wheel meshes to wrap in steering/suspension/spin pivots, preserves original textures, enhances clearcoat/glass PBR materials, and creates Team Blue / Team Red variants without duplicating geometry.
- **Active Fallback Model:** `src/vehicles/CarModel.js` is updated to match the supplied widebody Dodge Challenger reference photos (`4.45 × 2.04 × 1.32 m`, `9,792` tris): flat creased hood with center scoop & extractors, recessed grille with **quad round halo LED headlights**, flared widebody arches, 5-spoke gloss-black alloy rims & painted calipers, tinted sunroof, shark-fin antenna, fuel cap, matte-black ducktail lip spoiler, dual racetrack LED taillights, diffuser, and dual rectangular chrome-tipped exhaust outlets. Team Blue (`#126be0`) & Team Torch Red (`#dc2e1e`).

---

## 2. Double-Space Front-Flip Physics (`CarController.js`)

- **State Machine:** `'grounded'` → `'jumping'` → `'airborne'` → `'dodging'` → `'recovering'` → `'landing'` → `'grounded'`.
- **Distinct edge detection:** Non-repeat `Space` keydown events queue `playerController.queueJumpPress()`. Holding `Space` never triggers repeat jumps or flips.
- **Physics-driven impulse & rotation:** First `Space` applies Rapier vertical jump impulse and starts `dodgeWindow = 1.2 s`. Second distinct `Space` while airborne applies real Rapier forward impulse (`forwardDodgeImpulse: 19.5 * mass`) along horizontal heading and rotates nose-down forward around the vehicle's local right axis (`cross(worldUp, fwdXZ)`) over `flipDuration = 0.62 s`, then transitions to `recovering` upright stabilization. Only 1 flip is allowed per airtime; landing resets `dodgeAvailable`.
- **Controls update:** Handbrake/drift moved to `Ctrl` / `X` so `Space` is dedicated to Jump + Double-Space Front Flip.

---

## 3. Smoke, Exhaust, Skid Marks & Trails

- **`src/effects/SoftSmokeSystem.js`:** Single-draw-call `THREE.Points` custom shader with procedural multi-lobe soft cloud alpha texture (no sharp circles or white spheres). Emits from actual wheel contact positions strictly when drifting (`lateralSlip > 3.6` or handbrake at speed), on jump, and on landing; expands, rotates, rises with buoyancy, and fades out cleanly.
- **`src/effects/SkidMarkSystem.js`:** Pooled `InstancedMesh` surface-aligned decal marks (`240` max) stamped at rear wheel contact points during drifting and faded out automatically.
- **`src/effects/RibbonTrail.js`:** Zero-allocation ring-buffer camera-facing shader ribbons for both **ball velocity trail** (invisible below `11.5 m/s`, scales with speed, shifts cyan-blue on front-flip power shots!) and **car boost/flip trail**.
- **Exhaust:** Twin fluted Dodge rear exhaust nozzles emit layered flame cones + ember particles only while boosting.
- **Camera (`GameCamera.js`):** Speed/boost responsive FOV, pullback, decaying impact shake, and rock-steady world-up horizon during 360° front flips.
- **Front-flip ball impacts:** Rapier `EventQueue` contact callback (`PhysicsWorld.drainSensorEvents` → `Game._handlePhysicsContact`) detects real `car ↔ ball` collisions during `dodging`/`recovering`, triggering burst sparks, stronger shake, heavier thump audio, cyan ball trail, and brief `POWER SHOT! (FLIP HIT)` HUD status without modifying ball velocity artificially.

---

## 4. Verification Results (`v0.5.0`)

- **`npm run build`:** Passed cleanly in `559 ms` (`63` modules, zero errors/warnings; `dist/assets/index-mF6H8IU6.js` `5,243.40 kB` / `1,929.61 kB` gzipped).
- **Challenger model & GLTF adapter (Node ESM):** `9,792` tris, bounds `[2.08, 1.37, 4.71]` (incl. nose/wing/exhaust tips), `4` articulated wheels; mock GLTF normalized cleanly to `4.45 m` with wheel pivot detection.
- **Double-Space Front-Flip Test (Node ESM + Rapier):**
  - `grounded` → `jumping` (`vy: 11.2 m/s`) → `airborne` → `dodging` (`vz: 0 → -19.44 m/s`)
  - Nose pitched forward/down first (`sawNoseDown: true`, `sawUpsideDown: true`, `minFwdY: -1`, `maxFwdY: 1`)
  - 3rd Space press blocked (`flipCountAfterThirdPress: 1`)
  - Landing reset jump/dodge (`groundedAfterLand: true`, `dodgeAfterLand: true`, `jumpedAgainState: "jumping"`)
  - Full state coverage: `["grounded", "jumping", "airborne", "dodging", "recovering", "landing"]`
  - Real front-flip ball collision detected (`carBallHitDetected: true`, `ballSpeedAfterHit: 30.21 m/s`)
- **Curved wall stability regression:** Climbed `+X` curved cove (`maxX: 30.4`, `maxY: 3.37`, `minNx: -0.901`).

---

## 5. Known Limitations

1. **External `.glb` model not supplied yet:** Place `dodge_challenger_gt.glb` in `public/assets/models/` to activate the real imported mesh automatically; if its wheels are merged inside the body mesh, wheel spin/steer pivots will remain static until separated in a 3D editor.
2. **Live Chrome visual/console verification:** Chrome remote debugging (`DevToolsActivePort`) was unavailable in prior automated runs; inspect http://localhost:5174/ directly or enable `chrome://inspect/#remote-debugging`.
3. **Opponent AI & match clock:** `car-orange` is spawned with full Challenger geometry/physics but has no AI controller yet; no countdown clock yet.
