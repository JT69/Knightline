export const ROOM_FULL_MESSAGE = 'The online room is full. Try again shortly or play a bot.'

export function friendlyOnlineError(cause: unknown, fallback: string): string {
  const message =
    cause instanceof Error
      ? cause.message
      : typeof cause === 'string'
        ? cause
        : cause && typeof cause === 'object' && 'message' in cause && typeof cause.message === 'string'
          ? cause.message
          : ''
  if (message.includes('online room is full')) return ROOM_FULL_MESSAGE
  if (message.includes('Too many requests')) return 'Too many requests. Try again shortly.'
  if (message.includes('sign in')) return 'Sign in to continue.'
  return message || fallback
}

export function capacityLabel(players: number, cap = 10): string {
  const safe = Math.max(0, Math.min(cap, Math.floor(players)))
  return `${safe}/${cap}`
}
