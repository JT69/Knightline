export type LookId = 'day' | 'brass' | 'onyx'
export type Quality = 'high' | 'smooth'

export interface MarbleMaps {
  color: string
  normal: string
  rough: string
}

export interface Look {
  id: LookId
  name: string
  blurb: string
  lightMarble: string
  darkMarble: string
  whitePiece: string
  blackPiece: string
  hdri: string
  background: number
  fog: number
  exposure: number
  sunColor: number
  sunIntensity: number
  fillIntensity: number
  rimIntensity: number
  frame: 'stone' | 'brass' | 'onyx'
  frameColor: number
  grout: string
  polish: number
  pieceRoughness: number
  blackRoughness: number
  boardRoughness: number
  clearcoatRoughness: number
  pieceEnv: number
  blackEnv: number
  pieceClearcoat: number
  blackClearcoat: number
  whiteContrast: number
  blackContrast: number
  whitePivot: number
  blackPivot: number
  reflect: number
  lightLift: number
  darkLift: number
  whiteLift: number
  blackLift: number
  environment: number
}

export const LOOKS: Look[] = [
  {
    id: 'day',
    name: 'Day Marble',
    blurb: 'White and black marble in daylight, pale stone frame, high polish.',
    lightMarble: 'marble004',
    darkMarble: 'marble016',
    whitePiece: 'marble004',
    blackPiece: 'marble016',
    hdri: 'day.hdr',
    background: 0xd7e4f2,
    fog: 0xd7e4f2,
    exposure: 1.05,
    sunColor: 0xfff6ea,
    sunIntensity: 2.4,
    fillIntensity: 0.55,
    rimIntensity: 0.35,
    frame: 'stone',
    frameColor: 0xe7e1d6,
    grout: '#cfc6b8',
    polish: 0.08,
    pieceRoughness: 0.22,
    blackRoughness: 0.3,
    boardRoughness: 0.12,
    clearcoatRoughness: 0.08,
    pieceEnv: 0.42,
    blackEnv: 0.2,
    pieceClearcoat: 0.28,
    blackClearcoat: 0.16,
    whiteContrast: 1.45,
    blackContrast: 1.9,
    whitePivot: 0.78,
    blackPivot: 0.24,
    reflect: 0.34,
    lightLift: 1.04,
    darkLift: 1.18,
    whiteLift: 0.98,
    blackLift: 0.4,
    environment: 0.7,
  },
  {
    id: 'brass',
    name: 'Brass Court',
    blurb: 'Cream and green marble, brass frame, warmer and a little softer.',
    lightMarble: 'marble014',
    darkMarble: 'marble009',
    whitePiece: 'marble014',
    blackPiece: 'marble009',
    hdri: 'brass.hdr',
    background: 0x3a2c22,
    fog: 0x3a2c22,
    exposure: 1.12,
    sunColor: 0xffe2b8,
    sunIntensity: 2.1,
    fillIntensity: 0.7,
    rimIntensity: 0.55,
    frame: 'brass',
    frameColor: 0xc6a15a,
    grout: '#8a7040',
    polish: 0.16,
    pieceRoughness: 0.28,
    blackRoughness: 0.38,
    boardRoughness: 0.2,
    clearcoatRoughness: 0.12,
    pieceEnv: 0.4,
    blackEnv: 0.22,
    pieceClearcoat: 0.3,
    blackClearcoat: 0.1,
    whiteContrast: 1.4,
    blackContrast: 2.15,
    whitePivot: 0.74,
    blackPivot: 0.12,
    reflect: 0.32,
    lightLift: 1.08,
    darkLift: 1.85,
    whiteLift: 0.98,
    blackLift: 1.72,
    environment: 0.72,
  },
  {
    id: 'onyx',
    name: 'Onyx Studio',
    blurb: 'Grey and black marble under studio light, near-mirror polish, charcoal frame.',
    lightMarble: 'marble012',
    darkMarble: 'marble006',
    whitePiece: 'marble012',
    blackPiece: 'marble016',
    hdri: 'onyx.hdr',
    background: 0x1c1c20,
    fog: 0x1c1c20,
    exposure: 1.16,
    sunColor: 0xf2f4ff,
    sunIntensity: 2.35,
    fillIntensity: 0.72,
    rimIntensity: 1.05,
    frame: 'onyx',
    frameColor: 0x1a1a1c,
    grout: '#2a2a2e',
    polish: 0.05,
    pieceRoughness: 0.3,
    blackRoughness: 0.34,
    boardRoughness: 0.08,
    clearcoatRoughness: 0.12,
    pieceEnv: 0.4,
    blackEnv: 0.26,
    pieceClearcoat: 0.24,
    blackClearcoat: 0.18,
    whiteContrast: 1.4,
    blackContrast: 1.85,
    whitePivot: 0.64,
    blackPivot: 0.22,
    reflect: 0.55,
    lightLift: 1.28,
    darkLift: 1.7,
    whiteLift: 1.1,
    blackLift: 0.46,
    environment: 0.64,
  },
]

export function lookById(id: LookId): Look {
  const look = LOOKS.find((item) => item.id === id)
  if (!look) throw new Error(`Unknown look ${id}`)
  return look
}

export function marbleUrl(id: string, quality: Quality, kind: 'color' | 'normal' | 'rough'): string {
  const res = quality === 'high' && kind === 'color' ? '2k' : '1k'
  return `./assets/marble/${id}_${res}_${kind}.jpg`
}
