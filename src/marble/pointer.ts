export type PointerScene = {
  beginPointer: (id: number, x: number, y: number) => void
  movePointer: (id: number, x: number, y: number) => void
  endPointer: (id: number) => void
  wasGesture: () => boolean
}

export function bindMarblePointer(
  canvas: HTMLCanvasElement,
  scene: PointerScene,
  onTap: (x: number, y: number) => void,
  invalidate: () => void,
): () => void {
  let downX = 0
  let downY = 0
  const point = (event: PointerEvent) => {
    const rect = canvas.getBoundingClientRect()
    return { x: event.clientX - rect.left, y: event.clientY - rect.top }
  }
  const down = (event: PointerEvent) => {
    try {
      canvas.setPointerCapture(event.pointerId)
    } catch {
      // Synthetic events may not own a pointer.
    }
    const p = point(event)
    downX = p.x
    downY = p.y
    scene.beginPointer(event.pointerId, p.x, p.y)
    invalidate()
  }
  const move = (event: PointerEvent) => {
    const p = point(event)
    scene.movePointer(event.pointerId, p.x, p.y)
  }
  const up = (event: PointerEvent) => {
    const p = point(event)
    const dragged = scene.wasGesture() || Math.hypot(p.x - downX, p.y - downY) > 14
    scene.endPointer(event.pointerId)
    if (!dragged) onTap(event.clientX, event.clientY)
  }
  const cancel = (event: PointerEvent) => scene.endPointer(event.pointerId)
  canvas.addEventListener('pointerdown', down)
  canvas.addEventListener('pointermove', move)
  canvas.addEventListener('pointerup', up)
  canvas.addEventListener('pointercancel', cancel)
  return () => {
    canvas.removeEventListener('pointerdown', down)
    canvas.removeEventListener('pointermove', move)
    canvas.removeEventListener('pointerup', up)
    canvas.removeEventListener('pointercancel', cancel)
  }
}
