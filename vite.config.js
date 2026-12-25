import { defineConfig } from 'vite';

export default defineConfig({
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
