import { useLayoutEffect, useRef } from 'react'
import { moveRowClass, scrollElementToBottom, sideFromPly } from '../lib/moveList'
import type { MoveQuality } from '../types'

type MoveHistoryProps = {
  moves: string[]
  labels: Array<MoveQuality | null>
  activePly: number
  onSelect: (ply: number) => void
}

const QUALITY_CLASS: Record<MoveQuality, string> = {
  Book: 'q-book',
  Best: 'q-best',
  Good: 'q-good',
  Inaccuracy: 'q-inaccuracy',
  Mistake: 'q-mistake',
  Blunder: 'q-blunder',
}

export function MoveHistory({ moves, labels, activePly, onSelect }: MoveHistoryProps) {
  const listRef = useRef<HTMLDivElement | null>(null)
  const labelKey = labels.map((label) => label ?? '').join('|')

  useLayoutEffect(() => {
    scrollElementToBottom(listRef.current)
  }, [moves.length, labelKey, activePly])

  return (
    <div className="move-history" aria-label="Move history" ref={listRef}>
      {moves.length === 0 ? (
        <p className="history-empty">Moves will appear here.</p>
      ) : (
        <ol>
          {moves.map((san, index) => {
            const ply = index + 1
            const side = sideFromPly(ply)
            const label = labels[index]
            const active = ply === activePly
            return (
              <li
                key={ply}
                className={moveRowClass(side, active)}
                data-side={side}
                data-ply={ply}
              >
                <span className="move-number">{side === 'w' ? `${Math.ceil(ply / 2)}.` : ''}</span>
                <button
                  type="button"
                  className={active ? 'move-san is-active' : 'move-san'}
                  onClick={() => onSelect(ply)}
                >
                  {san}
                  {label ? <i className={QUALITY_CLASS[label]}>{label}</i> : null}
                </button>
              </li>
            )
          })}
        </ol>
      )}
    </div>
  )
}
