import { defineConfig } from 'vite';
import { attachMultiplayerWS } from './server/attachMultiplayerWS.js';

function turboballMultiplayerPlugin() {
  const attach = (server) => {
    if (!server.httpServer) return;
    const mp = attachMultiplayerWS(server.httpServer, { path: '/ws' });
    server.httpServer.once('close', () => mp.close());
  };
  return {
    name: 'turboball-multiplayer-ws',
    configureServer: attach,
    configurePreviewServer: attach,
  };
}

export default defineConfig({
  plugins: [turboballMultiplayerPlugin()],
  server: {
    port: 5173,
    strictPort: false,
    open: false,
  },
  preview: {
    port: 4173,
    strictPort: false,
    open: false,
  },
  build: {
    target: 'es2022',
    sourcemap: true,
    // @dimforge/rapier3d-compat inlines its WASM binary as base64 (~4.9 MB minified, ~1.8 MB gzip).
    chunkSizeWarningLimit: 5500,
  },
});
