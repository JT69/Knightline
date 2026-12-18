import type { Color } from 'chess.js'
import type { TimeControl } from '../data/timeControls'

export type Clock = {
  whiteMs: number
  blackMs: number
  incrementMs: number
  active: Color | null
  running: boolean
  lastTick: number
  limited: boolean
}

export function createClock(control: TimeControl, active: Color | null): Clock {
  const limited = control.id !== 'unlimited'
  return {
    whiteMs: limited ? control.initialMs : 0,
    blackMs: limited ? control.initialMs : 0,
    incrementMs: control.incrementMs,
    active: limited ? active : null,
    running: limited && active !== null,
    lastTick: performance.now(),
    limited,
  }
}

export function tickClock(clock: Clock, now: number): { clock: Clock; flagged: Color | null } {
  if (!clock.running || !clock.active) return { clock, flagged: null }
  const delta = Math.max(0, now - clock.lastTick)
  const next = { ...clock, lastTick: now }
  if (clock.active === 'w') next.whiteMs -= delta
  else next.blackMs -= delta
  const remaining = clock.active === 'w' ? next.whiteMs : next.blackMs
  if (remaining <= 0) {
    if (clock.active === 'w') next.whiteMs = 0
    else next.blackMs = 0
    next.running = false
    return { clock: next, flagged: clock.active }
  }
  return { clock: next, flagged: null }
}

export function clockAfterMove(clock: Clock, mover: Color, nextTurn: Color, now: number): Clock {
  if (!clock.limited) return clock
  const ticked = tickClock({ ...clock, lastTick: clock.lastTick }, now).clock
  const next = { ...ticked, lastTick: now, active: nextTurn, running: true }
  if (mover === 'w') next.whiteMs += clock.incrementMs
  else next.blackMs += clock.incrementMs
  return next
}

export function stopClock(clock: Clock, now: number): Clock {
  const ticked = tickClock(clock, now).clock
  return { ...ticked, running: false }
}

export function pauseClock(clock: Clock, now: number): Clock {
  return stopClock(clock, now)
}

export function resumeClock(clock: Clock, now: number): Clock {
  if (!clock.limited || !clock.active) return { ...clock, running: false, lastTick: now }
  const remaining = clock.active === 'w' ? clock.whiteMs : clock.blackMs
  if (remaining <= 0) return { ...clock, running: false, lastTick: now }
  return { ...clock, running: true, lastTick: now }
}

export function formatClock(ms: number): string {
  const clamped = Math.max(0, ms)
  if (clamped < 20_000) {
    const seconds = clamped / 1000
    return seconds.toFixed(1)
  }
  const total = Math.ceil(clamped / 1000)
  const minutes = Math.floor(total / 60)
  const seconds = total % 60
  return `${minutes}:${String(seconds).padStart(2, '0')}`
}
