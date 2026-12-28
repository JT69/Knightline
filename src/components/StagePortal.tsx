import { useLayoutEffect, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'

export const STAGE_MENU_BODY_ID = 'stage-menu-body'
export const STAGE_RIGHT_PANE_ID = 'stage-right-pane'
export const STAGE_RIGHT_STATUS_ID = 'stage-right-status'
export const STAGE_RIGHT_MENU_ID = 'stage-right-menu'
export const STAGE_RIGHT_TOOLS_ID = 'stage-right-tools'
export const STAGE_RIGHT_CONTROLS_ID = 'stage-right-controls'

export function StagePortal({
  active,
  hostId = STAGE_MENU_BODY_ID,
  children,
}: {
  active: boolean
  hostId?: string
  children: ReactNode
}) {
  const [host, setHost] = useState<HTMLElement | null>(null)
  useLayoutEffect(() => {
    setHost(active ? document.getElementById(hostId) : null)
  }, [active, hostId])
  if (active && host) return createPortal(children, host)
  return children
}
