import * as THREE from 'three'
import type { WoodKind } from './woodMaterial'

type WoodMaps = { color: THREE.CanvasTexture; rough: THREE.CanvasTexture; normal: THREE.CanvasTexture }

const maps = new Map<WoodKind, WoodMaps>()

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
  return noise(x, y) * 0.55 + noise(x * 2.2, y * 2.2) * 0.3 + noise(x * 4.6, y * 4.6) * 0.15
}

function configure(texture: THREE.CanvasTexture, kind: WoodKind, color: boolean): THREE.CanvasTexture {
  if (color) texture.colorSpace = THREE.SRGBColorSpace
  texture.wrapS = THREE.RepeatWrapping
  texture.wrapT = THREE.RepeatWrapping
  texture.anisotropy = 8
  texture.repeat.set(kind === 'ivory' ? 2.2 : 2.6, kind === 'ivory' ? 3.1 : 3.4)
  return texture
}

function grainAt(kind: WoodKind, x: number, y: number): number {
  const ivory = kind === 'ivory'
  const u = x / 34
  const v = y / 34
  const warp = fbm(u * 0.42, v * 0.12) * 3.1
  const grain = Math.sin((u * 6.2 + warp * 4.2 + fbm(u * 1.1, v * 0.22) * 2.1) * Math.PI)
  const fine = Math.sin((u * 19 + warp * 6.2) * Math.PI)
  if (!ivory) return grain * 0.82 + fine * 0.3
  // Aged ivory keeps only faint growth lines. Strong stripes read as pale wood.
  const schreger = Math.sin((u * 1.6 + v * 5.2 + warp * 0.4) * Math.PI)
  return grain * 0.4 + fine * 0.1 + schreger * 0.16
}

function paint(kind: WoodKind): { color: HTMLCanvasElement; rough: HTMLCanvasElement; normal: HTMLCanvasElement } {
  const size = 512
  const color = document.createElement('canvas')
  const rough = document.createElement('canvas')
  const normal = document.createElement('canvas')
  color.width = rough.width = normal.width = size
  color.height = rough.height = normal.height = size
  const colorCtx = color.getContext('2d')
  const roughCtx = rough.getContext('2d')
  const normalCtx = normal.getContext('2d')
  if (!colorCtx || !roughCtx || !normalCtx) return { color, rough, normal }
  const colorImage = colorCtx.createImageData(size, size)
  const roughImage = roughCtx.createImageData(size, size)
  const normalImage = normalCtx.createImageData(size, size)
  const height = new Float32Array(size * size)
  const ivory = kind === 'ivory'
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const band = grainAt(kind, x, y)
      height[y * size + x] = band
      const i = (y * size + x) * 4
      if (ivory) {
        colorImage.data[i] = clamp(216 + band * 18)
        colorImage.data[i + 1] = clamp(186 + band * 14)
        colorImage.data[i + 2] = clamp(138 + band * 11)
        const r = clamp(22 + Math.abs(band) * 10)
        roughImage.data[i] = r
        roughImage.data[i + 1] = r
        roughImage.data[i + 2] = r
      } else {
        const lift = (band * 0.5 + 0.5) * 70
        colorImage.data[i] = clamp(4 + lift)
        colorImage.data[i + 1] = clamp(3 + lift * 0.52)
        colorImage.data[i + 2] = clamp(2 + lift * 0.28)
        const r = clamp(14 + Math.abs(band) * 34)
        roughImage.data[i] = r
        roughImage.data[i + 1] = r
        roughImage.data[i + 2] = r
      }
      colorImage.data[i + 3] = 255
      roughImage.data[i + 3] = 255
    }
  }
  const strength = ivory ? 0.38 : 3.1
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const left = height[y * size + ((x + size - 1) % size)]
      const right = height[y * size + ((x + 1) % size)]
      const up = height[((y + size - 1) % size) * size + x]
      const down = height[((y + 1) % size) * size + x]
      let nx = (left - right) * strength
      let ny = (up - down) * strength
      let nz = 1
      const len = Math.hypot(nx, ny, nz) || 1
      nx /= len
      ny /= len
      nz /= len
      const i = (y * size + x) * 4
      normalImage.data[i] = clamp((nx * 0.5 + 0.5) * 255)
      normalImage.data[i + 1] = clamp((ny * 0.5 + 0.5) * 255)
      normalImage.data[i + 2] = clamp((nz * 0.5 + 0.5) * 255)
      normalImage.data[i + 3] = 255
    }
  }
  colorCtx.putImageData(colorImage, 0, 0)
  roughCtx.putImageData(roughImage, 0, 0)
  normalCtx.putImageData(normalImage, 0, 0)
  return { color, rough, normal }
}

function clamp(value: number): number {
  return Math.max(0, Math.min(255, Math.round(value)))
}

export function woodMaps(kind: WoodKind): WoodMaps {
  const hit = maps.get(kind)
  if (hit) return hit
  const painted = paint(kind)
  const next = {
    color: configure(new THREE.CanvasTexture(painted.color), kind, true),
    rough: configure(new THREE.CanvasTexture(painted.rough), kind, false),
    normal: configure(new THREE.CanvasTexture(painted.normal), kind, false),
  }
  maps.set(kind, next)
  return next
}

export function disposeWoodMaps(): void {
  for (const entry of maps.values()) {
    entry.color.dispose()
    entry.rough.dispose()
    entry.normal.dispose()
  }
  maps.clear()
}
