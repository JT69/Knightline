import { copyFileSync, mkdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const sourceDir = join(root, 'node_modules', 'stockfish', 'bin')
const destDir = join(root, 'public', 'stockfish')
const files = ['stockfish-19-lite-single.js', 'stockfish-19-lite-single.wasm']

mkdirSync(destDir, { recursive: true })

for (const file of files) {
  copyFileSync(join(sourceDir, file), join(destDir, file))
}

console.log(`Copied Stockfish lite single-threaded engine to ${destDir}`)
