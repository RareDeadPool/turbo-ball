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

## Option 4 — Split Static Frontend (Vercel / Netlify) + Node Backend
If you host `dist/` separately on Vercel or Netlify:
- Build command: `npm run build`
- Output directory: `dist`
- Set env var: `VITE_MP_SERVER_URL=wss://<your-backend-host>/ws`

## Environment Variables
| Variable | Default | Purpose |
|---|---|---|
| `PORT` | `8787` | HTTP + WebSocket listen port |
| `HOST` | `0.0.0.0` | Listen interface |
| `VITE_MP_SERVER_URL` | *(same-origin `/ws`)* | Optional override when frontend & WS server are on different hosts |
