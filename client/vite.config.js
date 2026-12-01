import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// CLIENT_PORT / API_PORT let you override the defaults (5180 / 3101) if they are taken.
const apiPort = process.env.API_PORT || 3101;

export default defineConfig({
  plugins: [react()],
  server: {
    port: Number(process.env.CLIENT_PORT) || 5180,
    proxy: { '/api': `http://localhost:${apiPort}` },
  },
});
