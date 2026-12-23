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
  boardRoughness: number
  clearcoatRoughness: number
  pieceEnv: number
  pieceClearcoat: number
  reflect: number
  lightLift: number
  darkLift: number
  whiteLift: number
  blackLift: number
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
    pieceRoughness: 0.2,
    boardRoughness: 0.12,
    clearcoatRoughness: 0.06,
    pieceEnv: 0.48,
    pieceClearcoat: 0.34,
    reflect: 0.34,
    lightLift: 1.04,
    darkLift: 1.18,
    whiteLift: 0.98,
    blackLift: 1.42,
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
    pieceRoughness: 0.26,
    boardRoughness: 0.2,
    clearcoatRoughness: 0.12,
    pieceEnv: 0.42,
    pieceClearcoat: 0.36,
    reflect: 0.32,
    lightLift: 1.08,
    darkLift: 1.85,
    whiteLift: 0.96,
    blackLift: 1.48,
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
    exposure: 1.12,
    sunColor: 0xf2f4ff,
    sunIntensity: 2.2,
    fillIntensity: 0.45,
    rimIntensity: 0.7,
    frame: 'onyx',
    frameColor: 0x1a1a1c,
    grout: '#2a2a2e',
    polish: 0.05,
    pieceRoughness: 0.28,
    boardRoughness: 0.08,
    clearcoatRoughness: 0.1,
    pieceEnv: 0.28,
    pieceClearcoat: 0.3,
    reflect: 0.55,
    lightLift: 1.28,
    darkLift: 1.7,
    whiteLift: 1.08,
    blackLift: 1.78,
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
