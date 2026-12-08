/// <reference types="vitest/config" />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Das Spiel wird nach docs/ gebaut und dort mit ins Repo eingecheckt.
// GitHub Pages liefert es dann ohne GitHub Actions aus ("Deploy from a branch").
// base './' macht alle Pfade relativ, damit es unter /finanzgame/ und /finanzgame/docs/ läuft.
export default defineConfig({
  root: 'app',
  base: './',
  plugins: [react()],
  build: {
    outDir: '../docs',
    emptyOutDir: true,
    // Three.js wird nur fürs Büro nachgeladen und ist allein gut 500 kB groß.
    chunkSizeWarningLimit: 700,
  },
  test: {
    root: '.',
    include: ['src/**/*.test.ts'],
  },
});
