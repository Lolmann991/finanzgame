/// <reference types="vitest/config" />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// base: das Spiel liegt auf GitHub Pages unter /finanzgame/
export default defineConfig({
  base: '/finanzgame/',
  plugins: [react()],
  test: {
    include: ['src/**/*.test.ts'],
  },
});
