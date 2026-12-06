import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig(({ mode }) => {
  const { PORT = 5000 } = loadEnv(mode, process.cwd(), "PORT");
  const backend = `http://127.0.0.1:${PORT}`;
  return {
    plugins: [react()],
    server: {
      host: '0.0.0.0',
      port: 5173,
      strictPort: true,
      proxy: {
        '/api': backend,
        '/socket.io': { target: backend, ws: true }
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
  };
});
