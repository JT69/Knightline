import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Chess, type Color, type Move, type Square } from 'chess.js'
import { PlayBoard } from './components/PlayBoard'
import { botById } from './data/bots'
import { detectOpening, isBookLine } from './data/openings'
import { themeById } from './data/themes'
import { timeControlById } from './data/timeControls'
import { EvalBar } from './components/EvalBar'
import { ImportExportModal } from './components/ImportExportModal'
import { MoveHistory } from './components/MoveHistory'
import { PlayerBar } from './components/PlayerBar'
import { PromotionDialog } from './components/PromotionDialog'
import { AccountPanel } from './components/AccountPanel'
import { BoardSheet } from './components/BoardSheet'
import { HomeScreen, type LiveAdjustments, type MatchSetup } from './components/HomeScreen'
import { OnlineGame } from './components/OnlineGame'
import { OnlineLobby } from './components/OnlineLobby'
import { currentAccount } from './lib/account'
import { botGameResult } from './lib/gameResult'
import { newBotGameCode, saveBotGame, type HistoryGame } from './lib/history'
import { ReviewPanel } from './components/ReviewPanel'
import { WinCelebration } from './components/WinCelebration'
import { StageMenu, useBrowserFullscreen, useFlatSidePanes, useLaptopStage } from './components/StageMenu'
import {
  STAGE_MENU_BODY_ID,
  STAGE_RIGHT_CONTROLS_ID,
  STAGE_RIGHT_MENU_ID,
  STAGE_RIGHT_STATUS_ID,
  StagePortal,
} from './components/StagePortal'
import { isPromotionMove, legalTargets, opposite, parseUciMove } from './lib/chessUtils'
import { nextSelectedSquare } from './lib/selection'
import { bindWakeLockVisibility, setWakeLockWanted } from './lib/wakeLock'
import {
  clockAfterMove,
  createClock,
  formatClock,
  pauseClock,
  resumeClock,
  stopClock,
  tickClock,
  type Clock,
} from './lib/clock'
import {
  aiMoveDelaySignalsFromGame,
  computeAiMoveDelayMs,
  computeRemainingAiDelayMs,
} from './lib/aiMoveDelay'
import { botBudget, DEFAULT_ELO } from './lib/difficulty'
import { StockfishEngine } from './lib/engine'
import {
  decisiveWinFromBotGame,
  shouldTriggerWinCelebration,
  WIN_CELEBRATION_AUTO_MS,
  WIN_CELEBRATION_REVIEW_DELAY_MS,
  type WinCelebrationContent,
} from './lib/winCelebration'
import { replayTo } from './lib/replay'
import {
  betterMoveUci,
  classifyMove,
  scoreToCp,
  summarize,
  terminalScore,
  type ReviewedMove,
  type ReviewSummary,
} from './lib/review'
import {
  carryLocalIntoAccount,
  loadAccountPreferences,
  saveAccountPreferences,
} from './lib/account'
import { gameCodeFromLocation, loadIdentity, saveIdentity, saveOnlineCode, setGameUrl } from './lib/identity'
import { playSound, unlockAudio, type SoundKind } from './lib/sounds'
import { hintForPosition, hintResultIsCurrent } from './lib/hint'
import { takeSnapshot } from './lib/snapshot'
import { loadSavedGame, saveGame } from './lib/storage'
import {
  START_FEN,
  type BoardOrientation,
  type EngineScore,
  type GameSettings,
  type MoveQuality,
  type PendingPromotion,
  type PlayerSide,
  type PromotionPiece,
  type TimeoutResult,
} from './types'

const EMPTY_SCORE: EngineScore = { cp: 0, mate: null, depth: null }

const DEFAULT_SETTINGS: GameSettings = {
  elo: DEFAULT_ELO,
  botId: 'morgan',
  playerSide: 'white',
  orientation: 'white',
  mode: 'friendly',
  timeControl: 'unlimited',
  theme: 'walnut',
  muted: false,
  pieceSet: 'classic',
  keepAwake: true,
  boardView: '3d',
}

type BoardArrow = { startSquare: string; endSquare: string; color: string }

type PendingGrade = {
  index: number
  beforeFen: string
  before: EngineScore
  best: string | null
  uci: string
  color: Color
  history: string[]
}

type ClockSnap = { whiteMs: number; blackMs: number }

function pickColor(side: PlayerSide): Color {
  if (side === 'black') return 'b'
  if (side === 'random') return Math.random() < 0.5 ? 'w' : 'b'
  return 'w'
}

function orientationFor(color: Color): BoardOrientation {
  return color === 'w' ? 'white' : 'black'
}

function liveFrom(settings: GameSettings): LiveAdjustments {
  return {
    mode: settings.mode,
    elo: settings.elo,
    theme: settings.theme,
    muted: settings.muted,
    pieceSet: settings.pieceSet,
    keepAwake: settings.keepAwake,
    boardView: settings.boardView,
  }
}

function matchFrom(settings: GameSettings): MatchSetup {
  return {
    botId: settings.botId,
    elo: settings.elo,
    timeControl: 'unlimited',
    side: settings.playerSide,
  }
}

function HomeIcon() {
  return (
    <svg className="home-icon" viewBox="0 0 24 24" aria-hidden="true">
      <path
        d="M4 10.5 12 4l8 6.5V20a1 1 0 0 1-1 1h-5v-6H10v6H5a1 1 0 0 1-1-1z"
        fill="currentColor"
      />
    </svg>
  )
}

function uciOf(move: Move): string {
  return `${move.from}${move.to}${move.promotion ?? ''}`
}

function soundFor(move: Move, game: Chess): SoundKind {
  if (game.isGameOver()) return 'end'
  if (game.isCheck()) return 'check'
  if (move.isPromotion()) return 'promotion'
  if (move.isKingsideCastle() || move.isQueensideCastle()) return 'castle'
  if (move.isCapture() || move.isEnPassant()) return 'capture'
  return 'move'
}

function opponentCanMate(game: Chess, flagged: Color): boolean {
  const opponent = opposite(flagged)
  let minors = 0
  for (const row of game.board()) {
    for (const cell of row) {
      if (!cell || cell.color !== opponent || cell.type === 'k') continue
      if (cell.type === 'p' || cell.type === 'r' || cell.type === 'q') return true
      minors += 1
    }
  }
  return minors >= 2
}

function sanForUci(fen: string, uci: string | null): string | null {
  if (!uci) return null
  const parsed = parseUciMove(uci)
  if (!parsed) return null
  try {
    const game = new Chess(fen)
    return game.move({ from: parsed.from, to: parsed.to, promotion: parsed.promotion }).san
  } catch {
    return null
  }
}

