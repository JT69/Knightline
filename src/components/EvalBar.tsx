import { formatScore, whiteShare } from '../lib/chessUtils'
import type { EngineScore } from '../types'

type EvalBarProps = {
  score: EngineScore
  orientation: 'white' | 'black'
}

export function EvalBar({ score, orientation }: EvalBarProps) {
  const share = whiteShare(score.cp, score.mate)
  const label = formatScore(score.cp, score.mate)
  const whiteAhead = (score.mate ?? score.cp ?? 0) >= 0

  return (
    <div
      className={`eval-wrap eval-wrap-${orientation}`}
      aria-label={`Evaluation ${label}`}
      title={`Evaluation ${label}${score.depth ? ` · depth ${score.depth}` : ''}`}
      style={{ ['--eval-share' as string]: `${share}%` }}
    >
      <span className={`eval-badge ${whiteAhead ? 'is-white' : 'is-black'}`}>{label}</span>
      <div className="eval-bar">
        <div className="eval-fill" style={{ height: `${share}%`, width: `${share}%` }} />
      </div>
    </div>
  )
}
