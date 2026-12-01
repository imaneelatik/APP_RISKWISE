import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Vite configuration for the RISKWISE front-end.
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    host: true,
    open: false,
    // The Gemini key lives in the Python backend. The browser only talks to
    // /api, which Vite forwards to FastAPI during development.
    proxy: {
      '/api': {
        target: 'http://127.0.0.1:8000',
        changeOrigin: true,
      },
    },
  },
  build: {
    outDir: 'dist',
    sourcemap: false,
  },
});
