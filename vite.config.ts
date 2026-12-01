import { readFileSync } from 'node:fs'
import { defineConfig } from 'vite'
import { createPreset } from './src/presets'
import { warmTrails } from './src/timeline'

export default defineConfig(({isPreview}) => ({
  base: './',
  // Integrate Neptune's 160-year trail at build time so selecting the preset remains immediate.
  define: { __SOLAR_PRESET_TRAILS__: JSON.stringify(isPreview ? {} : warmTrails(createPreset('solar'), Infinity)) },
  build: { rollupOptions: { output: { manualChunks(id) { if (id.includes('/node_modules/three/')) return 'three' } } }, chunkSizeWarningLimit: 650, license: { fileName: 'docs/licenses/dependencies.md' } },
  worker: { format: 'es' },
  plugins: [{
    name: 'bundled-asset-notices',
    generateBundle() {
      for (const notice of ['sky.md','earth.md','planetary.md']) {
        this.emitFile({
          type: 'asset', fileName: 'docs/licenses/' + notice,
          source: readFileSync(new URL('./docs/' + notice, import.meta.url), 'utf8'),
        })
      }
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
}))
