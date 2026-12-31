import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig({
  // Relative URLs, so the same build works at any address.
  base: './',
  // Shown in Settings, to tell whether a device already has the newest version.
  define: { __BUILT__: JSON.stringify(new Date().toISOString()) },
  build: { rollupOptions: { input: ['index.html', 'admin.html'] } },
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['icon.svg'],
      manifest: {
        name: 'AttendIT',
        short_name: 'AttendIT',
        description: 'Track college attendance class by class and know how many you can miss.',
        theme_color: '#3a2ba8',
        background_color: '#3a2ba8',
        display: 'standalone',
        start_url: './',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: { navigateFallbackDenylist: [/^\/(api|google|admin)/], globIgnores: ['admin.html', 'assets/admin-*', 'ocr/**', '**/*devanagari*'], globPatterns: ['**/*.{js,css,html,svg,png,woff2,mp3,wav,ogg,m4a}'] },
    }),
  ],
})
