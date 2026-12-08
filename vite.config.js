import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// TruCare NGO frontend. Runs on 5174 so it can run alongside the Institutions app
// (which uses 5173 / backend 4000). This app's backend (server.js) runs on 4100.
export default defineConfig({
  plugins: [react()],
  server: {
    host: '0.0.0.0',
    port: 5174,
    proxy: {
      '/api': {
        target: 'http://localhost:4100',
        changeOrigin: true,
      },
    },
  },
});
