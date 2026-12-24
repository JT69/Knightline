import { supabase } from './supabaseClient'
import { loadIdentity, saveIdentity } from './identity'
import { loadNicknames, replaceNicknames, type NicknameMap } from './nicknames'
import { isPieceSetId } from '../data/pieceSets'
import { isThemeId } from '../data/themes'
import { isBoardViewId, parseBoardView } from './boardView'
import type { GameSettings } from '../types'

export type AccountState = {
  userId: string | null
  email: string | null
}

export async function currentAccount(): Promise<AccountState> {
  const { data } = await supabase.auth.getSession()
  return {
    userId: data.session?.user.id ?? null,
    email: data.session?.user.email ?? null,
  }
}

export async function signUp(email: string, password: string): Promise<'confirm' | 'signed-in'> {
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: { emailRedirectTo: window.location.origin },
  })
  if (error) throw error
  if (!data.session) return 'confirm'
  await carryLocalIntoAccount()
  return 'signed-in'
}

export async function signIn(email: string, password: string): Promise<void> {
  const { error } = await supabase.auth.signInWithPassword({ email, password })
  if (error) throw error
  await carryLocalIntoAccount()
}

export async function signOut(): Promise<void> {
  const { error } = await supabase.auth.signOut()
  if (error) throw error
}

export async function requestPasswordReset(email: string): Promise<void> {
  const { error } = await supabase.auth.resetPasswordForEmail(email, {
    redirectTo: window.location.origin,
  })
  if (error) throw error
}

export async function updatePassword(password: string): Promise<void> {
  const { error } = await supabase.auth.updateUser({ password })
  if (error) throw error
}

const FINISHED_KEY = 'knightline-finished-v1'

export type FinishedGame = {
  code: string
  result: string | null
  result_reason: string | null
  pgn: string
  opponent_name: string
}

export function rememberFinishedGame(game: FinishedGame): void {
  const current = loadFinishedGames().filter((item) => item.code !== game.code)
  current.unshift(game)
  localStorage.setItem(FINISHED_KEY, JSON.stringify(current.slice(0, 40)))
}

export function loadFinishedGames(): FinishedGame[] {
  try {
    const parsed = JSON.parse(localStorage.getItem(FINISHED_KEY) || '[]') as FinishedGame[]
    return Array.isArray(parsed) ? parsed.filter((item) => item && typeof item.code === 'string') : []
  } catch {
    return []
  }
}

function preferencesFrom(value: unknown): Partial<GameSettings> | null {
  if (!value || typeof value !== 'object') return null
  const raw = value as Record<string, unknown>
  const next: Partial<GameSettings> = {}
  if (typeof raw.theme === 'string' && isThemeId(raw.theme)) next.theme = raw.theme
  if (typeof raw.pieceSet === 'string' && isPieceSetId(raw.pieceSet)) next.pieceSet = raw.pieceSet
  if (raw.boardView === 'crystal' || isBoardViewId(raw.boardView)) next.boardView = parseBoardView(raw.boardView)
  if (typeof raw.keepAwake === 'boolean') next.keepAwake = raw.keepAwake
  if (typeof raw.muted === 'boolean') next.muted = raw.muted
  if (raw.mode === 'challenge' || raw.mode === 'friendly' || raw.mode === 'assisted') next.mode = raw.mode
  return Object.keys(next).length ? next : null
}

export async function loadAccountPreferences(): Promise<{
  displayName: string | null
  preferences: Partial<GameSettings> | null
} | null> {
  const account = await currentAccount()
  if (!account.userId) return null
  const { data } = await supabase.from('profiles').select('display_name, preferences').eq('id', account.userId).maybeSingle()
  if (!data) return null
  return {
    displayName: typeof data.display_name === 'string' && data.display_name ? data.display_name : null,
    preferences: preferencesFrom(data.preferences),
  }
}

