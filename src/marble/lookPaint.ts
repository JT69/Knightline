import type { BoardMarks } from './squares'
import { drawLookCoordinate, paintSquareMarks } from './lookBoard'

export function paintLookSquares(
  ctx: CanvasRenderingContext2D,
  size: number,
  marks: BoardMarks,
  paintSquare: (ctx: CanvasRenderingContext2D, x: number, y: number, cell: number, dark: boolean, file: number, rank: number) => void,
  darkInk: string,
  lightInk: string,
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
      paintSquareMarks(ctx, marks, square, x, y, cell)
      if (marks.showCoordinates) {
        drawLookCoordinate(ctx, square, file, rank, x, y, cell, darkSquare, marks.orientation, darkInk, lightInk)
      }
    }
  }
}
