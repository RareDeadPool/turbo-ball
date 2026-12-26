# Deploying TurboBall

TurboBall ships as a **single full-stack Node process** (`npm start`) that serves:
- Built frontend static assets from `dist/` (with caching headers, proper `.glb`/`.wasm` MIME types, and real `404`s for missing files)
- Authoritative multiplayer WebSockets at **`/ws`** (same-origin `wss://` automatically works in production)
- Health & live telemetry JSON at **`/health`**

> **Requirements:** Node `>=20` (LTS `22` configured in `Dockerfile` and `render.yaml`).  
> **Bundle note:** `dist/` is ~`96 MB` total because the 8 car `.glb` models and ball `.glb` live in `public/models/` (all tracked in Git; `tasman.glb` is ~`23.7 MB`).

---

## Option 1 — Render (One-Click Blueprint, Recommended)
1. Push the latest `main` branch to `https://github.com/RareDeadPool/turbo-ball`.
2. In [Render](https://render.com/), choose **New → Blueprint**, connect `RareDeadPool/turbo-ball`.
3. Render reads [`render.yaml`](../render.yaml) automatically:
   - Build: `npm ci && npm run build`
   - Start: `npm start`
   - Health check: `/health`
4. Open the generated `https://*.onrender.com` URL — single-player, Garage, mobile landscape controls, and live `/ws` multiplayer all work out of the box.

## Option 2 — Railway
1. Connect `RareDeadPool/turbo-ball` in [Railway](https://railway.com/).
2. Railway automatically picks up [`railway.json`](../railway.json) and builds [`Dockerfile`](../Dockerfile).
3. Set no extra env vars — `PORT` is injected automatically and health checks hit `/health`.

## Option 3 — Docker / Fly.io / VPS
```bash
docker build -t turboball .
docker run -d --name turboball -p 8787:8787 --restart unless-stopped turboball
```
Verify: `curl http://localhost:8787/health`

## Option 4 — Vercel (Static Frontend) + Render/Railway (WebSocket Backend)
Vercel automatically reads [`vercel.json`](../vercel.json) (proper `.glb`/`.wasm` MIME types, immutable bundle caching, and safe SPA rewrites that return real `404`s for missing assets).

> **Important:** Vercel serverless functions cannot host the persistent 60 Hz stateful Rapier WebSocket server (`server/index.js`). Single-player (`1v1`, `2v2`, `Freeplay`), Garage, Spray Studio, and mobile controls run 100% on Vercel; for online multiplayer, also run `server/index.js` on Render/Railway/Docker.

1. Push the latest `main` branch to `https://github.com/RareDeadPool/turbo-ball`.
2. In [Vercel](https://vercel.com/new), import `RareDeadPool/turbo-ball` (framework auto-detected as Vite from `vercel.json`).
3. *(Optional, for live multiplayer)* Add Environment Variable:
   - `VITE_MP_SERVER_URL` = `wss://<your-render-or-railway-host>/ws`
4. Click **Deploy**.

### Alternate Static Host (Netlify)
- Build command: `npm run build`
- Output directory: `dist`
- Env var (for multiplayer): `VITE_MP_SERVER_URL=wss://<your-backend-host>/ws`

## Environment Variables
| Variable | Default | Purpose |
|---|---|---|
| `PORT` | `8787` | HTTP + WebSocket listen port |
| `HOST` | `0.0.0.0` | Listen interface |
| `VITE_MP_SERVER_URL` | *(same-origin `/ws`)* | Optional override when frontend & WS server are on different hosts |
