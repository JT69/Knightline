import type { ReviewSummary } from '../lib/review'
import { graphPoint } from '../lib/review'
import type { MoveQuality } from '../types'

type ReviewPanelProps = {
  progress: number | null
  review: ReviewSummary | null
  activePly: number
  onJump: (ply: number) => void
  onClose: () => void
}

const ORDER: MoveQuality[] = ['Book', 'Best', 'Good', 'Inaccuracy', 'Mistake', 'Blunder']

export function ReviewPanel({ progress, review, activePly, onJump, onClose }: ReviewPanelProps) {
  const width = 320
  const height = 120
  const points = review?.moves ?? []
  const coords = points.map((move, index) => {
    const x = points.length === 1 ? width / 2 : (index / (points.length - 1)) * width
    const y = height / 2 - (graphPoint(move.evalWhite) / 6) * (height / 2 - 8)
    return { x, y, ply: move.ply }
  })
  const path = coords.map((point, index) => `${index === 0 ? 'M' : 'L'} ${point.x} ${point.y}`).join(' ')

  return (
    <aside className="review-drawer" aria-label="Game review">
      <div className="dialog-header">
        <h2>Game review</h2>
        <button type="button" className="icon-button" onClick={onClose} aria-label="Close review">
          ×
        </button>
      </div>
      {progress !== null && !review ? (
        <div>
          <p className="status-meta">Analyzing moves… {Math.round(progress * 100)}%</p>
          <div className="progress" aria-valuenow={Math.round(progress * 100)} aria-valuemin={0} aria-valuemax={100}>
            <span style={{ width: `${Math.round(progress * 100)}%` }} />
          </div>
        </div>
      ) : null}
      {review ? (
        <>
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
          <p className="status-meta">Tap the graph to jump. Mistakes show the engine move.</p>
        </>
      ) : null}
    </aside>
  )
}