function restoreSession(): {
  game: Chess
  startFen: string
  playerColor: Color
  resigned: boolean
  timeout: TimeoutResult | null
  settings: GameSettings
  clock: Clock
} {
  const saved = loadSavedGame()
  const game = new Chess()
  const settings = saved?.settings ?? DEFAULT_SETTINGS
  const control = timeControlById(settings.timeControl)

  const freshClock = (active: Color | null, over: boolean) => {
    const clock = createClock(control, over ? null : active)
    if (over) return { ...clock, running: false, active: null }
    return clock
  }

  if (!saved) {
    return {
      game,
      startFen: START_FEN,
      playerColor: 'w',
      resigned: false,
      timeout: null,
      settings: DEFAULT_SETTINGS,
      clock: freshClock('w', false),
    }
  }

  try {
    game.load(saved.startFen)
    for (const san of saved.moves) game.move(san)
    const over = saved.resigned || Boolean(saved.timeout) || game.isGameOver()
    let clock = freshClock(game.turn(), over)
    if (saved.clock && control.id !== 'unlimited') {
      clock = {
        ...clock,
        whiteMs: Math.max(0, saved.clock.whiteMs),
        blackMs: Math.max(0, saved.clock.blackMs),
        active: over ? null : game.turn(),
        running: !over,
        lastTick: performance.now(),
      }
    }
    return {
      game,
      startFen: saved.startFen,
      playerColor: saved.playerColor,
      resigned: saved.resigned,
      timeout: saved.timeout ?? null,
      settings,
      clock,
    }
  } catch {
    game.reset()
    return {
      game,
      startFen: START_FEN,
      playerColor: saved.playerColor,
      resigned: false,
      timeout: null,
      settings,
      clock: freshClock(saved.playerColor, false),
    }
  }
}

