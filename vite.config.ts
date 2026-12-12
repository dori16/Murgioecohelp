import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

// 4350 = PWA (dev/preview), 4351 = server notifiche push (opzionale)
export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      strategies: 'injectManifest',
      srcDir: 'src',
      filename: 'sw.ts',
      registerType: 'prompt',
      injectRegister: false,
      devOptions: { enabled: true, type: 'module' },
      injectManifest: {
        globPatterns: ['**/*.{js,css,html,png,jpg,svg,woff2}'],
        globIgnores: ['screenshots/**', 'ecoalert/**', 'assets/AdminApp-*'],
        maximumFileSizeToCacheInBytes: 4 * 1024 * 1024
      },
      includeAssets: ['favicon.png', 'apple-touch-icon.png', 'badge-96.png'],
      manifest: {
        id: '/',
        name: 'Murgio Eco-Helper — Martina Franca',
        short_name: 'Murgio',
        description:
          'Calendario porta a porta, rifiutologo e promemoria serali per la raccolta differenziata a Martina Franca.',
        lang: 'it',
        start_url: '/',
        scope: '/',
        display: 'standalone',
        orientation: 'portrait',
        background_color: '#eef0f4',
        theme_color: '#0b2545',
        categories: ['utilities', 'lifestyle'],
        icons: [
          { src: 'pwa-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'pwa-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' }
        ],
        screenshots: [
          { src: 'screenshots/oggi-narrow.jpg', sizes: '780x1688', type: 'image/jpeg', form_factor: 'narrow', label: 'Cosa esporre stasera nella tua via' },
          { src: 'screenshots/calendario-narrow.jpg', sizes: '780x1688', type: 'image/jpeg', form_factor: 'narrow', label: 'Calendario della raccolta per zona' },
          { src: 'screenshots/rifiuti-narrow.jpg', sizes: '780x1688', type: 'image/jpeg', form_factor: 'narrow', label: 'Rifiutologo: dove lo butto?' },
          { src: 'screenshots/oggi-wide.jpg', sizes: '1280x800', type: 'image/jpeg', form_factor: 'wide', label: 'Murgio Eco-Helper su desktop' },
          { src: 'screenshots/calendario-wide.jpg', sizes: '1280x800', type: 'image/jpeg', form_factor: 'wide', label: 'Calendario mensile' }
        ],
        shortcuts: [
          { name: 'Cosa esce stasera', url: '/?tab=oggi', icons: [{ src: 'pwa-192.png', sizes: '192x192' }] },
          { name: 'Dove lo butto?', url: '/?tab=rifiuti', icons: [{ src: 'pwa-192.png', sizes: '192x192' }] },
          { name: 'Divieti di sosta', url: '/?tab=sosta', icons: [{ src: 'pwa-192.png', sizes: '192x192' }] }
        ]
      }
    })
  ],
  server: {
    port: 4350,
    strictPort: true,
    host: true,
    proxy: { '/api': 'http://127.0.0.1:4351' }
  },
  preview: { port: 4350, strictPort: true, host: true, proxy: { '/api': 'http://127.0.0.1:4351' } }
});
