# TurboBall — Metro Dome (`v0.3.0`)

Browser-based 3D arcade car-football game built with JavaScript ES Modules, Vite, Three.js, and Rapier 3D physics.

Metro Dome is an enclosed, golden-hour daytime vehicular football arena featuring a watertight curved-bowl driving surface, rounded corners, recessed tunnel goals, glowing hexagonal safety enclosure, multi-tier instanced crowds, sweeping arch trusses, LED advertising ribbons, twin live-score jumbotrons, distant city skyline, boost pads, goal/boost Rapier sensors, dynamic ball physics, and a wall-driving arcade vehicle controller.

## Quick Start

```bash
npm install
npm run dev
```

Open the local URL printed by Vite (default: `http://localhost:5173`).

## Controls

| Key | Action |
| --- | --- |
| `W` / `A` / `S` / `D` or Arrow keys | Drive & steer (climb curved walls & rounded corners) |
| `Shift` | Boost (drains boost meter, refills via floor boost pads) |
| `E` | Jump along current surface normal |
| `Space` | Handbrake / powerslide |
| `C` | Cycle camera (`Chase` → `Overview` → `Orbit`) |
| `V` | Toggle `Ball Cam` / `Car Cam` inside Chase mode |
| `B` | Kick ball toward Orange goal (quick test impulse) |
| `G` | Trigger goal celebration burst |
| `R` | Reset kickoff positions, ball, cars & boost pads |

## Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Start the Vite development server |
| `npm run build` | Build production assets into `dist/` |
| `npm run preview` | Serve the production build locally |

## Documentation

- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) — Actual module layout, curved-bowl geometry, physics/sensor pipeline, and lifecycles
- [docs/DEVELOPMENT.md](docs/DEVELOPMENT.md) — Workflow, coding conventions, controls, and physics verification commands
- [docs/AGENT_HANDOFF.md](docs/AGENT_HANDOFF.md) — Integration decisions, implemented features, verification results, and remaining limitations
