export type SoundKind = 'move' | 'capture' | 'castle' | 'check' | 'promotion' | 'start' | 'end'

type Tone = { freq: number; at: number; dur: number; type?: OscillatorType; gain?: number }

const PATTERNS: Record<SoundKind, Tone[]> = {
  move: [{ freq: 620, at: 0, dur: 0.06, type: 'triangle', gain: 0.05 }],
  capture: [{ freq: 220, at: 0, dur: 0.09, type: 'square', gain: 0.04 }],
  castle: [
    { freq: 520, at: 0, dur: 0.06, type: 'triangle', gain: 0.05 },
    { freq: 680, at: 0.07, dur: 0.07, type: 'triangle', gain: 0.05 },
  ],
  check: [{ freq: 880, at: 0, dur: 0.12, type: 'sine', gain: 0.06 }],
  promotion: [
    { freq: 523, at: 0, dur: 0.07, type: 'triangle', gain: 0.05 },
    { freq: 659, at: 0.07, dur: 0.07, type: 'triangle', gain: 0.05 },
    { freq: 784, at: 0.14, dur: 0.1, type: 'triangle', gain: 0.05 },
  ],
  start: [
    { freq: 392, at: 0, dur: 0.08, type: 'sine', gain: 0.05 },
    { freq: 523, at: 0.09, dur: 0.12, type: 'sine', gain: 0.05 },
  ],
  end: [
    { freq: 494, at: 0, dur: 0.1, type: 'sine', gain: 0.05 },
    { freq: 370, at: 0.11, dur: 0.16, type: 'sine', gain: 0.05 },
  ],
}

let audio: AudioContext | null = null

function context(): AudioContext | null {
  const Ctx = window.AudioContext
  if (!Ctx) return null
  if (!audio) audio = new Ctx()
  if (audio.state === 'suspended') void audio.resume()
  return audio
}

export function unlockAudio(): void {
  context()
}

export function playSound(kind: SoundKind, muted: boolean): void {
  if (muted) return
  const ctx = context()
  if (!ctx) return
  const now = ctx.currentTime
  for (const tone of PATTERNS[kind]) {
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    osc.type = tone.type ?? 'sine'
    osc.frequency.setValueAtTime(tone.freq, now + tone.at)
    gain.gain.setValueAtTime(0.0001, now + tone.at)
    gain.gain.exponentialRampToValueAtTime(tone.gain ?? 0.05, now + tone.at + 0.01)
    gain.gain.exponentialRampToValueAtTime(0.0001, now + tone.at + tone.dur)
    osc.connect(gain)
    gain.connect(ctx.destination)
    osc.start(now + tone.at)
    osc.stop(now + tone.at + tone.dur + 0.02)
  }
}
