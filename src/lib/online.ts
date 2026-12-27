import { Chess, type Color } from 'chess.js'
import { timeControlById } from '../data/timeControls'
import type { TimeControlId } from '../types'
import { opposite, winsLine } from './chessUtils'
import { pgnFromSans } from './historyFormat'
import { supabase } from './supabaseClient'

export type OnlineStatus = 'waiting' | 'active' | 'finished' | 'abandoned'
export type OnlineResult = '1-0' | '0-1' | '1/2-1/2'
export type Seat = 'w' | 'b' | 'spectator'

export type OnlineMove = {
  san: string
  from: string
  to: string
  promotion?: string
  by: Color
  playedAt: string
}

export type ChessGameRow = {
  id: string
  code: string
  status: OnlineStatus
  fen: string
  pgn: string
  moves: OnlineMove[]
  turn: Color
  time_control_label: string
  initial_ms: number | null
  increment_ms: number
  white_time_ms: number | null
  black_time_ms: number | null
  last_move_at: string | null
  white_name: string
  black_name: string
  white_player_id: string | null
  black_player_id: string | null
  allow_hints: boolean
  seat: Seat
  creator_color_pref: 'w' | 'b' | 'random'
  result: OnlineResult | null
  result_reason: string | null
  draw_offer_by: Color | null
  rematch_code: string | null
  version: number
  created_at: string
  updated_at: string
}

const CODE_CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789'

export function randomRoomCode(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(6))
  return Array.from(bytes, (byte) => CODE_CHARS[byte % CODE_CHARS.length]).join('')
}

export function seatOf(game: ChessGameRow, _secret?: string): Seat {
  return game.seat === 'w' || game.seat === 'b' ? game.seat : 'spectator'
}

export function displayName(name: string, fallback: string): string {
  const trimmed = name.trim().slice(0, 24)
  return trimmed || fallback
}

function asMove(value: unknown): OnlineMove | null {
  if (!value || typeof value !== 'object') return null
  const move = value as Partial<OnlineMove>
  if (typeof move.san !== 'string' || typeof move.from !== 'string' || typeof move.to !== 'string') return null
  if (move.by !== 'w' && move.by !== 'b') return null
  return {
    san: move.san,
    from: move.from,
    to: move.to,
    promotion: typeof move.promotion === 'string' ? move.promotion : undefined,
    by: move.by,
    playedAt: typeof move.playedAt === 'string' ? move.playedAt : new Date().toISOString(),
  }
}

export function asGame(value: unknown): ChessGameRow | null {
  if (!value || typeof value !== 'object') return null
  const row = value as Partial<ChessGameRow>
  if (typeof row.id !== 'string' || typeof row.code !== 'string' || typeof row.fen !== 'string') return null
  if (row.status !== 'waiting' && row.status !== 'active' && row.status !== 'finished' && row.status !== 'abandoned') {
    return null
  }
  if (row.turn !== 'w' && row.turn !== 'b') return null
  const moves = Array.isArray(row.moves) ? row.moves.map(asMove).filter((move) => move !== null) : []
  return {
    id: row.id,
    code: row.code,
    status: row.status,
    fen: row.fen,
    pgn: typeof row.pgn === 'string' ? row.pgn : '',
    moves,
    turn: row.turn,
    time_control_label: typeof row.time_control_label === 'string' ? row.time_control_label : 'Unlimited',
    initial_ms: typeof row.initial_ms === 'number' ? row.initial_ms : null,
    increment_ms: typeof row.increment_ms === 'number' ? row.increment_ms : 0,
    white_time_ms: typeof row.white_time_ms === 'number' ? row.white_time_ms : null,
    black_time_ms: typeof row.black_time_ms === 'number' ? row.black_time_ms : null,
    last_move_at: typeof row.last_move_at === 'string' ? row.last_move_at : null,
    white_name: typeof row.white_name === 'string' ? row.white_name : 'White',
    black_name: typeof row.black_name === 'string' ? row.black_name : 'Black',
    white_player_id: typeof row.white_player_id === 'string' ? row.white_player_id : null,
    black_player_id: typeof row.black_player_id === 'string' ? row.black_player_id : null,
    allow_hints: row.allow_hints === true,
    seat: row.seat === 'w' || row.seat === 'b' ? row.seat : 'spectator',
    creator_color_pref:
      row.creator_color_pref === 'w' || row.creator_color_pref === 'b' ? row.creator_color_pref : 'random',
    result: row.result === '1-0' || row.result === '0-1' || row.result === '1/2-1/2' ? row.result : null,
    result_reason: typeof row.result_reason === 'string' ? row.result_reason : null,
    draw_offer_by: row.draw_offer_by === 'w' || row.draw_offer_by === 'b' ? row.draw_offer_by : null,
    rematch_code: typeof row.rematch_code === 'string' ? row.rematch_code : null,
    version: typeof row.version === 'number' ? row.version : 0,
    created_at: typeof row.created_at === 'string' ? row.created_at : '',
    updated_at: typeof row.updated_at === 'string' ? row.updated_at : '',
  }
}