export async function carryLocalIntoAccount(settings?: GameSettings, displayName?: string): Promise<void> {
  const account = await currentAccount()
  if (!account.userId) return
  const identity = loadIdentity()
  const localName = (displayName ?? identity.name).trim()
  const { data: profile } = await supabase.from('profiles').select('display_name, preferences').eq('id', account.userId).maybeSingle()
  const remoteName = typeof profile?.display_name === 'string' ? profile.display_name : ''
  const remotePrefs = preferencesFrom(profile?.preferences)
  if (!remoteName && localName) {
    await supabase.from('profiles').upsert({
      id: account.userId,
      display_name: localName,
      preferences: remotePrefs ?? (settings
        ? {
            theme: settings.theme,
            pieceSet: settings.pieceSet,
            boardView: settings.boardView,
            keepAwake: settings.keepAwake,
            muted: settings.muted,
            mode: settings.mode,
          }
        : {}),
    })
  } else if (remoteName && remoteName !== identity.name) {
    saveIdentity({ ...identity, name: remoteName })
  }
  if (!remotePrefs && settings) {
    await saveAccountPreferences(settings, remoteName || localName)
  }

  const finished = loadFinishedGames()
  if (finished.length) {
    await supabase.from('player_games').upsert(
      finished.map((game) => ({
        user_id: account.userId,
        code: game.code,
        result: game.result,
        result_reason: game.result_reason,
        pgn: game.pgn,
        opponent_name: game.opponent_name,
      })),
    )
  }

  const local = loadNicknames()
  const { data: remoteNicknames } = await supabase.from('opponent_nicknames').select('opponent_key, nickname')
  const merged: NicknameMap = { ...local }
  for (const row of remoteNicknames ?? []) {
    if (typeof row.opponent_key === 'string' && typeof row.nickname === 'string' && !merged[row.opponent_key]) {
      merged[row.opponent_key] = row.nickname
    }
  }
  replaceNicknames(merged)
  const rows = Object.entries(merged).map(([opponent_key, nickname]) => ({
    user_id: account.userId,
    opponent_key,
    nickname,
  }))
  if (rows.length) await supabase.from('opponent_nicknames').upsert(rows)
}

export async function saveAccountPreferences(settings: GameSettings, displayName: string): Promise<void> {
  const account = await currentAccount()
  if (!account.userId) return
  await supabase.from('profiles').upsert({
    id: account.userId,
    display_name: displayName,
    preferences: {
      theme: settings.theme,
      pieceSet: settings.pieceSet,
      boardView: settings.boardView,
      keepAwake: settings.keepAwake,
      muted: settings.muted,
      mode: settings.mode,
    },
    updated_at: new Date().toISOString(),
  })
}

export async function saveAccountGame(game: FinishedGame): Promise<void> {
  rememberFinishedGame(game)
  const account = await currentAccount()
  if (!account.userId) return
  await supabase.from('player_games').upsert({
    user_id: account.userId,
    code: game.code,
    result: game.result,
    result_reason: game.result_reason,
    pgn: game.pgn,
    opponent_name: game.opponent_name,
  })
}

export async function saveDisplayName(displayName: string): Promise<void> {
  const account = await currentAccount()
  if (!account.userId) return
  const { data } = await supabase.from('profiles').select('preferences').eq('id', account.userId).maybeSingle()
  await supabase.from('profiles').upsert({
    id: account.userId,
    display_name: displayName.trim().slice(0, 24),
    preferences: data?.preferences ?? {},
    updated_at: new Date().toISOString(),
  })
}

export async function saveAccountNickname(opponentKey: string, nickname: string): Promise<void> {
  const account = await currentAccount()
  if (!account.userId || !opponentKey) return
  await supabase.from('opponent_nicknames').upsert({
    user_id: account.userId,
    opponent_key: opponentKey,
    nickname: nickname.trim().slice(0, 24),
  })
}

export async function loadAccountGames(): Promise<Array<{ code: string; result: string | null; opponent_name: string }>> {
  const account = await currentAccount()
  if (!account.userId) return []
  const { data, error } = await supabase
    .from('player_games')
    .select('code, result, opponent_name')
    .order('played_at', { ascending: false })
    .limit(20)
  if (error) throw error
  return (data ?? []) as Array<{ code: string; result: string | null; opponent_name: string }>
}
