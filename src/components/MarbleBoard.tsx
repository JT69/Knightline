import { useEffect, useRef, useState } from 'react'
import { StagePortal } from './StagePortal'
import type { BoardOrientation } from '../types'
import { CRYSTAL_ENABLED, type BoardQuality, type ThreeDLook } from '../lib/boardView'
import type { BoardMarks } from '../marble/board'
import { bindMarblePointer } from '../marble/pointer'
import type { MarbleScene } from '../marble/scene'

export type MarbleBoardProps = {
  look: ThreeDLook
  fen: string
  orientation: BoardOrientation
  marks: BoardMarks
  onSquare: (square: string) => void
  onReady: () => void
  onFail: () => void
  stageFit?: boolean
  menuOpen?: boolean
}

export function MarbleBoard({ look, fen, orientation, marks, onSquare, onReady, onFail, stageFit = false, menuOpen = false }: MarbleBoardProps) {
  const stageRef = useRef<HTMLDivElement | null>(null)
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const sceneRef = useRef<MarbleScene | null>(null)
  const fenRef = useRef(fen)
  const marksRef = useRef(marks)
  const orientationRef = useRef(orientation)
  const squareRef = useRef(onSquare)
  const readyRef = useRef(onReady)
  const failRef = useRef(onFail)
  const [quality, setQuality] = useState<BoardQuality>('high')
  const [generation, setGeneration] = useState(0)
  const recoveries = useRef(0)
  const qualityRef = useRef(quality)
  const stageFitRef = useRef(stageFit)

  useEffect(() => {
    fenRef.current = fen
    marksRef.current = marks
    orientationRef.current = orientation
    squareRef.current = onSquare
    readyRef.current = onReady
    failRef.current = onFail
    qualityRef.current = quality
    stageFitRef.current = stageFit
  })

  useEffect(() => {
    const canvas = canvasRef.current
    const host = stageRef.current
    if (!canvas || !host) return
    let cancelled = false
    let unbind = () => {}
    const fail = () => {
      if (!cancelled) failRef.current()
    }
    const sceneOptions = {
      canvas,
      orientation: orientationRef.current,
      quality: qualityRef.current,
      onSlowFrames: () => setQuality('smooth'),
      onContextLost: () => {
        if (recoveries.current < 1) {
          recoveries.current += 1
          setGeneration((value) => value + 1)
          return
        }
        failRef.current()
      },
    }
    const releasedLook = look === 'crystal' && !CRYSTAL_ENABLED ? 'marble' : look
    const loading =
      releasedLook === 'marble'
        ? import('../marble/scene').then((mod) => mod.createMarbleScene(sceneOptions))
        : releasedLook === 'jade'
          ? import('../marble/jadeScene').then((mod) => mod.createJadeScene(sceneOptions))
          : import('../marble/themeScene').then((mod) => mod.createThemeScene({ ...sceneOptions, look: releasedLook }))
    void loading
      .then((scene) => {
        if (cancelled) {
          scene.dispose()
          return
        }
        sceneRef.current = scene
        scene.setOrientation(orientationRef.current)
        scene.setPosition(fenRef.current, false)
        scene.setMarks(marksRef.current)
        scene.setStageFit(stageFitRef.current)
        unbind = bindMarblePointer(
          canvas,
          scene,
          (x, y) => {
            const square = scene.squareAt(x, y)
            if (square) squareRef.current(square)
          },
          () => undefined,
        )
        const debug = canvas as HTMLCanvasElement & {
          squareScreen?: (square: string) => { x: number; y: number }
          sceneStats?: () => { triangles: number; calls: number }
        }
        debug.squareScreen = (square) => scene.squareScreen(square)
        debug.sceneStats = () => scene.stats()
        readyRef.current()
      })
      .catch(fail)

    const observer = new ResizeObserver(() => sceneRef.current?.resize())
    observer.observe(host)
    return () => {
      cancelled = true
      observer.disconnect()
      unbind()
      sceneRef.current?.dispose()
      sceneRef.current = null
    }
  }, [generation, look])

  useEffect(() => {
    sceneRef.current?.setPosition(fen, true)
  }, [fen])

  useEffect(() => {
    sceneRef.current?.setMarks(marks)
  }, [marks])

  useEffect(() => {
    sceneRef.current?.setOrientation(orientation)
  }, [orientation])

  useEffect(() => {
    sceneRef.current?.setQuality(quality)
  }, [quality])

  useEffect(() => {
    sceneRef.current?.setStageFit(stageFit)
  }, [stageFit])

  return (
    <div className="marble-board" data-look={look}>
      <div className="marble-stage" ref={stageRef}>
        <canvas key={generation} ref={canvasRef} className="marble-canvas" aria-hidden="true" />
        <StagePortal active={stageFit && menuOpen}>
          <div className="marble-tools">
            <button type="button" onClick={() => sceneRef.current?.resetView()}>
              Reset view
            </button>
            <button type="button" onClick={() => sceneRef.current?.topView()}>
              Top
            </button>
            <button type="button" className={quality === 'high' ? 'is-active' : ''} onClick={() => setQuality('high')}>
              High
            </button>
            <button type="button" className={quality === 'smooth' ? 'is-active' : ''} onClick={() => setQuality('smooth')}>
              Smooth
            </button>
          </div>
        </StagePortal>
      </div>
    </div>
  )
}
