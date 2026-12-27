import { supabase } from './supabaseClient'
import { HISTORY_PAGE_SIZE, openingFromPgn, type HistoryGame } from './historyFormat'

export type { HistoryGame }
export { HISTORY_PAGE_SIZE, historyResultLabel, openingFromPgn } from './historyFormat'

export async function loadHistoryPage(page: number): Promise<{ games: HistoryGame[]; total: number }> {
  const from = Math.max(0, page) * HISTORY_PAGE_SIZE
  const to = from + HISTORY_PAGE_SIZE - 1
  const { data, error, count } = await supabase
    .from('player_games')
    .select('code, result, result_reason, pgn, opponent_name, played_at, kind, move_count, opening, player_color', {
      count: 'exact',
    })
    .order('played_at', { ascending: false })
    .range(from, to)
  if (error) throw error
  const games = (data ?? []).map((row) => ({
    code: String(row.code),
    result: typeof row.result === 'string' ? row.result : null,
    result_reason: typeof row.result_reason === 'string' ? row.result_reason : null,
    pgn: typeof row.pgn === 'string' ? row.pgn : '',
    opponent_name: typeof row.opponent_name === 'string' ? row.opponent_name : 'Opponent',
    played_at: typeof row.played_at === 'string' ? row.played_at : '',
    kind: row.kind === 'bot' ? 'bot' : 'online',
    move_count: typeof row.move_count === 'number' ? row.move_count : 0,
    opening: typeof row.opening === 'string' && row.opening ? row.opening : openingFromPgn(String(row.pgn ?? '')),
    player_color: row.player_color === 'w' || row.player_color === 'b' ? row.player_color : null,
  })) satisfies HistoryGame[]
  return { games, total: count ?? games.length }
}

export async function saveBotGame(input: {
  code: string
  result: string | null
  resultReason: string | null
  pgn: string
  opponentName: string
  moveCount: number
  opening: string | null
  playerColor: 'w' | 'b'
}): Promise<void> {
  const { error } = await supabase.rpc('save_bot_game', {
    p_code: input.code,
    p_result: input.result,
    p_result_reason: input.resultReason,
    p_pgn: input.pgn,
    p_opponent_name: input.opponentName,
    p_move_count: input.moveCount,
    p_opening: input.opening,
    p_player_color: input.playerColor,
  })
  if (error) throw error
}

export function newBotGameCode(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(5))
  return `B${Array.from(bytes, (byte) => (byte % 36).toString(36).toUpperCase()).join('')}`
}
