import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import { copyFileSync, existsSync, mkdirSync, readdirSync, statSync } from 'fs';
import { join } from 'path';

// Plugin to copy public files excluding screenshots
const copyPublicPlugin = () => ({
  name: 'copy-public-safe',
  closeBundle() {
    const publicDir = 'public';
    const outDir = 'dist';

    if (!existsSync(publicDir)) return;

    const copyDir = (src: string, dest: string) => {
      if (!existsSync(dest)) {
        mkdirSync(dest, { recursive: true });
      }

      const entries = readdirSync(src);

      for (const entry of entries) {
        if (entry.includes('Screenshot') || entry.includes('screenshot') ||
            (entry.endsWith('.png') || entry.endsWith('.jpg') || entry.endsWith('.jpeg')) && entry !== 'promptgalerix-ultra-thumbnail.jpg') {

          continue;
        }

        const srcPath = join(src, entry);
        const destPath = join(dest, entry);

        if (statSync(srcPath).isDirectory()) {
          copyDir(srcPath, destPath);
        } else {
          copyFileSync(srcPath, destPath);
        }
      }
    };

    copyDir(publicDir, outDir);
  }
});

// https://vitejs.dev/config/
export default defineConfig({
  assetsInclude: ['**/*.PNG'],
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.png', 'pwa-192.png', 'pwa-512.png', 'promptgalerix-logo.svg', 'promptgalerix-thumbnail.svg', 'promptgalerix-ultra-thumbnail.jpg'],
      manifest: {
        name: 'PromptGalerix Ultra',
        short_name: 'PromptGalerix Ultra',
        description: 'AI Prompt Library untuk imej, video, VibeCode dan AI Music.',
        theme_color: '#2563eb',
        background_color: '#ffffff',
        display: 'standalone',
        orientation: 'any',
        scope: '/',
        start_url: '/',
        icons: [
          {
            src: '/promptgalerix-logo.svg',
            sizes: '192x192',
            type: 'image/svg+xml',
            purpose: 'any maskable',
          },
          {
            src: '/promptgalerix-logo.svg',
            sizes: '512x512',
            type: 'image/svg+xml',
            purpose: 'any maskable',
          },
        ],
        screenshots: [
          {
            src: '/promptgalerix-ultra-thumbnail.jpg',
            sizes: '1200x630',
            type: 'image/jpeg',
            // @ts-ignore - form_factor is valid PWA manifest field
            form_factor: 'wide',
          },
        ],
      },
      workbox: {
        maximumFileSizeToCacheInBytes: 8 * 1024 * 1024, // 8 MiB
        globPatterns: ['**/*.{js,css,html,ico,svg,webp}'],
        globIgnores: ['**/Gemini_Generated_Image*', '**/gemini_generated*', '**/screenshot*', '**/Screenshot*'],
        runtimeCaching: [
          {
            urlPattern: /^https:\/\/.*\.supabase\.co\/.*/i,
            handler: 'NetworkFirst',
            options: {
              cacheName: 'supabase-cache',
              expiration: {
                maxEntries: 50,
                maxAgeSeconds: 60 * 5, // 5 minutes
              },
              networkTimeoutSeconds: 10,
            },
          },
        ],
      },
      devOptions: {
        enabled: false,
      },
    }),
    copyPublicPlugin(),
  ],
  optimizeDeps: {
    exclude: ['lucide-react'],
  },
  publicDir: false,
});
