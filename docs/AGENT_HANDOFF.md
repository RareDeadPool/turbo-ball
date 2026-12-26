# Agent Handoff — TurboBall (`v1.0.0` — Complete Single-Player Game)

Rollback checkpoints: `checkpoint/pre-v14-complete-game` (`b9371f6`), `checkpoint/pre-v13-full-game` (`6048faf`), `checkpoint/pre-v12-glacial-ice` (`b825f67`), `checkpoint/pre-v11-gritty-pbr` (`3cd3398`), `checkpoint/pre-v10-v2` (`88e8368`), `checkpoint/pre-v09-vfx` (`2e4b896`), `checkpoint/pre-v08-photoreal` (`485d0c3`), `checkpoint/pre-v07-rl-graphics` (`fc5a749`), `checkpoint/pre-v05-dodge-flip` (`7ffe86b`), `checkpoint/pre-aaa-upgrade` (`b6dcaad`), `checkpoint/pre-metro-dome` (`65393fb`).

## Complete Single-Player Release (`v1.0.0`)

- **Modular Architecture Added (zero changes to Ice Charger model, Glacial Ice stadium, ball, post-processing, or core physics):**
  - `src/utils/SaveManager.js` — safe `localStorage` persistence for career stats (`matchesPlayed`, `wins`, `losses`, `goals`, `assists`, `saves`, `shots`, `fastestGoalKmh`), car visual accent presets (`Ice Cyan`, `Solar Orange`, `Crimson`, `Emerald`, `Volt Violet`), preferred team, and settings (`quality`, `volume`, `muted`, `cameraFov`, `ballCamToggle`, `showTelemetry` default **OFF**).
  - `src/game/GameStateManager.js` — strict FSM: `MAIN_MENU`, `PRE_KICKOFF`, `PLAYING`, `GOAL_SCORED`, `OVERTIME`, `MATCH_END`, `PAUSED`.
  - `src/game/SpawnFormations.js` — mirrored 1v1, staggered 2v2 (rotating striker/goalie slots across kickoffs), and Freeplay spawns + showcase spawn + bot roster names (`VIPER`, `FROST`, `TITAN`, `GHOST`, `APEX`).
  - `src/ai/TeamAIController.js` — dynamic ~250 ms role assignment (`STRIKER` vs `SUPPORT/GOALIE`, yielding `STRIKER` to closer human player), kickoff rush/back-car coordination, teammate anti-clumping separation steering, >0.8 s wall/post recovery, boost-pad seeking (<25%), and 3 difficulty tiers (`rookie`, `pro`, `allstar`).
  - `src/game/MatchManager.js` — multi-car lifecycle & per-car stats (`Score | Goals | Assists | Saves | Shots | First Touch | MVP`), authentic **zero-second rule** at `0:00` (waits until ball hits the floor before `OVERTIME` or `MATCH_END`), `0.785` sim-s goal timer (`~2.8 s` real time at `0.28×` slow-mo), and Freeplay mode (infinite boost, no clock).
  - `src/ui/MenuSystem.js` — live 3D Main Menu left sidebar (`PLAY` setup drawer, `TRAINING / FREEPLAY`, `CAREER STATS`, `SETTINGS`, `CONTROLS`), `PAUSED` menu, and Post-Match Victory/Defeat/Overtime Victory summary with MVP badge & complete stat table.
  - `src/ui/HUDController.js` — default-hidden `F3`/Settings telemetry box, top-right fading Event Feed Popups, floating 3D-projected HTML bot nameplates (`[BOT] VIPER`, `[BOT] FROST`, `[BOT] TITAN`), Hold `TAB` live scoreboard, off-screen Ball Indicator Arrow when Ball Cam is OFF, Freeplay corner hotkeys (`R / F / G`), radial Boost Gauge, and `BALL CAM` pill.
- **Reusable Car Factory & Zero-Leak Cleanup (`src/core/Game.js`, `src/vehicles/Car.js`, `src/audio/AudioManager.js`, `src/input/InputManager.js`, `src/effects/ArenaIndicators.js`, `src/vfx/ArenaVFX.js`):**
  - `spawnCar` / `clearCars` dynamically creates/despawns 1 (Freeplay/Showcase), 2 (1v1), or 4 (2v2) cars, removing Rapier rigid bodies + collider metadata handles, disposing unique Three.js geometries/materials, per-car boost trails, bot nameplates, and AI state.
  - Live `MAIN_MENU` showcase parks the player's Ice Charger on center ice with idle rumble & real-time accent swatch swapping (`car.setAccentColor(hex)` without modifying `IceChargerModel.js`).
  - `ArenaIndicators` pools 4 ground contact shadows; `ArenaVFX` tracks `uP[5]` (ball + up to 4 cars); `AudioManager` adds `unlock()` + `setVolume()` + `setMuted()`; `InputManager` prevents default on `Tab`.

## Verification Results (`v1.0.0`)

- **`npm run build`:** Passed cleanly in `504 ms` (`62` modules, zero errors/warnings).
- **Protected-files check (`git diff`):** Zero modifications to `IceChargerModel.js`, `TextureFactory.js`, `Stadium.js`, `Materials.js`, `ArenaShell.js`, `ArenaStructures.js`, `Lighting.js`, `Atmosphere.js`, `Ball.js`, `BallModel.js`, `PostProcessing.js`, `src/physics/*`, or `CarController.js`.
- **Full 2v2 Lifecycle & Zero-Leak Audit (Node ESM + Rapier):**
  - `kickoffRotatesPlayer: true`, `blueRoles: "striker,support"`, `orangeRoles: "striker,support"`
  - `lifecycle`: `PRE_KICKOFF` → `PLAYING` → `PAUSED` (resumed) → `zeroSecondHeld: true` → `enteredOvertime: true` (`"+0:01"`) → `GOAL_SCORED` (`101 km/h`, `assistAwarded: true`) → `MATCH_END` (`mvp: "PLAYER"`)
  - `freeplayClock: "FREEPLAY"`
  - `leakCheck`: `baseWithSensors: 38`, `bodiesIn2v2: 42`, `bodiesAfterClear: 38`, `metaBaseline: 2`, `metaAfterClear: 2`, `bodiesZeroLeak: true`
