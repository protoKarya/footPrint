import { defineConfig } from 'vite';

export default defineConfig({
  root: '.',
  publicDir: 'public',
  base: '/footprint/',
  server: {
    port: 5173,
    // Forgejo owns :3000 on eastGate — CAD Express is :3002 (ironGate parity)
    proxy: {
      '/ext': 'http://localhost:3002',
      '/api': 'http://localhost:3002',
      '/ws': { target: 'ws://localhost:3002', ws: true },
    },
  },
  build: {
    outDir: 'dist/client',
    sourcemap: true,
    rollupOptions: {
      output: {
        manualChunks: {
          'vendor-leaflet': ['leaflet', '@geoman-io/leaflet-geoman-free'],
          'vendor-turf': [
            '@turf/area', '@turf/distance', '@turf/centroid', '@turf/midpoint',
            '@turf/nearest-point-on-line', '@turf/buffer', '@turf/boolean-intersects',
            '@turf/line-intersect', '@turf/bearing', '@turf/polygon-to-line',
            '@turf/length', '@turf/helpers',
          ],
        },
      },
    },
  },
});
