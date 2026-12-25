# Agent Handoff — TurboBall (`v0.5.0`)

Rollback checkpoints: `checkpoint/pre-v05-dodge-flip` (`7ffe86b`), `checkpoint/pre-aaa-upgrade` (`b6dcaad`), `checkpoint/pre-metro-dome` (`65393fb`).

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
