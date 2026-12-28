import { useEffect, useMemo, useRef, useState } from 'react'
import { Chess, type Color, type Square } from 'chess.js'
import { PlayBoard } from './PlayBoard'
import { detectOpening } from '../data/openings'
import { isBookLine } from '../data/openings'
import type { BoardTheme } from '../data/themes'
import { MoveHistory } from './MoveHistory'
import { PlayerBar } from './PlayerBar'
import { PromotionDialog } from './PromotionDialog'
import { ReviewPanel } from './ReviewPanel'
import { WinCelebration } from './WinCelebration'
import {
  STAGE_MENU_BODY_ID,
  STAGE_RIGHT_CONTROLS_ID,
  STAGE_RIGHT_STATUS_ID,
  StagePortal,
} from './StagePortal'
import { isPromotionMove, legalTargets, parseUciMove } from '../lib/chessUtils'
import { hintForPosition, hintResultIsCurrent } from '../lib/hint'
import { saveAccountGame, saveAccountNickname } from '../lib/account'
import { heartbeatGame } from '../lib/liveGames'
import { friendlyOnlineError } from '../lib/onlineErrors'
import { inviteUrl, loadIdentity, saveOnlineCode } from '../lib/identity'
import { loadNicknames, saveNickname } from '../lib/nicknames'
import { loadPlayerId, loadSeatSecret, randomSecret, saveSeatSecret } from '../lib/seatSecret'
import { nextSelectedSquare } from '../lib/selection'
import { bindWakeLockVisibility, setWakeLockWanted } from '../lib/wakeLock'
import type { BoardViewId, PieceSetId } from '../types'
import {
  answerDraw,
  claimSeat,
  createRematch,
  fetchGame,
  flagGame,
  offerDraw,
  remainingMs,
  resignGame,
  resultCopy,
  seatOf,
  submitMove,
  type ChessGameRow,
  type Seat,
} from '../lib/online'
import { replayTo } from '../lib/replay'
import { betterMoveUci, classifyMove, scoreToCp, summarize, terminalScore, type ReviewSummary } from '../lib/review'
import { playSound, unlockAudio, type SoundKind } from '../lib/sounds'
import { supabase } from '../lib/supabaseClient'
import { StockfishEngine, type SearchResult } from '../lib/engine'
import {
  decisiveWinFromOnline,
  shouldTriggerWinCelebration,
  WIN_CELEBRATION_AUTO_MS,
  WIN_CELEBRATION_REVIEW_DELAY_MS,
  type WinCelebrationContent,
} from '../lib/winCelebration'
import { START_FEN, type PromotionPiece } from '../types'

type OnlineGameProps = {
  code: string
  theme: BoardTheme
  pieceSet: PieceSetId
  boardView: BoardViewId
  keepAwake: boolean
  muted: boolean
  onHome: () => void
  onOpenCode: (code: string) => void
  stageFit?: boolean
  menuOpen?: boolean
  /** Desktop view with permanent left/right panes (no pull-down Menu). */
  sidePanes?: boolean
  onThreeDFail?: () => void
  onMenuClose?: () => void
}

function soundFor(chess: Chess, flags: { capture: boolean; castle: boolean; promotion: boolean }): SoundKind {
  if (chess.isGameOver()) return 'end'
  if (chess.isCheck()) return 'check'
  if (flags.promotion) return 'promotion'
  if (flags.castle) return 'castle'
  if (flags.capture) return 'capture'
  return 'move'
}

