import * as THREE from 'three'
import { fetchAsset, marbleUrl } from './assetLoad'

/** Photographic walnut. Each square crops a different window so the grain does not repeat. */

type WalnutPhotos = {
  light: HTMLImageElement
  dark: HTMLImageElement
}

type FrameMaps = {
  map: THREE.Texture
  roughnessMap: THREE.Texture
  normalMap: THREE.Texture
}

let photos: WalnutPhotos | null = null
let frameMaps: FrameMaps | null = null
let loading: Promise<void> | null = null

async function loadImage(path: string): Promise<HTMLImageElement> {
  const bytes = await fetchAsset(marbleUrl(path))
  const url = URL.createObjectURL(new Blob([bytes]))
  try {
    const image = new Image()
    image.src = url
    await image.decode()
    return image
  } finally {
    URL.revokeObjectURL(url)
  }
}

async function loadTexture(path: string, color: boolean): Promise<THREE.Texture> {
  const image = await loadImage(path)
  const texture = new THREE.Texture(image)
  if (color) texture.colorSpace = THREE.SRGBColorSpace
  texture.wrapS = THREE.RepeatWrapping
  texture.wrapT = THREE.RepeatWrapping
  texture.anisotropy = 8
  texture.needsUpdate = true
  return texture
}

export async function loadWalnutAssets(): Promise<void> {
  if (photos && frameMaps) return
  if (loading) return loading
  loading = (async () => {
    const [light, dark, map, roughnessMap, normalMap] = await Promise.all([
      loadImage('maps/walnut_light_diff_1k.jpg'),
      loadImage('maps/walnut_dark_diff_1k.jpg'),
      loadTexture('maps/walnut_frame_diff_1k.jpg', true),
      loadTexture('maps/walnut_frame_rough_1k.jpg', false),
      loadTexture('maps/walnut_frame_nor_1k.jpg', false),
    ])
    photos = { light, dark }
    map.repeat.set(1.35, 1.35)
    roughnessMap.repeat.set(1.35, 1.35)
    normalMap.repeat.set(1.35, 1.35)
    frameMaps = { map, roughnessMap, normalMap }
  })()
  try {
    await loading
  } finally {
    loading = null
  }
}

export function walnutFrameMaps(): FrameMaps {
  if (!frameMaps) throw new Error('Walnut maps are not loaded')
  return frameMaps
}

export function walnutCrop(file: number, rank: number, sheetSize = 1024, window = 300): { sx: number; sy: number; flip: boolean; turn: number } {
  return {
    sx: (file * 173 + rank * 97 + 40) % (sheetSize - window),
    sy: (rank * 151 + file * 61 + 24) % (sheetSize - window),
    flip: (file * 3 + rank * 5) % 2 === 1,
    // Straight grain, varied by crop and an occasional quarter turn.
    turn: (file + rank * 2) % 4 === 0 ? 1 : 0,
  }
}

function gradeSquare(data: Uint8ClampedArray, dark: boolean, file: number, rank: number): void {
  // The sheets already carry the photographed walnut colour. A small lift keeps
  // neighbouring squares from looking like the same stamp. Light squares are
  // pulled toward walnut sapwood so they stay lighter than the heartwood
  // without reading as pale maple or orange pine.
  const shift = ((file * 5 + rank * 3) % 7) - 3
  const lift = dark ? shift * 1.1 : shift * 1.3
  for (let i = 0; i < data.length; i += 4) {
    let r = data[i] + lift
    let g = data[i + 1] + lift * 0.96
    let b = data[i + 2] + lift * 0.9
    if (!dark) {
      // The light sheet photographs warm. Keep the grain and the walnut brown,
      // and pull the red down so a lit square stays sapwood instead of orange pine.
      // Between the earlier orange pine and the later cold grey. Keep walnut
      // sapwood: warm red and green, and hold the blue down so the square stays wood.
      r = r * 0.98 + 6
      g = g * 0.90 + 2
      b = b * 0.74 - 2
    } else {
      // Keep the heartwood deep, and hold the photographed brown so the
      // squares do not flatten into grey.
      r = r * 0.96
      g = g * 0.94
      b = b * 0.92
    }
    data[i] = Math.max(0, Math.min(255, r))
    data[i + 1] = Math.max(0, Math.min(255, g))
    data[i + 2] = Math.max(0, Math.min(255, b))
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
  const sheet = dark ? photos?.dark : photos?.light
  ctx.save()
  ctx.beginPath()
  ctx.rect(x, y, cell, cell)
  ctx.clip()
  if (!sheet) {
    ctx.fillStyle = dark ? '#4e2e1c' : '#b08e6c'
    ctx.fillRect(x, y, cell, cell)
    ctx.restore()
    return
  }
  const crop = walnutCrop(file, rank, sheet.width)
  const tile = document.createElement('canvas')
  tile.width = Math.max(2, Math.round(cell))
  tile.height = tile.width
  const tileCtx = tile.getContext('2d')
  if (!tileCtx) {
    ctx.restore()
    return
  }
  tileCtx.translate(tile.width / 2, tile.height / 2)
  if (crop.turn) tileCtx.rotate((crop.turn * Math.PI) / 2)
  if (crop.flip) tileCtx.scale(-1, 1)
  tileCtx.drawImage(sheet, crop.sx, crop.sy, 300, 300, -tile.width / 2, -tile.height / 2, tile.width, tile.height)
  const pixels = tileCtx.getImageData(0, 0, tile.width, tile.height)
  gradeSquare(pixels.data, dark, file, rank)
  tileCtx.putImageData(pixels, 0, 0)
  ctx.drawImage(tile, x, y, cell, cell)
  ctx.restore()
}

export function disposeWalnutSheets(): void {
  photos = null
  if (!frameMaps) return
  frameMaps.map.dispose()
  frameMaps.roughnessMap.dispose()
  frameMaps.normalMap.dispose()
  frameMaps = null
}
