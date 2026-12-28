import { useEffect, useRef } from 'react'
import { betterMoveUci, type ReviewSummary } from '../lib/review'
import { graphPoint } from '../lib/review'
import { formatScore } from '../lib/chessUtils'
import type { MoveQuality } from '../types'
import { MoveHistory } from './MoveHistory'

type ReviewPanelProps = {
  progress: number | null
  review: ReviewSummary | null
  moves: string[]
  labels: Array<MoveQuality | null>
  activePly: number
  moveCount: number
  onJump: (ply: number) => void
  onClose: () => void
  /** Bumped when a live win auto-opens review so keyboard focus lands here. */
  focusToken?: number
}

const ORDER: MoveQuality[] = ['Book', 'Best', 'Good', 'Inaccuracy', 'Mistake', 'Blunder']

export function ReviewPanel({
  progress,
  review,
  moves,
  labels,
  activePly,
  moveCount,
  onJump,
  onClose,
  focusToken,
}: ReviewPanelProps) {
  const width = 320
  const height = 88
  const rootRef = useRef<HTMLElement | null>(null)
  const points = review?.moves ?? []
  const coords = points.map((move, index) => {
    const x = points.length === 1 ? width / 2 : (index / (points.length - 1)) * width
    const y = height / 2 - (graphPoint(move.evalWhite) / 6) * (height / 2 - 8)
    return { x, y, ply: move.ply }
  })
  const path = coords.map((point, index) => `${index === 0 ? 'M' : 'L'} ${point.x} ${point.y}`).join(' ')
  const current = review?.moves.find((move) => move.ply === activePly) ?? null
  const maxPly = review?.moves.length ?? moveCount
  const listMoves = review?.moves.map((move) => move.san) ?? moves
  const listLabels = review?.moves.map((move) => move.label) ?? labels

  useEffect(() => {
    if (focusToken == null) return
    const root = rootRef.current
    if (!root) return
    const focusReview = () => {
      const node = rootRef.current
      if (!node) return
      node.focus({ preventScroll: true })
      node.scrollIntoView({ block: 'nearest', inline: 'nearest' })
    }
    focusReview()
    // Double rAF: wait until the win dialog unmounts and layout settles.
    const outer = requestAnimationFrame(() => {
      focusReview()
      requestAnimationFrame(focusReview)
    })
    const backup = window.setTimeout(focusReview, 50)
    return () => {
      cancelAnimationFrame(outer)
      window.clearTimeout(backup)
    }
  }, [focusToken])

  return (
    <aside className="review-drawer" aria-label="Game review" ref={rootRef} tabIndex={-1}>
      <div className="dialog-header">
        <h2>Game review</h2>
        <button type="button" className="icon-button" onClick={onClose} aria-label="Close review">
          ×
        </button>
      </div>
      <div className="review-body">
        {progress !== null && !review ? (
          <div className="review-summary">
            <p className="status-meta">Analyzing moves… {Math.round(progress * 100)}%</p>
            <div className="progress" aria-valuenow={Math.round(progress * 100)} aria-valuemin={0} aria-valuemax={100}>
              <span style={{ width: `${Math.round(progress * 100)}%` }} />
            </div>
          </div>
        ) : null}
        {review ? (
          <div className="review-summary">
            <div className="accuracy-row">
              <div>
                <span>White</span>
                <strong>{review.whiteAccuracy === null ? '—' : `${review.whiteAccuracy}%`}</strong>
              </div>
              <div>
                <span>Black</span>
                <strong>{review.blackAccuracy === null ? '—' : `${review.blackAccuracy}%`}</strong>
              </div>
            </div>
            <div className="review-steps">
              <button type="button" className="secondary-button" onClick={() => onJump(0)} disabled={activePly <= 0}>
                First
              </button>
              <button
                type="button"
                className="secondary-button"
                onClick={() => onJump(Math.max(0, activePly - 1))}
                disabled={activePly <= 0}
              >
                Prev
              </button>
              <button
                type="button"
                className="secondary-button"
                onClick={() => onJump(Math.min(maxPly, activePly + 1))}
                disabled={activePly >= maxPly}
              >
                Next
              </button>
              <button
                type="button"
                className="secondary-button"
                onClick={() => onJump(maxPly)}
                disabled={activePly >= maxPly}
              >
                Last
              </button>
            </div>
            {current ? (
              <div className="review-move">
                <strong>
                  {current.san} · {current.label}
                </strong>
                <span>Eval {formatScore(current.evalWhite, null)}</span>
                <span>{betterMoveUci(current) ? `Better move ${betterMoveUci(current)}` : 'No better move'}</span>
              </div>
            ) : (
              <p className="status-meta">Starting position</p>
            )}
            <div className="count-row">
              {ORDER.map((label) => (
                <span key={label} className={`count q-${label.toLowerCase()}`}>
                  {label} {review.counts[label]}
                </span>
              ))}
            </div>
            <svg className="eval-graph" viewBox={`0 0 ${width} ${height}`} role="img" aria-label="Evaluation graph">
              <line x1="0" y1={height / 2} x2={width} y2={height / 2} />
              {path ? <path d={path} /> : null}
              {coords.map((point) => (
                <circle
                  key={point.ply}
                  cx={point.x}
                  cy={point.y}
                  r={point.ply === activePly ? 5 : 3.5}
                  className={point.ply === activePly ? 'is-active' : undefined}
                  onClick={() => onJump(point.ply)}
                >
                  <title>{`Move ${point.ply}`}</title>
                </circle>
              ))}
            </svg>
          </div>
        ) : null}
        <div className="review-move-list">
          <MoveHistory moves={listMoves} labels={listLabels} activePly={activePly} onSelect={onJump} />
        </div>
      </div>
    </aside>
  )
}
