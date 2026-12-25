# Architecture — TurboBall (`v0.4.0`)

## Modules Added / Upgraded in `v0.4.0`

- `src/engine/QualitySettings.js` — `low` / `medium` / `high` presets controlling DPR, shadow resolution, post-processing, bloom, SMAA, anisotropy, and particle scaling.
- `src/engine/PostProcessing.js` — `EffectComposer` chain (`RenderPass` → restrained `UnrealBloomPass` → linear golden-hour `ColorGradeVignetteShader` → `OutputPass` → optional `SMAAPass`). Bypasses composer cleanly on `Low`.
- `src/engine/Renderer.js` — integrates `PostProcessing` & live `setQuality()` switching.
- `src/scene/PBRTextures.js` — procedural paired albedo + Sobel tangent-space `normalMap` + `roughnessMap` generators (`NoColorSpace` for data maps, `SRGBColorSpace` for colour maps): turf micro-detail, beveled carbon-hex ramps, poured concrete, chevron tyre tread, and brushed metal micro-grain.
- `src/vehicles/CarModel.js` — custom lofted/extruded Aero Coupe (`~10,400` tris), cockpit interior, airfoil wing, fender arches, `LatheGeometry` tyres/rims/exhausts, fixed calipers, spinning rotors, coil-over dampers, wishbone suspension arms, and `disposeSharedCarAssets()`.
- `src/gameplay/BallModel.js` — custom truncated-icosahedron Goldberg shell (`32` beveled titanium/carbon plates over recessed carbon core + glowing seam rings, `4,068` tris), completely decoupled from the spherical Rapier collider.
- `src/vehicles/CarController.js` — 4-wheel raycast suspension (`F = kx + cv`), live per-wheel compression, front ramp anticipation probe, longitudinal/lateral grip & drift slip, tangential slope gravity, wall/corner traversal, safe ceiling/wall stall detachment, landing detection, and full air pitch/yaw/roll.
- `src/effects/ParticleSystem.js` — pooled single-draw-call `InstancedMesh` particles (`420` capacity) for boost plume, drift smoke, landing dust, ball impacts, high-speed ball trail, and goal explosions.
- `src/audio/AudioManager.js` — zero-dependency Web Audio synthesizer (engine RPM, boost jet roar, drift screech, velocity-scaled impacts, jump pop, boost pickup chime, goal horn).
- `src/scene/ArenaShell.js`, `src/scene/ArenaStructures.js`, `src/scene/CitySkyline.js`, `src/scene/Stadium.js`, `src/scene/Materials.js` — paired PBR textures, sculpted spectator silhouettes (`InstancedMesh`), contoured stadium bucket seats (`InstancedMesh`), double-chord trussed roof arches, batched steel ribs/towers/skyscrapers (`688` meshes + `12` `InstancedMesh`es holding `5,801` instances).

See `checkpoint/pre-aaa-upgrade` (`b6dcaad`) and `checkpoint/pre-metro-dome` (`65393fb`) in Git history for earlier milestones.
