import { PIECE_SETS, piecePreviewSrc } from '../data/pieceSets'
import { THEMES } from '../data/themes'
import { swatchStyle } from '../lib/boardLook'
import type { PieceSetId, ThemeId } from '../types'

type BoardSheetProps = {
  theme: ThemeId
  pieceSet: PieceSetId
  keepAwake: boolean
  onTheme: (theme: ThemeId) => void
  onPieceSet: (pieceSet: PieceSetId) => void
  onKeepAwake: (keepAwake: boolean) => void
  onClose: () => void
}

export function BoardSheet({ theme, pieceSet, keepAwake, onTheme, onPieceSet, onKeepAwake, onClose }: BoardSheetProps) {
  return (
    <div className="modal-backdrop" role="presentation" onClick={onClose}>
      <div className="promotion-dialog board-sheet" role="dialog" aria-modal="true" aria-labelledby="board-sheet-title" onClick={(event) => event.stopPropagation()}>
        <div className="dialog-header">
          <h2 id="board-sheet-title">Board</h2>
          <button type="button" className="icon-button" onClick={onClose} aria-label="Close board settings">
            ×
          </button>
        </div>
        <h3>Board style</h3>
        <div className="theme-row">
          {THEMES.map((item) => (
            <button
              key={item.id}
              type="button"
              className={theme === item.id ? 'theme-swatch is-active' : 'theme-swatch'}
              onClick={() => onTheme(item.id)}
            >
              <span style={swatchStyle(item, 'light')} />
              <span style={swatchStyle(item, 'dark')} />
              {item.name}
            </button>
          ))}
        </div>
        <h3>Pieces</h3>
        <div className="piece-row">
          {PIECE_SETS.map((set) => (
            <button
              key={set.id}
              type="button"
              className={pieceSet === set.id ? 'piece-choice is-active' : 'piece-choice'}
              onClick={() => onPieceSet(set.id)}
            >
              <img src={piecePreviewSrc(set.id, 'wN')} alt="" />
              <img src={piecePreviewSrc(set.id, 'bN')} alt="" />
              {set.name}
            </button>
          ))}
        </div>
        <p className="home-note">
          Traditional pieces by Colin M.L. Burnett, used under the BSD licence.{' '}
          <a href={`${import.meta.env.BASE_URL}pieces/traditional/LICENSE.txt`}>Licence and source</a>
        </p>
        <button type="button" className="secondary-button full-width" aria-pressed={keepAwake} onClick={() => onKeepAwake(!keepAwake)}>
          {keepAwake ? 'Keep screen awake: on' : 'Keep screen awake: off'}
        </button>
      </div>
    </div>
  )
}
