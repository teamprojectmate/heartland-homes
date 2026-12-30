
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

const API_ADDRESS = 'http://localhost:3000';

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    open: true,
    historyApiFallback: true,
    proxy: {
      '/api/': {
        target: API_ADDRESS,
        rewrite: (path) => path.slice('/api'.length),
        // Vite itself answers 500, and the page waits for a server that is not ready only after 502-504
        configure: (proxy) =>
          proxy.on('error', (_error, _request, response) => {
            if (!response.headersSent) response.writeHead(502).end();
          }),
      },
    },
  },
  css: {
    preprocessorOptions: {
      scss: {
        includePaths: ['src/styles'],
      },
    },
  },
  build: {
    rollupOptions: {
      output: {
        manualChunks: {
          vendor: ['react', 'react-dom', 'react-router-dom'],
          redux: ['@reduxjs/toolkit', 'react-redux'],
          maps: ['leaflet', 'react-leaflet'],
          ui: ['lucide-react', 'react-datepicker', 'react-i18next', 'i18next'],
        },
      },
    },
  },
});