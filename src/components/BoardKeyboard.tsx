import { useMemo, useState } from 'react'
import { Chess } from 'chess.js'
import type { BoardOrientation } from '../types'

const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h']
const RANKS = [8, 7, 6, 5, 4, 3, 2, 1]

export function BoardKeyboard({
  fen,
  orientation,
  selected,
  onSquare,
}: {
  fen: string
  orientation: BoardOrientation
  selected: string | null
  onSquare: (square: string) => void
}) {
  const [focus, setFocus] = useState('e2')
  const labels = useMemo(() => squareLabels(fen), [fen])
  const files = orientation === 'white' ? FILES : [...FILES].reverse()
  const ranks = orientation === 'white' ? RANKS : [...RANKS].reverse()

  return (
    <div className="board-keyboard" role="grid" aria-label="Chess board">
      {ranks.map((rank) => (
        <div className="board-keyboard-row" role="row" key={rank}>
          {files.map((file) => {
            const square = `${file}${rank}`
            return (
              <button
                key={square}
                type="button"
                role="gridcell"
                tabIndex={focus === square ? 0 : -1}
                aria-label={labels[square]}
                aria-pressed={selected === square}
                onFocus={() => setFocus(square)}
                onClick={() => onSquare(square)}
                onKeyDown={(event) => {
                  const next = moveFocus(square, event.key, orientation)
                  if (!next) return
                  event.preventDefault()
                  setFocus(next)
                  const button = event.currentTarget.parentElement?.parentElement?.querySelector<HTMLButtonElement>(
                    `[aria-label^="${next} "]`,
                  )
                  button?.focus()
                }}
              />
            )
          })}
        </div>
      ))}
    </div>
  )
}

function squareLabels(fen: string): Record<string, string> {
  const game = new Chess(fen)
  const labels: Record<string, string> = {}
  for (const file of FILES) {
    for (const rank of RANKS) {
      const square = `${file}${rank}`
      const piece = game.get(square as never)
      labels[square] = piece
        ? `${square} ${piece.color === 'w' ? 'white' : 'black'} ${pieceName(piece.type)}`
        : `${square} empty`
    }
  }
  return labels
}

function pieceName(type: string): string {
  if (type === 'k') return 'king'
  if (type === 'q') return 'queen'
  if (type === 'r') return 'rook'
  if (type === 'b') return 'bishop'
  if (type === 'n') return 'knight'
  return 'pawn'
}

function moveFocus(square: string, key: string, orientation: BoardOrientation): string | null {
  const file = square.charCodeAt(0) - 97
  const rank = Number(square[1]) - 1
  const dir = orientation === 'white' ? 1 : -1
  let nextFile = file
  let nextRank = rank
  if (key === 'ArrowRight') nextFile += dir
  else if (key === 'ArrowLeft') nextFile -= dir
  else if (key === 'ArrowUp') nextRank += dir
  else if (key === 'ArrowDown') nextRank -= dir
  else return null
  if (nextFile < 0 || nextFile > 7 || nextRank < 0 || nextRank > 7) return square
  return `${String.fromCharCode(97 + nextFile)}${nextRank + 1}`
}
