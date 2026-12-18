import type { EngineScore } from '../types'
import { engineLimits } from './difficulty'
import { sideToMoveFromFen } from './chessUtils'

const ENGINE_SCRIPT = 'stockfish/stockfish-19-lite-single.js'

type InfoHandler = (score: EngineScore) => void

function engineUrl(): string {
  return `${import.meta.env.BASE_URL}${ENGINE_SCRIPT}`
}

function parseInfo(line: string, fen: string): EngineScore | null {
  if (!line.startsWith('info ') || !line.includes(' score ')) return null
  if (line.includes(' multipv ') && !line.includes(' multipv 1')) return null

  const depthMatch = line.match(/\bdepth (\d+)/)
  const mateMatch = line.match(/\bscore mate (-?\d+)/)
  const cpMatch = line.match(/\bscore cp (-?\d+)/)
  if (!mateMatch && !cpMatch) return null

  const stm = sideToMoveFromFen(fen)
  const sign = stm === 'w' ? 1 : -1

  return {
    depth: depthMatch ? Number(depthMatch[1]) : null,
    mate: mateMatch ? sign * Number(mateMatch[1]) : null,
    cp: cpMatch ? sign * Number(cpMatch[1]) : null,
  }
}

export class StockfishEngine {
  private worker: Worker
  private listeners = new Set<(line: string) => void>()
  private readyPromise: Promise<void>
  private jobId = 0
  private searching = false
  private searchWaiters: Array<(bestmove: string) => void> = []

  constructor() {
    this.worker = new Worker(engineUrl())
    this.worker.onmessage = (event: MessageEvent<unknown>) => {
      const payload = event.data
      const lines =
        typeof payload === 'string'
          ? payload.split('\n')
          : [String(payload)]
      for (const line of lines) {
        const trimmed = line.trim()
        if (!trimmed) continue
        if (trimmed.startsWith('bestmove')) {
          this.searching = false
          const waiters = this.searchWaiters
          this.searchWaiters = []
          for (const waiter of waiters) waiter(trimmed)
        }
        for (const listener of this.listeners) listener(trimmed)
      }
    }
    this.readyPromise = this.handshake()
    this.worker.onerror = (event) => {
      console.error('Stockfish worker error', event.message)
    }
  }

  ready(): Promise<void> {
    return this.readyPromise
  }

  terminate(): void {
    try {
      this.worker.postMessage('quit')
    } catch {
      // Worker may already be gone.
    }
    this.worker.terminate()
    this.listeners.clear()
    this.searchWaiters = []
  }

  async newGame(): Promise<void> {
    await this.readyPromise
    await this.haltSearch()
    this.send('ucinewgame')
    const readyOk = this.waitFor((line) => line === 'readyok')
    this.send('isready')
    await readyOk
  }

  async stop(): Promise<void> {
    this.jobId += 1
    await this.haltSearch()
  }

  async playMove(
    fen: string,
    elo: number,
    onInfo?: InfoHandler,
  ): Promise<string | null> {
    const id = ++this.jobId
    await this.readyPromise
    await this.haltSearch()
    if (id !== this.jobId) return null

    const limits = engineLimits(elo)
    this.send(`setoption name Skill Level value ${limits.skill}`)
    this.send(
      `setoption name UCI_LimitStrength value ${limits.limitStrength ? 'true' : 'false'}`,
    )
    if (limits.limitStrength) {
      this.send(`setoption name UCI_Elo value ${limits.elo}`)
    }
    this.send(`position fen ${fen}`)

    const best = await this.runSearch(
      `go depth ${limits.depth} movetime ${limits.movetime}`,
      fen,
      onInfo,
    )
    if (id !== this.jobId) return null
    return best
  }

  async analyze(fen: string, onInfo?: InfoHandler): Promise<void> {
    const id = ++this.jobId
    await this.readyPromise
    await this.haltSearch()
    if (id !== this.jobId) return

    this.send('setoption name Skill Level value 20')
    this.send('setoption name UCI_LimitStrength value false')
    this.send(`position fen ${fen}`)
    await this.runSearch('go depth 18', fen, onInfo)
  }

  private send(command: string): void {
    this.worker.postMessage(command)
  }

  private async handshake(): Promise<void> {
    const uciOk = this.waitFor((line) => line === 'uciok', 20000)
    this.send('uci')
    await uciOk
    this.send('setoption name Hash value 16')
    const readyOk = this.waitFor((line) => line === 'readyok', 20000)
    this.send('isready')
    await readyOk
  }

  private waitFor(
    predicate: (line: string) => boolean,
    timeoutMs = 15000,
  ): Promise<string> {
    return new Promise((resolve, reject) => {
      const timer = window.setTimeout(() => {
        this.listeners.delete(onLine)
        reject(new Error('Stockfish timed out'))
      }, timeoutMs)

      const onLine = (line: string) => {
        if (!predicate(line)) return
        window.clearTimeout(timer)
        this.listeners.delete(onLine)
        resolve(line)
      }

      this.listeners.add(onLine)
    })
  }

  private async haltSearch(): Promise<void> {
    if (!this.searching) return
    this.send('stop')
    await new Promise<string>((resolve) => {
      this.searchWaiters.push(resolve)
      window.setTimeout(() => resolve('bestmove (none)'), 4000)
    })
    this.searching = false
  }

  private runSearch(
    command: string,
    fen: string,
    onInfo?: InfoHandler,
  ): Promise<string> {
    this.searching = true
    const infoListener = (line: string) => {
      const parsed = parseInfo(line, fen)
      if (parsed) onInfo?.(parsed)
    }
    this.listeners.add(infoListener)

    const bestPromise = new Promise<string>((resolve) => {
      this.searchWaiters.push(resolve)
    })

    this.send(command)

    return bestPromise.finally(() => {
      this.listeners.delete(infoListener)
    })
  }
}
