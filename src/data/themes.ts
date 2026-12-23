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
  { id: 'ocean', name: 'Ocean', light: '#d6e4ea', dark: '#3d7a8c' },
  { id: 'rose', name: 'Rosewood', light: '#f3ddd6', dark: '#a45c62' },
  { id: 'forest', name: 'Forest', light: '#e4ead2', dark: '#4f6f45' },
  { id: 'midnight', name: 'Midnight', light: '#c5cdd6', dark: '#3c4a5c' },
  { id: 'sand', name: 'Sand', light: '#f6edd8', dark: '#c4a46a' },
]

export function themeById(id: ThemeId): BoardTheme {
  return THEMES.find((theme) => theme.id === id) ?? THEMES[1]
}
