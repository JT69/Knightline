import { useState } from 'react'

type ImportExportModalProps = {
  pgn: string
  fen: string
  onClose: () => void
  onLoadPgn: (pgn: string) => string | null
  onLoadFen: (fen: string) => string | null
}

export function ImportExportModal({
  pgn,
  fen,
  onClose,
  onLoadPgn,
  onLoadFen,
}: ImportExportModalProps) {
  const [tab, setTab] = useState<'pgn' | 'fen'>('pgn')
  const [draft, setDraft] = useState(pgn)
  const [message, setMessage] = useState('')

  const currentExport = tab === 'pgn' ? pgn : fen

  const switchTab = (next: 'pgn' | 'fen') => {
    setTab(next)
    setDraft(next === 'pgn' ? pgn : fen)
    setMessage('')
  }

  const copyCurrent = async () => {
    try {
      await navigator.clipboard.writeText(currentExport)
      setMessage('Copied to clipboard.')
    } catch {
      setMessage('Clipboard copy failed. Select the text and copy manually.')
    }
  }

  const loadDraft = () => {
    const error = tab === 'pgn' ? onLoadPgn(draft) : onLoadFen(draft)
    if (error) {
      setMessage(error)
      return
    }
    onClose()
  }

  return (
    <div className="modal-backdrop" role="presentation" onClick={onClose}>
      <div
        className="import-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="import-title"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="dialog-header">
          <h2 id="import-title">PGN & FEN</h2>
          <button type="button" className="icon-button" onClick={onClose} aria-label="Close">
            ×
          </button>
        </div>
        <div className="tab-row">
          <button
            type="button"
            className={tab === 'pgn' ? 'tab is-active' : 'tab'}
            onClick={() => switchTab('pgn')}
          >
            PGN
          </button>
          <button
            type="button"
            className={tab === 'fen' ? 'tab is-active' : 'tab'}
            onClick={() => switchTab('fen')}
          >
            FEN
          </button>
        </div>
        <textarea
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          spellCheck={false}
          aria-label={tab === 'pgn' ? 'PGN text' : 'FEN text'}
        />
        {message ? <p className="dialog-message">{message}</p> : null}
        <div className="dialog-actions">
          <button type="button" className="secondary-button" onClick={copyCurrent}>
            Copy {tab.toUpperCase()}
          </button>
          <button type="button" className="primary-button" onClick={loadDraft}>
            Load {tab.toUpperCase()}
          </button>
        </div>
      </div>
    </div>
  )
}
