import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

declare const process: { env?: Record<string, string | undefined> };

export default defineConfig({
  base: process.env?.VITE_BASE || './',
  plugins: [react()],
  build: {
    outDir: 'dist',
    sourcemap: false,
    rollupOptions: {
      output: {
        manualChunks: {
          vendor: ['react', 'react-dom', 'lucide-react'],
        },
      },
    },
  },
  test: {
    environment: 'jsdom',
    include: ['src/**/*.test.ts', 'src/**/*.test.tsx'],
  },
});
