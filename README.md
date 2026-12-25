# TurboBall — Metro Dome (`v0.4.0`)

Browser-based 3D arcade car-football game built with JavaScript ES Modules, Vite, Three.js (`0.188.0`), and Rapier 3D (`@dimforge/rapier3d-compat` `0.21.0`).

`v0.4.0` upgrades the renderer, materials, vehicles, ball, stadium architecture, physics dynamics, particles, and audio from the initial Metro Dome blockout:

- **Rendering & Post-Processing:** Paired procedural PBR maps (albedo + Sobel height-to-normal + roughness) with linear/sRGB colour management, `MeshPhysicalMaterial` automotive clearcoat & reflective glass, `PMREMGenerator` environment lighting, `EffectComposer` + restrained `UnrealBloomPass` + golden-hour `ColorGradeVignetteShader` + `SMAAPass` + `OutputPass`, and live `Low / Medium / High` quality presets (`P`).
- **Custom 3D Vehicles:** Beveled lofted `ExtrudeGeometry` Aero Coupe body, curved glass canopy with cockpit interior, airfoil rear wing, rear diffuser strakes, sculpted fender arches, `LatheGeometry` treaded tires with deep-dish 10-spoke alloy rims, fixed brake calipers + spinning rotors, articulated wishbone suspension links & dampers, LED lighting, and dual fluted titanium exhausts with plasma boost flames.
- **Manufactured 3D Sports Ball:** Truncated-icosahedron Goldberg shell (`20` brushed titanium hexagons + `12` dark anodized pentagons over an inner recessed carbon core & glowing seam rings), driven by a perfectly spherical CCD Rapier body (`r = 2.0 m`).
- **Upgraded Metro Dome Architecture:** Sculpted human-silhouette `InstancedMesh` crowd & individual contoured stadium bucket seats (`5,801` total batched instances), double-chord tubular steel roof arches with cross-webbing truss struts, layered recessed goal portals, machined perimeter coping rails, batched steel ribs/towers/skyline, scrolling LED ribbons, twin live-score jumbotrons, flags & original midfield monuments.
- **4-Wheel Suspension Physics:** Per-wheel spring-damper raycasts (`F = kx + cv`), live visual wheel travel & chassis pitch/roll, longitudinal/lateral tyre slip & powerslide drift, full air pitch/yaw/roll control, landing detection, wall/corner driving with tangential slope gravity & clean stall detachment.
- **Feedback & Audio:** Single-draw-call pooled `InstancedMesh` particle system (`420` slots) + zero-dependency procedural Web Audio synthesizer (toggle mute with `M`).

## Quick Start

```bash
npm install
npm run dev
```

## Controls

| Key | Action |
| --- | --- |
| `W`/`A`/`S`/`D` or Arrows | Drive, steer & air pitch/yaw |
| `Shift` | Boost (refills via 34 floor boost pads) |
| `E` | Jump along current surface normal |
| `Q` / `Z` | Air roll left / right |
| `Space` | Handbrake / powerslide drift |
| `C` | Cycle camera (`Chase` → `Overview` → `Orbit`) |
| `V` | Toggle `Ball Cam` / `Car Cam` |
| `P` | Cycle quality preset (`Low` / `Medium` / `High`) |
| `M` | Toggle procedural audio mute |
| `B` | Test-kick ball toward Orange goal |
| `G` | Trigger goal celebration burst |
| `R` | Reset kickoff |

## Documentation

- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)
- [docs/DEVELOPMENT.md](docs/DEVELOPMENT.md)
- [docs/AGENT_HANDOFF.md](docs/AGENT_HANDOFF.md)
