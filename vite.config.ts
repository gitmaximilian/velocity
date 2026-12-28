import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { defineConfig, type Plugin } from 'vite';

function files(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? files(join(dir, e.name)) : [join(dir, e.name)]));
}

/** Writes sw.js with the exact list of files of this build. */
function serviceWorker(): Plugin {
  return {
    name: 'velocity-sw',
    apply: 'build',
    generateBundle(_o, bundle) {
      const pub = files('public')
        .map((f) => relative('public', f))
        // `_headers` is for the host and never served. One missing file and nothing is kept for offline
        .filter((f) => !/^[._]/.test(f));
      // Fonts for scripts the game never shows are fetched by nobody, so leave them out
      const built = Object.keys(bundle).filter((f) => f !== 'index.html' && !/vietnamese|latin-ext/.test(f));
      const list = ['./', ...built, ...pub];
      const hash = createHash('sha256').update(list.join());
      for (const f of pub) hash.update(readFileSync(join('public', f)));
      const page = bundle['index.html'];
      if (page?.type === 'asset') hash.update(page.source);
      const src = readFileSync('src/sw.js', 'utf8')
        .replace('__VERSION__', hash.digest('hex').slice(0, 12))
        .replace('__FILES__', JSON.stringify(list));
      this.emitFile({ type: 'asset', fileName: 'sw.js', source: src });
    },
  };
}

export default defineConfig({
  base: './',
  plugins: [serviceWorker()],
  server: { port: 5173, host: true, strictPort: false },
  build: {
    target: 'es2022',
    outDir: 'dist',
    sourcemap: false,
    chunkSizeWarningLimit: 760,
    rollupOptions: { output: { manualChunks: (id) => (id.includes('node_modules/three') ? 'three' : undefined) } },
  },
});
