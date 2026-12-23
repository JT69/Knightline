import type { Color, Square } from 'chess.js'

export function nextSelectedSquare(args: {
  selected: Square | null
  target: Square
  destinations: Square[]
  pieceColor: Color | null
  playerColor: Color
}): { selected: Square | null; moveTo: Square | null } {
  if (args.selected && args.destinations.includes(args.target)) {
    return { selected: args.selected, moveTo: args.target }
  }
  if (args.selected === args.target) {
    return { selected: null, moveTo: null }
  }
  if (args.pieceColor === args.playerColor) {
    return { selected: args.target, moveTo: null }
  }
  return { selected: null, moveTo: null }
}
