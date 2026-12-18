export type BotGlyph = 'pawn' | 'knight' | 'rook' | 'bishop' | 'queen' | 'king' | 'crown' | 'sliders'

export type Bot = {
  id: string
  name: string
  elo: number
  tier: string
  blurb: string
  color: string
  glyph: BotGlyph
}

export const BOTS: Bot[] = [
  {
    id: 'pip',
    name: 'Pip',
    elo: 400,
    tier: 'Beginner',
    blurb: 'Learning how the pieces move.',
    color: '#7ea36a',
    glyph: 'pawn',
  },
  {
    id: 'casey',
    name: 'Casey',
    elo: 800,
    tier: 'Casual',
    blurb: 'Likes open games and the odd fork.',
    color: '#5b8def',
    glyph: 'knight',
  },
  {
    id: 'morgan',
    name: 'Morgan',
    elo: 1200,
    tier: 'Club',
    blurb: 'A steady club regular.',
    color: '#c4844a',
    glyph: 'rook',
  },
  {
    id: 'riley',
    name: 'Riley',
    elo: 1500,
    tier: 'Intermediate',
    blurb: 'Punishes loose pieces.',
    color: '#3aa39a',
    glyph: 'bishop',
  },
  {
    id: 'avery',
    name: 'Avery',
    elo: 1800,
    tier: 'Advanced',
    blurb: 'Plans ahead and calculates.',
    color: '#8b6bb8',
    glyph: 'queen',
  },
  {
    id: 'quinn',
    name: 'Quinn',
    elo: 2200,
    tier: 'Master',
    blurb: 'Rarely misses a tactic.',
    color: '#d4a84a',
    glyph: 'king',
  },
  {
    id: 'sage',
    name: 'Sage',
    elo: 2400,
    tier: 'Grandmaster',
    blurb: 'The strongest setting on this engine.',
    color: '#c4503d',
    glyph: 'crown',
  },
]

export const CUSTOM_BOT: Bot = {
  id: 'custom',
  name: 'Custom',
  elo: 1200,
  tier: 'Custom',
  blurb: 'Set any rating from 400 to 2400.',
  color: '#6d645b',
  glyph: 'sliders',
}

export function botById(id: string): Bot {
  return BOTS.find((bot) => bot.id === id) ?? CUSTOM_BOT
}

export function nearestBot(elo: number): Bot {
  return BOTS.reduce((best, bot) =>
    Math.abs(bot.elo - elo) < Math.abs(best.elo - elo) ? bot : best,
  )
}
