# TurboBall — Glacial Dome (`v1.1.0`)

Browser-based 3D arcade car-football game with an **Arsenal & Custom Paint Garage** (8 original vehicles, 4-layer paint engine, interactive 3D raycast spray-paint studio), built with JavaScript ES Modules, Vite, Three.js (`0.187.0`), `postprocessing` (`6.39.6`), and Rapier 3D (`@dimforge/rapier3d-compat` `0.21.0`).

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
| `Enter` / Click `PLAY` | Launch match (`1v1 DUEL`, `2v2 DOUBLES`, or `FREEPLAY`; `Rookie / Pro / All-Star`) |
| `Tab` (hold) | Live match scoreboard (`Score · G · A · SV · SH`) |
| `Esc` | Pause / resume match |
| `F3` | Toggle debug telemetry (`FPS / Draws`, hidden by default) |
| `R` / `F` / `G` (Freeplay) | Reset to center / Pass ball to car / Set ball in front of goal |
| `ARSENAL / GARAGE` | Open 3D showroom (`CHASSIS`, `PAINT & LIVERY`, `SPRAY STUDIO`, `WHEELS & FX`) |
| `Spray Studio` | Left-drag car to paint · Right-drag to orbit · Scroll to zoom · `Ctrl+Z` / `Ctrl+Y` Undo/Redo |

## Documentation

- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)
- [docs/DEVELOPMENT.md](docs/DEVELOPMENT.md)
- [docs/AGENT_HANDOFF.md](docs/AGENT_HANDOFF.md)
