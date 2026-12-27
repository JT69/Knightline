import { useEffect, useState } from 'react'
import { TIME_CONTROLS } from '../data/timeControls'
import { saveDisplayName } from '../lib/account'
import { loadIdentity, loadOnlineCode, saveIdentity } from '../lib/identity'
import { loadOnlineCapacity } from '../lib/liveGames'
import { createOnlineGame, fetchGame } from '../lib/online'
import { capacityLabel, friendlyOnlineError } from '../lib/onlineErrors'
import { loadPlayerId, loadSeatSecret, randomSecret, saveSeatSecret } from '../lib/seatSecret'
import type { TimeControlId } from '../types'
import { HistoryScreen } from './HistoryScreen'
import { LiveGames } from './LiveGames'
import type { HistoryGame } from '../lib/history'

type OnlineLobbyProps = {
  onEnter: (code: string) => void
  onWatch: (code: string) => void
  onOpenHistory: (game: HistoryGame) => void
  onSignIn: () => void
}

export function OnlineLobby({ onEnter, onWatch, onOpenHistory, onSignIn }: OnlineLobbyProps) {
  const [name, setName] = useState(() => loadIdentity().name)
  const [side, setSide] = useState<'w' | 'b' | 'random'>('random')
  const [timeControl, setTimeControl] = useState<TimeControlId>('unlimited')
  const [allowHints, setAllowHints] = useState(false)
  const [joinCode, setJoinCode] = useState('')
  const [savedCode, setSavedCode] = useState<string | null>(() => loadOnlineCode())
  const [savedDetail, setSavedDetail] = useState('Checking the saved game…')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [capacity, setCapacity] = useState('0/10')

  useEffect(() => {
    let cancelled = false
    const refresh = () => {
      void loadOnlineCapacity()
        .then((value) => {
          if (!cancelled) setCapacity(capacityLabel(value.players, value.cap))
        })
        .catch(() => undefined)
    }
    refresh()
    const timer = window.setInterval(refresh, 15000)
    return () => {
      cancelled = true
      window.clearInterval(timer)
    }
  }, [])

  useEffect(() => {
    const code = loadOnlineCode()
    if (!code) return
    let cancelled = false
    void fetchGame(code, loadSeatSecret(code, loadIdentity().token))
      .then((game) => {
        if (cancelled) return
        if (!game || game.status === 'finished' || game.status === 'abandoned') {
          setSavedCode(null)
          return
        }
        const opponent = game.seat === 'w' ? game.black_name : game.white_name
        setSavedDetail(
          game.status === 'waiting'
            ? `${code} · waiting for an opponent`
            : `${code} · ${opponent} · ${game.moves.length} moves`,
        )
      })
      .catch(() => {
        if (!cancelled) setSavedDetail(code)
      })
    return () => {
      cancelled = true
    }
  }, [])

  const rememberName = (value: string) => {
    setName(value)
    const identity = loadIdentity()
    saveIdentity({ ...identity, name: value })
    void saveDisplayName(value).catch(() => undefined)
  }

  const create = async () => {
    setBusy(true)
    setError('')
    try {
      const secret = randomSecret()
      const game = await createOnlineGame({
        name,
        secret,
        playerId: loadPlayerId(),
        timeControl,
        side,
        allowHints,
      })
      saveSeatSecret(game.code, secret)
      onEnter(game.code)
    } catch (cause) {
      setError(friendlyOnlineError(cause, 'Could not create the game'))
    } finally {
      setBusy(false)
    }
  }

  const join = async (code: string) => {
    const next = code.toUpperCase()
    if (!/^[A-Z0-9]{6}$/.test(next)) {
      setError('Enter a 6-character room code')
      return
    }
    setBusy(true)
    setError('')
    try {
      const game = await fetchGame(next, loadSeatSecret(next, loadIdentity().token))
      if (!game) {
        setError('No game found for that code')
        return
      }
      onEnter(game.code)
    } catch (cause) {
      setError(friendlyOnlineError(cause, 'Could not join the game'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="home-screen">
      <p className="capacity-pill" data-capacity={capacity}>
        Players online {capacity}
      </p>
      <label className="home-card name-field">
        Your name
        <input
          value={name}
          maxLength={24}
          placeholder="Optional"
          autoComplete="nickname"
          onChange={(event) => rememberName(event.target.value)}
        />
      </label>

      {savedCode ? (
        <button type="button" className="resume-card" onClick={() => onEnter(savedCode)} disabled={busy}>
          <span>
            <strong>Resume online game</strong>
            <small>{savedDetail}</small>
          </span>
        </button>
      ) : null}

      <section className="home-card">
        <h2>Create online game</h2>
        <h3>Time</h3>
        <div className="chip-row">
          {TIME_CONTROLS.map((control) => (
            <button
              key={control.id}
              type="button"
              className={timeControl === control.id ? 'chip is-active' : 'chip'}
              onClick={() => setTimeControl(control.id)}
            >
              <small>{control.group}</small>
              {control.label}
            </button>
          ))}
        </div>
        <h3>Side</h3>
        <div className="segmented">
          {(['w', 'b', 'random'] as const).map((choice) => (
            <button
              key={choice}
              type="button"
              className={side === choice ? 'is-active' : ''}
              onClick={() => setSide(choice)}
            >
              {choice === 'w' ? 'White' : choice === 'b' ? 'Black' : 'Random'}
            </button>
          ))}
        </div>
        <button
          type="button"
          className="secondary-button full-width"
          aria-pressed={allowHints}
          onClick={() => setAllowHints((value) => !value)}
        >
          {allowHints ? 'Allow hints: on' : 'Allow hints: off'}
        </button>
        <p className="home-note">Hints stay off unless you turn them on. This cannot change after the game starts.</p>
        <button type="button" className="primary-button full-width" onClick={() => void create()} disabled={busy}>
          Create game
        </button>
      </section>

      <section className="home-card">
        <h2>Join game</h2>
        <label className="name-field">
          Room code
          <input
            value={joinCode}
            maxLength={6}
            placeholder="ABC123"
            autoCapitalize="characters"
            autoCorrect="off"
            spellCheck={false}
            onChange={(event) => setJoinCode(event.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6))}
          />
        </label>
        <button
          type="button"
          className="primary-button full-width"
          onClick={() => void join(joinCode)}
          disabled={busy || joinCode.length !== 6}
        >
          Join
        </button>
      </section>
      {error ? <p className="form-error">{error}</p> : null}
      <LiveGames onWatch={onWatch} onSignIn={onSignIn} />
      <HistoryScreen onOpen={onOpenHistory} onSignIn={onSignIn} />
    </div>
  )
}
