import type { ThemeId } from '../types'

export type BoardTheme = {
  id: ThemeId
  name: string
  light: string
  dark: string
}

export const THEMES: BoardTheme[] = [
  { id: 'classic', name: 'Classic Green', light: '#eeeed2', dark: '#769656' },
  { id: 'walnut', name: 'Walnut Wood', light: '#f0d9b5', dark: '#8b5a3c' },
  { id: 'slate', name: 'Slate Blue', light: '#dee3e6', dark: '#5d7b93' },
]

export function themeById(id: ThemeId): BoardTheme {
  return THEMES.find((theme) => theme.id === id) ?? THEMES[1]
}
