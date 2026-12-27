import { BOARD_CHOICES } from '../data/boardChoices'
import type { BoardViewId } from '../types'

type BoardChoicesProps = {
  value: BoardViewId
  onChange: (boardView: BoardViewId) => void
}

export function BoardChoices({ value, onChange }: BoardChoicesProps) {
  return (
    <div className="view-row" role="group" aria-label="Board view">
      {BOARD_CHOICES.map((choice) => (
        <button
          key={choice.id}
          type="button"
          className={value === choice.id ? 'view-choice is-active' : 'view-choice'}
          aria-pressed={value === choice.id}
          onClick={() => onChange(choice.id)}
        >
          <img src={choice.thumb} alt="" />
          <span>{choice.name}</span>
        </button>
      ))}
    </div>
  )
}
