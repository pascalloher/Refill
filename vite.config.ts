import { execSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

function git(args: string): string {
  try { return execSync(`git ${args}`, { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim(); } catch { return ''; }
}

const build = {
  version: process.env.APP_VERSION || `${JSON.parse(readFileSync('package.json', 'utf8')).version}-dev`,
  channel: process.env.APP_CHANNEL || 'local',
  commit: git('rev-parse --short=12 HEAD') || 'unknown',
  commitTime: git('log -1 --format=%cI') || null,
  dirty: git('status --porcelain') !== '',
  buildTime: new Date().toISOString()
};

function versionFile(): Plugin {
  return {
    name: 'refill-version-file',
    apply: 'build',
    generateBundle() {
      this.emitFile({ type: 'asset', fileName: 'version.json', source: JSON.stringify(build) });
    }
  };
}

// Tests laufen mit derselben Content-Security-Policy wie live, ergänzt um die lokalen Emulatoren
function testHeaders(): Record<string, string> {
  const hosting = JSON.parse(readFileSync('firebase.json', 'utf8')).hosting;
  const policy: string = hosting.headers[0].headers.find((h: { key: string }) => h.key === 'Content-Security-Policy').value;
  return {
    'Content-Security-Policy': policy
      .replace('connect-src', 'connect-src http://127.0.0.1:*').replace('img-src', 'img-src http://127.0.0.1:*').replace('; upgrade-insecure-requests', '')
  };
}

export default defineConfig({
  preview: { headers: process.env.E2E ? testHeaders() : {} },
  define: { __BUILD__: JSON.stringify(build) },
  plugins: [
    react(),
    versionFile(),
    VitePWA({
      registerType: 'prompt',
      injectRegister: false,
      includeAssets: ['icon.svg'],
      manifest: {
        name: 'Refill',
        short_name: 'Refill',
        description: 'Getränke erfassen im Verein',
        lang: 'de-CH',
        theme_color: '#141414',
        background_color: '#F5F3F0',
        display: 'standalone',
        start_url: '/',
        icons: [
          { src: '/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: '/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: '/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' }
        ]
      },
      workbox: {
        navigateFallback: '/index.html',
        navigateFallbackDenylist: [/^\/version\.json$/, /^\/__\//],
        globPatterns: ['**/*.{js,css,html,svg,png,woff2}'],
        cleanupOutdatedCaches: true
      }
    })
  ]
});
