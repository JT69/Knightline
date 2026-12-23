export type HintMark = {
  fen: string
  startSquare: string
  endSquare: string
  color: string
}

/** A hint belongs to the position it was calculated for, and only while that position is on the board. */
export function hintForPosition(hint: HintMark | null, fen: string, live: boolean): HintMark | null {
  if (!hint || !live || hint.fen !== fen) return null
  return hint
}

/** Drop a finished search when the player has already left the position it analysed. */
export function hintResultIsCurrent(requestedFen: string, currentFen: string, requestId: number, currentId: number): boolean {
  return requestId === currentId && requestedFen === currentFen
}