export async function fetchGame(code: string, secret?: string | null): Promise<ChessGameRow | null> {
  const { data, error } = await supabase.rpc('get_chess_game', {
    p_code: code,
    p_secret: secret ?? null,
  })
  if (error) throw error
  return asGame(data)
}

async function writeGame(game: ChessGameRow, secret: string, patch: Record<string, unknown>): Promise<ChessGameRow | null> {
  const { data, error } = await supabase.rpc('update_chess_game', {
    p_code: game.code,
    p_secret: secret,
    p_version: game.version,
    p_patch: patch,
  })
  if (error) throw error
  return asGame(data)
}

export async function createOnlineGame(input: {
  name: string
  secret: string
  playerId: string
  timeControl: TimeControlId
  side: 'w' | 'b' | 'random'
  allowHints: boolean
}): Promise<ChessGameRow> {
  const control = timeControlById(input.timeControl)
  const limited = control.id !== 'unlimited'

  for (let attempt = 0; attempt < 5; attempt += 1) {
    const code = randomRoomCode()
    const { data, error } = await supabase.rpc('create_chess_game', {
      p_code: code,
      p_secret: input.secret,
      p_player_id: input.playerId,
      p_name: input.name,
      p_side: input.side,
      p_time_label: control.label,
      p_initial_ms: limited ? control.initialMs : null,
      p_increment_ms: limited ? control.incrementMs : 0,
      p_allow_hints: input.allowHints,
    })
    if (!error) {
      const game = asGame(data)
      if (!game) throw new Error('Game could not be created')
      return game
    }
    if (error.code !== '23505' && !error.message.includes('duplicate')) throw error
  }
  throw new Error('Could not create a room code')
}

export async function claimSeat(
  game: ChessGameRow,
  secret: string,
  name: string,
  playerId: string,
): Promise<ChessGameRow | null> {
  if (game.seat === 'w' || game.seat === 'b') return game
  if (game.status !== 'waiting') return game
  const { data, error } = await supabase.rpc('claim_chess_seat', {
    p_code: game.code,
    p_secret: secret,
    p_player_id: playerId,
    p_name: name,
  })
  if (error) throw error
  return asGame(data)
}

function opponentCanMate(game: Chess, flagged: Color): boolean {
  const opponent = opposite(flagged)
  let minors = 0
  for (const row of game.board()) {
    for (const cell of row) {
      if (!cell || cell.color !== opponent || cell.type === 'k') continue
      if (cell.type === 'p' || cell.type === 'r' || cell.type === 'q') return true
      minors += 1
    }
  }
  return minors >= 2
}

function finishFromChess(chess: Chess): { result: OnlineResult; reason: string } | null {
  if (chess.isCheckmate()) {
    return { result: chess.turn() === 'w' ? '0-1' : '1-0', reason: 'checkmate' }
  }
  if (chess.isStalemate()) return { result: '1/2-1/2', reason: 'stalemate' }
  if (chess.isThreefoldRepetition()) return { result: '1/2-1/2', reason: 'threefold' }
  if (chess.isDrawByFiftyMoves()) return { result: '1/2-1/2', reason: 'fifty_move' }
  if (chess.isInsufficientMaterial()) return { result: '1/2-1/2', reason: 'insufficient_material' }
  if (chess.isDraw()) return { result: '1/2-1/2', reason: 'draw_agreement' }
  return null
}

export function remainingMs(game: ChessGameRow, now: number): { white: number | null; black: number | null } {
  if (game.initial_ms == null || game.white_time_ms == null || game.black_time_ms == null) {
    return { white: null, black: null }
  }
  let white = game.white_time_ms
  let black = game.black_time_ms
  if (game.status === 'active' && game.last_move_at) {
    const elapsed = Math.max(0, now - Date.parse(game.last_move_at))
    if (game.turn === 'w') white -= elapsed
    else black -= elapsed
  }
  return { white, black }
}

function timedPatch(game: ChessGameRow, mover: Color, now: number): Record<string, unknown> | 'flag' {
  if (game.initial_ms == null || game.white_time_ms == null || game.black_time_ms == null) {
    return { last_move_at: new Date(now).toISOString() }
  }
  let white = game.white_time_ms
  let black = game.black_time_ms
  if (game.last_move_at) {
    const elapsed = Math.max(0, now - Date.parse(game.last_move_at))
    const left = (mover === 'w' ? white : black) - elapsed
    if (left <= 0) return 'flag'
    if (mover === 'w') white = left
    else black = left
  }
  if (mover === 'w') white += game.increment_ms
  else black += game.increment_ms
  return {
    white_time_ms: white,
    black_time_ms: black,
    last_move_at: new Date(now).toISOString(),
  }
}