- **6-Second 4-Car 2v2 `ALL-STAR` Physics Simulation:** `touches: 4`, `finalBallPos: [-26.8, 10.8, 22.1]`, `rolesBlue: "striker,support"`, `rolesOrange: "striker,support"`, `REAL_2V2_PHYSICS_OK`.

---

## Full 1v1 Game Flow & Smart BotAI (`v0.9.0`)

- **Color-Coded Teams (`src/core/Config.js`, `src/graphics/TextureFactory.js`, `src/graphics/IceChargerModel.js`):** Battle-worn metallic Blue (`#146ee0` / `#4ec0ff`) vs. Orange (`#e85d14` / `#ffa247`) armored Ice Chargers with bare-steel edge wear, panel seams, oil blotches, and grime.
- **Upgraded Human-Like BotAI (`src/vehicles/BotAI.js`):**
  - Fixed inverted XZ steering sign (`crossY < 0` → `steerLeft`, `crossY > 0` → `steerRight`, verified against `CarController.yawRate`).
  - Added 3 difficulty tiers: **`Rookie`**, **`Pro`**, **`Legend`**.
  - Added gravity + floor-bounce + wall-rebound multi-step ball prediction (`predictBall`).
  - Added fast kickoff rush, backpost defensive rotation, shadow rotation, active large boost-pad routing, powerslide U-turns, anti-stuck reverse recovery, and grounded boost discipline + straight-line midfield flips.
- **Match Flow, Stats & Slow-Mo (`src/gameplay/Match.js`, `src/core/GameLoop.js`, `src/core/Game.js`):**
  - Added pre-match live-orbit **Start Lobby** (`PLAY MATCH` / `Enter`), selectable duration (`1:30` / `3:00` / `5:00`), **Pause** (`Esc`), **Rematch**, **Main Menu**, and `GameLoop.setTimeScale()` (**`0.38×` slow-mo** on goal explosions for `1.25 s`).
  - Added per-team live stats (`goals`, `shots`, `saves`, `boostCollected`), actual goal speed readout (`KM/H`), and physics-driven **Shot On Goal** / **Save!** detection.
- **Broadcast Menus & HUD (`src/ui/HUD.js`, `styles/main.css`):** Start overlay, Pause overlay, Post-Match Victory/Defeat stats summary table, top-right clickable `SFX ON/OFF` & `PAUSE` buttons + action feed, goal speed sub-banner, and `F3`-collapsible top-left diagnostics pill.

## Verification Results (`v0.9.0`)

- **`npm run build`:** Passed cleanly in `667 ms` (`59` modules, zero errors/warnings).
- **Real Rapier physics BotAI tests (Node ESM):**
  - Steering sign fix: `targetLeftGivesSteerLeft: true`, `targetRightGivesSteerRight: true`.
  - Match flow: `lobbyLocked: true`, `pausedLocked: true`, `formattedStartClock: "1:28"`.
  - `Legend` kickoff vs empty net: swept 2 boost pads (`boostCollected: 24`), flipped into ball, scored in **`2.42 s`** at **`187 km/h`** (`finalBallZ: 51.11`).
  - Off-center angled intercept (`ball at (18, 2.2, 6)`): `rookie: 1.53 s`, `pro: 1.60 s`, `legend: 1.50 s` (all cleanly driving forward toward Blue goal).

---

## Cracked Glacial Ice Stadium Overhaul

- **Removed All Grass Code & Dead Textures:** Deleted `src/scene/GrassField.js` and `src/graphics/StadiumTurf.js`; removed `createTurfDetailMaps` from `src/scene/PBRTextures.js`, unused `createPitchTexture` / `drawHexOutline` from `src/scene/ArenaTextures.js`, `turfA`/`turfB` from `src/core/Config.js`, and all `grass` / `setPushers` / green kick-up particle hooks from `src/scene/Stadium.js` and `src/core/Game.js`.
- **2048×2048 Cracked Glacial Ice Floor (`src/graphics/TextureFactory.js`, `src/scene/Materials.js`, `src/scene/ArenaShell.js`, `src/scene/Stadium.js`):** Added `createGlacialIceFloorPBR` (`2048×2048` albedo, `1024×1024` roughnessMap `0.08..0.82`, `1024×1024` normalMap) with deep frozen cyan/slate-blue base, team-half lanes/hex grid/markings/goal boxes embedded *under* semi-translucent frosted glaze & trapped-air clouds, branching Voronoi-style internal cracks + white fracture lips, worn dark goalmouth/kickoff scuff zones, white tire-carve drift arcs, and perimeter snow/slush bank. Bound to `MeshPhysicalMaterial` (`clearcoat: 0.6`, `clearcoatRoughness: 0.25`, `roughness: 1.0`, `normalScale: (1.4, 1.4)`, `envMapIntensity: 1.35`) on `arena-ice-floor`.
- **Cohesive Glacial Architecture Reskin (`src/graphics/TextureFactory.js`, `src/scene/PBRTextures.js`, `src/scene/Materials.js`, `src/scene/CitySkyline.js`, `src/vfx/ArenaVFX.js`):** Shifted galvanized steel arches/goalposts to cold weathered dark slate with crystalline frost condensation patches; pitted winter concrete with frosted snow/slush seam; frosted steel-slate hex ramps; melted dark wet-ice/frost rings around glowing orange cast-iron boost pads; cool winter skyline ground (`#1c2632`); and crisp icy-blue/cool-white Fresnel hex impact wall sheen.
- **Icy Lighting, Fog & Snow Motes (`src/core/Config.js`, `src/scene/Lighting.js`, `src/engine/SceneManager.js`, `src/scene/Atmosphere.js`):** Cool winter palette (`skyZenith: '#102032'`, `skyHorizon: '#637e96'`, `fog: '#2d4154'`), `THREE.FogExp2('#2d4154', 0.0028)`, `hemisphereIntensity: 0.30`, crisp white-blue sun (`#e4f0ff`, `3.1`), cool rim fill (`1.35`), dark steel `PMREMGenerator` ceiling (`#0c121b`) with sharp `5.2×` light bars, `toneMappingExposure: 1.04`, cool volumetric shafts, and `420` (`High`) / `200` (`Medium`) / hidden (`Low`) slow-drifting snow/frost motes.
- **Surface-Matched Ice Driving & Drift VFX (`src/core/Game.js`, `src/effects/SkidMarkSystem.js`):** Replaced green turf kick-up with crisp white-cyan shaved ice crystal sprays (`#e4f7ff` / `#8ce2ff`) and frost mist plumes on turns, drifts, jumps & landings; turned `SkidMarkSystem` into pale frosted tire-carve decals (`#cce6f6`, `opacity: 0.44`, `0.32×1.05 m`, `8.0 s`).
- **Untouched:** Soccer ball (`Ball.js`, `BallModel.js`), Ice Charger model (`IceChargerModel.js`, `Car.js`), gameplay physics (`src/physics/*`, `CarController.js`, `BotAI.js`, `Match.js`), controls, and HUD.

