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

  const pv = line.match(/\bpv\s+(\S+)/)
  return {
    depth: depthMatch ? Number(depthMatch[1]) : null,
    mate: mateMatch ? sign * Number(mateMatch[1]) : null,
    cp: cpMatch ? sign * Number(cpMatch[1]) : null,
    best: pv?.[1],
  }
}

export type SearchResult = {
  uci: string | null
  score: EngineScore
}

function uciFrom(line: string): string | null {
  const uci = line.split(/\s+/)[1]
  if (!uci || uci === '(none)') return null
  return uci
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
    budget?: { depth: number; movetime: number },
  ): Promise<SearchResult | null> {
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
    const depth = budget?.depth ?? limits.depth
    const movetime = budget?.movetime ?? limits.movetime
    const result = await this.runSearch(
      `go depth ${depth} movetime ${movetime}`,
      fen,
      onInfo,
    )
    if (id !== this.jobId) return null
    return result
  }

  async analyze(fen: string, onInfo?: InfoHandler): Promise<void> {
    await this.bestMove(fen, 16, 0, onInfo)
  }

  async bestMove(
    fen: string,
    depth: number,
    movetime: number,
    onInfo?: InfoHandler,
  ): Promise<SearchResult | null> {
    const id = ++this.jobId
    await this.readyPromise
    await this.haltSearch()
    if (id !== this.jobId) return null

    this.send('setoption name Skill Level value 20')
    this.send('setoption name UCI_LimitStrength value false')
    const limit = movetime > 0 ? ` movetime ${movetime}` : ''
    const result = await this.runSearch(`go depth ${depth}${limit}`, fen, onInfo)
    if (id !== this.jobId) return null
    return result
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
  ): Promise<SearchResult> {
    this.searching = true
    let score: EngineScore = { cp: null, mate: null, depth: null }
    const infoListener = (line: string) => {
      const parsed = parseInfo(line, fen)
      if (!parsed) return
      score = { ...score, ...parsed, best: parsed.best ?? score.best }
      onInfo?.(score)
    }
    this.listeners.add(infoListener)

    const bestPromise = new Promise<string>((resolve) => {
      this.searchWaiters.push(resolve)
    })

    this.send(`position fen ${fen}`)
    this.send(command)

    return bestPromise
      .then((line) => ({ uci: uciFrom(line), score }))
      .finally(() => {
        this.listeners.delete(infoListener)
      })
  }
}