export default function App() {
  const restored = useMemo(() => restoreSession(), [])
  const gameRef = useRef(restored.game)
  const startFenRef = useRef(restored.startFen)
  const engineRef = useRef<StockfishEngine | null>(null)
  const thinkingToken = useRef(0)
  const analysisRef = useRef<EngineScore>(EMPTY_SCORE)
  const pendingGradeRef = useRef<PendingGrade | null>(null)
  const clockRef = useRef(restored.clock)
  const clockStackRef = useRef<ClockSnap[]>([])
  const settingsRef = useRef(restored.settings)
  const playerColorRef = useRef(restored.playerColor)
  const resignedRef = useRef(restored.resigned)
  const timeoutRef = useRef(restored.timeout)
  const overRef = useRef(false)

  const [snapshot, setSnapshot] = useState(() =>
    takeSnapshot(restored.game, restored.resigned, restored.playerColor),
  )
  const [playerColor, setPlayerColor] = useState<Color>(restored.playerColor)
  const [settings, setSettings] = useState<GameSettings>(restored.settings)
  const [resigned, setResigned] = useState(restored.resigned)
  const [timeoutResult, setTimeoutResult] = useState<TimeoutResult | null>(restored.timeout)
  const [clock, setClock] = useState<Clock>(restored.clock)
  const [selected, setSelected] = useState<Square | null>(null)
  const [destinations, setDestinations] = useState<Square[]>([])
  const [pendingPromotion, setPendingPromotion] = useState<PendingPromotion | null>(null)
  const [engineReady, setEngineReady] = useState(false)
  const [engineError, setEngineError] = useState<string | null>(null)
  const [thinking, setThinking] = useState(false)
  const [hinting, setHinting] = useState(false)
  const [score, setScore] = useState<EngineScore>(EMPTY_SCORE)
  const [importOpen, setImportOpen] = useState(false)
  const [atHome, setAtHome] = useState(false)
  const [lobbyTab, setLobbyTab] = useState<'ai' | 'online'>(() => (gameCodeFromLocation() ? 'online' : 'ai'))
  const [onlineCode, setOnlineCode] = useState<string | null>(() => gameCodeFromLocation())
  const [liveDraft, setLiveDraft] = useState<LiveAdjustments>(() => liveFrom(restored.settings))
  const [matchDraft, setMatchDraft] = useState<MatchSetup>(() => matchFrom(restored.settings))
  const [viewPly, setViewPly] = useState<number | null>(null)
  const [labels, setLabels] = useState<Array<MoveQuality | null>>([])
  const [hintArrow, setHintArrow] = useState<(BoardArrow & { fen: string }) | null>(null)
  const [reviewOpen, setReviewOpen] = useState(false)
  const [reviewProgress, setReviewProgress] = useState<number | null>(null)
  const [review, setReview] = useState<ReviewSummary | null>(null)
  const [boardOpen, setBoardOpen] = useState(false)
  const [accountOpen, setAccountOpen] = useState(false)
  const [historyView, setHistoryView] = useState(false)
  const historyViewRef = useRef(false)
  const [historyOpponent, setHistoryOpponent] = useState<string | null>(null)
  const parkedGame = useRef<{
    game: Chess
    startFen: string
    playerColor: Color
    resigned: boolean
    timeout: TimeoutResult | null
    clock: Clock
  } | null>(null)
  const savedBotGame = useRef('')
  const [hintNote, setHintNote] = useState('')
  const [resumeTick, setResumeTick] = useState(0)
  const boardFrameRef = useRef<HTMLDivElement | null>(null)
  const laptop = useLaptopStage()
  const sidePanesFit = useFlatSidePanes()
  const fullscreen = useBrowserFullscreen()
  const [menuOpen, setMenuOpen] = useState(false)
  const [winBanner, setWinBanner] = useState<WinCelebrationContent | null>(null)
  const [reviewFocusToken, setReviewFocusToken] = useState(0)
  const celebratedKeyRef = useRef<string | null>(null)
  const prevOverRef = useRef(
    restored.resigned || Boolean(restored.timeout) || restored.game.isGameOver(),
  )
  const winReviewTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const winDismissTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  // Same maximized desktop stage for 3D and flat so switching board views stays unified.
  const stage = laptop && !atHome
  // Permanent left/right panes for flat and 3D when side margins are wide enough.
  const sidePanes = stage && sidePanesFit
  const stageMenu = stage && !sidePanes
  const portalMenu = stageMenu && menuOpen

  settingsRef.current = settings
  playerColorRef.current = playerColor
  resignedRef.current = resigned
  timeoutRef.current = timeoutResult
  clockRef.current = clock

  const over = snapshot.status.over || resigned || timeoutResult !== null

  useEffect(() => {
    if (!over || historyView || atHome || onlineCode || snapshot.moves.length === 0) return
    if (savedBotGame.current === snapshot.pgn) return
    savedBotGame.current = snapshot.pgn
    const outcome = botGameResult(gameRef.current, resigned, timeoutResult, playerColor)
    const code = newBotGameCode()
    void currentAccount()
      .then((account) => {
        if (!account.userId) return
        return saveBotGame({
          code,
          result: outcome.result,
          resultReason: outcome.reason,
          pgn: snapshot.pgn,
          opponentName: botById(settingsRef.current.botId).name,
          moveCount: snapshot.moves.length,
          opening: detectOpening(snapshot.moves),
          playerColor,
        })
      })
      .catch(() => undefined)
  }, [atHome, historyView, onlineCode, over, playerColor, resigned, snapshot.moves, snapshot.pgn, timeoutResult])

  useEffect(() => {
    if (!stageMenu) setMenuOpen(false)
    document.documentElement.classList.toggle('stage-lock', stage)
    return () => document.documentElement.classList.remove('stage-lock')
  }, [stage, stageMenu])

  useEffect(() => {
    if (reviewOpen || boardOpen || accountOpen || importOpen) setMenuOpen(false)
  }, [reviewOpen, boardOpen, accountOpen, importOpen])
  overRef.current = over

  const clearWinTimers = useCallback(() => {
    if (winReviewTimer.current) {
      clearTimeout(winReviewTimer.current)
      winReviewTimer.current = null
    }
    if (winDismissTimer.current) {
      clearTimeout(winDismissTimer.current)
      winDismissTimer.current = null
    }
  }, [])

  const clearWinCelebration = useCallback(() => {
    clearWinTimers()
    setWinBanner(null)
  }, [clearWinTimers])

  const beginWinReview = useCallback(() => {
    thinkingToken.current += 1
    void engineRef.current?.stop()
    // Drop the modal first so keyboard focus can land inside Game Review.
    setWinBanner(null)
    clearWinTimers()
    setReviewOpen(true)
    const moves = gameRef.current.history().length
    if (moves > 0) setViewPly(moves - 1)
    setReviewFocusToken((token) => token + 1)
  }, [clearWinTimers])

  useEffect(() => {
    const becameOver = over && !prevOverRef.current
    prevOverRef.current = over
    if (!becameOver || historyView || atHome || onlineCode) return

    const content = decisiveWinFromBotGame(
      gameRef.current,
      resignedRef.current,
      timeoutRef.current,
      playerColorRef.current,
    )
    const gameKey = gameRef.current.pgn()
    if (
      !shouldTriggerWinCelebration({
        content,
        moveCount: gameRef.current.history().length,
        historyView,
        liveSession: true,
        gameKey,
        alreadyShownKey: celebratedKeyRef.current,
      })
    ) {
      return
    }

    celebratedKeyRef.current = gameKey
    setWinBanner(content)
    clearWinTimers()
    winReviewTimer.current = setTimeout(() => {
      beginWinReview()
    }, WIN_CELEBRATION_REVIEW_DELAY_MS)
    winDismissTimer.current = setTimeout(() => {
      setWinBanner(null)
    }, WIN_CELEBRATION_AUTO_MS)
    // Do not clear timers on effect re-runs — only unmount / dismiss / new game.
  }, [atHome, beginWinReview, clearWinTimers, historyView, onlineCode, over])

  useEffect(() => () => clearWinTimers(), [clearWinTimers])

  const livePly = snapshot.moves.length
  const viewing = viewPly !== null && viewPly < livePly
  const shownPly = viewing ? viewPly : livePly
  const view = viewing ? replayTo(startFenRef.current, snapshot.moves, shownPly) : null
  const boardFen = view?.fen ?? snapshot.fen
  const boardLast = view ? view.lastMove : snapshot.lastMove
  const boardCheck = view ? view.inCheck : snapshot.inCheck
  const boardKing = view ? view.kingSquare : snapshot.kingSquare
  const boardOccupied = view ? view.occupied : snapshot.occupied
  const boardCaptures = view ? view.captures : snapshot.captures
  const boardMaterial = view ? view.material : snapshot.material

  const hintsAllowed = settings.mode !== 'challenge'
  const takebacksAllowed = settings.mode !== 'challenge'
  const showEval = settings.mode === 'assisted'
  const live = !viewing
  const playerTurn =
    !atHome && !historyView && !over && live && snapshot.turn === playerColor && !thinking && !reviewOpen
  const theme = themeById(settings.theme)
  const bot = botById(settings.botId)
  const opening = detectOpening(snapshot.moves.slice(0, shownPly))
  const flagged = (move: ReviewedMove | undefined) =>
    Boolean(
      move?.bestUci &&
        (move.label === 'Inaccuracy' || move.label === 'Mistake' || move.label === 'Blunder'),
    )
  const upcoming = review?.moves.find((move) => move.ply === shownPly + 1)
  const played = review?.moves.find((move) => move.ply === shownPly)
  const reviewMove = reviewOpen ? (upcoming ?? played) : null
  const coach = reviewMove && betterMoveUci(reviewMove) ? reviewMove : flagged(upcoming) ? upcoming : flagged(played) ? played : null

  const resultLine = (() => {
    if (timeoutResult === 'draw') return 'Time — draw, opponent cannot mate'
    if (timeoutResult) {
      const winner = timeoutResult === 'w' ? 'Black' : 'White'
      return `Time — ${winner} wins`
    }
    if (resigned || snapshot.status.over) {
      return `${snapshot.status.headline} — ${snapshot.status.detail}`
    }
    return null
  })()

  const turnLabel = hinting
    ? 'Finding a hint...'
    : reviewOpen && reviewProgress !== null && !review
      ? 'Reviewing the game...'
      : thinking
        ? 'AI thinking...'
          : viewing
          ? coach
            ? `Viewing move ${shownPly} · Best ${sanForUci(replayTo(startFenRef.current, snapshot.moves, coach.ply - 1).fen, coach.bestUci) ?? 'move'}`
            : `Viewing move ${shownPly}`
          : resultLine
            ? resultLine
            : snapshot.inCheck
              ? 'Check — your move'
              : snapshot.turn === playerColor
                ? 'Your move'
                : 'Waiting'

  const publish = useCallback(() => {
    setSnapshot(takeSnapshot(gameRef.current, resignedRef.current, playerColorRef.current))
    setSelected(null)
    setDestinations([])
    setHintArrow(null)
    setHinting(false)
  }, [])

  const rememberClock = (next: Clock) => {
    clockRef.current = next
    setClock(next)
  }

  const haltEngine = () => {
    thinkingToken.current += 1
    void engineRef.current?.stop()
  }

  useEffect(() => {
    void saveAccountPreferences(settings, loadIdentity().name).catch(() => undefined)
  }, [settings])

  useEffect(() => {
    if (historyView) return
    saveGame({
      startFen: startFenRef.current,
      moves: snapshot.moves,
      playerColor,
      resigned,
      timeout: timeoutResult,
      settings,
      clock: clock.limited
        ? {
            whiteMs: Math.round(clock.whiteMs),
            blackMs: Math.round(clock.blackMs),
            active: clock.active,
          }
        : undefined,
    })
  }, [
    clock.active,
    clock.limited,
    Math.floor(clock.whiteMs / 1000),
    Math.floor(clock.blackMs / 1000),
    playerColor,
    resigned,
    settings,
    snapshot.moves,
    timeoutResult,
    historyView,
  ])

  useEffect(() => bindWakeLockVisibility(), [])

  useEffect(() => {
    const playing = !atHome && !onlineCode && !over
    void setWakeLockWanted(settings.keepAwake && playing)
    return () => {
      if (!onlineCode) void setWakeLockWanted(false)
    }
  }, [atHome, onlineCode, over, settings.keepAwake])

  useEffect(() => {
    const frame = boardFrameRef.current
    if (!frame) return
    const blockScroll = (event: TouchEvent) => {
      if (event.cancelable) event.preventDefault()
    }
    frame.addEventListener('touchmove', blockScroll, { passive: false })
    return () => frame.removeEventListener('touchmove', blockScroll)
  }, [atHome, onlineCode])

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
    if (!clock.running || over || atHome || onlineCode) return
    const id = window.setInterval(() => {
      if (overRef.current) return
      const result = tickClock(clockRef.current, performance.now())
      rememberClock(result.clock)
      if (!result.flagged) return
      const loser = result.flagged
      const drawn = !opponentCanMate(gameRef.current, loser)
      timeoutRef.current = drawn ? 'draw' : loser
      setTimeoutResult(drawn ? 'draw' : loser)
      rememberClock(stopClock(result.clock, performance.now()))
      haltEngine()
      setThinking(false)
      playSound('end', settingsRef.current.muted)
    }, 100)
    return () => window.clearInterval(id)
  }, [atHome, clock.running, onlineCode, over])

  useEffect(() => {
    if (!engineReady || !engineRef.current || reviewOpen || hinting || atHome || onlineCode) return
    const engine = engineRef.current
    const token = ++thinkingToken.current
    const fen = snapshot.fen
    const mode = settings.mode
    let cancelled = false
    let delayTimer: ReturnType<typeof setTimeout> | undefined
    let settleDelay: (() => void) | undefined

    const waitForAiPause = (ms: number) =>
      new Promise<void>((resolve) => {
        if (ms <= 0) {
          resolve()
          return
        }
        settleDelay = resolve
        delayTimer = setTimeout(() => {
          settleDelay = undefined
          delayTimer = undefined
          resolve()
        }, ms)
      })

    const run = async () => {
      const pending = pendingGradeRef.current
      if (pending && mode === 'assisted') {
        pendingGradeRef.current = null
        try {
          let before = pending.before
          if (before.cp === null && before.mate === null) {
            const searched = await engine.bestMove(pending.beforeFen, 10, 140)
            if (cancelled || token !== thinkingToken.current || !searched) return
            before = searched.score
          }
          const terminal = terminalScore(gameRef.current)
          const after = terminal
            ? { uci: null, score: terminal }
            : await engine.bestMove(fen, 10, 160)
          if (cancelled || token !== thinkingToken.current || !after) return
          const graded = classifyMove({
            color: pending.color,
            playedUci: pending.uci,
            bestUci: pending.best ?? before.best ?? null,
            before,
            after: after.score,
            inBook: isBookLine(pending.history),
          })
          setLabels((current) => {
            const next = current.slice()
            next[pending.index] = graded.label
            return next
          })
          setScore(after.score)
          analysisRef.current = after.score
        } catch (error: unknown) {
          if (token !== thinkingToken.current) return
          setEngineError(error instanceof Error ? error.message : 'Move grading failed')
        }
      }

      if (cancelled || token !== thinkingToken.current) return
      if (overRef.current) {
        setThinking(false)
        return
      }

      if (gameRef.current.turn() !== playerColorRef.current) {
        setThinking(true)
        const thinkStartedAt = performance.now()
        const remaining = clockRef.current.limited
          ? gameRef.current.turn() === 'w'
            ? clockRef.current.whiteMs
            : clockRef.current.blackMs
          : null
        const budget = botBudget(settingsRef.current.elo, remaining)
        try {
          const played = await engine.playMove(fen, settingsRef.current.elo, undefined, budget)
          if (cancelled || token !== thinkingToken.current || !played?.uci) {
            if (token === thinkingToken.current) setThinking(false)
            return
          }
          const parsed = parseUciMove(played.uci)
          if (!parsed) {
            setThinking(false)
            return
          }

          const engineElapsedMs = performance.now() - thinkStartedAt
          const delaySignals = aiMoveDelaySignalsFromGame(gameRef.current, {
            elo: settingsRef.current.elo,
            engineElapsedMs,
            movetimeBudgetMs: budget.movetime,
            searchDepth: played.score.depth,
          })
          const targetDelayMs = computeAiMoveDelayMs(delaySignals)
          const pauseMs = computeRemainingAiDelayMs(targetDelayMs, engineElapsedMs)
          // Keep the thinking indicator on through any remaining artificial pause.
          await waitForAiPause(pauseMs)
          if (cancelled || token !== thinkingToken.current) {
            if (token === thinkingToken.current) setThinking(false)
            return
          }

          const mover = gameRef.current.turn()
          clockStackRef.current.push({
            whiteMs: clockRef.current.whiteMs,
            blackMs: clockRef.current.blackMs,
          })
          const move = gameRef.current.move({
            from: parsed.from,
            to: parsed.to,
            promotion: parsed.promotion,
          })
          const now = performance.now()
          if (gameRef.current.isGameOver()) {
            rememberClock(stopClock(clockRef.current, now))
          } else {
            rememberClock(clockAfterMove(clockRef.current, mover, gameRef.current.turn(), now))
          }
          playSound(soundFor(move, gameRef.current), settingsRef.current.muted)
          setLabels((current) => [...current, null])
          setViewPly(null)
          publish()
        } catch (error: unknown) {
          if (token !== thinkingToken.current) return
          setEngineError(error instanceof Error ? error.message : 'Engine move failed')
        } finally {
          if (token === thinkingToken.current) setThinking(false)
        }
        return
      }

      setThinking(false)
      if (mode !== 'assisted') return
      const terminal = terminalScore(gameRef.current)
      if (terminal) {
        setScore(terminal)
        analysisRef.current = terminal
        return
      }
      try {
        await engine.analyze(fen, (next) => {
          if (token !== thinkingToken.current) return
          analysisRef.current = next
          setScore(next)
        })
      } catch (error: unknown) {
        if (token !== thinkingToken.current) return
        setEngineError(error instanceof Error ? error.message : 'Analysis failed')
      }
    }

    void run()
    return () => {
      cancelled = true
      if (delayTimer !== undefined) clearTimeout(delayTimer)
      settleDelay?.()
    }
  }, [
    atHome,
    onlineCode,
    engineReady,
    hinting,
    playerColor,
    publish,
    resumeTick,
    reviewOpen,
    settings.elo,
    settings.mode,
    snapshot.fen,
    snapshot.turn,
  ])

  useEffect(() => {
    if (!hinting || !engineReady || !engineRef.current) return
    const engine = engineRef.current
    const token = ++thinkingToken.current
    const fen = gameRef.current.fen()
    let cancelled = false
    void engine
      .bestMove(fen, 12, 400)
      .then((result) => {
        if (cancelled || !hintResultIsCurrent(fen, gameRef.current.fen(), token, thinkingToken.current)) return
        const parsed = result?.uci ? parseUciMove(result.uci) : null
        if (parsed) {
          setHintArrow({ fen, startSquare: parsed.from, endSquare: parsed.to, color: '#e0b33a' })
        }
        setHinting(false)
        setResumeTick((value) => value + 1)
      })
      .catch((error: unknown) => {
        if (cancelled || token !== thinkingToken.current) return
        setHinting(false)
        setResumeTick((value) => value + 1)
        setEngineError(error instanceof Error ? error.message : 'Hint failed')
      })
    return () => {
      cancelled = true
    }
  }, [engineReady, hinting])

  useEffect(() => {
    if (!reviewOpen || !engineReady || !engineRef.current) return
    if (review && review.moves.length === snapshot.moves.length) {
      setReviewProgress(null)
      return
    }
    const engine = engineRef.current
    const startFen = startFenRef.current
    const moves = gameRef.current.history()
    let cancelled = false

    const run = async () => {
      setReview(null)
      setReviewProgress(0)
      const replay = new Chess(startFen)
      const fens = [replay.fen()]
      const played: Array<{ uci: string; san: string; color: Color }> = []
      for (const san of moves) {
        const move = replay.move(san)
        played.push({ uci: uciOf(move), san: move.san, color: move.color })
        fens.push(replay.fen())
      }

      const searches: Array<{ uci: string | null; score: EngineScore }> = []
      for (let index = 0; index < fens.length; index += 1) {
        if (cancelled) return
        const position = new Chess(fens[index])
        const terminal = terminalScore(position)
        const result = terminal
          ? { uci: null, score: terminal }
          : await engine.bestMove(fens[index], 10, 160)
        if (cancelled || !result) return
        searches.push(result)
        setReviewProgress((index + 1) / fens.length)
      }

      const reviewed: ReviewedMove[] = played.map((move, index) => {
        const before = searches[index].score
        const after = searches[index + 1].score
        const history = moves.slice(0, index + 1)
        const graded = classifyMove({
          color: move.color,
          playedUci: move.uci,
          bestUci: searches[index].uci ?? before.best ?? null,
          before,
          after,
          inBook: isBookLine(history),
        })
        return {
          ply: index + 1,
          san: move.san,
          uci: move.uci,
          color: move.color,
          label: graded.label,
          cpl: graded.cpl,
          accuracy: graded.accuracy,
          evalWhite: scoreToCp(after),
          bestUci: searches[index].uci ?? before.best ?? null,
        }
      })
      if (cancelled) return
      setReview(summarize(reviewed))
      setLabels(reviewed.map((move) => move.label))
      setReviewProgress(null)
      setResumeTick((value) => value + 1)
    }

    void run().catch((error: unknown) => {
      if (cancelled) return
      setReviewProgress(null)
      setEngineError(error instanceof Error ? error.message : 'Review failed')
      setResumeTick((value) => value + 1)
    })

    return () => {
      cancelled = true
      void engine.stop()
    }
  }, [engineReady, reviewOpen, review, snapshot.moves.length])

  const applyMove = useCallback(
    (from: Square, to: Square, promotion?: PromotionPiece) => {
      const current = gameRef.current
      if (overRef.current || viewPly !== null || current.turn() !== playerColorRef.current) return false
      if (clockRef.current.limited) {
        const ticked = tickClock(clockRef.current, performance.now())
        rememberClock(ticked.clock)
        if (ticked.flagged) return false
      }

      if (!promotion && isPromotionMove(current, from, to)) {
        const legal = current.moves({ square: from, verbose: true }).some((move) => move.to === to)
        if (!legal) return false
        setPendingPromotion({ from, to })
        return false
      }

      try {
        const beforeFen = current.fen()
        const before = analysisRef.current
        const mover = current.turn()
        clockStackRef.current.push({
          whiteMs: clockRef.current.whiteMs,
          blackMs: clockRef.current.blackMs,
        })
        const move = current.move({ from, to, promotion })
        const now = performance.now()
        if (current.isGameOver()) rememberClock(stopClock(clockRef.current, now))
        else rememberClock(clockAfterMove(clockRef.current, mover, current.turn(), now))
        playSound(soundFor(move, current), settingsRef.current.muted)
        if (settingsRef.current.mode === 'assisted') {
          pendingGradeRef.current = {
            index: current.history().length - 1,
            beforeFen,
            before,
            best: before.best ?? null,
            uci: uciOf(move),
            color: mover,
            history: current.history(),
          }
        }
        setLabels((labelsNow) => [...labelsNow, null])
        setReview(null)
        setViewPly(null)
        haltEngine()
        setHinting(false)
        publish()
        return true
      } catch {
        clockStackRef.current.pop()
        return false
      }
    },
    [publish, viewPly],
  )

  const selectSquare = useCallback((square: Square) => {
    setSelected(square)
    setDestinations(legalTargets(gameRef.current, square))
  }, [])

  const onSquareClick = useCallback(
    ({ square }: { square: string }) => {
      if (!playerTurn) return
      const target = square as Square

      const piece = gameRef.current.get(target)
      const next = nextSelectedSquare({
        selected,
        target,
        destinations,
        pieceColor: piece?.color ?? null,
        playerColor,
      })
      if (next.moveTo && selected) {
        applyMove(selected, next.moveTo)
        return
      }
      if (next.selected) selectSquare(next.selected)
      else {
        setSelected(null)
        setDestinations([])
      }
    },
    [applyMove, boardOccupied, destinations, playerColor, playerTurn, selectSquare, selected],
  )

  const arrows = useMemo(() => {
    const next: BoardArrow[] = []
    const shownHint = hintForPosition(hintArrow, boardFen, live)
    if (shownHint) next.push(shownHint)
    if (coach?.bestUci) {
      const parsed = parseUciMove(coach.bestUci)
      if (parsed) next.push({ startSquare: parsed.from, endSquare: parsed.to, color: '#5b8def' })
    }
    return next
  }, [boardFen, coach, hintArrow, live])

  const resetBoardState = (color: Color) => {
    clearWinCelebration()
    celebratedKeyRef.current = null
    prevOverRef.current = false
    setResigned(false)
    setTimeoutResult(null)
    resignedRef.current = false
    timeoutRef.current = null
    setPendingPromotion(null)
    setScore(EMPTY_SCORE)
    analysisRef.current = EMPTY_SCORE
    pendingGradeRef.current = null
    setThinking(false)
    setHinting(false)
    setHintArrow(null)
    setViewPly(null)
    setLabels([])
    setReview(null)
    setReviewOpen(false)
    setReviewProgress(null)
    setSnapshot(takeSnapshot(gameRef.current, false, color))
    setSelected(null)
    setDestinations([])
    clockStackRef.current = []
  }

  const startNewGame = () => {
    unlockAudio()
    haltEngine()
    const color = pickColor(matchDraft.side)
    const botChoice = botById(matchDraft.botId)
    const elo = matchDraft.botId === 'custom' ? matchDraft.elo : botChoice.elo
    const settingsNext: GameSettings = {
      ...settingsRef.current,
      elo,
      botId: matchDraft.botId,
      playerSide: matchDraft.side,
      orientation: orientationFor(color),
      mode: liveDraft.mode,
      timeControl: matchDraft.timeControl,
      theme: liveDraft.theme,
      muted: liveDraft.muted,
      pieceSet: liveDraft.pieceSet,
      keepAwake: liveDraft.keepAwake,
      boardView: liveDraft.boardView,
    }
    gameRef.current = new Chess()
    startFenRef.current = START_FEN
    setPlayerColor(color)
    playerColorRef.current = color
    setSettings(settingsNext)
    settingsRef.current = settingsNext
    setLiveDraft(liveFrom(settingsNext))
    setMatchDraft(matchFrom(settingsNext))
    rememberClock(createClock(timeControlById(matchDraft.timeControl), 'w'))
    resetBoardState(color)
    setHistoryView(false)
    historyViewRef.current = false
    setHistoryOpponent(null)
    parkedGame.current = null
    setAtHome(false)
    playSound('start', settingsNext.muted)
    void engineRef.current?.newGame()
    setResumeTick((value) => value + 1)
  }

  const pauseAiClock = () => {
    if (!overRef.current) rememberClock(pauseClock(clockRef.current, performance.now()))
  }

  const enterOnline = (code: string) => {
    haltEngine()
    clearWinCelebration()
    setThinking(false)
    setHinting(false)
    setReviewOpen(false)
    pauseAiClock()
    saveOnlineCode(code)
    setGameUrl(code)
    setOnlineCode(code)
    setLobbyTab('online')
    setAtHome(false)
  }

  const leaveOnline = () => {
    const current = settingsRef.current
    setLiveDraft(liveFrom(current))
    setMatchDraft(matchFrom(current))
    setGameUrl(null)
    setOnlineCode(null)
    setLobbyTab('online')
    setAtHome(true)
  }

  useEffect(() => {
    if (onlineCode) pauseAiClock()
    const onPop = () => {
      const code = gameCodeFromLocation()
      if (code) {
        pauseAiClock()
        setOnlineCode(code)
        setLobbyTab('online')
        setAtHome(false)
        return
      }
      setOnlineCode((current) => {
        if (current) {
          setLobbyTab('online')
          setAtHome(true)
        }
        return null
      })
    }
    window.addEventListener('popstate', onPop)
    return () => window.removeEventListener('popstate', onPop)
    // Pause a restored AI clock when a shared link opens an online room.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const restoreParkedGame = () => {
    const parked = parkedGame.current
    if (!parked) return
    gameRef.current = parked.game
    startFenRef.current = parked.startFen
    playerColorRef.current = parked.playerColor
    resignedRef.current = parked.resigned
    timeoutRef.current = parked.timeout
    setPlayerColor(parked.playerColor)
    setResigned(parked.resigned)
    setTimeoutResult(parked.timeout)
    rememberClock(parked.clock)
    setSnapshot(takeSnapshot(parked.game, parked.resigned, parked.playerColor))
    parkedGame.current = null
    setHistoryView(false)
    historyViewRef.current = false
    setHistoryOpponent(null)
  }

  const goHome = () => {
    const current = settingsRef.current
    setLiveDraft(liveFrom(current))
    setMatchDraft(matchFrom(current))
    haltEngine()
    clearWinCelebration()
    setThinking(false)
    setHinting(false)
    setReviewOpen(false)
    setReviewProgress(null)
    setPendingPromotion(null)
    if (historyViewRef.current) restoreParkedGame()
    else if (!overRef.current) rememberClock(pauseClock(clockRef.current, performance.now()))
    setAtHome(true)
  }

  const openHistoryGame = (game: HistoryGame) => {
    if (!historyViewRef.current) {
      const copy = new Chess()
      copy.load(startFenRef.current)
      for (const san of gameRef.current.history()) copy.move(san)
      parkedGame.current = {
        game: copy,
        startFen: startFenRef.current,
        playerColor: playerColorRef.current,
        resigned: resignedRef.current,
        timeout: timeoutRef.current,
        clock: clockRef.current,
      }
    }
    const color = game.player_color === 'b' ? 'b' : 'w'
    setPlayerColor(color)
    playerColorRef.current = color
    const loaded = loadPgn(game.pgn)
    if (loaded) {
      restoreParkedGame()
      return
    }
    setSnapshot(takeSnapshot(gameRef.current, false, color))
    setSettings((current) => ({ ...current, orientation: orientationFor(color) }))
    setHistoryOpponent(game.opponent_name)
    setHistoryView(true)
    historyViewRef.current = true
    setOnlineCode(null)
    setGameUrl(null)
    setAtHome(false)
    setReviewOpen(false)
  }

  const resumeGame = () => {
    if (overRef.current) return
    const settingsNext: GameSettings = {
      ...settingsRef.current,
      mode: liveDraft.mode,
      elo: liveDraft.elo,
      theme: liveDraft.theme,
      muted: liveDraft.muted,
      pieceSet: liveDraft.pieceSet,
      keepAwake: liveDraft.keepAwake,
      boardView: liveDraft.boardView,
    }
    settingsRef.current = settingsNext
    setSettings(settingsNext)
    rememberClock(resumeClock(clockRef.current, performance.now()))
    setHintArrow((current) => hintForPosition(current, gameRef.current.fen(), true))
    setAtHome(false)
    setResumeTick((value) => value + 1)
  }

  const undoTakeback = () => {
    if (!takebacksAllowed || historyViewRef.current) return
    const current = gameRef.current
    if (current.history().length === 0) return
    haltEngine()
    clearWinCelebration()
    celebratedKeyRef.current = null
    setThinking(false)
    setHinting(false)
    setResigned(false)
    setTimeoutResult(null)
    resignedRef.current = false
    timeoutRef.current = null
    setPendingPromotion(null)
    setReview(null)
    setReviewOpen(false)
    pendingGradeRef.current = null

    current.undo()
    while (current.history().length > 0 && current.turn() !== playerColor) {
      current.undo()
    }
    prevOverRef.current = current.isGameOver()
    const remaining = current.history().length
    const snap = clockStackRef.current[remaining]
    clockStackRef.current = clockStackRef.current.slice(0, remaining)
    if (snap && clockRef.current.limited) {
      rememberClock({
        ...clockRef.current,
        whiteMs: snap.whiteMs,
        blackMs: snap.blackMs,
        active: current.turn(),
        running: true,
        lastTick: performance.now(),
      })
    } else if (clockRef.current.limited) {
      rememberClock({
        ...clockRef.current,
        active: current.turn(),
        running: !current.isGameOver(),
        lastTick: performance.now(),
      })
    }
    setLabels((currentLabels) => currentLabels.slice(0, remaining))
    setViewPly(null)
    publish()
    setResumeTick((value) => value + 1)
  }

  const resignGame = () => {
    if (over || historyViewRef.current) return
    haltEngine()
    setThinking(false)
    setHinting(false)
    setHintArrow(null)
    setResigned(true)
    resignedRef.current = true
    rememberClock(stopClock(clockRef.current, performance.now()))
    setSnapshot(takeSnapshot(gameRef.current, true, playerColor))
    playSound('end', settings.muted)
  }

  const loadPosition = (next: Chess, startFen: string): void => {
    haltEngine()
    gameRef.current = next
    startFenRef.current = startFen
    rememberClock(createClock(timeControlById(settings.timeControl), next.turn()))
    resetBoardState(playerColor)
    setResumeTick((value) => value + 1)
  }

  const loadFen = (value: string): string | null => {
    try {
      const next = new Chess(value.trim())
      loadPosition(next, next.fen())
      return null
    } catch {
      return 'That FEN could not be loaded.'
    }
  }

  const loadPgn = (value: string): string | null => {
    try {
      const next = new Chess()
      next.loadPgn(value.trim())
      loadPosition(next, next.history({ verbose: true })[0]?.before ?? next.fen())
      return null
    } catch {
      return 'That PGN could not be loaded.'
    }
  }

  const requestHint = () => {
    if (!hintsAllowed) {
      setHintNote('Hints are off in Challenge. Switch to Friendly to use them.')
      return
    }
    if (!playerTurn || over) return
    setHintNote('')
    unlockAudio()
    haltEngine()
    setHintArrow(null)
    setHinting(true)
  }

  const jumpToPly = (ply: number) => {
    const max = snapshot.moves.length
    if (ply >= max) {
      setViewPly(null)
      return
    }
    setViewPly(Math.max(0, ply))
  }

  const jumpReview = (ply: number) => {
    if (ply <= 0) {
      setViewPly(0)
      return
    }
    setViewPly(Math.max(0, ply - 1))
  }

  const topColor: Color = settings.orientation === 'white' ? 'b' : 'w'
  const bottomColor: Color = settings.orientation === 'white' ? 'w' : 'b'
  const topCaptures = topColor === 'w' ? boardCaptures.byWhite : boardCaptures.byBlack
  const bottomCaptures = bottomColor === 'w' ? boardCaptures.byWhite : boardCaptures.byBlack
  const topAdvantage = topColor === 'w' ? Math.max(0, boardMaterial) : Math.max(0, -boardMaterial)
  const bottomAdvantage =
    bottomColor === 'w' ? Math.max(0, boardMaterial) : Math.max(0, -boardMaterial)

  const barFor = (color: Color) => {
    const isPlayer = color === playerColor
    const remaining = clock.limited ? (color === 'w' ? clock.whiteMs : clock.blackMs) : null
    return {
      name: isPlayer ? 'You' : historyView && historyOpponent ? historyOpponent : bot.name,
      rating: isPlayer || historyView ? null : settings.elo,
      avatar: isPlayer
        ? { fill: '#d4a84a', glyph: 'pawn' as const }
        : { fill: bot.color, glyph: bot.glyph },
      pieces: color === topColor ? topCaptures : bottomCaptures,
      advantage: color === topColor ? topAdvantage : bottomAdvantage,
      clockMs: remaining,
      low: remaining !== null && remaining < 20_000,
    }
  }

  const topBar = barFor(topColor)
  const bottomBar = barFor(bottomColor)
  const historyLabels = snapshot.moves.map((_, index) => labels[index] ?? review?.moves[index]?.label ?? null)

  return (
    <div
      className={`${showEval && !onlineCode ? 'app-shell has-eval' : 'app-shell'}${onlineCode && !atHome ? ' is-online' : ''}${reviewOpen ? ' is-review' : ''}${stage ? ' is-stage' : ''}${sidePanes ? ' is-side-panes' : ''}${stageMenu && menuOpen ? ' menu-open' : ''}`}
      data-theme={settings.theme}
    >
      {stageMenu ? (
        <StageMenu
          open={menuOpen}
          onOpen={() => setMenuOpen(true)}
          onClose={() => setMenuOpen(false)}
          fullscreenSupported={fullscreen.supported}
          fullscreenActive={fullscreen.active}
          onToggleFullscreen={fullscreen.toggle}
        />
      ) : null}

      {sidePanes ? (
        <div id="stage-right-pane" className="stage-right-pane">
          <div id="stage-right-status" className="stage-right-status" />
          <div id="stage-right-menu" className="stage-right-menu" />
          <div className="stage-right-bottom">
            <div id="stage-right-tools" className="stage-right-tools" />
            <div id="stage-right-controls" className="stage-right-controls" />
          </div>
        </div>
      ) : null}

      <StagePortal
        active={portalMenu || sidePanes}
        hostId={sidePanes ? STAGE_RIGHT_MENU_ID : STAGE_MENU_BODY_ID}
      >
      <header className="topbar">
        <div className="brand">
          {atHome || onlineCode ? null : (
            <button type="button" className="home-button" onClick={goHome}>
              <HomeIcon />
              Home
            </button>
          )}
          <div>
            <p className="eyebrow">{onlineCode && !atHome ? 'Online chess' : 'Single-player chess'}</p>
            <h1>Knightline</h1>
          </div>
        </div>
        <div className="top-actions">
          {sidePanes && fullscreen.supported ? (
            <button type="button" className="secondary-button" onClick={fullscreen.toggle}>
              {fullscreen.active ? 'Leave full screen' : 'Full screen'}
            </button>
          ) : null}
          {atHome ? null : (
            <button type="button" className="icon-button" onClick={() => setBoardOpen(true)}>
              Board
            </button>
          )}
          <button type="button" className="icon-button" onClick={() => setAccountOpen(true)}>
            Account
          </button>
          {atHome ? null : (
            <button
              type="button"
              className="icon-button mute-toggle"
              aria-pressed={settings.muted}
              aria-label={settings.muted ? 'Unmute sounds' : 'Mute sounds'}
              onClick={() => {
                unlockAudio()
                setSettings((current) => ({ ...current, muted: !current.muted }))
              }}
            >
              {settings.muted ? 'Muted' : 'Sound'}
            </button>
          )}
          <div
            className="engine-pill"
            data-ready={engineReady && !engineError}
            data-error={engineError ? 'true' : 'false'}
          >
            {onlineCode && !atHome
              ? 'Online'
              : engineError
                ? engineError
                : engineReady
                  ? thinking
                    ? 'AI thinking...'
                    : 'Stockfish ready'
                  : 'Loading engine...'}
          </div>
        </div>
      </header>
      </StagePortal>

      {atHome ? (
        <div className="home-wrap">
          <div className="tab-row lobby-tabs" role="tablist" aria-label="Play mode">
            <button
              type="button"
              role="tab"
              aria-selected={lobbyTab === 'ai'}
              className={lobbyTab === 'ai' ? 'tab is-active' : 'tab'}
              onClick={() => setLobbyTab('ai')}
            >
              Play vs AI
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={lobbyTab === 'online'}
              className={lobbyTab === 'online' ? 'tab is-active' : 'tab'}
              onClick={() => setLobbyTab('online')}
            >
              Play Online
            </button>
          </div>
          <p className="home-note legal-link">
            <a href="/legal">Licences and attribution</a>
          </p>
          {lobbyTab === 'ai' ? (
            <HomeScreen
              inProgress={!over}
              opponentName={bot.name}
              opponentElo={settings.elo}
              opponentFill={bot.color}
              opponentGlyph={bot.glyph}
              moveCount={snapshot.moves.length}
              clockLabel={
                clock.limited
                  ? `Paused · White ${formatClock(clock.whiteMs)} · Black ${formatClock(clock.blackMs)}`
                  : 'Paused · no clock'
              }
              live={liveDraft}
              match={matchDraft}
              onLiveChange={setLiveDraft}
              onMatchChange={setMatchDraft}
              onResume={resumeGame}
              onStart={startNewGame}
            />
          ) : (
            <OnlineLobby
              onEnter={enterOnline}
              onWatch={enterOnline}
              onOpenHistory={openHistoryGame}
              onSignIn={() => setAccountOpen(true)}
            />
          )}
        </div>
      ) : null}

      {onlineCode && !atHome ? (
        <OnlineGame
          key={onlineCode}
          code={onlineCode}
          theme={theme}
          pieceSet={settings.pieceSet}
          boardView={settings.boardView}
          keepAwake={settings.keepAwake}
          muted={settings.muted}
          onHome={leaveOnline}
          onOpenCode={enterOnline}
          stageFit={stage}
          menuOpen={menuOpen}
          sidePanes={sidePanes}
          onMenuClose={() => setMenuOpen(false)}
        />
      ) : null}

      {atHome || onlineCode ? null : (
      <main className="layout">
        <section className="board-column">
          <PlayerBar
            name={topBar.name}
            rating={topBar.rating}
            color={topColor}
            avatar={topBar.avatar}
            pieces={topBar.pieces}
            advantage={topBar.advantage}
            clockMs={topBar.clockMs}
            low={topBar.low}
            place="top"
            boardView={settings.boardView}
          />

          <div className={showEval ? 'board-stage' : 'board-stage no-eval'}>
            <StagePortal active={sidePanes} hostId={STAGE_RIGHT_STATUS_ID}>
            <p className={thinking || hinting ? 'think-slot is-on' : 'think-slot'} role="status">
              {turnLabel}
            </p>
            </StagePortal>
            {showEval ? <EvalBar score={score} orientation={settings.orientation} /> : null}
            <div
              className="board-frame"
              ref={boardFrameRef}
              onPointerDown={() => unlockAudio()}
            >
              <PlayBoard
                key={settings.boardView}
                id="knightline-board"
                boardView={settings.boardView}
                fen={boardFen}
                orientation={settings.orientation}
                theme={theme}
                pieceSet={settings.pieceSet}
                selected={selected && live ? selected : null}
                destinations={live ? destinations : []}
                occupied={boardOccupied}
                lastMove={boardLast}
                checkSquare={boardKing && boardCheck ? boardKing : null}
                arrows={arrows}
                allowDragging={playerTurn}
                canDragPiece={(square) => {
                  if (!playerTurn || !square) return false
                  const piece = gameRef.current.get(square as Square)
                  return Boolean(piece && piece.color === playerColor)
                }}
                onSquare={(square) => onSquareClick({ square })}
                onDrop={(from, to) => applyMove(from as Square, to as Square)}
                stageFit={stage}
                sidePanes={sidePanes}
                menuOpen={menuOpen}
              />
            </div>
          </div>

          <PlayerBar
            name={bottomBar.name}
            rating={bottomBar.rating}
            color={bottomColor}
            avatar={bottomBar.avatar}
            pieces={bottomBar.pieces}
            advantage={bottomBar.advantage}
            clockMs={bottomBar.clockMs}
            low={bottomBar.low}
            place="bottom"
            boardView={settings.boardView}
          />

          {hintNote ? (
            <p className="hint-flag">
              {hintNote}{' '}
              <button
                type="button"
                className="text-button"
                onClick={() => {
                  setSettings((current) => ({ ...current, mode: 'friendly' }))
                  setHintNote('')
                }}
              >
                Enable hints
              </button>
            </p>
          ) : null}
          <StagePortal
            active={portalMenu || sidePanes}
            hostId={sidePanes ? STAGE_RIGHT_CONTROLS_ID : STAGE_MENU_BODY_ID}
          >
          <div className="controls">
            <button
              type="button"
              className="secondary-button"
              onClick={requestHint}
              disabled={hintsAllowed && (!playerTurn || over)}
            >
              Hint
            </button>
            <button
              type="button"
              className="secondary-button"
              onClick={undoTakeback}
              disabled={!takebacksAllowed || snapshot.moves.length === 0}
            >
              Undo
            </button>
            <button type="button" className="danger-button" onClick={resignGame} disabled={over || historyView}>
              Resign
            </button>
          </div>
          </StagePortal>
        </section>

        <StagePortal active={portalMenu}>
        <aside className="move-panel">
          <div className="scrub-bar">
            <button
              type="button"
              className="secondary-button"
              onClick={() => jumpToPly(shownPly - 1)}
              disabled={shownPly === 0}
            >
              Prev
            </button>
            <button
              type="button"
              className="secondary-button"
              onClick={() => jumpToPly(shownPly + 1)}
              disabled={!viewing}
            >
              Next
            </button>
            <button
              type="button"
              className="secondary-button"
              onClick={() => setViewPly(null)}
              disabled={!viewing}
            >
              Live
            </button>
            <button
              type="button"
              className="secondary-button"
              onClick={() =>
                setSettings((current) => ({
                  ...current,
                  orientation: current.orientation === 'white' ? 'black' : 'white',
                }))
              }
            >
              Flip
            </button>
          </div>
          <p className="opening-name">{opening ?? 'Starting position'}</p>
          <MoveHistory
            moves={snapshot.moves}
            labels={settings.mode === 'assisted' || review ? historyLabels : snapshot.moves.map(() => null)}
            activePly={shownPly}
            onSelect={jumpToPly}
          />
          <div className="panel-actions">
            <button type="button" className="secondary-button" onClick={() => setImportOpen(true)}>
              PGN / FEN
            </button>
            <button
              type="button"
              className="secondary-button"
              onClick={() => {
                haltEngine()
                setReviewOpen(true)
                if (snapshot.moves.length > 0) setViewPly(snapshot.moves.length - 1)
              }}
              disabled={!engineReady || snapshot.moves.length === 0}
            >
              Review
            </button>
          </div>
        </aside>
        </StagePortal>
      </main>
      )}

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

      {boardOpen ? (
        <BoardSheet
          theme={settings.theme}
          pieceSet={settings.pieceSet}
          boardView={settings.boardView}
          keepAwake={settings.keepAwake}
          onTheme={(theme) => setSettings((current) => ({ ...current, theme }))}
          onPieceSet={(pieceSet) => setSettings((current) => ({ ...current, pieceSet }))}
          onBoardView={(boardView) => setSettings((current) => ({ ...current, boardView }))}
          onKeepAwake={(keepAwake) => setSettings((current) => ({ ...current, keepAwake }))}
          onClose={() => setBoardOpen(false)}
        />
      ) : null}

      {accountOpen ? (
        <AccountPanel
          onClose={() => setAccountOpen(false)}
          onSignedIn={() => {
            void (async () => {
              await carryLocalIntoAccount(settingsRef.current, loadIdentity().name)
              const remote = await loadAccountPreferences()
              if (!remote) return
              if (remote.displayName) {
                const identity = loadIdentity()
                saveIdentity({ ...identity, name: remote.displayName })
              }
              if (remote.preferences) {
                setSettings((current) => ({ ...current, ...remote.preferences }))
              }
            })().catch(() => undefined)
          }}
        />
      ) : null}

      {reviewOpen && !atHome && !onlineCode ? (
        <ReviewPanel
          progress={reviewProgress}
          review={review}
          moves={snapshot.moves}
          labels={historyLabels}
          activePly={review?.moves.some((move) => move.ply === shownPly + 1) ? shownPly + 1 : shownPly}
          moveCount={snapshot.moves.length}
          onJump={jumpReview}
          focusToken={reviewFocusToken}
          onClose={() => {
            setReviewOpen(false)
            setReviewProgress(null)
            setViewPly(null)
            setResumeTick((value) => value + 1)
          }}
        />
      ) : null}

      {winBanner ? (
        <WinCelebration
          headline={winBanner.headline}
          reasonLabel={winBanner.reasonLabel}
          youWon={winBanner.youWon}
          onDismiss={() => {
            clearWinTimers()
            setWinBanner(null)
          }}
          onReview={() => {
            beginWinReview()
          }}
        />
      ) : null}
    </div>
  )
}
