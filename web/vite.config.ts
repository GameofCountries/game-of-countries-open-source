import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { HOME_TITLE, PAGES } from './src/lib/address.ts';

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

// One page per challenge, so a link opens it directly and previews its own title and text.
// Each is the homepage with those lines replaced. Cloudflare serves exports.html at /exports.
function challengePages(): Plugin {
  return {
    name: 'challenge-pages',
    enforce: 'post',
    generateBundle: {
      order: 'post',
      handler(_, bundle) {
        const home = bundle['index.html'];
        if (home?.type !== 'asset') throw new Error('The homepage is missing from the build');
        const html = String(home.source);
        const find = (pattern: RegExp) => html.match(pattern)?.[1] ?? '';
        const description = find(/<meta name="description" content="([^"]+)"/);
        const shareTitle = find(/<meta property="og:title" content="([^"]+)"/);
        for (const page of Object.values(PAGES)) {
          let source = html;
          const swap = (from: string, to: string, times: number) => {
            const parts = source.split(from);
            if (!from || parts.length !== times + 1) throw new Error(`index.html should contain this ${times} times: ${from}`);
            source = parts.join(to);
          };
          swap(`<title>${HOME_TITLE}</title>`, `<title>${page.title}</title>`, 1);
          // The two sharing titles, then the description and its two sharing copies.
          swap(shareTitle, page.title, 2);
          swap(description, page.description, 3);
          this.emitFile({ type: 'asset', fileName: page.path + '.html', source });
        }
      },
    },
  };
}

export default defineConfig({
  base: './',
  define: { __BUILD_DATE__: JSON.stringify(BUILD_DATE) },
  plugins: [react(), cacheGameFiles(), challengePages()],
  build: { target: 'es2022', assetsInlineLimit: 0 },
});
