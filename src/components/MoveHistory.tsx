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
  const rows: Array<{ number: number; white?: string; black?: string; whiteIndex?: number; blackIndex?: number }> = []
  for (let index = 0; index < moves.length; index += 2) {
    rows.push({
      number: index / 2 + 1,
      white: moves[index],
      black: moves[index + 1],
      whiteIndex: index,
      blackIndex: moves[index + 1] ? index + 1 : undefined,
    })
  }

  const cell = (san: string | undefined, index: number | undefined) => {
    if (!san || index === undefined) return <span className="move-san" />
    const label = labels[index]
    const ply = index + 1
    return (
      <button
        type="button"
        className={ply === activePly ? 'move-san is-active' : 'move-san'}
        onClick={() => onSelect(ply)}
      >
        {san}
        {label ? <i className={QUALITY_CLASS[label]}>{label}</i> : null}
      </button>
    )
  }

  return (
    <div className="move-history" aria-label="Move history">
      {rows.length === 0 ? (
        <p className="history-empty">Moves will appear here.</p>
      ) : (
        <ol>
          {rows.map((row) => (
            <li key={row.number}>
              <span className="move-number">{row.number}.</span>
              {cell(row.white, row.whiteIndex)}
              {cell(row.black, row.blackIndex)}
            </li>
          ))}
        </ol>
      )}
    </div>
  )
}
