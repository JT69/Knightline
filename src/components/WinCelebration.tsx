import { useEffect, useId, useRef } from 'react'

export type WinCelebrationProps = {
  headline: string
  reasonLabel: string
  youWon: boolean
  onDismiss: () => void
  onReview: () => void
}

export function WinCelebration({ headline, reasonLabel, youWon, onDismiss, onReview }: WinCelebrationProps) {
  const titleId = useId()
  const reviewRef = useRef<HTMLButtonElement | null>(null)

  useEffect(() => {
    reviewRef.current?.focus()
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault()
        onDismiss()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onDismiss])

  return (
    <div
      className={youWon ? 'win-celebration is-win' : 'win-celebration is-loss'}
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      onClick={onDismiss}
    >
      <div className="win-celebration-card" onClick={(event) => event.stopPropagation()}>
        <div className="win-celebration-burst" aria-hidden="true">
          {Array.from({ length: 12 }, (_, index) => (
            <span key={index} className={`win-particle win-particle-${index + 1}`} />
          ))}
        </div>
        <div className="win-trophy" aria-hidden="true">
          <svg viewBox="0 0 64 64" width="64" height="64">
            <path
              fill="currentColor"
              d="M18 10h28v6c0 8.3-5.4 15.3-13 17.5V40h6v4H25v-4h6v-6.5C23.4 31.3 18 24.3 18 16V10zm-4 2h-4c0 7 3.6 10.8 8 12.4V14h-4v-2zm36 0h-4v2h-4v10.4c4.4-1.6 8-5.4 8-12.4zM22 48h20v4H22v-4zm-4 6h28v4H18v-4z"
            />
          </svg>
        </div>
        <p className="win-celebration-eyebrow">{reasonLabel}</p>
        <h2 id={titleId}>{headline}</h2>
        <div className="win-celebration-actions">
          <button type="button" className="secondary-button" onClick={onDismiss}>
            Dismiss
          </button>
          <button
            type="button"
            className="primary-button"
            ref={reviewRef}
            onClick={() => {
              onReview()
            }}
          >
            Review
          </button>
        </div>
      </div>
    </div>
  )
}
