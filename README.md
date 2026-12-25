# TurboBall — Metro Dome (`v0.5.0`)

Browser-based 3D arcade car-football game built with JavaScript ES Modules, Vite, Three.js (`0.188.0`), and Rapier 3D (`@dimforge/rapier3d-compat` `0.21.0`).

## Quick Start

```bash
npm install
npm run dev
```

To use your actual Dodge Challenger GT `.glb` model, drop it at:
`public/assets/models/dodge_challenger_gt.glb`
`VehicleAssetLoader.js` will automatically load, normalize, orient, attach wheel pivots, apply team paint variants, and replace the procedural fallback model at runtime.

## Controls

| Key | Action |
| --- | --- |
| `W`/`A`/`S`/`D` or Arrows | Drive, speed-sensitive steer & air pitch/yaw |
| `Shift` | Boost (actual acceleration force + dual exhaust flames + motion trail) |
| **`Space` (1st press)** | Jump |
| **`Space` (2nd distinct press while airborne, ≤ 1.2s)** | **Front-flip / forward dodge** (real Rapier forward impulse & 360° pitch flip) |
| `Ctrl` / `X` | Handbrake / powerslide drift (soft rear tyre smoke + skid marks) |
| `Q` / `Z` | Air roll left / right |
| `C` | Cycle camera (`Chase` → `Overview` → `Orbit`) |
| `V` | Toggle `Ball Cam` / `Car Cam` |
| `P` | Cycle quality preset (`Low` / `Medium` / `High`) |
| `M` | Toggle procedural audio mute |
| `B` | Test-kick ball |
| `G` | Trigger goal celebration burst |
| `R` | Reset kickoff |

## Documentation

- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)
- [docs/DEVELOPMENT.md](docs/DEVELOPMENT.md)
- [docs/AGENT_HANDOFF.md](docs/AGENT_HANDOFF.md)
