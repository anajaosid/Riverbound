import { defineConfig } from 'vite';
// GitHub Pages serves the project from /<repo>/. Relative base keeps the build valid under any folder or host.
export default defineConfig({ base: process.env.RB_BASE || './', server: { host: '0.0.0.0', port: 5173, allowedHosts: true }, preview: { host: '0.0.0.0', port: 4173, allowedHosts: true }, build: { outDir: 'dist', assetsDir: 'assets/app', chunkSizeWarningLimit: 1600, target: 'es2022' } });
