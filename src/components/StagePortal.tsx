import { useLayoutEffect, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'

export function StagePortal({ active, children }: { active: boolean; children: ReactNode }) {
  const [host, setHost] = useState<HTMLElement | null>(null)
  useLayoutEffect(() => {
    setHost(active ? document.getElementById('stage-menu-body') : null)
  }, [active])
  if (active && host) return createPortal(children, host)
  return children
}
