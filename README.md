# TurboBall — Glacial Dome (`v0.9.0`)

Browser-based 1v1 3D arcade car-football game built with JavaScript ES Modules, Vite, Three.js (`0.187.0`), `postprocessing` (`6.39.6`), and Rapier 3D (`@dimforge/rapier3d-compat` `0.21.0`).

## Quick Start

```bash
npm install
npm run dev
```

Drop your Dodge Challenger GT `.glb` at `public/assets/models/dodge_challenger_gt.glb` to automatically replace the reference-matched procedural widebody fallback via `VehicleAssetLoader.js`.

## Controls

| Key | Action |
| --- | --- |
| `W`/`A`/`S`/`D` or Arrows | Drive, speed-sensitive steer & air pitch/yaw |
| `Shift` | Boost (supersonic tire trails & radial speed lines at ≥ 39 m/s) |
| `Space` (1st press) | Jump |
| `Space` (2nd press airborne) | **Front Flip** (neutral or `W`), **Back Flip** (`S`), **Side Flip** (`A`/`D`), **Diagonal Flip** (`W/S + A/D`) |
| `Ctrl` / `X` | Handbrake / powerslide drift (soft rear tyre smoke + skid marks) |
| `Q` / `Z` | Air roll left / right |
| `C` | Cycle camera (`Chase` → `Overview` → `Orbit`) |
| `Mouse drag` / `Wheel` | Orbit & zoom camera in `Chase` mode (auto-recenters after `1.8 s` idle) |
| `V` | Toggle `Ball Cam` / `Car Cam` |
| `P` | Cycle quality preset (`Low` / `Medium` / `High`) |
| `M` | Toggle procedural audio mute |
| `B` | Test-kick ball |
| `G` | Trigger goal explosion |
| `Enter` / Click `PLAY MATCH` | Start 1v1 match (Rookie / Pro / Legend; `1:30` / `3:00` / `5:00`) |
| `Esc` | Pause / resume match |
| `F3` | Toggle compact diagnostics panel |
| `R` | Restart full match (`3-2-1-GO!`, golden-goal OT) |

## Documentation

- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)
- [docs/DEVELOPMENT.md](docs/DEVELOPMENT.md)
- [docs/AGENT_HANDOFF.md](docs/AGENT_HANDOFF.md)
