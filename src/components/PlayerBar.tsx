import type { Color } from 'chess.js'
import { BotAvatar } from './BotAvatar'
import { CapturedPieces } from './CapturedPieces'
import { formatClock } from '../lib/clock'
import type { BotGlyph } from '../data/bots'
import type { BoardViewId, CapturedPiece } from '../types'

type PlayerBarProps = {
  name: string
  rating: number | null
  color: Color
  avatar: { fill: string; glyph: BotGlyph }
  pieces: CapturedPiece[]
  advantage: number
  clockMs: number | null
  low: boolean
  presence?: 'online' | 'offline' | null
  place?: 'top' | 'bottom'
  boardView?: BoardViewId
}

export function PlayerBar({
  name,
  rating,
  color,
  avatar,
  pieces,
  advantage,
  clockMs,
  low,
  presence = null,
  place,
  boardView,
}: PlayerBarProps) {
  return (
    <div className={place ? `player-bar is-${place}` : 'player-bar'}>
      <BotAvatar color={avatar.fill} glyph={avatar.glyph} label={name} />
      <div className="player-id">
        <strong>
          {name}
          {presence ? (
            <i
              className={presence === 'online' ? 'presence-dot is-online' : 'presence-dot'}
              data-presence={presence}
              aria-label={presence === 'online' ? 'Online' : 'Offline'}
            />
          ) : null}
        </strong>
        <span>
          {color === 'w' ? 'White' : 'Black'}
          {rating !== null ? <em className="rating-badge">{rating}</em> : null}
        </span>
      </div>
      <CapturedPieces color={color} pieces={pieces} advantage={advantage} boardView={boardView} />
      {clockMs !== null ? (
        <span className={low ? 'clock is-low' : 'clock'} aria-label={`${name} clock`}>
          {formatClock(clockMs)}
        </span>
      ) : null}
    </div>
  )
}
