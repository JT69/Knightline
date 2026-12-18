const PLAYER_KEY = 'knightline-player-v1'
const ONLINE_KEY = 'knightline-online-v1'

export type PlayerIdentity = {
  token: string
  name: string
}

function randomToken(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(18))
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('')
}

export function loadIdentity(): PlayerIdentity {
  try {
    const raw = localStorage.getItem(PLAYER_KEY)
    if (raw) {
      const parsed = JSON.parse(raw) as PlayerIdentity
      if (parsed && typeof parsed.token === 'string' && parsed.token.length >= 8) {
        return { token: parsed.token, name: typeof parsed.name === 'string' ? parsed.name : '' }
      }
    }
  } catch {
    // Fall through to a fresh identity.
  }
  const created = { token: randomToken(), name: '' }
  localStorage.setItem(PLAYER_KEY, JSON.stringify(created))
  return created
}

export function saveIdentity(identity: PlayerIdentity): void {
  localStorage.setItem(PLAYER_KEY, JSON.stringify(identity))
}

export function loadOnlineCode(): string | null {
  const code = localStorage.getItem(ONLINE_KEY) ?? ''
  return /^[A-Z0-9]{6}$/.test(code) ? code : null
}

export function saveOnlineCode(code: string | null): void {
  if (code) localStorage.setItem(ONLINE_KEY, code)
  else localStorage.removeItem(ONLINE_KEY)
}

export function gameCodeFromLocation(): string | null {
  const raw = new URLSearchParams(window.location.search).get('game')?.toUpperCase() ?? ''
  return /^[A-Z0-9]{6}$/.test(raw) ? raw : null
}

export function setGameUrl(code: string | null): void {
  const url = new URL(window.location.href)
  if (code) url.searchParams.set('game', code)
  else url.searchParams.delete('game')
  const next = `${url.pathname}${url.search}${url.hash}`
  if (`${window.location.pathname}${window.location.search}${window.location.hash}` === next) return
  window.history.pushState({}, '', next)
}

export function inviteUrl(code: string): string {
  const url = new URL(window.location.href)
  url.search = ''
  url.searchParams.set('game', code)
  return url.toString()
}