## Verification Results (Cracked Glacial Ice Stadium)

- **`npm run build`:** Passed cleanly in `387 ms` (`59` modules, zero errors/warnings).
- **Headless audit (Node ESM):** `stadiumMeshes: 123`, `nullGeos: 0`, `instanced: 15`, `hasGrassProp: false`, `iceTexRes: [2048, 2048]`, `iceColorSpaceOk: true`, `iceMaterial: { type: "MeshPhysicalMaterial", clearcoat: 0.6, clearcoatRoughness: 0.25, roughness: 1, normalScale: [1.4, 1.4] }`, `atmosphereQuality: { highMotes: 420, medMotes: 200, lowMotesVisible: false }`, `lightCheck: { hemi: 0.3, sun: 3.1, rim: 1.35, flood: 1.15 }`, `fogCheck: { type: "FogExp2", density: 0.0028, color: "2d4154" }`, `skidCheck: { color: "cce6f6", opacity: 0.44 }`, `hexCool: true`, `ICE_STADIUM_AUDIT_OK`.

---

## Gritty PBR Realism & Lighting Pass

- **Procedural Gritty PBR Library (`src/graphics/TextureFactory.js`):** Added seamless periodic value/FBM noise (`periodicNoise`, `periodicFBM`, `hash2`), `heightToNormalCanvas`, **`createArmoredCarPBR` (`2048×2048`)** with brushed metal streaks, oil smudges, matte weathering blotches (`roughnessMap` `0.25..0.92`, `metalnessMap` `0.08..0.98`), deep panel seams, weld beads, bright chipped edge wear, rivets & lower-body mud splatter; **`createHeatBluedMetalTexture`** (purple/blue/amber/soot titanium); **`createTireGrittyPBR`**; **`createBrakeRotorTexture`**; **`createCastIronPadPBR`**; **`createScorchedRimTexture`**; **`createPittedConcretePBR` (`1024×1024` with floor-seam moisture grime)**; and **`createGalvanizedSteelPBR`**.
- **Battle-Worn Ice Charger (`src/graphics/IceChargerModel.js`):** `14,854` tris in `30` meshes — raw steel `roughness: 1.0` / `metalness: 1.0` with `2048×2048` PBR maps (`normalScale: 1.85`, subtle `clearcoat: 0.14`), box-mapped lower-side grime UVs, dark matte wheel-well cavity tubs (eliminating bright gaps behind tires), bolted chunky widebody flares, thickened recessed riveted window armor frames + rear louvers, perforated hex cooling grilles, chunky matte tires (`normalScale: 2.2`), brake-dusted 10-spoke rims + slotted brake rotors, and heat-blued/soot-blackened twin rear turbine exhaust tips.
- **Earthy Played-In Stadium Turf (`src/graphics/StadiumTurf.js`):** Shifted to deep muted emerald/forest stripes (`#1b3b1e` / `#254a26`), layered FBM soil/mulch mottling, mud/scuff wear in goalmouths/kickoff/corners + tire ruts, grass-eroded weathered chalk lines, paired floor `roughnessMap` & `normalMap`, baked root-level dark soil AO on bottom 35% of all 55K grass blades, ~12% drier olive/straw blade variance, and floodlight rim/backlit sheen.
- **Weathered Arena, Boost Pads & Grounded Shadows (`src/scene/Materials.js`, `src/scene/Stadium.js`, `src/scene/BoostPads.js`, `src/effects/ArenaIndicators.js`):** Wired pitted concrete, scratched galvanized steel, rough carbon-hex ramps (`roughness: 1.0`, `normalScale: 1.45`), cast-iron bolted boost pad housings + scorched dirt rim decals batched into 3 `InstancedMesh`es (cutting total stadium meshes to **`124`**), and darkened/tightened car ground contact shadows (`opacity: 0.88`, `2.55×4.95 m`).
- **High-Contrast Lighting, IBL & Tactile Post-Processing (`src/core/Config.js`, `src/scene/Lighting.js`, `src/engine/Renderer.js`, `src/engine/QualitySettings.js`, `src/engine/PostProcessing.js`):** Cut hemisphere fill (`1.05` → `0.34`), boosted key sun (`3.15`), cool rim fill (`1.35`), and corner floods (`1.15`). Darkened upper `PMREMGenerator` dome ceiling (`#131820`) against sharp `5.8×` overhead light bars & `7.5×` sun core. Enabled `THREE.PCFSoftShadowMap` (`three@0.187.0`). Added half-res `NormalPass` + **`SSAOEffect`** (`samples: 11, rings: 7, resolutionScale: 0.5`) on `High` preset, `HueSaturationEffect(-0.07)`, `BrightnessContrastEffect(-0.02, 0.09)`, `NoiseEffect` film grain (`opacity: 0.035`), `VignetteEffect(0.45)`, `ACES_FILMIC` tone mapping, and supersonic `ChromaticAberrationEffect`.
- **Untouched:** Ball model/physics (`Ball.js`, `BallModel.js`), gameplay physics (`src/physics/*`, `CarController.js`, `BotAI.js`, `Match.js`), controls, and HUD.

