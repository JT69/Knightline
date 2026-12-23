import { BOTS } from '../data/bots'
import { PIECE_SETS } from '../data/pieceSets'
import { THEMES } from '../data/themes'
import { clampElo, DEFAULT_ELO } from './difficulty'
import { parseBoardView } from './boardView'
import type { PieceSetId, PlayMode, SavedGame, ThemeId, TimeControlId } from '../types'
import { START_FEN } from '../types'

const STORAGE_KEY = 'knightline-chess-v1'

const MODES: PlayMode[] = ['challenge', 'friendly', 'assisted']
const TIMES: TimeControlId[] = ['unlimited', '1+0', '3+2', '5+0', '10+0', '15+10']
const THEME_IDS: ThemeId[] = THEMES.map((theme) => theme.id)
const PIECE_IDS: PieceSetId[] = PIECE_SETS.map((set) => set.id)

function oneOf<T extends string>(value: unknown, options: readonly T[], fallback: T): T {
  return options.includes(value as T) ? (value as T) : fallback
}

function resolveBotId(savedId: unknown, elo: number): string {
  if (savedId === 'custom') return 'custom'
  if (typeof savedId === 'string' && BOTS.some((bot) => bot.id === savedId)) return savedId
  return BOTS.find((bot) => bot.elo === elo)?.id ?? 'custom'
}

export function loadSavedGame(): SavedGame | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as SavedGame
    if (!parsed || typeof parsed.startFen !== 'string' || !Array.isArray(parsed.moves)) {
      return null
    }
    const elo = clampElo(parsed.settings?.elo ?? DEFAULT_ELO)
    const botId = resolveBotId(parsed.settings?.botId, elo)
    return {
      startFen: parsed.startFen || START_FEN,
      moves: parsed.moves.filter((move) => typeof move === 'string'),
      playerColor: parsed.playerColor === 'b' ? 'b' : 'w',
      resigned: Boolean(parsed.resigned),
      settings: {
        elo,
        botId,
        playerSide: oneOf(parsed.settings?.playerSide, ['white', 'black', 'random'] as const, 'white'),
        orientation: parsed.settings?.orientation === 'black' ? 'black' : 'white',
        mode: oneOf(parsed.settings?.mode, MODES, 'friendly'),
        timeControl: oneOf(parsed.settings?.timeControl, TIMES, 'unlimited'),
        theme: oneOf(parsed.settings?.theme, THEME_IDS, 'walnut'),
        muted: Boolean(parsed.settings?.muted),
        pieceSet: oneOf(parsed.settings?.pieceSet, PIECE_IDS, 'classic'),
        keepAwake: parsed.settings?.keepAwake !== false,
        boardView: parseBoardView(parsed.settings?.boardView),
      },
      clock: parsed.clock
        ? {
            whiteMs: Number(parsed.clock.whiteMs) || 0,
            blackMs: Number(parsed.clock.blackMs) || 0,
            active: parsed.clock.active === 'b' ? 'b' : parsed.clock.active === 'w' ? 'w' : null,
          }
        : undefined,
      timeout:
        parsed.timeout === 'draw' || parsed.timeout === 'w' || parsed.timeout === 'b'
          ? parsed.timeout
          : null,
    }
  } catch {
    return null
  }
}

export function saveGame(game: SavedGame): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(game))
}
