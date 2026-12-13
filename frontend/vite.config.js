import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  plugins: [
    react(),
    // PWA: se puede instalar en el celular y la interfaz carga desde la
    // cache. Los datos (menú, pedidos, precios, cobros) NUNCA se cachean:
    // siempre vienen del backend para no mostrar información vieja.
    VitePWA({
      // Al desplegar una versión nueva, la app se actualiza sola.
      registerType: 'autoUpdate',
      includeAssets: ['favicon.ico', 'logo.svg', 'apple-touch-icon-180x180.png', 'push-sw.js'],
      manifest: {
        name: 'Almuerzo de la Oficina',
        short_name: 'Almuerzo',
        description: 'Pide tu almuerzo de la oficina: elige tu entrada y fondo del día.',
        lang: 'es',
        start_url: '/',
        scope: '/',
        display: 'standalone',
        orientation: 'portrait',
        theme_color: '#dc2626',
        background_color: '#fff8f5',
        // Android: al mantener presionado el ícono de la app aparece
        // "Administrar", que abre el panel directamente.
        shortcuts: [
          {
            name: 'Administrar',
            short_name: 'Admin',
            url: '/admin',
            icons: [{ src: 'pwa-192x192.png', sizes: '192x192', type: 'image/png' }],
          },
        ],
        icons: [
          { src: 'pwa-64x64.png', sizes: '64x64', type: 'image/png' },
          { src: 'pwa-192x192.png', sizes: '192x192', type: 'image/png' },
          { src: 'pwa-512x512.png', sizes: '512x512', type: 'image/png' },
          {
            src: 'maskable-icon-512x512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable',
          },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,ico,png,svg}'],
        // Manejo de las notificaciones push (public/push-sw.js).
        importScripts: ['push-sw.js'],
        // Si el backend se sirve en el mismo dominio bajo /api, que el
        // service worker no lo confunda con una página de la app.
        navigateFallbackDenylist: [/^\/api\//, /^\/healthz$/],
        // Solo las fuentes de Google se guardan (no cambian nunca).
        runtimeCaching: [
          {
            urlPattern: /^https:\/\/fonts\.googleapis\.com\/.*/i,
            handler: 'StaleWhileRevalidate',
            options: { cacheName: 'google-fonts-css' },
          },
          {
            urlPattern: /^https:\/\/fonts\.gstatic\.com\/.*/i,
            handler: 'CacheFirst',
            options: {
              cacheName: 'google-fonts',
              expiration: { maxEntries: 20, maxAgeSeconds: 60 * 60 * 24 * 365 },
              cacheableResponse: { statuses: [0, 200] },
            },
          },
        ],
      },
    }),
  ],
  server: {
    host: true,
    port: 5173,
  },
});
