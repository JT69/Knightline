import * as THREE from 'three'

export interface BoardMarks {
  selected: string | null
  destinations: string[]
  occupied: Record<string, boolean>
  lastMove: { from: string; to: string } | null
  checkSquare: string | null
  arrows: { from: string; to: string; color: string }[]
  showCoordinates: boolean
  orientation: 'white' | 'black'
}

export function squareCenter(square: string): THREE.Vector3 {
  const file = square.charCodeAt(0) - 97
  const rank = Number(square[1]) - 1
  // a-file sits on +x so White, looking from -z, sees the a-file on the left.
  return new THREE.Vector3(3.5 - file, 0, rank - 3.5)
}
