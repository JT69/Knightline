import { useEffect, useState } from 'react'
import { currentAccount } from '../lib/account'
import { loadLiveGames, type LiveGame } from '../lib/liveGames'
import { supabase } from '../lib/supabaseClient'

type LiveGamesProps = {
  onWatch: (code: string) => void
  onSignIn: () => void
}

function startedLabel(value: string): string {
  const time = Date.parse(value)
  if (!Number.isFinite(time)) return 'Started'
  return new Date(time).toLocaleString()
}

export function LiveGames({ onWatch, onSignIn }: LiveGamesProps) {
  const [signedIn, setSignedIn] = useState<boolean | null>(null)
  const [games, setGames] = useState<LiveGame[]>([])
  const [error, setError] = useState('')

  useEffect(() => {
    let cancelled = false
    const refresh = () => {
      void loadLiveGames()
        .then((rows) => {
          if (!cancelled) {
            setGames(rows)
            setError('')
          }
        })
        .catch((cause) => {
          if (!cancelled) setError(cause instanceof Error ? cause.message : 'Could not load live games')
        })
    }

    let signed = false
    const applyAccount = (userId: string | null) => {
      if (cancelled) return
      signed = Boolean(userId)
      setSignedIn(signed)
      if (signed) refresh()
      else setGames([])
    }
    void currentAccount().then((account) => applyAccount(account.userId))
    const { data: auth } = supabase.auth.onAuthStateChange((_event, session) => {
      applyAccount(session?.user.id ?? null)
    })

    const channel = supabase.channel('live-games')
    channel.on('broadcast', { event: 'changed' }, () => {
      if (signed) refresh()
    }).subscribe()
    const timer = window.setInterval(() => {
      if (signed) refresh()
    }, 15000)
    return () => {
      cancelled = true
      window.clearInterval(timer)
      auth.subscription.unsubscribe()
      void supabase.removeChannel(channel)
    }
  }, [])

  if (signedIn === false) {
    return (
      <section className="home-card">
        <h2>Live games</h2>
        <p className="home-note">Sign in to see games in progress and watch them.</p>
        <button type="button" className="secondary-button full-width" onClick={onSignIn}>
          Sign in
        </button>
      </section>
    )
  }

  return (
    <section className="home-card">
      <h2>Live games</h2>
      {error ? <p className="form-error">{error}</p> : null}
      {signedIn && games.length === 0 ? <p className="home-note">No live games right now.</p> : null}
      <ul className="live-games">
        {games.map((game) => (
          <li key={game.code}>
            <button type="button" className="live-game" onClick={() => onWatch(game.code)}>
              <strong>
                {game.white_name} vs {game.black_name}
              </strong>
              <small>
                Move {game.move_number} · {game.time_control} · {startedLabel(game.started_at)}
              </small>
            </button>
          </li>
        ))}
      </ul>
    </section>
  )
}
