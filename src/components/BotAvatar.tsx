import type { BotGlyph } from '../data/bots'

type BotAvatarProps = {
  color: string
  glyph: BotGlyph
  label: string
  size?: number
}

export function BotAvatar({ color, glyph, label, size = 40 }: BotAvatarProps) {
  return (
    <svg className="avatar" width={size} height={size} viewBox="0 0 48 48" role="img" aria-label={label}>
      <circle cx="24" cy="24" r="24" fill={color} />
      <g fill="#f7f3ea">
        {glyph === 'pawn' ? (
          <>
            <circle cx="24" cy="16" r="5" />
            <path d="M18 24h12l3 10H15z" />
          </>
        ) : null}
        {glyph === 'knight' ? (
          <path d="M16 34h16l-1-4c2 0 4-2 4-5 0-3-1-4-2-6l3-5-4 1c-1-3-4-5-7-5-5 0-8 4-8 9v3l-3 2 2 2v8z" />
        ) : null}
        {glyph === 'rook' ? <path d="M14 12h4v4h4v-4h4v4h4v-4h4v22H14z" /> : null}
        {glyph === 'bishop' ? <path d="M24 10l8 10c2 3 1 6-1 8l2 6H15l2-6c-2-2-3-5-1-8z" /> : null}
        {glyph === 'queen' ? <path d="M12 34l3-16 5 7 4-10 4 10 5-7 3 16z" /> : null}
        {glyph === 'king' ? (
          <>
            <path d="M22 10h4v4h4v4h-4v4h-4v-4h-4v-4h4z" />
            <path d="M16 26h16l2 8H14z" />
          </>
        ) : null}
        {glyph === 'crown' ? <path d="M12 32l3-12 5 6 4-8 4 8 5-6 3 12z" /> : null}
        {glyph === 'sliders' ? (
          <>
            <rect x="14" y="16" width="20" height="3" rx="1.5" />
            <rect x="14" y="25" width="20" height="3" rx="1.5" />
            <circle cx="20" cy="17.5" r="3" fill={color} />
            <circle cx="30" cy="26.5" r="3" fill={color} />
          </>
        ) : null}
      </g>
    </svg>
  )
}
