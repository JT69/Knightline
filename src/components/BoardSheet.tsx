import { PIECE_SETS, piecePreviewSrc } from '../data/pieceSets'
import { THEMES } from '../data/themes'
import { swatchStyle } from '../lib/boardLook'
import type { BoardViewId, PieceSetId, ThemeId } from '../types'

type BoardSheetProps = {
  theme: ThemeId
  pieceSet: PieceSetId
  boardView: BoardViewId
  keepAwake: boolean
  onTheme: (theme: ThemeId) => void
  onPieceSet: (pieceSet: PieceSetId) => void
  onBoardView: (boardView: BoardViewId) => void
  onKeepAwake: (keepAwake: boolean) => void
  onClose: () => void
}

export function BoardSheet({
  theme,
  pieceSet,
  boardView,
  keepAwake,
  onTheme,
  onPieceSet,
  onBoardView,
  onKeepAwake,
  onClose,
}: BoardSheetProps) {
  return (
    <div className="modal-backdrop" role="presentation" onClick={onClose}>
      <div className="promotion-dialog board-sheet" role="dialog" aria-modal="true" aria-labelledby="board-sheet-title" onClick={(event) => event.stopPropagation()}>
        <div className="dialog-header">
          <h2 id="board-sheet-title">Board</h2>
          <button type="button" className="icon-button" onClick={onClose} aria-label="Close board settings">
            ×
          </button>
        </div>
        <h3>Board</h3>
        <div className="view-row" role="group" aria-label="Board view">
          <button type="button" className={boardView === '3d' ? 'view-choice is-active' : 'view-choice'} onClick={() => onBoardView('3d')}>
            3D Day Marble
          </button>
          <button type="button" className={boardView === 'flat' ? 'view-choice is-active' : 'view-choice'} onClick={() => onBoardView('flat')}>
            Flat board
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
          Flat board colours and pieces stay saved while the 3D board is on.{' '}
          Traditional pieces by Colin M.L. Burnett, used under the BSD licence.{' '}
          <a href={`${import.meta.env.BASE_URL}pieces/traditional/LICENSE.txt`}>Licence and source</a>
          {' · '}
          <a href={`${import.meta.env.BASE_URL}marble/LICENSE.txt`}>3D asset credits</a>
        </p>
        <button type="button" className="secondary-button full-width" aria-pressed={keepAwake} onClick={() => onKeepAwake(!keepAwake)}>
          {keepAwake ? 'Keep screen awake: on' : 'Keep screen awake: off'}
        </button>
      </div>
    </div>
  )
}
