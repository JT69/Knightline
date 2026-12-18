import type { SavedGame } from '../types'
import { DEFAULT_ELO, clampElo } from './difficulty'
import { START_FEN } from '../types'

const STORAGE_KEY = 'knightline-chess-v1'

export const DEFAULT_SETTINGS = {
  elo: DEFAULT_ELO,
  playerSide: 'white' as const,
  orientation: 'white' as const,
}

export function loadSavedGame(): SavedGame | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as SavedGame
    if (!parsed || typeof parsed.startFen !== 'string' || !Array.isArray(parsed.moves)) {
      return null
    }
    return {
      startFen: parsed.startFen || START_FEN,
      moves: parsed.moves.filter((move) => typeof move === 'string'),
      playerColor: parsed.playerColor === 'b' ? 'b' : 'w',
      resigned: Boolean(parsed.resigned),
      settings: {
        elo: clampElo(parsed.settings?.elo ?? DEFAULT_ELO),
        playerSide:
          parsed.settings?.playerSide === 'black' ||
          parsed.settings?.playerSide === 'random'
            ? parsed.settings.playerSide
            : 'white',
        orientation: parsed.settings?.orientation === 'black' ? 'black' : 'white',
      },
    }
  } catch {
    return null
  }
}

export function saveGame(game: SavedGame): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(game))
}
