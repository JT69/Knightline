const KEY = 'knightline-nicknames-v1'

export type NicknameMap = Record<string, string>

export function loadNicknames(): NicknameMap {
  try {
    const parsed = JSON.parse(localStorage.getItem(KEY) || '{}') as NicknameMap
    return parsed && typeof parsed === 'object' ? parsed : {}
  } catch {
    return {}
  }
}

export function saveNickname(opponentKey: string, nickname: string): NicknameMap {
  const next = loadNicknames()
  const trimmed = nickname.trim().slice(0, 24)
  if (!opponentKey) return next
  if (trimmed) next[opponentKey] = trimmed
  else delete next[opponentKey]
  localStorage.setItem(KEY, JSON.stringify(next))
  return next
}

export function replaceNicknames(map: NicknameMap): void {
  localStorage.setItem(KEY, JSON.stringify(map))
}
