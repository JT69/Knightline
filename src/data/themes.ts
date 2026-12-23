import type { ThemeId } from '../types'

const boardAsset = (file: string) => `${import.meta.env.BASE_URL}boards/${file}`

export type BoardTheme = {
  id: ThemeId
  name: string
  light: string
  dark: string
  lightTexture?: string
  darkTexture?: string
  lightNotation: string
  darkNotation: string
}

export const THEMES: BoardTheme[] = [
  { id: 'classic', name: 'Classic Green', light: '#eeeed2', dark: '#769656', lightNotation: '#5d7344', darkNotation: '#f4f4dc' },
  { id: 'walnut', name: 'Walnut Wood', light: '#f0d9b5', dark: '#8b5a3c', lightNotation: '#6d4a30', darkNotation: '#f6e6cc' },
  { id: 'slate', name: 'Slate Blue', light: '#dee3e6', dark: '#5d7b93', lightNotation: '#3e5566', darkNotation: '#eef3f6' },
  { id: 'ocean', name: 'Ocean', light: '#d6e4ea', dark: '#3d7a8c', lightNotation: '#2c5866', darkNotation: '#e7f3f6' },
  { id: 'rose', name: 'Rosewood', light: '#f3ddd6', dark: '#a45c62', lightNotation: '#7a4046', darkNotation: '#fbecea' },
  { id: 'forest', name: 'Forest', light: '#e4ead2', dark: '#4f6f45', lightNotation: '#3c5434', darkNotation: '#f1f5e6' },
  { id: 'midnight', name: 'Midnight', light: '#c5cdd6', dark: '#3c4a5c', lightNotation: '#2a3440', darkNotation: '#e7edf2' },
  { id: 'sand', name: 'Sand', light: '#f6edd8', dark: '#c4a46a', lightNotation: '#7a6438', darkNotation: '#fff8ea' },
  {
    id: 'maple',
    name: 'Maple',
    light: '#f0ddb8',
    dark: '#c4844c',
    lightTexture: boardAsset('maple-light.svg'),
    darkTexture: boardAsset('maple-dark.svg'),
    lightNotation: '#6a4524',
    darkNotation: '#fff4e4',
  },
  {
    id: 'darkoak',
    name: 'Dark Oak',
    light: '#ddb484',
    dark: '#5c341c',
    lightTexture: boardAsset('oak-light.svg'),
    darkTexture: boardAsset('oak-dark.svg'),
    lightNotation: '#5a3418',
    darkNotation: '#f8e6d0',
  },
  {
    id: 'marble',
    name: 'Marble',
    light: '#f4f1ea',
    dark: '#6f767c',
    lightTexture: boardAsset('marble-light.svg'),
    darkTexture: boardAsset('marble-dark.svg'),
    lightNotation: '#4e555a',
    darkNotation: '#f7f5f0',
  },
  {
    id: 'ink',
    name: 'Ink',
    light: '#e7e1d4',
    dark: '#2c3338',
    lightTexture: boardAsset('ink-light.svg'),
    darkTexture: boardAsset('ink-dark.svg'),
    lightNotation: '#3c3832',
    darkNotation: '#f3efe6',
  },
]

export function themeById(id: ThemeId): BoardTheme {
  return THEMES.find((theme) => theme.id === id) ?? THEMES[1]
}

export function isThemeId(value: string): value is ThemeId {
  return THEMES.some((theme) => theme.id === value)
}
