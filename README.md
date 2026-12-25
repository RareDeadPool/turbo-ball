# TurboBall

Browser-based 3D arcade car-football game built with JavaScript ES Modules, Vite, Three.js, and Rapier 3D physics.

> **Status:** Engineering foundation (`v0.2.0`) with Claude's stadium visuals integrated — full `60 × 96 m` pitch, goals and nets, perimeter boards/glass, stands, canopies, overhead arch trusses, floodlight towers, daytime lighting, goal celebration effects, orbit/chase camera toggle, and matching static Rapier arena colliders. A temporary falling test box verifies physics updates; cars, ball, scoring, and match logic are not yet implemented.

## Tech Stack

- **Language:** JavaScript (ES Modules, no TypeScript)
- **Bundler / Dev Server:** Vite
- **Rendering:** Three.js
- **Physics:** Rapier 3D (`@dimforge/rapier3d-compat`)
- **UI / Styling:** HTML & CSS (no UI framework)

## Quick Start

```bash
npm install
npm run dev
```

Open the local URL printed by Vite (default: `http://localhost:5173`).

### Controls

- **Drag / Scroll:** Orbit and zoom around the stadium
- **`C`:** Toggle arena-clamped chase camera preview
- **`G`:** Trigger alternating goal celebration effect (`+Z` teal / `-Z` coral)
- **`R`:** Drop the temporary physics verification box again

## Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Start the Vite development server |
| `npm run build` | Build production assets into `dist/` |
| `npm run preview` | Serve the production build locally |

## Documentation

- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) — Current module layout, design boundaries, and lifecycles
- [docs/DEVELOPMENT.md](docs/DEVELOPMENT.md) — Workflow, coding conventions, and debugging notes
- [docs/AGENT_HANDOFF.md](docs/AGENT_HANDOFF.md) — Collaboration handoff guide for visual & 3D scene work (Claude)
