type WakeLockSentinelLike = {
  released: boolean
  release: () => Promise<void>
  addEventListener?: (type: 'release', listener: () => void) => void
}

let sentinel: WakeLockSentinelLike | null = null
let wanted = false

async function acquire(): Promise<void> {
  if (!wanted || document.visibilityState === 'hidden') return
  if (sentinel && !sentinel.released) return
  sentinel = null
  const wakeLock = navigator.wakeLock
  if (!wakeLock?.request) return
  try {
    const next = (await wakeLock.request('screen')) as WakeLockSentinelLike
    if (!wanted) {
      await next.release().catch(() => undefined)
      return
    }
    sentinel = next
    next.addEventListener?.('release', () => {
      if (sentinel === next) sentinel = null
      if (wanted && document.visibilityState === 'visible') void acquire()
    })
  } catch {
    sentinel = null
  }
}

export async function setWakeLockWanted(next: boolean): Promise<void> {
  wanted = next
  if (!wanted) {
    const current = sentinel
    sentinel = null
    if (current && !current.released) {
      try {
        await current.release()
      } catch {
        // Unsupported or already released.
      }
    }
    return
  }
  await acquire()
}

export function bindWakeLockVisibility(): () => void {
  const onVisible = () => {
    if (document.visibilityState === 'visible') void acquire()
  }
  document.addEventListener('visibilitychange', onVisible)
  return () => document.removeEventListener('visibilitychange', onVisible)
}
