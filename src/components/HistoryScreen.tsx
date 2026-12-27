import { useEffect, useState } from 'react'
import { currentAccount } from '../lib/account'
import { HISTORY_PAGE_SIZE, historyResultLabel, loadHistoryPage, type HistoryGame } from '../lib/history'
import { supabase } from '../lib/supabaseClient'

type HistoryScreenProps = {
  onOpen: (game: HistoryGame) => void
  onSignIn: () => void
}

export function HistoryScreen({ onOpen, onSignIn }: HistoryScreenProps) {
  const [signedIn, setSignedIn] = useState<boolean | null>(null)
  const [page, setPage] = useState(0)
  const [games, setGames] = useState<HistoryGame[]>([])
  const [total, setTotal] = useState(0)
  const [error, setError] = useState('')

  useEffect(() => {
    void currentAccount().then((account) => setSignedIn(Boolean(account.userId)))
    const { data } = supabase.auth.onAuthStateChange((_event, session) => {
      setSignedIn(Boolean(session?.user.id))
    })
    return () => data.subscription.unsubscribe()
  }, [])

  useEffect(() => {
    if (!signedIn) return
    void loadHistoryPage(page)
      .then((result) => {
        setGames(result.games)
        setTotal(result.total)
        setError('')
      })
      .catch((cause) => setError(cause instanceof Error ? cause.message : 'Could not load history'))
  }, [page, signedIn])

  if (signedIn === false) {
    return (
      <section className="home-card">
        <h2>Game history</h2>
        <p className="home-note">Sign in to see finished bot games and online games.</p>
        <button type="button" className="secondary-button full-width" onClick={onSignIn}>
          Sign in
        </button>
      </section>
    )
  }

  const pages = Math.max(1, Math.ceil(total / HISTORY_PAGE_SIZE))

  return (
    <section className="home-card">
      <h2>Game history</h2>
      {error ? <p className="form-error">{error}</p> : null}
      {signedIn && games.length === 0 ? <p className="home-note">Finished games will appear here.</p> : null}
      <ul className="history-games">
        {games.map((game) => (
          <li key={game.code}>
            <button type="button" className="live-game" onClick={() => onOpen(game)}>
              <strong>
                {historyResultLabel(game)} vs {game.opponent_name}
              </strong>
              <small>
                {game.kind === 'bot' ? 'Bot' : 'Online'} · {game.move_count} moves · {game.opening ?? 'Unknown opening'} ·{' '}
                {game.played_at ? new Date(game.played_at).toLocaleString() : ''}
              </small>
            </button>
          </li>
        ))}
      </ul>
      {total > HISTORY_PAGE_SIZE ? (
        <div className="history-pager">
          <button type="button" className="secondary-button" disabled={page === 0} onClick={() => setPage((value) => value - 1)}>
            Newer
          </button>
          <span>
            {page + 1} / {pages}
          </span>
          <button
            type="button"
            className="secondary-button"
            disabled={page + 1 >= pages}
            onClick={() => setPage((value) => value + 1)}
          >
            Older
          </button>
        </div>
      ) : null}
    </section>
  )
}