## Verification Results (Gritty PBR Realism Pass)

- **`npm run build`:** Passed cleanly in `545 ms` (`60` modules, zero errors/warnings; `dist/assets/index-CGBSDlov.js` `5,388.07 kB` / `1,976.56 kB` gzipped).
- **Headless audit (Node ESM):** `carTexRes: [2048, 2048]`, `colorSpaceOk: true`, `carMeshes: 30`, `carNullGeos: 0`, `carTris: 14854`, `paintCheck: { roughness: 1, metalness: 1, normalScale: [1.85, 1.85], clearcoat: 0.14, hasMaps: true }`, `tireCheck: { roughness: 1, normalScale: 2.2 }`, `stadiumMeshes: 124`, `boostPadMeshes: 43`, `instancedCount: 15`, `turfCheck: { roughness: 1, hasRoughMap: true, hasNormMap: true, hasSoilAndDryInShader: true, maxInstances: 55000 }`, `lightCheck: { hemiIntensity: 0.34, sunIntensity: 3.15, rimIntensity: 1.35, floodConfig: 1.15 }`, `carShadowCheck: { opacity: 0.88, width: 2.55 }`, `hasNormalPassSetRes: true`, `ppOk: true`, `GRITTY_PBR_AUDIT_OK`.

---

## Integrated Package: `turboball-v2` (`src/graphics/*`)

- **Ice-Charger Vehicle (`src/graphics/IceChargerModel.js`, `src/vehicles/Car.js`):** Replaced procedural fallback (`buildCarModel` → `buildIceCharger`, `12,308` tris in `22` meshes): gunmetal metallic paint with matte-black center racing stripe, bump grain & panel seams, riveted armor window framing, quad round halo headlights, twin rear-deck turbines with additive shader-animated blue→orange plasma afterburners + rear `PointLight`, 10-spoke machined rims, treaded bump-mapped rubber tires, and team-colored side/caliper/nozzle accents (`ownedMaterials: 12`, `4` articulated wheels). `VehicleAssetLoader.js` still automatically overrides it if `/assets/models/dodge_challenger_gt.glb` is supplied.
- **55K Distance-Culled Turf (`src/graphics/StadiumTurf.js`, `src/scene/Stadium.js`, `src/core/Game.js`):** Replaced `GrassField` in `Stadium` with `StadiumTurf`, replacing `arena-turf-floor` material with a crisp pitch texture (`1312×2048`) and instancing up to **`55,000`** (`high`) / `40,000` (`medium`) / `15,000` (`low`) curved 3-blade grass tufts sampling the pitch texture, with wind ripple, distance falloff, fog, and `uPush[3]` car/ball depression (quality synced on init and `P` key cycle).
- **Static Mesh Batching (`src/graphics/mergeStatic.js`, `src/scene/Stadium.js`, `src/scene/ArenaStructures.js`):** Merges static unnamed opaque meshes sharing material/shadow flags inside `skyline.group`, `shellGroup`, and `structuresGroup` — cutting stadium meshes from **`744` → `155`**. Named `monument-ring-pos` / `monument-ring-neg` in `ArenaStructures.js` so animated spinning rings are excluded from merging.
- **Texture Helper (`src/graphics/TextureFactory.js`):** Shared `canvasTex` and `speckle` utilities.
- **Bloom & Bugfixes (`src/engine/PostProcessing.js`, `src/core/Game.js`):** Retuned `BloomEffect` (`luminanceThreshold: 1.05`, `intensity: 0.85`). Fixed a regression from the previous `turboball-vfx` edit where `arenaVfx?.goal(targetEnd)` + confetti burst had been accidentally injected into `_handleCountdownTick()` and `_handleMatchEnd()` (causing `ReferenceError: targetEnd is not defined` on Overtime/Match End).

## Verification Results (`turboball-v2` Integration)

- **`npm run build`:** Passed cleanly in `604 ms` (`60` modules, zero errors/warnings; `dist/assets/index-DJJ8DvYI.js` `5,341.82 kB` / `1,965.46 kB` gzipped).
- **Headless audit (Node ESM):** `targetEndHits: 1`, `stadiumMeshCountAfterMerge: 155`, `stadiumNullGeos: 0`, `monumentRingsPreserved: true`, `turfInstances: { high: 55000, medium: 40000, low: 15000 }`, `car: { source: "procedural-ice-muscle", meshCount: 22, nullGeos: 0, tris: 12308, wheels: 4, exhausts: 2, hasBoostLight: true, flamesCount: 1, ownedMaterials: 12, bounds: [2.45, 1.4, 6.91] }`, `V2_AUDIT_OK`.

---

