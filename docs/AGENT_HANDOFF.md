# Agent Handoff — TurboBall (`v0.4.0`)

This document records the **actual implemented `v0.4.0` visual, rendering, physics, particle, and audio upgrade**. Prior checkpoints are tagged at `checkpoint/pre-aaa-upgrade` (`b6dcaad`) and `checkpoint/pre-metro-dome` (`65393fb`).

---

## 1. Key Changes in `v0.4.0`

- **Rendering & Post-Processing:**
  - `src/engine/QualitySettings.js` (`Low` / `Medium` / `High`, cycled live with `P`).
  - `src/engine/PostProcessing.js` (`EffectComposer`, `RenderPass`, restrained `UnrealBloomPass` threshold `0.95` / strength `0.2`, linear golden-hour `ColorGradeVignetteShader`, `OutputPass`, `SMAAPass` on `High`; bypassed cleanly on `Low`).
  - `src/scene/PBRTextures.js` (procedural albedo + Sobel tangent-space `normalMap` + `roughnessMap` for turf, carbon-hex ramps, concrete, tyre tread, and brushed metal).
  - `src/scene/Materials.js` upgraded with paired PBR maps and `MeshPhysicalMaterial` clearcoat/glass responses.
- **Custom 3D Assets (non-blockout):**
  - `src/vehicles/CarModel.js` — sculpted beveled `ExtrudeGeometry` Aero Coupe (`10,400` tris), cockpit interior (dashboard, bucket seats, steering wheel), airfoil rear wing, rear diffuser strakes, fender flare arches, `LatheGeometry` treaded tyres + deep-dish 10-spoke alloy rims, fixed calipers + spinning rotors, wishbone suspension arms, coil-over dampers, LED headlights/brake/reverse lights, and dual fluted exhaust nozzles with layered plasma boost flames.
  - `src/gameplay/BallModel.js` — 32-panel truncated-icosahedron Goldberg sports ball (`20` brushed titanium hexagons + `12` dark anodized pentagons over recessed carbon core & glowing seam rings, `4,068` tris), decoupled from the spherical Rapier collider (`r = 2.0 m`).
  - `src/scene/ArenaStructures.js`, `src/scene/ArenaShell.js`, `src/scene/CitySkyline.js` — sculpted human-silhouette `InstancedMesh` crowd, contoured stadium bucket seats, double-chord roof arches with truss webbing, layered recessed goal portals with coping plinths & tunnel light strips, batched steel stanchions/towers/skyscrapers (`688` meshes + `12` `InstancedMesh`es, `5,801` total instances).
- **4-Wheel Suspension Physics:**
  - `src/vehicles/CarController.js` upgraded to per-wheel raycast suspension (`FL/FR/RL/RR`, `F = kx + cv`), live visual suspension compression & steering/spin, chassis pitch/roll, powerslide drift slip, tangential slope gravity, full air pitch/yaw/roll (`Q/Z` roll), landing detection, and safe wall/ceiling stall detachment.
- **Particles & Procedural Audio:**
  - `src/effects/ParticleSystem.js` — pooled single-draw-call `InstancedMesh` particle engine (`420` slots) triggered strictly by boost, drift, landing, ball impacts, high-speed ball trails, and goal bursts.
  - `src/audio/AudioManager.js` — zero-dependency procedural Web Audio synthesizer (engine RPM, boost jet, drift screech, impact thumps, jump pop, boost pickup chime, goal horn; mute via `M`).

---

## 2. Verification Results (`v0.4.0`)

- **Production build (`npm run build`):** Passed cleanly in `527 ms` (`57` modules transformed, zero errors/warnings; `dist/assets/index-hripJQwO.js` `5,150.33 kB` / `1,903.54 kB` gzipped).
- **Asset & scene-graph audit (Node ESM):**
  - Stadium: `688` non-instanced meshes (down from `1,010`) + `12` `InstancedMesh`es (`5,801` sculpted instances).
  - Car: `10,400` tris (`~4.08 × 2.27 × 1.7 m` excluding hidden flame cones).
  - Ball: `35` sub-meshes (`32` beveled armor panels + core + `2` glowing rings), `4,068` tris, exact `3.99 × 3.99 × 3.95 m` bounds matching `r = 2.0 m` sphere collider.
  - Full `dispose()` teardown (including `disposeSharedCarAssets()`) completed with zero errors.
- **4-Wheel Suspension & Gameplay Physics (Node ESM):**
  - Straight `+X` curved wall climb (`4WHEEL_WALL_CLIMB_V2`): `maxX: 31.45`, `maxY: 7.01`, `minNx: -1.000`, returned cleanly down off the wall (`endX: 29.62`, `endY: 2.37`, `endGrounded: true`).
  - Independent wheel compressions verified on ramp (`[-0.05, -0.09, -0.11, -0.08]`), `landings: 1`, `maxSlip: 19.77`.
  - Corner traversal (`x: 30.75, z: -44.75, y: 7.51, escaped: false`).
  - Ball goal entry (`goalEvents: 1`, `scores: { blue: 1, orange: 0 }`).
  - Boost pads (`boostEvents: 4` on drive sweep).

---

## 3. Remaining Limitations

1. **Live Chrome visual screenshot review & console check:** Still pending user browser access because automated Chrome remote debugging (`DevToolsActivePort`) was unavailable in earlier checks.
2. **External GLTF models:** No `blender` CLI is installed locally, so vehicle and ball are custom procedural `BufferGeometry`/`ExtrudeGeometry`/`LatheGeometry` assets rather than artist-authored `.glb` meshes.
3. **Opponent AI:** `car-orange` (`opponentCar`) has full physics & sculpted geometry but no AI controller yet.
4. **Dodge flips / match clock:** Full air pitch/yaw/roll is implemented, but double-jump dodge flips and a match countdown timer are not yet added.
5. **Web Audio autoplay:** Browser audio unlocks cleanly after the first click or keypress.
