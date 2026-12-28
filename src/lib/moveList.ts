/** Ply 1 is White's first move. */
export function sideFromPly(ply: number): 'w' | 'b' {
  return ply % 2 === 1 ? 'w' : 'b'
}

/** Row classes for White/Black shading in move lists. */
export function moveRowClass(side: 'w' | 'b', active = false): string {
  const base = side === 'w' ? 'move-row is-white' : 'move-row is-black'
  return active ? `${base} is-active-row` : base
}

/** Pin a scroll container to its bottom edge so the latest move stays in view. */
export function scrollElementToBottom(el: HTMLElement | null | undefined): void {
  if (!el) return
  el.scrollTop = el.scrollHeight
}
