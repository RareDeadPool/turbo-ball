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

## Option 4 — Vercel (Zero Extra Server — Built-in WebRTC P2P Multiplayer)
Vercel automatically reads [`vercel.json`](../vercel.json) (proper `.glb`/`.wasm` MIME types, immutable bundle caching, and safe SPA rewrites that return real `404`s for missing assets).

TurboBall includes a **hybrid multiplayer client** ([`src/net/MultiplayerClient.js`](../src/net/MultiplayerClient.js) + [`src/net/P2PMultiplayerClient.js`](../src/net/P2PMultiplayerClient.js)):
- On Vercel / Netlify / GitHub Pages (with no `VITE_MP_SERVER_URL` set), multiplayer **automatically runs over WebRTC P2P (PeerJS)** using our real 60 Hz Rapier 3D simulation (`server/SimMatch.js`) hosted in the match host's browser — **no separate Render/Railway server required** for Party with Friends (`?party=CODE`) or Random Online matchmaking.
- If you later want a dedicated server-authoritative WebSocket backend (`server/index.js`), deploy Render/Railway/Docker and either set `VITE_MP_SERVER_URL=wss://<host>/ws` or paste it into the in-game **SRV** button.

1. Push the latest `main` branch to `https://github.com/RareDeadPool/turbo-ball`.
2. In [Vercel](https://vercel.com/new), import `RareDeadPool/turbo-ball` (framework auto-detected as Vite from `vercel.json`).
3. Click **Deploy**. *(No environment variables required!)*

### Optional Environment Variables
| Variable | Default | Purpose |
|---|---|---|
| `PORT` | `8787` | HTTP + WebSocket listen port |
| `HOST` | `0.0.0.0` | Listen interface |
| `VITE_MP_SERVER_URL` | *(auto P2P on static hosts, `/ws` on Node)* | Optional override to force a dedicated WebSocket backend |
| `VITE_PEER_HOST` | *(PeerJS cloud `0.peerjs.com`)* | Optional self-hosted PeerServer signaling host |
| `VITE_PEER_PORT` | *(default TLS `443`)* | Optional self-hosted PeerServer port |
| `VITE_PEER_PATH` | *(`/`)* | Optional self-hosted PeerServer path |