## Integrated Package: `turboball-vfx` (`postprocessing` + `ArenaVFX`)

- **Dependencies (`package.json`):** Added `postprocessing@^6.39.6` and pinned `three@^0.187.0` (required by `postprocessing@6.39.6` peer range `>=0.168.0 <0.188.0`).
- **New VFX Module (`src/vfx/ArenaVFX.js`):** Visual-only arena effects decoupled from physics:
  - Fresnel/distance-reactive hexagonal wall impact shield shader (skips goal openings).
  - Additive floodlight volumetric light cones anchored to `stadium.floodlightAnchors`.
  - Golden vertical ball height tether (`ball.y > 3`).
  - Expanding team-colored goal shockwave ring (`goal(end)`).
  - Uses `cornerRadius ?? floorCurveRadius ?? 12` fallback and deduplicated geometry/material disposal.
- **Post-Processing Upgrade (`src/engine/PostProcessing.js`):** Switched to `pmndrs/postprocessing` (`EffectComposer`, `RenderPass`, `EffectPass`, `SMAAEffect`, `BloomEffect` with `mipmapBlur: true` / `luminanceThreshold: 1.0`, `ToneMappingEffect` `ACES_FILMIC`, `VignetteEffect`, and radial `ChromaticAberrationEffect` driven by supersonic speed). Restores `renderer.info.autoReset = true` on `dispose()` and uses `NoToneMapping` while composer is active (`ACESFilmicToneMapping` on `Low` preset).
- **Grass Depression Shader (`src/scene/GrassField.js`):** Extended existing wind-sway vertex shader (`grass-wind-push-v2`) with `uPush[3]` + `setPushers(points)` so grass bends beneath the ball and both cars.
- **Impact Hit-Stop (`src/core/GameLoop.js`, `src/core/Game.js`):** Added `hitStop(seconds)` (`0.04 s` pause on dodge/high-strength ball strikes while rendering continues; cleared on `resetTiming()`).
- **Atmosphere & Trail Polish (`src/engine/SceneManager.js`, `src/effects/RibbonTrail.js`, `src/core/Game.js`):** Switched fog to `THREE.FogExp2(sceneConfig.fog.color, 0.0022)`, boosted ribbon trail emissive multiplier (`uColor * 2.4`) for HDR bloom, added 4-color goal confetti bursts, wall-scrape sparks, drift turf chunks, supersonic trail color shift (`#4eb2ff` → `#c86bff`), and damped supersonic chromatic aberration.

## Verification Results (`turboball-vfx` Integration)

- **`npm run build`:** Passed cleanly in `554 ms` (`57` modules, zero errors/warnings; `dist/assets/index-CP4n78sD.js` `5,345.72 kB` / `1,965.92 kB` gzipped).
- **Headless audit (Node ESM):** `threeRevision: "187"`, `toneMappingMode: 6`, `heightLineVisible: true`, `heightLineScaleY: 4`, `shockVisible: true`, `shockScale: 4.4`, `grassDisposeOk: true`, `isFogExp2: true`, `fogDensity: 0.0022`, `hitStop: { stepsDuringHold: 0, stepsAfterHoldEnd: 0, stepsResumed: 1, updates: 3 }`, `hasHdrTrail: true`, `VFX_AUDIT_OK`.

---

## Additions in `v0.8.0` (Photoreal IBL, Volumetric Atmosphere, Wind Grass & Mouse-Look Camera)

- **HDR Procedural Stadium PMREM & 4K Shadows (`src/scene/Lighting.js`, `src/engine/QualitySettings.js`, `src/core/Game.js`):** Upgraded `PMREMGenerator.fromScene` environment dome with sky gradient shader shell, blazing sun core (`6.0×`) + halo (`1.8×`), overhead stadium light bars (`3.5×`), Blue/Orange arena bounce cards (`1.35×`), and glowing horizon torus ring (`2.0×`). Tightened sun shadow frustum to `±58 m` (`near: 12`, `far: 220`, `bias: -0.0003`, `normalBias: 0.045`). Raised `High` preset `shadowMapSize` to `4096` (`Medium: 2048`, `Low: 1024`). Removed unused `pmrem.compileEquirectangularShader()`.
- **Material Reflections & Post-Processing (`src/scene/Materials.js`, `src/vehicles/CarModel.js`, `src/gameplay/BallModel.js`, `src/engine/PostProcessing.js`, `src/core/Config.js`):** Tuned `envMapIntensity` across stadium surfaces (`pitch: 0.72`, `ramp: 1.25`, `goalFloor: 1.2`, `frame: 1.55`, `steel: 1.35`, `steelLight: 1.6`, `glass: 1.65` at `opacity: 0.14`), vehicle (`paint: 1.75`, `valveCoverRed: 1.45`, `glass: 1.85`, `alloy: 1.9`, `chrome: 2.0`), and armored ball (`hex: 1.45`, `pent: 1.55`). Tuned bloom (`strength: 0.24`, `radius: 0.42`, `threshold: 0.88`), color grading (`uContrast: 1.08`, `uSaturation: 1.12`), and `toneMappingExposure: 1.12`.
- **Volumetric Sun Shafts & Drifting Dust Motes (`src/scene/Atmosphere.js`, `src/scene/Stadium.js`):** Added 3 angled additive golden light shafts through the dome roof arches and `750` drifting sunlit dust motes in 1 `THREE.Points` draw call, with deduplicated disposal.
- **10K Wind-Animated Grass (`src/scene/GrassField.js`, `src/scene/Stadium.js`):** Increased instanced tufts from `6,400` → `10,000` (1 draw call), added baked root-to-tip vertex color AO, and GPU vertex-shader wind ripple (`customProgramCacheKey: 'grass-wind-v1'`).
- **Interactive Mouse-Look Camera (`src/scene/GameCamera.js`, `src/core/Game.js`, `src/ui/HUD.js`):** Added left/right pointer drag (and active pointer-lock `movementX/Y`) orbit around the car (`mouseYaw += dx * 0.0055`, `mousePitch` clamped `[-0.32, 0.92]`), scroll wheel zoom (`7.5..22.0 m`), smooth auto-recenter after `1.8 s` idle, car-focused framing when orbiting, clean listener disposal, and automatic disable in `Overview` / `Orbit` modes so `OrbitControls` never conflicts.

