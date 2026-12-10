import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { VitePWA } from 'vite-plugin-pwa';

const basePath = process.env.VITE_BASE_PATH || '/';

export default defineConfig({
  base: basePath,
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['icon.svg'],
      manifest: {
        name: 'GearDex — ตรวจเช็คอุปกรณ์สตูดิโอ',
        short_name: 'GearDex',
        description:
          'Mobile-native PWA สำหรับตรวจเช็คอุปกรณ์ถ่ายภาพและสตูดิโอ พร้อมระบบยืนยัน IP',
        theme_color: '#3CA99B',
        background_color: '#F0FAF3',
        display: 'standalone',
        orientation: 'portrait',
        start_url: basePath,
        scope: basePath,
        icons: [
          {
            src: 'icon.svg',
            sizes: 'any',
            type: 'image/svg+xml',
            purpose: 'any maskable',
          },
        ],
      },
      workbox: {
        importScripts: ['sw-push.js'],
        globPatterns: ['**/*.{js,css,html,ico,png,jpg,svg,woff2}'],
      },
    }),
  ],
  build: {
    rollupOptions: {
      output: {
        manualChunks: {
          'vendor-supabase': ['@supabase/supabase-js'],
          'vendor-qr': ['html5-qrcode', 'qrcode'],
          'vendor-datepicker': ['react-day-picker', 'date-fns'],
          'vendor-icons': ['@phosphor-icons/react'],
        },
      },
    },
  },
});
