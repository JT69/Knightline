import type { BoardMarks } from './squares'
import { drawLookCoordinate, paintSquareMarks } from './lookBoard'

export function paintLookSquares(
  ctx: CanvasRenderingContext2D,
  size: number,
  marks: BoardMarks,
  paintSquare: (ctx: CanvasRenderingContext2D, x: number, y: number, cell: number, dark: boolean, file: number, rank: number) => void,
  darkInk: string,
  lightInk: string,
  mark?: {
    check: string
    lastTo: string
    lastFrom: string
    glyphScale?: number
    outlineFor?: (darkSquare: boolean) => string
  },
) {
  const cell = size / 8
  ctx.fillStyle = '#000'
  ctx.fillRect(0, 0, size, size)
  for (let rank = 0; rank < 8; rank++) {
    for (let file = 0; file < 8; file++) {
      const darkSquare = (file + rank) % 2 === 0
      const x = (7 - file) * cell
      const y = rank * cell
      paintSquare(ctx, x, y, cell, darkSquare, file, rank)
      const square = `${String.fromCharCode(97 + file)}${rank + 1}`
      if (mark) paintCrystalMarks(ctx, marks, square, x, y, cell, mark)
      else paintSquareMarks(ctx, marks, square, x, y, cell)
      if (marks.showCoordinates) {
        drawLookCoordinate(
          ctx,
          square,
          file,
          rank,
          x,
          y,
          cell,
          darkSquare,
          marks.orientation,
          darkInk,
          lightInk,
          mark?.glyphScale ?? 0.26,
          mark?.outlineFor?.(darkSquare),
        )
      }
    }
  }
}

function paintCrystalMarks(
  ctx: CanvasRenderingContext2D,
  marks: BoardMarks,
  square: string,
  x: number,
  y: number,
  cell: number,
  mark: { check: string; lastTo: string; lastFrom: string },
) {
  const inset = 3
  if (marks.checkSquare === square) {
    ctx.fillStyle = mark.check
    ctx.fillRect(x + inset, y + inset, cell - inset * 2, cell - inset * 2)
  } else if (marks.lastMove?.to === square) {
    ctx.fillStyle = mark.lastTo
    ctx.fillRect(x + inset, y + inset, cell - inset * 2, cell - inset * 2)
  } else if (marks.lastMove?.from === square) {
    ctx.fillStyle = mark.lastFrom
    ctx.fillRect(x + inset, y + inset, cell - inset * 2, cell - inset * 2)
  }
}
