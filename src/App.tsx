import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { Chess, type Color, type Square } from 'chess.js'
import { Chessboard } from 'react-chessboard'
import { CapturedPieces } from './components/CapturedPieces'
import { EvalBar } from './components/EvalBar'
import { ImportExportModal } from './components/ImportExportModal'
import { MoveHistory } from './components/MoveHistory'
import { PromotionDialog } from './components/PromotionDialog'
import { isPromotionMove, legalTargets, parseUciMove } from './lib/chessUtils'
import {
  DEFAULT_ELO,
  MAX_ELO,
  MIN_ELO,
  clampElo,
  difficultyLabel,
} from './lib/difficulty'
import { StockfishEngine } from './lib/engine'
import { takeSnapshot } from './lib/snapshot'
import { loadSavedGame, saveGame } from './lib/storage'
import {
  START_FEN,
  type BoardOrientation,
  type EngineScore,
  type PendingPromotion,
  type PlayerSide,
  type PromotionPiece,
} from './types'

const EMPTY_SCORE: EngineScore = { cp: 0, mate: null, depth: null }

function pickColor(side: PlayerSide): Color {
  if (side === 'black') return 'b'
  if (side === 'random') return Math.random() < 0.5 ? 'w' : 'b'
  return 'w'
}

function orientationFor(color: Color): BoardOrientation {
  return color === 'w' ? 'white' : 'black'
}

function restoreGame(): {
  game: Chess
  startFen: string
  playerColor: Color
  resigned: boolean
  elo: number
  playerSide: PlayerSide
  orientation: BoardOrientation
} {
  const saved = loadSavedGame()
  const game = new Chess()

  if (!saved) {
    return {
      game,
      startFen: START_FEN,
      playerColor: 'w',
      resigned: false,
      elo: DEFAULT_ELO,
      playerSide: 'white',
      orientation: 'white',
    }
  }

  try {
    game.load(saved.startFen)
    for (const san of saved.moves) {
      game.move(san)
    }
    return {
      game,
      startFen: saved.startFen,
      playerColor: saved.playerColor,
      resigned: saved.resigned,
      elo: saved.settings.elo,
      playerSide: saved.settings.playerSide,
      orientation: saved.settings.orientation,
    }
  } catch {
    game.reset()
    return {
      game,
      startFen: START_FEN,
      playerColor: saved.playerColor,
      resigned: false,
      elo: saved.settings.elo,
      playerSide: saved.settings.playerSide,
      orientation: saved.settings.orientation,
    }
  }
}

