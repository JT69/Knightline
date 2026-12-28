import { useEffect, useRef, useState } from 'react'
import {
  fullscreenSupported,
  laptopStageMatches,
  pullCloses,
  pullOpens,
  stageFlatSidePanesFit,
} from '../lib/stageLayout'

export function useLaptopStage(): boolean {
  const [on, setOn] = useState(() =>
    typeof window === 'undefined' ? false : laptopStageMatches(window.innerWidth, window.innerHeight),
  )
  useEffect(() => {
    const update = () => setOn(laptopStageMatches(window.innerWidth, window.innerHeight))
    update()
    window.addEventListener('resize', update)
    return () => window.removeEventListener('resize', update)
  }, [])
  return on
}

/** Whether the desktop stage (flat or 3D) has room for permanent left/right panes. */
export function useFlatSidePanes(): boolean {
  const [on, setOn] = useState(() =>
    typeof window === 'undefined' ? false : stageFlatSidePanesFit(window.innerWidth, window.innerHeight),
  )
  useEffect(() => {
    const update = () => setOn(stageFlatSidePanesFit(window.innerWidth, window.innerHeight))
    update()
    window.addEventListener('resize', update)
    return () => window.removeEventListener('resize', update)
  }, [])
  return on
}

export function useBrowserFullscreen() {
  const [supported, setSupported] = useState(false)
  const [active, setActive] = useState(false)
  useEffect(() => {
    const sync = () => {
      setSupported(fullscreenSupported())
      setActive(Boolean(document.fullscreenElement))
    }
    sync()
    document.addEventListener('fullscreenchange', sync)
    return () => document.removeEventListener('fullscreenchange', sync)
  }, [])
  const toggle = () => {
    if (!fullscreenSupported()) return
    if (document.fullscreenElement) void document.exitFullscreen()
    else void document.documentElement.requestFullscreen()
  }
  return { supported, active, toggle }
}

type StageMenuProps = {
  open: boolean
  onOpen: () => void
  onClose: () => void
  fullscreenSupported: boolean
  fullscreenActive: boolean
  onToggleFullscreen: () => void
}

export function StageMenu({
  open,
  onOpen,
  onClose,
  fullscreenSupported: canFullscreen,
  fullscreenActive,
  onToggleFullscreen,
}: StageMenuProps) {
  const drag = useRef<{ y: number; moved: boolean } | null>(null)

  useEffect(() => {
    if (!open) return
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      if (document.querySelector('[role="dialog"]')) return
      event.preventDefault()
      onClose()
    }
    const onPointer = (event: PointerEvent) => {
      const target = event.target
      if (!(target instanceof Element)) return
      if (target.closest('.stage-handle, .stage-menu-sheet, .topbar, .controls, .move-panel, .marble-tools, .modal-backdrop, .review-drawer')) {
        return
      }
      if (target.closest('.board-frame, .marble-stage, .play-board')) onClose()
    }
    window.addEventListener('keydown', onKey)
    window.addEventListener('pointerdown', onPointer)
    return () => {
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('pointerdown', onPointer)
    }
  }, [open, onClose])

  return (
    <>
      <button
        type="button"
        className="stage-handle"
        aria-expanded={open}
        aria-controls="stage-menu"
        aria-label={open ? 'Close game menu' : 'Open game menu'}
        onClick={() => {
          if (drag.current?.moved) return
          if (open) onClose()
          else onOpen()
        }}
        onPointerDown={(event) => {
          drag.current = { y: event.clientY, moved: false }
          event.currentTarget.setPointerCapture(event.pointerId)
        }}
        onPointerMove={(event) => {
          if (!drag.current) return
          const delta = event.clientY - drag.current.y
          if (Math.abs(delta) > 6) drag.current.moved = true
          if (!open && pullOpens(delta)) onOpen()
          if (open && pullCloses(delta)) onClose()
        }}
        onPointerUp={() => {
          window.setTimeout(() => {
            drag.current = null
          }, 0)
        }}
      >
        <span className="stage-handle-bar" aria-hidden="true" />
        <span>Menu</span>
      </button>
      <div
        id="stage-menu"
        className={open ? 'stage-menu-sheet is-open' : 'stage-menu-sheet'}
        role="region"
        aria-label="Game menu"
        hidden={!open}
      >
        {canFullscreen ? (
          <button type="button" className="secondary-button stage-fullscreen" onClick={onToggleFullscreen}>
            {fullscreenActive ? 'Leave full screen' : 'Full screen'}
          </button>
        ) : null}
        <div id="stage-menu-body" className="stage-menu-body" />
      </div>
    </>
  )
}
