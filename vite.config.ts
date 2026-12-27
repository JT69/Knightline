import { existsSync, readdirSync, unlinkSync } from 'node:fs'
import { resolve } from 'node:path'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { CRYSTAL_ENABLED } from './src/lib/boardView.ts'

function hideCrystalFromRelease() {
  return {
    name: 'hide-crystal-from-release',
    closeBundle() {
      if (CRYSTAL_ENABLED) return
      const dist = resolve('dist')
      const thumb = resolve(dist, 'boards/thumb-crystal.svg')
      if (existsSync(thumb)) unlinkSync(thumb)
      const assets = resolve(dist, 'assets')
      if (!existsSync(assets)) return
      for (const name of readdirSync(assets)) {
        if (/crystal|facetCrystal/i.test(name)) unlinkSync(resolve(assets, name))
      }
    },
  }
}

export default defineConfig({
  plugins: [react(), hideCrystalFromRelease()],
  build: {
    sourcemap: false,
  },
  server: {
    host: true,
    port: 5173,
  },
  preview: {
    host: true,
    port: 4173,
  },
})
