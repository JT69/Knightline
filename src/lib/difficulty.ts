export const MIN_ELO = 400
export const MAX_ELO = 2400
export const DEFAULT_ELO = 1200
export const NATIVE_ELO_FLOOR = 1320

export type EngineLimits = {
  limitStrength: boolean
  skill: number
  elo: number
  depth: number
  movetime: number
}

export function clampElo(elo: number): number {
  return Math.min(MAX_ELO, Math.max(MIN_ELO, Math.round(elo)))
}

export function difficultyLabel(elo: number): string {
  if (elo < 800) return 'Beginner'
  if (elo < 1200) return 'Casual'
  if (elo < 1600) return 'Club'
  if (elo < 2000) return 'Strong club'
  return 'Master'
}

export function engineLimits(elo: number): EngineLimits {
  const rating = clampElo(elo)

  if (rating < NATIVE_ELO_FLOOR) {
    const t = (rating - MIN_ELO) / (NATIVE_ELO_FLOOR - MIN_ELO)
    return {
      limitStrength: false,
      skill: Math.round(t * 8),
      elo: NATIVE_ELO_FLOOR,
      depth: Math.max(1, Math.round(1 + t * 7)),
      movetime: Math.round(70 + t * 330),
    }
  }

  if (rating >= MAX_ELO) {
    return {
      limitStrength: false,
      skill: 20,
      elo: 2400,
      depth: 18,
      movetime: 1400,
    }
  }

  const t = (rating - NATIVE_ELO_FLOOR) / (MAX_ELO - NATIVE_ELO_FLOOR)
  return {
    limitStrength: true,
    skill: 20,
    elo: rating,
    depth: Math.round(10 + t * 7),
    movetime: Math.round(420 + t * 900),
  }
}
