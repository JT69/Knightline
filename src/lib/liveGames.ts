import { supabase } from './supabaseClient'

export type LiveGame = {
  code: string
  white_name: string
  black_name: string
  move_number: number
  time_control: string
  started_at: string
}

export async function loadLiveGames(): Promise<LiveGame[]> {
  const { data, error } = await supabase.rpc('list_live_games')
  if (error) throw error
  if (!Array.isArray(data)) return []
  return data.flatMap((row) => {
    if (!row || typeof row !== 'object') return []
    const item = row as Partial<LiveGame>
    if (typeof item.code !== 'string') return []
    return [
      {
        code: item.code,
        white_name: typeof item.white_name === 'string' ? item.white_name : 'White',
        black_name: typeof item.black_name === 'string' ? item.black_name : 'Black',
        move_number: typeof item.move_number === 'number' ? item.move_number : 1,
        time_control: typeof item.time_control === 'string' ? item.time_control : 'Unlimited',
        started_at: typeof item.started_at === 'string' ? item.started_at : '',
      },
    ]
  })
}

export async function loadOnlineCapacity(): Promise<{ players: number; cap: number }> {
  const { data, error } = await supabase.rpc('online_capacity')
  if (error) throw error
  const row = data as { players?: number; cap?: number } | null
  return {
    players: typeof row?.players === 'number' ? row.players : 0,
    cap: typeof row?.cap === 'number' ? row.cap : 10,
  }
}

export async function heartbeatGame(code: string, secret: string, playerId: string): Promise<void> {
  const { error } = await supabase.rpc('heartbeat_chess_game', {
    p_code: code,
    p_secret: secret,
    p_player_id: playerId,
  })
  if (error) throw error
}