## Verification Results (`v0.8.0`)

- **`npm run build`:** Passed cleanly in `377 ms` (`67` modules, zero errors/warnings; `dist/assets/index-CCsdmFdz.js` `5,270.68 kB` / `1,937.37 kB` gzipped).
- **Scene, shader & camera audit (Node ESM):** `version: "0.8.0"`, `exposure: 1.12`, `highShadowMap: 4096`, `sunFrustumReach: 58`, `grassCount: 10000`, `hasWindShader: true`, `hasVertexColors: true`, `windAdvanced: true`, `shaftCount: 3`, `moteCount: 750`, `motesAdvanced: true`, `instanced: 13`, `totalInstances: 15801`, `stadiumMeshes: 744`, `carEnv: { paint: 1.75, glass: 1.85, alloyOrRed: 1.9, chrome: 2 }`, `ballHexEnv: 1.45`, `ballPentEnv: 1.55`, camera drag (`startPosX: 0 → afterDragPosX: -3.62`, `afterDragYaw: 0.99`, `afterDragPitch: 0.33`), wheel zoom (`10.4`), auto-recenter (`0.0005`), `disabledYawUnchanged: true`, `listenersCleaned: true`, `V8_AUDIT_OK`.

---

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

---

## v1.1.0 — Arsenal & Custom Paint Garage

### Added Modules
- `src/graphics/cars/CarPartsLibrary.js` — Shared procedural mechanical parts library: 4 selectable deep-dish rim styles (`5spoke`, `turbine`, `cyberblade`, `beadlock`), slotted brake discs & calipers, wishbone coilover suspension, exposed V8/blower/chrome exhaust headers, `LatheGeometry` heat-blued jet turbines + shader plasma afterburners (5 themes), recessed bezel lights, GT wings, splitters, diffusers.
- `src/graphics/cars/rigHelper.js` — Unified rig normalizer (`finalizeArsenalRig`) grounding lowest tire bottom to local `y = -0.722`, computing solid `boundingBox` before attaching afterburners, applying non-overlapping UV atlas, and exposing live `setRimStyle`, `setFlameTheme`, `setAccentColor`, `setRimColor`, `setCaliperColor`, and deduplicated `ownedMaterials`.
- `src/graphics/cars/models/*.js` — 8 original sculpted vehicles: `Terminator`, `ApexX`, `Interceptor`, `Juggernaut`, `Hellfire`, `Valkyrie`, `Warhog`, `Phantom`.
- `src/graphics/cars/CarRegistry.js` — Metadata (`codename`, `classLabel`, `tagline`, cosmetic `stats`) and `buildArsenalCar(carId, config)` factory.
- `src/graphics/paint/CarPaintEngine.js` — Deterministic non-overlapping multi-view UV atlas (`applyPaintAtlasUVs`) and 4-layer `1024×1024` Canvas compositor (base/gradient, 11 procedural liveries, Layer 3 freehand spray canvas, Layer 4 adjustable wear/grime) with 7 `MeshPhysicalMaterial` finishes (`satin`, `matte`, `gloss`, `metallic`, `carbon`, `titanium`, `chrome`).
- `src/graphics/paint/SprayPaintTool.js` — Direct 3D raycast painting onto Layer 3 with surface cursor ring, 5 tools (`airbrush`, `marker`, `splatter`, `stencil`, `eraser`), 10 stencils, `L ↔ R` mirror symmetry across local `X = 0`, and 20-step Undo/Redo (`Ctrl+Z` / `Ctrl+Y`).
- `src/ui/ArsenalGarage.js` — Dark cyclorama studio showroom, rotating metallic turntable + glowing LED ring, 3-point spotlight rig, 6 camera presets, `TEST BOOST`, 4-tab editor (`CHASSIS`, `PAINT & LIVERY`, `SPRAY STUDIO`, `WHEELS & FX`), 3 persistent presets, `RANDOMIZE`, `RESET CAR`, and `EQUIP & BACK TO MENU`.

### Modified Files
- `src/utils/SaveManager.js` — Added `DEFAULT_CAR_LOADOUT`, `garage.selectedCarId`, per-car `loadouts`, 3 `presets` slots, and helper methods (`getCarLoadout`, `updateCarLoadout`, `resetCarLoadout`, `savePreset`, `getPreset`, `loadPreset`).
- `src/game/GameStateManager.js` — Added `GARAGE` state (`MAIN_MENU ↔ GARAGE`).
- `src/vehicles/Car.js` — Exposed `this.paintEngine`, forwarded `setRimStyle`/`setRimColor`/`setCaliperColor`/`setFlameTheme`/`setAccentColor`, and deduplicated `ownedMaterials` disposal via `Set`.
- `src/ui/MenuSystem.js` & `src/ui/HUDController.js` & `styles/main.css` — Added `ARSENAL / GARAGE` navigation button, `.state-GARAGE` visibility rules, and full frosted-glass Garage showroom UI.
- `src/core/Game.js` — Added `openGarage()` / `closeGarage()`, wired player equipped Arsenal car + async `loadSprayDataURL()` into showcase & matches, and assigned diverse Arsenal models with cohesive team finishes/liveries to bots in `1v1` and `2v2`.

