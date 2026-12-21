import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';

// base './' so the build works from any path (preview hosts, sub-folders).
// The date the site was built, shown in the footer as "Last updated".
const BUILD_DATE = new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Europe/Brussels' });

// The HTML preload and the app must use the exact same URL. Keep the original
// public files available for older tabs and the release checks.
function cacheGameFiles(): Plugin {
  const paths = { game: 'data/game.json', world: 'data/world.json', profile: 'data/profile.json' };
  const assets = new Map<string, Buffer>();
  return {
    name: 'cache-game-files',
    config(_, { command }) {
      if (command === 'build') {
        for (const key of Object.keys(paths) as (keyof typeof paths)[]) {
          const source = readFileSync('public/' + paths[key]);
          const hash = createHash('sha256').update(source).digest('hex').slice(0, 20);
          paths[key] = `data/cache/${hash}/${key}.json`;
          assets.set(paths[key], source);
        }
      }
      return { define: { __GAME_FILES__: JSON.stringify(paths) } };
    },
    transformIndexHtml(html) {
      return html.replace('__GAME_PRELOAD__', paths.game);
    },
    generateBundle() {
      for (const [fileName, source] of assets) this.emitFile({ type: 'asset', fileName, source });
    },
  };
}

export default defineConfig({
  base: './',
  define: { __BUILD_DATE__: JSON.stringify(BUILD_DATE) },
  plugins: [react(), cacheGameFiles()],
  build: { target: 'es2022', assetsInlineLimit: 0 },
});
