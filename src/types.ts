import type { Color, PieceSymbol, Square } from 'chess.js'

export type PlayerSide = 'white' | 'black' | 'random'
export type BoardOrientation = 'white' | 'black'
export type PromotionPiece = 'q' | 'r' | 'b' | 'n'

export type GameSettings = {
  elo: number
  playerSide: PlayerSide
  orientation: BoardOrientation
}

export type SavedGame = {
  startFen: string
  moves: string[]
  playerColor: Color
  resigned: boolean
  settings: GameSettings
}

export type EngineScore = {
  cp: number | null
  mate: number | null
  depth: number | null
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