### Preserved Unchanged
- `src/scene/*` (Glacial Ice stadium), `src/gameplay/Ball.js`, `src/gameplay/BallModel.js`, `src/engine/PostProcessing.js`, `src/graphics/IceChargerModel.js`, `src/graphics/TextureFactory.js`, `src/physics/*`, `src/vehicles/CarController.js`, `src/game/MatchManager.js`, `src/game/SpawnFormations.js`, `src/ai/TeamAIController.js`.

### Verification Summary (`v1.1.0`)
- `npm run build` passed (`76` modules, `582 ms`).
- Headless Node audit verified all 8 cars: `badGeos: 0`, `hasWheels: true`, `thrusters: 2`, `minY: -0.722`, solid lengths `4.34–4.73 m`, and `uvCrossOrOut: 0` across all `8,922` paintable triangles; plus all 4 rim styles, 7 finishes, 11 liveries, 5 boost themes, 5 spray tools, 10 stencils, `SaveManager` presets, and `GARAGE` FSM transitions.
- Live Chrome visual verification remains blocked because Chrome remote debugging (`DevToolsActivePort`) is unavailable in this environment.

---

## v1.2.0 — Stitch Frost League UI Overhaul

### Visual Design System (`styles/main.css`, `index.html`)
- Replaced frosted-glass theme with the Stitch **Frost League** motorsport UI system: deep obsidian `#090B10` / `#0B0F17`, steel borders `#334155`, **Signal Yellow** `#FFD000`, **Electric Cyan** `#00E5FF`, **Team Orange** `#FF6B00`, razor-sharp `0px` corners, and `-12deg` skewed panels with counter-skewed text.
- Loaded `Barlow Condensed`, `Space Grotesk`, and `DM Mono` in `index.html` with zero Tailwind CDN / zero extra npm dependencies and inline SVG icons.
- Copied unique Stitch card artwork to `public/assets/ui/`: `mode_2v2.png`, `mode_1v1.png`, `mode_freeplay.png`, `mode_arsenal.png`.

### Redesigned UI Screens
- **`src/ui/MenuSystem.js` — Main Menu + Mode Select + Modals:**
  - Live 3D arena showcase behind skewed top header (`TURBOBALL`, `ADITYA`, tier badge, live `WINS` / `STREAK` / `CAREER LVL`, mute & settings buttons), far-left quick-action stack, floating active-chassis nameplate (synced dynamically to `save.selectedCarId`), right-side skewed mode tiles (`2V2 DOUBLES`, `1V1 DUEL`, `FREEPLAY`, Signal Yellow `PLAY!`), and 5-tab skewed bottom dock (`ARSENAL 8`, `GARAGE`, `SPRAY STUDIO`, `BOT SETUP`, `LEADERBOARD`).
  - Full-screen **Mode Select** diagonal 4-panel overlay (`1V1 DUEL`, `2V2 DOUBLES`, `FREEPLAY`, `ARSENAL & GARAGE`) with inline `BOTS` / `TIME` / `TEAM` quick-config chips and `LAUNCH MATCH ▶`.
  - Skewed modals for Settings, Controls, and Career Stats / Leaderboard; cohesive Pause & Post-Match Summary overlays.
- **`src/ui/ArsenalGarage.js` — Open-Center Garage & Spray Studio:**
  - Top skewed header bar (`«`, `GARAGE // <TAB>`, 4 tabs, Undo/Redo, `MIRROR L ↔ R : ON/OFF`, `EQUIP CAR ✓`).
  - Far-left vertical 5-tool strip (visible on `SPRAY STUDIO`), compact `260px` far-right inspector leaving the center 70% 3D turntable unobstructed, and bottom edge-to-edge dock (`TEST BOOST`, `3/4` / `HOOD` / `SIDE` / `REAR`, all 8 slanted car selector tiles).
- **`src/ui/HUDController.js`:** Cohesive skewed scoreboard, callouts, action feed, Ball Cam badge, Freeplay hint, nameplates, and cyan-gold-orange boost gauge gradient.
- **`src/utils/SaveManager.js`:** Added `career.streak`, `career.bestStreak`, `getCareerLevel()`, and `getTierLabel()`.
- **`src/core/Game.js`:** Deep-link tab support in `openGarage(initialTab)`, `refreshActiveChassis()` on exit, and Main Menu camera framing shifted so the live 3D car sits framed cleanly beneath the left `ACTIVE CHASSIS` nameplate.

### Verification Summary (`v1.2.0`)
- `npm run build` exited `0` (`76` modules, `614 ms`), `dist/assets/ui/mode_*.png` verified present.
- Node test verified `SaveManager` win streak, best streak, career level, and tier calculation (`ok: true`).
- Live Chrome visual verification remains blocked because Chrome remote debugging (`DevToolsActivePort`) is unavailable in this environment.

---

## v1.3.0 — Production `.glb` Vehicle Pipeline, Auto-Rigger, GSAP & BVH Decals

### Installed Dependencies & Local Assets
- `gsap` (`^3.15.1`) and `three-mesh-bvh` (`^0.10.1`).
- Copied Three.js glTF Draco decoders into `public/draco/` (`draco_decoder.js`, `draco_decoder.wasm`, `draco_wasm_wrapper.js`) with gstatic CDN fallback.
- Copied the 4 uploaded `.glb` vehicles into `public/models/cars/` (documented in `public/models/cars/README.txt`):
  - `terminator.glb` (Dominus, `2.39×1.27×4.55 m`, 4 pivot wheels, 3 BVH paint meshes)
  - `scorpion.glb` (Fortnite Scorpion, `2.35×1.55×4.55 m`, 4 bone-rigged `SkinnedMesh` wheels)
  - `apex_x.glb` (Octane, `2.36×2.02×4.55 m`, 4 pivot wheels, 3 BVH paint meshes)
  - `ronin.glb` (Rocket Bunny MX-5 NA, `2.20×1.36×4.55 m`, 4 pivot wheels, 7 BVH paint meshes; `shadow_gnd` and floating `TexBlendObj_*` helper quads auto-hidden)
