import type { TimeControlId } from '../types'

export type TimeControl = {
  id: TimeControlId
  label: string
  group: string
  initialMs: number
  incrementMs: number
}

export const TIME_CONTROLS: TimeControl[] = [
  { id: 'unlimited', label: 'Unlimited', group: 'Casual', initialMs: 0, incrementMs: 0 },
  { id: '1+0', label: '1+0', group: 'Bullet', initialMs: 60_000, incrementMs: 0 },
  { id: '3+2', label: '3+2', group: 'Blitz', initialMs: 180_000, incrementMs: 2_000 },
  { id: '5+0', label: '5+0', group: 'Blitz', initialMs: 300_000, incrementMs: 0 },
  { id: '10+0', label: '10+0', group: 'Rapid', initialMs: 600_000, incrementMs: 0 },
  { id: '15+10', label: '15+10', group: 'Rapid', initialMs: 900_000, incrementMs: 10_000 },
]

export function timeControlById(id: TimeControlId): TimeControl {
  return TIME_CONTROLS.find((control) => control.id === id) ?? TIME_CONTROLS[0]
}