export default function App() {
  const restored = useMemo(() => restoreGame(), [])
  const gameRef = useRef(restored.game)
  const startFenRef = useRef(restored.startFen)
  const engineRef = useRef<StockfishEngine | null>(null)
  const thinkingToken = useRef(0)

  const [snapshot, setSnapshot] = useState(() =>
    takeSnapshot(restored.game, restored.resigned, restored.playerColor),
  )
  const [playerColor, setPlayerColor] = useState<Color>(restored.playerColor)
  const [playerSide, setPlayerSide] = useState<PlayerSide>(restored.playerSide)
  const [orientation, setOrientation] = useState<BoardOrientation>(restored.orientation)
  const [elo, setElo] = useState(restored.elo)
  const [resigned, setResigned] = useState(restored.resigned)
  const [selected, setSelected] = useState<Square | null>(null)
  const [destinations, setDestinations] = useState<Square[]>([])
  const [pendingPromotion, setPendingPromotion] = useState<PendingPromotion | null>(null)
  const [engineReady, setEngineReady] = useState(false)
  const [engineError, setEngineError] = useState<string | null>(null)
  const [thinking, setThinking] = useState(false)
  const [score, setScore] = useState<EngineScore>(EMPTY_SCORE)
  const [importOpen, setImportOpen] = useState(false)
  const boardFrameRef = useRef<HTMLDivElement | null>(null)

  const playerTurn =
    !snapshot.status.over && snapshot.turn === playerColor && !thinking
  const turnLabel = thinking
    ? 'AI thinking...'
    : snapshot.status.over
      ? `${snapshot.status.headline} — ${snapshot.status.detail}`
      : snapshot.inCheck
        ? 'Check — your move'
        : snapshot.turn === playerColor
          ? 'Your move'
          : 'Waiting'

  const publish = useCallback(
    (nextResigned = resigned, nextPlayer = playerColor) => {
      setSnapshot(takeSnapshot(gameRef.current, nextResigned, nextPlayer))
      setSelected(null)
      setDestinations([])
    },
    [playerColor, resigned],
  )

  useEffect(() => {
    saveGame({
      startFen: startFenRef.current,
      moves: snapshot.moves,
      playerColor,
      resigned,
      settings: { elo, playerSide, orientation },
    })
  }, [elo, orientation, playerColor, playerSide, resigned, snapshot.moves])

  useEffect(() => {
    const frame = boardFrameRef.current
    if (!frame) return
    const blockScroll = (event: TouchEvent) => {
      if (event.cancelable) event.preventDefault()
    }
    frame.addEventListener('touchmove', blockScroll, { passive: false })
    return () => frame.removeEventListener('touchmove', blockScroll)
  }, [])

  useEffect(() => {
    let cancelled = false
    const engine = new StockfishEngine()
    engineRef.current = engine
    engine
      .ready()
      .then(() => {
        if (cancelled) return
        setEngineReady(true)
        setEngineError(null)
      })
      .catch((error: unknown) => {
        if (cancelled) return
        setEngineError(error instanceof Error ? error.message : 'Engine failed to load')
      })

    return () => {
      cancelled = true
      thinkingToken.current += 1
      engine.terminate()
      engineRef.current = null
    }
  }, [])

  useEffect(() => {
    if (!engineReady || !engineRef.current) return
    const engine = engineRef.current
    const token = ++thinkingToken.current
    const fen = snapshot.fen

    if (snapshot.status.over) {
      setThinking(false)
      void engine.analyze(fen, (next) => {
        if (token === thinkingToken.current) setScore(next)
      })
      return
    }

    if (snapshot.turn !== playerColor) {
      setThinking(true)
      const started = Date.now()
      void engine
        .playMove(fen, elo, (next) => {
          if (token === thinkingToken.current) setScore(next)
        })
        .then(async (best) => {
          if (token !== thinkingToken.current || !best) return
          const elapsed = Date.now() - started
          if (elapsed < 500) {
            await new Promise((resolve) => window.setTimeout(resolve, 500 - elapsed))
          }
          if (token !== thinkingToken.current) return
          const parsed = parseUciMove(best.split(' ')[1] ?? '')
          if (!parsed) {
            setThinking(false)
            return
          }
          try {
            gameRef.current.move({
              from: parsed.from,
              to: parsed.to,
              promotion: parsed.promotion,
            })
            publish()
          } catch {
            setEngineError('Engine returned an illegal move')
          } finally {
            if (token === thinkingToken.current) setThinking(false)
          }
        })
        .catch((error: unknown) => {
          if (token !== thinkingToken.current) return
          setThinking(false)
          setEngineError(error instanceof Error ? error.message : 'Engine move failed')
        })
      return
    }

    setThinking(false)
    void engine.analyze(fen, (next) => {
      if (token === thinkingToken.current) setScore(next)
    })
  }, [elo, engineReady, playerColor, publish, snapshot.fen, snapshot.status.over, snapshot.turn])

  const applyMove = useCallback(
    (from: Square, to: Square, promotion?: PromotionPiece) => {
      const current = gameRef.current
      if (snapshot.status.over || current.turn() !== playerColor) return false

      if (!promotion && isPromotionMove(current, from, to)) {
        const legal = current
          .moves({ square: from, verbose: true })
          .some((move) => move.to === to)
        if (!legal) return false
        setPendingPromotion({ from, to })
        return false
      }

      try {
        current.move({ from, to, promotion })
        publish()
        return true
      } catch {
        return false
      }
    },
    [playerColor, publish, snapshot.status.over],
  )

  const selectSquare = useCallback(
    (square: Square) => {
      setSelected(square)
      setDestinations(legalTargets(gameRef.current, square))
    },
    [],
  )

  const onSquareClick = useCallback(
    ({ square }: { square: string }) => {
      if (!playerTurn) return
      const target = square as Square

      if (selected && destinations.includes(target)) {
        applyMove(selected, target)
        return
      }

      if (snapshot.occupied[target]) {
        const piece = gameRef.current.get(target)
        if (piece && piece.color === playerColor) {
          selectSquare(target)
          return
        }
      }

      setSelected(null)
      setDestinations([])
    },
    [
      applyMove,
      destinations,
      playerColor,
      playerTurn,
      selectSquare,
      selected,
      snapshot.occupied,
    ],
  )

  const squareStyles = useMemo(() => {
    const styles: Record<string, CSSProperties> = {}

    if (snapshot.lastMove) {
      styles[snapshot.lastMove.from] = { backgroundColor: 'rgba(212, 168, 74, 0.42)' }
      styles[snapshot.lastMove.to] = { backgroundColor: 'rgba(212, 168, 74, 0.55)' }
    }

    if (selected) {
      styles[selected] = {
        ...styles[selected],
        boxShadow: 'inset 0 0 0 3px #f3d48a',
      }
    }

    for (const square of destinations) {
      styles[square] = {
        ...styles[square],
        backgroundImage: snapshot.occupied[square]
          ? 'radial-gradient(circle, transparent 58%, rgba(28, 24, 18, 0.38) 60%)'
          : 'radial-gradient(circle, rgba(28, 24, 18, 0.32) 18%, transparent 20%)',
      }
    }

    if (snapshot.kingSquare) {
      styles[snapshot.kingSquare] = {
        ...styles[snapshot.kingSquare],
        backgroundColor: 'rgba(196, 64, 54, 0.72)',
      }
    }

    return styles
  }, [destinations, selected, snapshot.kingSquare, snapshot.lastMove, snapshot.occupied])

  const startNewGame = (side: PlayerSide = playerSide) => {
    thinkingToken.current += 1
    void engineRef.current?.stop()
    const color = pickColor(side)
    gameRef.current = new Chess()
    startFenRef.current = START_FEN
    setPlayerSide(side)
    setPlayerColor(color)
    setOrientation(orientationFor(color))
    setResigned(false)
    setPendingPromotion(null)
    setScore(EMPTY_SCORE)
    setThinking(false)
    setSnapshot(takeSnapshot(gameRef.current, false, color))
    setSelected(null)
    setDestinations([])
    void engineRef.current?.newGame()
  }

  const undoTakeback = () => {
    const current = gameRef.current
    if (current.history().length === 0) return
    thinkingToken.current += 1
    void engineRef.current?.stop()
    setThinking(false)
    setResigned(false)
    setPendingPromotion(null)

    current.undo()
    while (current.history().length > 0 && current.turn() !== playerColor) {
      current.undo()
    }
    publish(false, playerColor)
  }

  const resignGame = () => {
    if (snapshot.status.over) return
    thinkingToken.current += 1
    void engineRef.current?.stop()
    setThinking(false)
    setResigned(true)
    setSnapshot(takeSnapshot(gameRef.current, true, playerColor))
  }

  const loadFen = (value: string): string | null => {
    try {
      const next = new Chess(value.trim())
      thinkingToken.current += 1
      void engineRef.current?.stop()
      gameRef.current = next
      startFenRef.current = next.fen()
      setResigned(false)
      setPendingPromotion(null)
      setScore(EMPTY_SCORE)
      publish(false, playerColor)
      return null
    } catch {
      return 'That FEN could not be loaded.'
    }
  }

  const loadPgn = (value: string): string | null => {
    try {
      const next = new Chess()
      next.loadPgn(value.trim())
      thinkingToken.current += 1
      void engineRef.current?.stop()
      gameRef.current = next
      startFenRef.current =
        next.history({ verbose: true })[0]?.before ?? next.fen()
      setResigned(false)
      setPendingPromotion(null)
      setScore(EMPTY_SCORE)
      publish(false, playerColor)
      return null
    } catch {
      return 'That PGN could not be loaded.'
    }
  }

  const topCaptures =
    orientation === 'white' ? snapshot.captures.byBlack : snapshot.captures.byWhite
  const bottomCaptures =
    orientation === 'white' ? snapshot.captures.byWhite : snapshot.captures.byBlack
  const topAdvantage =
    orientation === 'white'
      ? Math.max(0, -snapshot.material)
      : Math.max(0, snapshot.material)
  const bottomAdvantage =
    orientation === 'white'
      ? Math.max(0, snapshot.material)
      : Math.max(0, -snapshot.material)
  const topColor: Color = orientation === 'white' ? 'b' : 'w'
  const bottomColor: Color = orientation === 'white' ? 'w' : 'b'

  return (
    <div className="app-shell">
      <header className="topbar">
        <div>
          <p className="eyebrow">Single-player chess</p>
          <h1>Knightline</h1>
        </div>
        <div className="engine-pill" data-ready={engineReady && !engineError}>
          {engineError
            ? engineError
            : engineReady
              ? thinking
                ? 'AI thinking...'
                : 'Stockfish ready'
              : 'Loading engine...'}
        </div>
      </header>

      <main className="layout">
        <section className="board-column">
          <div className="player-strip">
            <div>
              <strong>{topColor === playerColor ? 'You' : 'Stockfish'}</strong>
              <span>{topColor === 'w' ? 'White' : 'Black'}</span>
            </div>
            <CapturedPieces color={topColor} pieces={topCaptures} advantage={topAdvantage} />
          </div>

          <div className="board-stage">
            <p className={thinking ? 'think-slot is-on' : 'think-slot'} role="status">
              {turnLabel}
            </p>
            <EvalBar score={score} orientation={orientation} />
            <div className="board-frame" ref={boardFrameRef}>
              <Chessboard
                options={{
                  id: 'knightline-board',
                  position: snapshot.fen,
                  boardOrientation: orientation,
                  allowDragging: playerTurn,
                  allowDragOffBoard: false,
                  dragActivationDistance: 10,
                  animationDurationInMs: 180,
                  squareStyles,
                  darkSquareStyle: { backgroundColor: '#8b5a3c' },
                  lightSquareStyle: { backgroundColor: '#f0d9b5' },
                  boardStyle: {
                    width: '100%',
                    height: '100%',
                    borderRadius: '10px',
                    overflow: 'hidden',
                    boxShadow: '0 18px 40px rgba(0, 0, 0, 0.35)',
                    touchAction: 'none',
                  },
                  canDragPiece: ({ square }) => {
                    if (!playerTurn || !square) return false
                    const piece = gameRef.current.get(square as Square)
                    return Boolean(piece && piece.color === playerColor)
                  },
                  onSquareClick,
                  onPieceDrop: ({ sourceSquare, targetSquare }) => {
                    if (!targetSquare) return false
                    return applyMove(sourceSquare as Square, targetSquare as Square)
                  },
                }}
              />
            </div>
          </div>

          <div className="player-strip">
            <div>
              <strong>{bottomColor === playerColor ? 'You' : 'Stockfish'}</strong>
              <span>{bottomColor === 'w' ? 'White' : 'Black'}</span>
            </div>
            <CapturedPieces
              color={bottomColor}
              pieces={bottomCaptures}
              advantage={bottomAdvantage}
            />
          </div>
        </section>

        <aside className="side-panel">
          <section className="status-card">
            <p className="status-kicker">
              {thinking ? 'AI thinking...' : snapshot.status.headline}
            </p>
            <h2>
              {snapshot.status.over
                ? snapshot.status.detail
                : thinking
                  ? 'Engine is calculating'
                  : 'Your move'}
            </h2>
            <p className="status-meta">
              Playing as {playerColor === 'w' ? 'White' : 'Black'} · {difficultyLabel(elo)} · {elo}{' '}
              Elo
            </p>
            {snapshot.inCheck && !snapshot.status.over ? (
              <p className="check-flag">King is in check</p>
            ) : null}
          </section>

          <section className="panel-card">
            <div className="panel-heading">
              <h3>Difficulty</h3>
              <span>
                {difficultyLabel(elo)} · {elo}
              </span>
            </div>
            <input
              className="strength-slider"
              type="range"
              min={MIN_ELO}
              max={MAX_ELO}
              step={20}
              value={elo}
              onChange={(event) => setElo(clampElo(Number(event.target.value)))}
              aria-label="Engine strength"
            />
            <div className="slider-scale">
              <span>Beginner</span>
              <span>Master</span>
            </div>
          </section>

          <section className="panel-card">
            <h3>Play as</h3>
            <div className="segmented">
              {(['white', 'black', 'random'] as const).map((side) => (
                <button
                  key={side}
                  type="button"
                  className={playerSide === side ? 'is-active' : ''}
                  onClick={() => startNewGame(side)}
                >
                  {side === 'white' ? 'White' : side === 'black' ? 'Black' : 'Random'}
                </button>
              ))}
            </div>
            <button
              type="button"
              className="secondary-button full-width"
              onClick={() =>
                setOrientation((current) => (current === 'white' ? 'black' : 'white'))
              }
            >
              Flip board
            </button>
          </section>

          <section className="panel-card history-card">
            <h3>Moves</h3>
            <MoveHistory moves={snapshot.moves} />
          </section>

          <section className="controls">
            <button type="button" className="secondary-button" onClick={undoTakeback}>
              Undo
            </button>
            <button type="button" className="primary-button" onClick={() => startNewGame()}>
              New Game
            </button>
            <button
              type="button"
              className="danger-button"
              onClick={resignGame}
              disabled={snapshot.status.over}
            >
              Resign
            </button>
            <button
              type="button"
              className="secondary-button"
              onClick={() => setImportOpen(true)}
            >
              PGN / FEN
            </button>
          </section>
        </aside>
      </main>

      {pendingPromotion ? (
        <PromotionDialog
          color={playerColor}
          onCancel={() => setPendingPromotion(null)}
          onSelect={(piece) => {
            applyMove(pendingPromotion.from, pendingPromotion.to, piece)
            setPendingPromotion(null)
          }}
        />
      ) : null}

      {importOpen ? (
        <ImportExportModal
          pgn={snapshot.pgn}
          fen={snapshot.fen}
          onClose={() => setImportOpen(false)}
          onLoadPgn={loadPgn}
          onLoadFen={loadFen}
        />
      ) : null}
    </div>
  )
}