export function OnlineGame({ code, theme, pieceSet, boardView, keepAwake, muted, onHome, onOpenCode, stageFit = false, menuOpen = false, sidePanes = false, onThreeDFail, onMenuClose }: OnlineGameProps) {
  const portalMenu = stageFit && menuOpen && !sidePanes
  const identity = useMemo(() => loadIdentity(), [])
  const secret = useMemo(() => loadSeatSecret(code, identity.token), [code, identity.token])
  const playerId = useMemo(() => loadPlayerId(), [])
  const [game, setGame] = useState<ChessGameRow | null>(null)
  const [seat, setSeat] = useState<Seat>('spectator')
  const [error, setError] = useState('')
  const [reconnecting, setReconnecting] = useState(false)
  const [sending, setSending] = useState(false)
  const [now, setNow] = useState(() => Date.now())
  const [present, setPresent] = useState<Record<string, true>>({})
  const [selected, setSelected] = useState<Square | null>(null)
  const [pending, setPending] = useState<{ from: Square; to: Square } | null>(null)
  const [confirmResign, setConfirmResign] = useState(false)
  const [viewPly, setViewPly] = useState<number | null>(null)
  const [copied, setCopied] = useState('')
  const [hintArrow, setHintArrow] = useState<{ fen: string; startSquare: string; endSquare: string; color: string } | null>(null)
  const hintRequest = useRef(0)
  const [nicknameDraft, setNicknameDraft] = useState('')
  const [reviewOpen, setReviewOpen] = useState(false)
  const [review, setReview] = useState<ReviewSummary | null>(null)
  const [reviewProgress, setReviewProgress] = useState<number | null>(null)
  const [winBanner, setWinBanner] = useState<WinCelebrationContent | null>(null)
  const [reviewFocusToken, setReviewFocusToken] = useState(0)
  const gameRef = useRef<ChessGameRow | null>(null)
  const savedFinish = useRef('')
  const sawLivePlay = useRef(false)
  const celebratedKeyRef = useRef<string | null>(null)
  const winReviewTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const winDismissTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const heardMoves = useRef(-1)
  const flagSent = useRef(false)
  const boardRef = useRef<HTMLDivElement | null>(null)
  gameRef.current = game

  const clearWinTimers = () => {
    if (winReviewTimer.current) {
      clearTimeout(winReviewTimer.current)
      winReviewTimer.current = null
    }
    if (winDismissTimer.current) {
      clearTimeout(winDismissTimer.current)
      winDismissTimer.current = null
    }
  }

  const beginWinReview = (moveCount: number) => {
    onMenuClose?.()
    // Drop the modal first so keyboard focus can land inside Game Review.
    setWinBanner(null)
    clearWinTimers()
    setReviewOpen(true)
    if (moveCount > 0) setViewPly(moveCount - 1)
    setReviewFocusToken((token) => token + 1)
  }

  const applyRow = (next: ChessGameRow | null) => {
    if (!next) return
    if (next.status === 'waiting' || next.status === 'active') sawLivePlay.current = true
    setGame((current) => (!current || next.version >= current.version ? next : current))
    setSeat(seatOf(next))
    const mine = seatOf(next)
    if (mine !== 'spectator' && (next.status === 'waiting' || next.status === 'active')) saveOnlineCode(next.code)
    if (next.status === 'finished' || next.status === 'abandoned') {
      saveOnlineCode(null)
      const mine = seatOf(next)
      if ((mine === 'w' || mine === 'b') && savedFinish.current !== next.code) {
        savedFinish.current = next.code
        void saveAccountGame({
          code: next.code,
          result: next.result,
          result_reason: next.result_reason,
          pgn: next.pgn,
          opponent_name: mine === 'w' ? next.black_name : next.white_name,
        }).catch(() => undefined)
      }
    }
  }

  useEffect(() => {
    if (!game || game.status !== 'finished') return
    const content = decisiveWinFromOnline({
      result: game.result,
      resultReason: game.result_reason,
      seat,
      whiteName: game.white_name,
      blackName: game.black_name,
    })
    const gameKey = `${game.code}:${game.result}:${game.result_reason}:${game.moves.length}`
    if (
      !shouldTriggerWinCelebration({
        content,
        moveCount: game.moves.length,
        historyView: false,
        liveSession: sawLivePlay.current,
        gameKey,
        alreadyShownKey: celebratedKeyRef.current,
      })
    ) {
      return
    }
    celebratedKeyRef.current = gameKey
    setWinBanner(content)
    clearWinTimers()
    const moveCount = game.moves.length
    winReviewTimer.current = setTimeout(() => {
      beginWinReview(moveCount)
    }, WIN_CELEBRATION_REVIEW_DELAY_MS)
    winDismissTimer.current = setTimeout(() => {
      setWinBanner(null)
    }, WIN_CELEBRATION_AUTO_MS)
    // Timers clear on unmount / dismiss only — game row updates must not cancel them.
  }, [game, seat])

  useEffect(() => () => clearWinTimers(), [])

  useEffect(() => {
    let cancelled = false
    const connect = async () => {
      try {
        const row = await fetchGame(code, secret)
        if (cancelled) return
        if (!row) {
          setError('No game found for that code')
          return
        }
        const mine = seatOf(row)
        if (mine === 'spectator' && row.status === 'waiting') {
          saveSeatSecret(code, secret)
          const claimed = await claimSeat(row, secret, identity.name, playerId)
          if (cancelled) return
          if (claimed) {
            applyRow(claimed)
            return
          }
          const fresh = await fetchGame(code, secret)
          if (!cancelled) applyRow(fresh ?? row)
          return
        }
        applyRow(row)
      } catch (cause) {
        if (!cancelled) setError(friendlyOnlineError(cause, 'Could not join the game'))
      }
    }
    void connect()

    const channel = supabase.channel(`room:${code}`, {
      config: { presence: { key: playerId }, private: false },
    })
    channel
      .on('broadcast', { event: 'state' }, () => {
        void fetchGame(code, secret)
          .then((row) => applyRow(row))
          .catch(() => undefined)
      })
      .on('presence', { event: 'sync' }, () => {
        const state = channel.presenceState()
        const next: Record<string, true> = {}
        for (const key of Object.keys(state)) next[key] = true
        setPresent(next)
      })
      .subscribe(async (status) => {
        if (status === 'SUBSCRIBED') {
          if (!cancelled) setReconnecting(false)
          await channel.track({ online: true })
          const row = await fetchGame(code, secret).catch(() => null)
          if (!cancelled) applyRow(row)
          return
        }
        if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') {
          if (!cancelled) setReconnecting(true)
          window.setTimeout(() => {
            if (cancelled) return
            void fetchGame(code, secret)
              .then((row) => applyRow(row))
              .catch(() => undefined)
            void channel.subscribe()
          }, 1200)
        }
      })

    const refresh = () => {
      if (document.visibilityState === 'hidden') return
      void fetchGame(code, secret)
        .then((row) => applyRow(row))
        .catch(() => undefined)
    }
    document.addEventListener('visibilitychange', refresh)
    window.addEventListener('focus', refresh)

    return () => {
      cancelled = true
      document.removeEventListener('visibilitychange', refresh)
      window.removeEventListener('focus', refresh)
      void supabase.removeChannel(channel)
    }
  }, [code, identity.name, playerId, secret])

  useEffect(() => {
    if (!game || seat === 'spectator' || (game.status !== 'waiting' && game.status !== 'active')) return
    const beat = () => {
      void heartbeatGame(code, secret, playerId).catch(() => undefined)
    }
    beat()
    const id = window.setInterval(beat, 20000)
    return () => window.clearInterval(id)
  }, [code, game?.status, playerId, seat, secret])

  useEffect(() => {
    if (!game || game.status !== 'waiting') return
    const id = window.setInterval(() => {
      void fetchGame(code, secret)
        .then((row) => applyRow(row))
        .catch(() => undefined)
    }, 2000)
    return () => window.clearInterval(id)
  }, [code, game?.status, secret])

  useEffect(() => {
    if (!game || (game.status !== 'waiting' && game.status !== 'active')) return
    const id = window.setInterval(() => {
      void fetchGame(code, secret)
        .then((row) => applyRow(row))
        .catch(() => undefined)
    }, 1500)
    return () => window.clearInterval(id)
  }, [code, game?.status, secret])

  useEffect(() => bindWakeLockVisibility(), [])

  useEffect(() => {
    void setWakeLockWanted(keepAwake && game?.status === 'active')
    return () => {
      void setWakeLockWanted(false)
    }
  }, [game?.status, keepAwake])

  useEffect(() => {
    if (!game || game.status !== 'active' || !game.last_move_at) return
    const id = window.setInterval(() => setNow(Date.now()), 200)
    return () => window.clearInterval(id)
  }, [game?.status, game?.last_move_at])

  useEffect(() => {
    const frame = boardRef.current
    if (!frame) return
    const block = (event: TouchEvent) => {
      if (event.cancelable) event.preventDefault()
    }
    frame.addEventListener('touchmove', block, { passive: false })
    return () => frame.removeEventListener('touchmove', block)
  }, [game?.code])

  useEffect(() => {
    if (!game) return
    if (heardMoves.current === -1) {
      heardMoves.current = game.moves.length
      return
    }
    if (game.moves.length <= heardMoves.current) return
    const latest = game.moves[game.moves.length - 1]
    heardMoves.current = game.moves.length
    if (latest.by === seat) return
    try {
      const chess = new Chess(game.fen)
      playSound(
        soundFor(chess, {
          capture: latest.san.includes('x'),
          castle: latest.san.startsWith('O'),
          promotion: latest.san.includes('='),
        }),
        muted,
      )
    } catch {
      playSound('move', muted)
    }
  }, [game, muted, seat])

  useEffect(() => {
    if (!game || seat === 'spectator' || game.status !== 'active' || flagSent.current || !game.last_move_at) return
    const clocks = remainingMs(game, now)
    const left = game.turn === 'w' ? clocks.white : clocks.black
    if (left == null || left > 0) return
    flagSent.current = true
    void flagGame(game, game.turn, secret)
      .then((next) => {
        if (next) applyRow(next)
        else flagSent.current = false
      })
      .catch(() => {
        flagSent.current = false
      })
  }, [game, now, seat])

  const clocks = game ? remainingMs(game, now) : { white: null, black: null }
  const sans = game?.moves.map((move) => move.san) ?? []
  const livePly = sans.length
  const viewing = viewPly !== null && viewPly < livePly
  const shownPly = viewing ? viewPly : livePly
  const view = game ? replayTo(START_FEN, sans, shownPly) : null
  const orientation = seat === 'b' ? 'black' : 'white'
  const myTurn = Boolean(game && seat !== 'spectator' && game.status === 'active' && game.turn === seat && !viewing && !sending)
  const destinations = selected && game && myTurn ? legalTargets(new Chess(view?.fen ?? game.fen), selected) : []
  const opening = detectOpening(sans.slice(0, shownPly))

  const run = async (action: () => Promise<ChessGameRow | null>) => {
    const current = gameRef.current
    if (!current) return
    setSending(true)
    setError('')
    try {
      const next = await action()
      if (next) applyRow(next)
      else {
        const fresh = await fetchGame(current.code, secret)
        applyRow(fresh)
        setError('The board changed. Have another look.')
      }
    } catch (cause) {
      const fresh = await fetchGame(current.code, secret).catch(() => null)
      applyRow(fresh)
      setError(friendlyOnlineError(cause, 'Could not update the game'))
    } finally {
      setSending(false)
    }
  }

  const move = (from: Square, to: Square, promotion?: PromotionPiece) => {
    const current = gameRef.current
    if (!current || !myTurn) return false
    const chess = new Chess(current.fen)
    if (!promotion && isPromotionMove(chess, from, to)) {
      if (!chess.moves({ square: from, verbose: true }).some((item) => item.to === to)) return false
      setPending({ from, to })
      return false
    }
    let played
    try {
      played = chess.move({ from, to, promotion })
    } catch {
      return false
    }
    playSound(
      soundFor(chess, {
        capture: Boolean(played.captured),
        castle: played.isKingsideCastle() || played.isQueensideCastle(),
        promotion: played.isPromotion(),
      }),
      muted,
    )
    setSelected(null)
    setViewPly(null)
    hintRequest.current += 1
    setHintArrow(null)
    void run(() => submitMove(current, secret, from, to, promotion))
    return true
  }

  const requestRematch = () => {
    if (game?.rematch_code) {
      onOpenCode(game.rematch_code)
      return
    }
    if (!game) return
    void run(async () => {
      const nextSecret = randomSecret()
      const next = await createRematch(game, secret, identity.name, playerId, nextSecret)
      if (next) saveSeatSecret(next.code, nextSecret)
      if (next) onOpenCode(next.code)
      return game
    })
  }

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(inviteUrl(code))
      setCopied('Link copied')
    } catch {
      setCopied(inviteUrl(code))
    }
  }

  const share = async () => {
    const url = inviteUrl(code)
    unlockAudio()
    if (navigator.share) {
      try {
        await navigator.share({ title: 'Knightline', text: `Join my chess game ${code}`, url })
        return
      } catch {
        return
      }
    }
    await copyLink()
  }

  const jump = (ply: number) => {
    if (!game) return
    setViewPly(ply >= game.moves.length ? null : Math.max(0, ply))
  }

  const reviewKey = reviewOpen && game?.status === 'finished' ? `${game.id}:${game.moves.length}` : ''

  useEffect(() => {
    const current = gameRef.current
    if (!reviewKey || !current) return
    const engine = new StockfishEngine()
    let cancelled = false
    const moves = current.moves.map((move) => move.san)
    const analyze = async () => {
      setReview(null)
      setReviewProgress(0)
      await engine.ready()
      const replay = new Chess(START_FEN)
      const fens = [replay.fen()]
      const played: Array<{ uci: string; san: string; color: Color }> = []
      for (const san of moves) {
        const item = replay.move(san)
        played.push({ uci: `${item.from}${item.to}${item.promotion ?? ''}`, san: item.san, color: item.color })
        fens.push(replay.fen())
      }
      const searches: SearchResult[] = []
      for (let index = 0; index < fens.length; index += 1) {
        if (cancelled) return
        const position = new Chess(fens[index])
        const terminal = terminalScore(position)
        const result = terminal ? { uci: null, score: terminal } : await engine.bestMove(fens[index], 10, 160)
        if (cancelled || !result) return
        searches.push(result)
        setReviewProgress((index + 1) / fens.length)
      }
      const reviewed = played.map((item, index) => {
        const before = searches[index].score
        const after = searches[index + 1].score
        const graded = classifyMove({
          color: item.color,
          playedUci: item.uci,
          bestUci: searches[index].uci ?? before.best ?? null,
          before,
          after,
          inBook: isBookLine(moves.slice(0, index + 1)),
        })
        return {
          ply: index + 1,
          san: item.san,
          uci: item.uci,
          color: item.color,
          label: graded.label,
          cpl: graded.cpl,
          accuracy: graded.accuracy,
          evalWhite: scoreToCp(after),
          bestUci: searches[index].uci ?? before.best ?? null,
        }
      })
      if (!cancelled) {
        setReview(summarize(reviewed))
        setReviewProgress(null)
      }
    }
    void analyze().catch((cause: unknown) => {
      if (!cancelled) setError(cause instanceof Error ? cause.message : 'Review failed')
    })
    return () => {
      cancelled = true
      engine.terminate()
    }
  }, [reviewKey])

  if (error && !game) {
    return (
      <section className="home-card online-message">
        <h2>Online game</h2>
        <p>{error}</p>
        <button type="button" className="primary-button" onClick={onHome}>
          Home
        </button>
      </section>
    )
  }

  if (!game || !view) {
    return (
      <section className="home-card online-message">
        <h2>Joining {code}</h2>
        <p>Connecting to the room…</p>
      </section>
    )
  }

  const topColor: Color = orientation === 'white' ? 'b' : 'w'
  const bottomColor: Color = orientation === 'white' ? 'w' : 'b'
  const nicknames = loadNicknames()
  const nameFor = (color: Color) => {
    const raw = color === 'w' ? game.white_name : game.black_name
    if (seat === color) return raw
    const key = color === 'w' ? game.white_player_id : game.black_player_id
    return (key && nicknames[key]) || raw
  }
  const bar = (color: Color) => {
    const mine = seat === color
    const captures = color === 'w' ? view.captures.byWhite : view.captures.byBlack
    const advantage = color === 'w' ? Math.max(0, view.material) : Math.max(0, -view.material)
    const ms = color === 'w' ? clocks.white : clocks.black
    const token = color === 'w' ? game.white_player_id : game.black_player_id
    const presence: 'online' | 'offline' | null =
      mine || !token ? null : present[token] ? 'online' : 'offline'
    return {
      name: nameFor(color),
      presence,
      pieces: captures,
      advantage,
      clockMs: ms == null ? null : Math.max(0, ms),
      low: ms != null && ms < 20_000 && game.status === 'active',
    }
  }
  const top = bar(topColor)
  const bottom = bar(bottomColor)
  const finished = game.status === 'finished'
  const waiting = game.status === 'waiting'
  const turnLabel = finished
    ? resultCopy(game)
    : waiting
      ? `You are ${seat === 'w' ? 'White' : seat === 'b' ? 'Black' : 'watching'} · waiting`
      : viewing
        ? `Viewing move ${shownPly}`
        : sending
          ? 'Sending move…'
          : myTurn
            ? game.last_move_at || game.initial_ms == null
              ? 'Your move'
              : 'Your move · clock starts now'
            : seat === 'spectator'
              ? 'Watching live'
              : game.last_move_at || game.initial_ms == null
                ? 'Opponent’s move'
                : 'Waiting for the first move'

  const reviewMove = review?.moves.find((item) => item.ply === (reviewOpen ? shownPly + 1 : shownPly))
  const better = reviewMove ? betterMoveUci(reviewMove) : null
  const shownHint = hintForPosition(hintArrow, view?.fen ?? game?.fen ?? '', Boolean(game) && !viewing && !reviewOpen)
  const arrows = [
    ...(shownHint ? [shownHint] : []),
    ...(better
      ? (() => {
          const parsed = parseUciMove(better)
          return parsed ? [{ startSquare: parsed.from, endSquare: parsed.to, color: '#5b8def' }] : []
        })()
      : []),
  ]

  return (
    <main className={reviewOpen ? 'layout is-review' : 'layout'}>
      <section className="board-column">
        <PlayerBar
          name={top.name}
          rating={null}
          color={topColor}
          avatar={{ fill: topColor === 'w' ? '#f4eadc' : '#3a342c', glyph: 'king' }}
          pieces={top.pieces}
          advantage={top.advantage}
          clockMs={top.clockMs}
          low={top.low}
          presence={top.presence}
          place="top"
          boardView={boardView}
        />
        <div className="board-stage no-eval">
          <StagePortal active={sidePanes} hostId={STAGE_RIGHT_STATUS_ID}>
          <p className={finished ? 'think-slot result-line' : 'think-slot'} role="status">
            {turnLabel}
          </p>
          </StagePortal>
          {game.draw_offer_by && game.status === 'active' ? (
            <div className="draw-banner">
              {game.draw_offer_by === seat ? (
                <span>Draw offered. Waiting for a reply.</span>
              ) : seat === 'spectator' ? (
                <span>{nameFor(game.draw_offer_by)} offered a draw.</span>
              ) : (
                <>
                  <span>Opponent offers a draw</span>
                  <button type="button" className="primary-button" onClick={() => void run(() => answerDraw(game, secret, true))}>
                    Accept
                  </button>
                  <button type="button" className="secondary-button" onClick={() => void run(() => answerDraw(game, secret, false))}>
                    Decline
                  </button>
                </>
              )}
            </div>
          ) : null}
          {waiting ? (
            <div className="waiting-card">
              <p>Invite a friend</p>
              <strong className="room-code">{game.code}</strong>
              <div className="panel-actions">
                <button type="button" className="secondary-button" onClick={() => void copyLink()}>
                  Copy invite link
                </button>
                <button type="button" className="primary-button" onClick={() => void share()}>
                  Share
                </button>
              </div>
              {copied ? <p className="home-note">{copied}</p> : null}
            </div>
          ) : null}
          <div className="board-frame" ref={boardRef} onPointerDown={() => unlockAudio()}>
            <PlayBoard
              key={boardView}
              id="knightline-online"
              boardView={boardView}
              fen={view.fen}
              orientation={orientation}
              theme={theme}
              pieceSet={pieceSet}
              selected={selected && myTurn ? selected : null}
              destinations={myTurn ? destinations : []}
              occupied={view.occupied}
              lastMove={view.lastMove}
              checkSquare={view.kingSquare && view.inCheck ? view.kingSquare : null}
              arrows={arrows}
              allowDragging={myTurn}
              canDragPiece={(square) => {
                if (!myTurn || !square) return false
                const piece = new Chess(game.fen).get(square as Square)
                return Boolean(piece && piece.color === seat)
              }}
              onSquare={(square) => {
                if (!myTurn || seat === 'spectator') return
                const target = square as Square
                const piece = new Chess(game.fen).get(target)
                const next = nextSelectedSquare({
                  selected,
                  target,
                  destinations,
                  pieceColor: piece?.color ?? null,
                  playerColor: seat,
                })
                if (next.moveTo && selected) {
                  move(selected, next.moveTo)
                  return
                }
                setSelected(next.selected)
              }}
              onDrop={(from, to) => move(from as Square, to as Square)}
              stageFit={stageFit}
              sidePanes={sidePanes}
              menuOpen={menuOpen}
              onThreeDFail={onThreeDFail}
            />
          </div>
        </div>
        <PlayerBar
          name={bottom.name}
          rating={null}
          color={bottomColor}
          avatar={{ fill: bottomColor === 'w' ? '#f4eadc' : '#3a342c', glyph: 'king' }}
          pieces={bottom.pieces}
          advantage={bottom.advantage}
          clockMs={bottom.clockMs}
          low={bottom.low}
          presence={bottom.presence}
          place="bottom"
          boardView={boardView}
        />
        <StagePortal
          active={portalMenu || sidePanes}
          hostId={sidePanes ? STAGE_RIGHT_CONTROLS_ID : STAGE_MENU_BODY_ID}
        >
        <div className="controls">
          <button type="button" className="secondary-button" onClick={onHome}>
            Home
          </button>
          {waiting ? (
            <button type="button" className="primary-button" onClick={() => void share()}>
              Share
            </button>
          ) : null}
          {game.allow_hints && game.status === 'active' && seat !== 'spectator' ? (
            <button
              type="button"
              className="secondary-button"
              disabled={!myTurn}
              onClick={() => {
                const requestedFen = game.fen
                const requestId = ++hintRequest.current
                setHintArrow(null)
                const engine = new StockfishEngine()
                void engine.ready().then(async () => {
                  const best = await engine.bestMove(requestedFen, 12, 400)
                  engine.terminate()
                  const currentFen = gameRef.current?.fen ?? ''
                  if (!best?.uci || !hintResultIsCurrent(requestedFen, currentFen, requestId, hintRequest.current)) return
                  const parsed = parseUciMove(best.uci)
                  if (parsed) setHintArrow({ fen: requestedFen, startSquare: parsed.from, endSquare: parsed.to, color: '#e0b33a' })
                })
              }}
            >
              Hint
            </button>
          ) : null}
          {game.status === 'active' && seat !== 'spectator' ? (
            <button
              type="button"
              className="secondary-button"
              onClick={() => void run(() => offerDraw(game, secret))}
              disabled={Boolean(game.draw_offer_by) || sending}
            >
              Draw
            </button>
          ) : null}
          {game.status === 'active' && seat !== 'spectator' ? (
            <button type="button" className="danger-button" onClick={() => setConfirmResign(true)} disabled={sending}>
              Resign
            </button>
          ) : null}
          {finished ? (
            <button
              type="button"
              className="primary-button"
              onClick={requestRematch}
              disabled={seat === 'spectator' && !game.rematch_code}
            >
              {game.rematch_code ? 'Join rematch' : 'Rematch'}
            </button>
          ) : null}
          {finished ? (
            <button
              type="button"
              className="secondary-button"
              onClick={() => {
                onMenuClose?.()
                setReviewOpen(true)
                if (sans.length > 0) setViewPly(sans.length - 1)
              }}
              disabled={sans.length === 0}
            >
              Review
            </button>
          ) : null}
        </div>
        </StagePortal>
        {reconnecting ? <p className="form-error">Reconnecting…</p> : null}
        {error ? <p className="form-error">{error}</p> : null}
        {stageFit && finished && !reviewOpen && (seat !== 'spectator' || game.rematch_code) ? (
          <div className="stage-result">
            <p>{resultCopy(game)}</p>
            <button
              type="button"
              className="primary-button"
              onClick={requestRematch}
              disabled={seat === 'spectator' && !game.rematch_code}
            >
              {game.rematch_code ? 'Join rematch' : 'Rematch'}
            </button>
          </div>
        ) : null}
      </section>
      <StagePortal active={portalMenu}>
      <aside className="move-panel">
        <div className="scrub-bar">
          <button type="button" className="secondary-button" onClick={() => jump(shownPly - 1)} disabled={shownPly === 0}>
            Prev
          </button>
          <button type="button" className="secondary-button" onClick={() => jump(shownPly + 1)} disabled={!viewing}>
            Next
          </button>
          <button type="button" className="secondary-button" onClick={() => setViewPly(null)} disabled={!viewing}>
            Live
          </button>
        </div>
        <p className="opening-name">{opening ?? (waiting ? game.time_control_label : 'Starting position')}</p>
        {stageFit ? (
          <div className="stage-room">
            <strong className="room-code">{game.code}</strong>
            <button type="button" className="secondary-button" onClick={() => void copyLink()}>
              Copy invite link
            </button>
            {copied ? <p className="home-note">{copied}</p> : null}
          </div>
        ) : null}
        <MoveHistory moves={sans} labels={review ? review.moves.map((item) => item.label) : sans.map(() => null)} activePly={shownPly} onSelect={jump} />
        {seat === 'spectator' ? <p className="home-note">You are watching this game.</p> : null}
        <p className="hint-flag">{game.allow_hints ? 'Hints are on for this game' : 'Hints are off for this game'}</p>
        {seat !== 'spectator' && (seat === 'w' ? game.black_player_id : game.white_player_id) ? (
          <form
            className="nickname-form"
            onSubmit={(event) => {
              event.preventDefault()
              const opponent = seat === 'w' ? 'b' : 'w'
              const key = opponent === 'w' ? game.white_player_id : game.black_player_id
              if (!key) return
              saveNickname(key, nicknameDraft)
              void saveAccountNickname(key, nicknameDraft).catch(() => undefined)
              setNicknameDraft('')
              setGame({ ...game })
            }}
          >
            <input
              value={nicknameDraft}
              maxLength={24}
              placeholder="Private opponent nickname"
              aria-label="Private opponent nickname"
              onChange={(event) => setNicknameDraft(event.target.value)}
            />
            <button type="submit" className="secondary-button">Save name</button>
          </form>
        ) : null}
      </aside>
      </StagePortal>
      {pending && seat !== 'spectator' ? (
        <PromotionDialog
          color={seat}
          onCancel={() => setPending(null)}
          onSelect={(piece) => {
            move(pending.from, pending.to, piece)
            setPending(null)
          }}
        />
      ) : null}
      {confirmResign ? (
        <div className="modal-backdrop" role="presentation" onClick={() => setConfirmResign(false)}>
          <div className="promotion-dialog" role="dialog" aria-modal="true" aria-labelledby="resign-title" onClick={(event) => event.stopPropagation()}>
            <h2 id="resign-title">Resign this game?</h2>
            <p className="home-note">Your opponent will win.</p>
            <div className="dialog-actions">
              <button type="button" className="secondary-button" onClick={() => setConfirmResign(false)}>
                Cancel
              </button>
              <button
                type="button"
                className="danger-button"
                onClick={() => {
                  setConfirmResign(false)
                  playSound('end', muted)
                  void run(() => resignGame(game, secret))
                }}
              >
                Resign
              </button>
            </div>
          </div>
        </div>
      ) : null}
      {reviewOpen ? (
        <ReviewPanel
          progress={reviewProgress}
          review={review}
          moves={sans}
          labels={review ? review.moves.map((item) => item.label) : sans.map(() => null)}
          activePly={reviewOpen && shownPly < sans.length ? shownPly + 1 : shownPly}
          moveCount={sans.length}
          onJump={(ply) => jump(Math.max(0, ply - 1))}
          focusToken={reviewFocusToken}
          onClose={() => {
            setReviewOpen(false)
            setReviewProgress(null)
            setViewPly(null)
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
            beginWinReview(sans.length)
          }}
        />
      ) : null}
    </main>
  )
}