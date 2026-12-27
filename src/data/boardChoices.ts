import { CRYSTAL_ENABLED } from '../lib/boardView'
import type { BoardViewId } from '../types'

export type BoardChoice = {
  id: BoardViewId
  name: string
  thumb: string
}

const thumb = (file: string) => `${import.meta.env?.BASE_URL ?? '/'}boards/${file}`

const ALL_BOARD_CHOICES: BoardChoice[] = [
  { id: '3d', name: '3D Day Marble', thumb: thumb('thumb-day.svg') },
  { id: 'ebony', name: 'Ebony and Ivory', thumb: thumb('thumb-ebony.svg') },
  { id: 'crystal', name: 'Crystal', thumb: thumb('thumb-crystal.svg') },
  { id: 'jade', name: 'Green Jade', thumb: thumb('thumb-jade.svg') },
  { id: 'flat', name: 'Flat board', thumb: thumb('thumb-flat.svg') },
]

export const BOARD_CHOICES: BoardChoice[] = ALL_BOARD_CHOICES.filter(
  (choice) => choice.id !== 'crystal' || CRYSTAL_ENABLED,
)