export async function submitMove(
  game: ChessGameRow,
  token: string,
  from: string,
  to: string,
  promotion?: string,
): Promise<ChessGameRow | null> {
  const seat = seatOf(game, token)
  if (seat === 'spectator' || game.status !== 'active' || game.turn !== seat) return game
  const chess = new Chess(game.fen)
  const mover = chess.turn()
  const now = Date.now()
  const clocks = timedPatch(game, mover, now)
  if (clocks === 'flag') return flagGame(game, mover, token)
  let played
  try {
    played = chess.move({ from, to, promotion })
  } catch {
    return game
  }
  const record: OnlineMove = {
    san: played.san,
    from: played.from,
    to: played.to,
    promotion: played.promotion,
    by: mover,
    playedAt: new Date(now).toISOString(),
  }
  const finished = finishFromChess(chess)
  return writeGame(game, token, {
    fen: chess.fen(),
    pgn: pgnFromSans([...game.moves.map((item) => item.san), record.san]),
    moves: [...game.moves, record],
    turn: chess.turn(),
    draw_offer_by: null,
    ...clocks,
    ...(finished
      ? { status: 'finished', result: finished.result, result_reason: finished.reason }
      : {}),
  })
}

export async function flagGame(game: ChessGameRow, flagged: Color, secret: string): Promise<ChessGameRow | null> {
  if (game.status !== 'active') return game
  const chess = new Chess(game.fen)
  const draw = !opponentCanMate(chess, flagged)
  return writeGame(game, secret, {
    status: 'finished',
    result: draw ? '1/2-1/2' : flagged === 'w' ? '0-1' : '1-0',
    result_reason: draw ? 'insufficient_material' : 'timeout',
    white_time_ms: flagged === 'w' && game.white_time_ms != null ? 0 : game.white_time_ms,
    black_time_ms: flagged === 'b' && game.black_time_ms != null ? 0 : game.black_time_ms,
    draw_offer_by: null,
  })
}

export async function resignGame(game: ChessGameRow, token: string): Promise<ChessGameRow | null> {
  const seat = seatOf(game, token)
  if (seat === 'spectator' || (game.status !== 'active' && game.status !== 'waiting')) return game
  return writeGame(game, token, {
    status: 'finished',
    result: seat === 'w' ? '0-1' : '1-0',
    result_reason: 'resign',
    draw_offer_by: null,
  })
}

export async function offerDraw(game: ChessGameRow, token: string): Promise<ChessGameRow | null> {
  const seat = seatOf(game, token)
  if (seat === 'spectator' || game.status !== 'active') return game
  return writeGame(game, token, { draw_offer_by: seat })
}

export async function answerDraw(game: ChessGameRow, token: string, accept: boolean): Promise<ChessGameRow | null> {
  const seat = seatOf(game, token)
  if (seat === 'spectator' || game.status !== 'active' || !game.draw_offer_by || game.draw_offer_by === seat) {
    return game
  }
  if (!accept) return writeGame(game, token, { draw_offer_by: null })
  return writeGame(game, token, {
    status: 'finished',
    result: '1/2-1/2',
    result_reason: 'draw_agreement',
    draw_offer_by: null,
  })
}

export async function createRematch(
  game: ChessGameRow,
  secret: string,
  name: string,
  playerId: string,
  nextSecret: string,
): Promise<ChessGameRow | null> {
  if (game.rematch_code) return fetchGame(game.rematch_code, nextSecret)
  const seat = seatOf(game)
  if (seat === 'spectator') return null
  const swapped: Color = seat === 'w' ? 'b' : 'w'
  const control = timeControlById(
    (['unlimited', '1+0', '3+2', '5+0', '10+0', '15+10'] as const).find(
      (id) => timeControlById(id).label === game.time_control_label,
    ) ?? 'unlimited',
  )
  const created = await createOnlineGame({
    name,
    secret: nextSecret,
    playerId,
    timeControl: control.id,
    side: swapped,
    allowHints: game.allow_hints,
  })
  const linked = await writeGame(game, secret, { rematch_code: created.code })
  if (!linked) {
    const fresh = await fetchGame(game.code, secret)
    if (fresh?.rematch_code) return fetchGame(fresh.rematch_code, nextSecret)
    return created
  }
  return created
}

export function resultCopy(game: ChessGameRow): string {
  const winner =
    game.result === '1-0' ? winsLine(game.white_name) : game.result === '0-1' ? winsLine(game.black_name) : 'Draw'
  const reason: Record<string, string> = {
    checkmate: 'checkmate',
    resign: 'resignation',
    timeout: 'time',
    draw_agreement: 'agreement',
    stalemate: 'stalemate',
    threefold: 'threefold repetition',
    fifty_move: '50-move rule',
    insufficient_material: 'insufficient material',
  }
  const detail = game.result_reason ? reason[game.result_reason] ?? game.result_reason : ''
  return detail ? `${winner} · ${detail}` : winner
}
