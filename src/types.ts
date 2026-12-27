import type { Color, PieceSymbol, Square } from 'chess.js'

export type PlayerSide = 'white' | 'black' | 'random'
export type BoardOrientation = 'white' | 'black'
export type PromotionPiece = 'q' | 'r' | 'b' | 'n'
export type PlayMode = 'challenge' | 'friendly' | 'assisted'
export type TimeControlId = 'unlimited' | '1+0' | '3+2' | '5+0' | '10+0' | '15+10'
export type ThemeId =
  | 'classic'
  | 'walnut'
  | 'slate'
  | 'ocean'
  | 'rose'
  | 'forest'
  | 'midnight'
  | 'sand'
  | 'maple'
  | 'darkoak'
  | 'marble'
  | 'ink'
export type PieceSetId = 'classic' | 'line' | 'bold' | 'flat' | 'traditional'
export type BoardViewId = '3d' | 'ebony' | 'crystal' | 'jade' | 'flat'
export type MoveQuality = 'Book' | 'Best' | 'Good' | 'Inaccuracy' | 'Mistake' | 'Blunder'

export type GameSettings = {
  elo: number
  botId: string
  playerSide: PlayerSide
  orientation: BoardOrientation
  mode: PlayMode
  timeControl: TimeControlId
  theme: ThemeId
  muted: boolean
  pieceSet: PieceSetId
  keepAwake: boolean
  boardView: BoardViewId
}

export type SavedClock = {
  whiteMs: number
  blackMs: number
  active: Color | null
}

export type TimeoutResult = Color | 'draw'

export type SavedGame = {
  startFen: string
  moves: string[]
  playerColor: Color
  resigned: boolean
  settings: GameSettings
  clock?: SavedClock
  timeout?: TimeoutResult | null
}

export type EngineScore = {
  cp: number | null
  mate: number | null
  depth: number | null
  best?: string
}

export type LastMove = {
  from: Square
  to: Square
}

export type PendingPromotion = {
  from: Square
  to: Square
}

export type CapturedPiece = {
  type: PieceSymbol
  color: Color
}

export const START_FEN =
  'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'
