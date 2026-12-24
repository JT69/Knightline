/** Procedural walnut. Squares crop different windows of one plank, so the grain does not repeat. */

function hash(n: number): number {
  const x = Math.sin(n * 127.1) * 43758.5453
  return x - Math.floor(x)
}

function noise(x: number, y: number): number {
  const x0 = Math.floor(x)
  const y0 = Math.floor(y)
  const fx = x - x0
  const fy = y - y0
  const sx = fx * fx * (3 - 2 * fx)
  const sy = fy * fy * (3 - 2 * fy)
  const n00 = hash(x0 * 19.1 + y0 * 47.7)
  const n10 = hash((x0 + 1) * 19.1 + y0 * 47.7)
  const n01 = hash(x0 * 19.1 + (y0 + 1) * 47.7)
  const n11 = hash((x0 + 1) * 19.1 + (y0 + 1) * 47.7)
  return n00 + (n10 - n00) * sx + (n01 - n00) * sy + (n00 - n10 - n01 + n11) * sx * sy
}

function fbm(x: number, y: number): number {
  return noise(x, y) * 0.52 + noise(x * 2.05, y * 2.05) * 0.3 + noise(x * 4.2, y * 4.2) * 0.18
}

function walnutTone(u: number, v: number, dark: boolean): [number, number, number] {
  const warp = fbm(u * 0.85, v * 0.22) * 2.4
  const figure = Math.sin((v * 0.55 + fbm(u * 0.4, v * 0.18) * 2.2) * Math.PI) * 0.55
  const flow = u + warp + figure
  const late = Math.pow(Math.abs(Math.sin((flow * 5.6 + fbm(flow * 1.4, v * 0.35) * 1.8) * Math.PI)), 0.72)
  const fine = Math.sin((flow * 18 + warp * 6) * Math.PI) * 0.22
  const pore = fbm(u * 18, v * 8)
  const blotch = fbm(u * 0.7, v * 0.45)
  const band = late * 0.78 + fine + (pore - 0.5) * 0.2 + (blotch - 0.5) * 0.16
  if (dark) {
    return [46 + band * 42, 24 + band * 22, 12 + band * 12]
  }
  return [206 + band * 28, 158 + band * 22, 96 + band * 16]
}

const sheets = new Map<string, HTMLCanvasElement>()

function walnutSheet(dark: boolean): HTMLCanvasElement {
  const key = dark ? 'dark' : 'light'
  const hit = sheets.get(key)
  if (hit) return hit
  const size = 1024
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const ctx = canvas.getContext('2d')
  if (!ctx) return canvas
  const image = ctx.createImageData(size, size)
  for (let py = 0; py < size; py++) {
    for (let px = 0; px < size; px++) {
      const [r, g, b] = walnutTone(px / 160, py / 160, dark)
      const i = (py * size + px) * 4
      image.data[i] = r
      image.data[i + 1] = g
      image.data[i + 2] = b
      image.data[i + 3] = 255
    }
  }
  ctx.putImageData(image, 0, 0)
  sheets.set(key, canvas)
  return canvas
}

export function walnutCrop(file: number, rank: number, sheetSize = 1024, window = 280): { sx: number; sy: number; flip: boolean; turn: number } {
  return {
    sx: (file * 173 + rank * 97 + 40) % (sheetSize - window),
    sy: (rank * 151 + file * 61 + 24) % (sheetSize - window),
    flip: (file * 3 + rank * 5) % 2 === 1,
    turn: (file * 2 + rank * 3) % 4,
  }
}

export function paintWalnutSquare(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  cell: number,
  dark: boolean,
  file: number,
  rank: number,
): void {
  const sheet = walnutSheet(dark)
  const crop = walnutCrop(file, rank, sheet.width)
  ctx.save()
  ctx.beginPath()
  ctx.rect(x, y, cell, cell)
  ctx.clip()
  ctx.translate(x + cell / 2, y + cell / 2)
  if (crop.turn) ctx.rotate((crop.turn * Math.PI) / 2)
  if (crop.flip) ctx.scale(-1, 1)
  ctx.drawImage(sheet, crop.sx, crop.sy, 280, 280, -cell / 2, -cell / 2, cell, cell)
  ctx.restore()
}

export function disposeWalnutSheets(): void {
  sheets.clear()
}
