# TurboBall

Engineering foundation for **TurboBall**, a browser-based 3D arcade car-football game built with JavaScript ES Modules, Vite, Three.js, and Rapier 3D physics.

> **Status:** Architecture foundation only. This repository currently renders a temporary ground plane, verification grid, baseline lighting, and a falling/tumbling test box driven by Rapier 3D. Cars, ball, goals, match logic, and final stadium visuals are not yet implemented.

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

Press **`R`** to drop the temporary physics verification box again.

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
