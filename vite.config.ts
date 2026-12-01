import { readFileSync } from 'node:fs'
import { defineConfig } from 'vite'

export default defineConfig({
  base: './',
  build: { chunkSizeWarningLimit: 650, license: { fileName: 'docs/licenses/dependencies.md' } },
  worker: { format: 'es' },
  plugins: [{
    name: 'bundled-asset-notices',
    generateBundle() {
      this.emitFile({
        type: 'asset', fileName: 'docs/licenses/sky.md',
        source: readFileSync(new URL('./docs/sky.md', import.meta.url), 'utf8'),
      })
      for (const [filename, source] of [
        ['dm-sans', '@fontsource-variable/dm-sans'],
        ['ibm-plex-mono', '@fontsource/ibm-plex-mono'],
      ]) {
        this.emitFile({
          type: 'asset',
          fileName: 'docs/licenses/' + filename + '.txt',
          source: readFileSync(new URL('./node_modules/' + source + '/LICENSE', import.meta.url), 'utf8'),
        })
      }
    },
  }],
})
