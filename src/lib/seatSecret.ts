const PREFIX = 'knightline-seat-'

export function randomSecret(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(18))
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('')
}

export function loadSeatSecret(code: string, fallback: string): string {
  return localStorage.getItem(PREFIX + code) || fallback
}

export function saveSeatSecret(code: string, secret: string): void {
  localStorage.setItem(PREFIX + code, secret)
}

export function loadPlayerId(): string {
  const key = 'knightline-player-id-v1'
  const existing = localStorage.getItem(key)
  if (existing && existing.length >= 8) return existing
  const created = randomSecret()
  localStorage.setItem(key, created)
  return created
}
