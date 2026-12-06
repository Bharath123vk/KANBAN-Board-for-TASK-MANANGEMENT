import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  server: {
    host: '0.0.0.0',
    port: 5173,
    strictPort: true,
    proxy: {
      '/api': 'http://127.0.0.1:5000',
      '/socket.io': { target: 'http://127.0.0.1:5000', ws: true }
    },
    origin: process.env.VITE_ORIGIN || 'http://localhost:5173',
    allowedHosts: [
      '.devcompiler.t4e.in',
      'localhost',
      '127.0.0.1'
    ],
    fs: {
      allow: [
        '/home/coder/project',
        '/home/coder/project-template/node_modules'
      ]
    },
    hmr: {
      clientPort: 8443,
      host: 'devenv-37682-318-app.devcompiler.t4e.in'
    }
  }
});