- Remaining 4 slots (`ripper.glb`, `marauder.glb`, `vulcan.glb`, `aftershock.glb`) gracefully fall back to procedural models until dropped into `public/models/cars/`.

### New & Upgraded Modules
- `src/graphics/cars/GLBCarLoader.js` — Singleton `GLTFLoader` + `DRACOLoader` + `MeshoptDecoder`, Vite SPA `text/html` 404 check, prototype caching, `SkeletonUtils.clone()` (safe for multi-car `SkinnedMesh` matches), local `File`/Blob URL drag-and-drop loader, global `three-mesh-bvh` patching.
- `src/graphics/cars/CarAutoRigger.js` — Filters hidden shadow/atlas helper meshes (`SHADOW_RE`), normalizes orientation/scale/center/grounding via `computeVisibleBox` (`minY = -0.722`), auto-detects both bone-rigged (`SkinnedMesh`, ignoring `*_end_*` leaf bones) and static group/spatial wheels, classifies PBR materials (`bodyPaint`, `glass`, `rims`, `calipers`, `tires`, `lights`, `trim`) with per-instance cloning, computes BVH bounds trees on static `bodyPaint` meshes, attaches twin plasma afterburners, supports `Alt+Click` paintable overrides, and exposes live `applyCalibration` + `getCalibrationJSON`.
- `src/graphics/GarageAnimator.js` — GSAP `power3.out` camera/target transitions and `bounce.out` weighted car-swap drop-in + spotlight pulse.
- `src/graphics/paint/SprayPaintTool.js` — Upgraded to universal `three-mesh-bvh` (`firstHitOnly`) + `DecalGeometry` (`polygonOffset: true`) with cached alpha brush/stencil textures, `L ↔ R` mirror symmetry, eraser, Undo/Redo (`Ctrl+Z`/`Ctrl+Y`), 240-decal cap, `Alt+Click` mesh tagger, and compact JSON descriptor persistence (`SaveManager` `decals[]`).
- `src/graphics/cars/CarRegistry.js` — Updated all 8 slots (`terminator`, `scorpion`, `apex_x`, `ronin`, `ripper`, `marauder`, `vulcan`, `aftershock`) with legacy aliases, `rotationY: -Math.PI/2` calibration for `terminator.glb` & `apex_x.glb`, and async `resolveCarRig`.
- `src/vehicles/Car.js` — Calls `rig.updateWheels(...)` for bone/pivot rigs and skips disposing shared `.glb` prototype geometries while always disposing decals and cloned instance materials.
- `src/ui/ArsenalGarage.js` & `src/core/Game.js` & `styles/main.css` — Wired `resolveCarRig`, GSAP cinematics, drag-and-drop `.glb` importer (playable immediately when equipped!), `F4` Dev Calibration drawer (`COPY CAR CONFIG JSON`), and lightweight decal replay in `1v1`/`2v2`/`Freeplay` (`BOT_CAR_POOL` prioritizes the 4 real `.glb` cars).

### Known Limitation & Verification
- `npm run build` passed (`142` modules, `720 ms`, Draco assets bundled cleanly).
- Real-GLB Node audit parsed all 4 actual binary `.glb` files via `GLTFLoader.parse`: **4/4 symmetric wheels, `minY: -0.722`, length `4.55 m`, independent cloned materials, and real `DecalGeometry` clipping (`81` tris on `terminator.glb`, `282` tris on `apex_x.glb`)**.
- Note: `scorpion.glb` uses `SkinnedMesh` geometry, so bone wheels spin/steer and PBR paint/finish controls work, while static `DecalGeometry` decals and BVH bounds trees are skipped on `SkinnedMesh` objects.
- Live Chrome screenshot/console verification remains blocked because Chrome remote debugging (`DevToolsActivePort`) is unavailable in this environment.

---

## v1.4.0 — Complete 8/8 Real `.glb` Arsenal Roster

All 8 Arsenal slots now load real `.glb` 3D models from `public/models/cars/` (with procedural fallbacks preserved only as safety nets):
1. `terminator.glb` — **TERMINATOR** (`3.22 MB`, 4 pivot wheels, 3 BVH paint meshes)
2. `scorpion.glb` — **SCORPION** (`10.46 MB`, 4 bone-rigged `SkinnedMesh` wheels)
3. `apex_x.glb` — **APEX-X** (`3.60 MB`, 4 pivot wheels, 3 BVH paint meshes)
4. `ronin.glb` — **RONIN** (`1.39 MB`, 4 pivot wheels, 7 BVH paint meshes)
5. `riot_control.glb` — **RIOT CONTROL** (replaced `ripper`/`reaper`; `3.71 MB`, Żuk armored van with roof blue/red LED siren lightbar & twin rear turbines; wheels merged inside `Plane018_0`)
6. `goliath.glb` — **GOLIATH** (renamed from `marauder`; converted from `merc-rocket-league.3mf`, `1.93 MB`, 4 pivot wheels split into rubber tires + alloy rims, quad LED headlights, rear taillight bars & twin turbines)
7. `vulcan.glb` — **VULCAN** (`8.31 MB`, two-tone metallic + forged carbon PBR hull, smoked iridescent canopy, all 12 flat SketchUp wheel parts replaced with 4 custom `CarPartsLibrary` wheels, wingtip strobes & twin turbines)
8. `aftershock.glb` — **AFTERSHOCK** (`11.98 MB`, Fennec Rally Hatchback, 4 pivot wheels, 2 BVH paint meshes)
