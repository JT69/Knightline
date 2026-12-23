import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabaseClient'
import {
  currentAccount,
  loadAccountGames,
  requestPasswordReset,
  signIn,
  signOut,
  signUp,
  updatePassword,
} from '../lib/account'

type AccountPanelProps = {
  onClose: () => void
  onSignedIn: () => void
}

export function AccountPanel({ onClose, onSignedIn }: AccountPanelProps) {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [mode, setMode] = useState<'in' | 'up' | 'reset' | 'recover'>('in')
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [signedIn, setSignedIn] = useState<string | null>(null)
  const [games, setGames] = useState<Array<{ code: string; result: string | null; opponent_name: string }>>([])

  useEffect(() => {
    void currentAccount().then((account) => setSignedIn(account.email))
    const hash = window.location.hash
    if (hash.includes('type=recovery')) setMode('recover')
    const { data } = supabase.auth.onAuthStateChange((event) => {
      if (event === 'PASSWORD_RECOVERY') setMode('recover')
    })
    return () => data.subscription.unsubscribe()
  }, [])

  useEffect(() => {
    if (!signedIn) return
    void loadAccountGames().then(setGames).catch(() => setGames([]))
  }, [signedIn])

  const run = async (action: () => Promise<void>) => {
    setError('')
    setMessage('')
    try {
      await action()
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Account request failed')
    }
  }

  return (
    <div className="modal-backdrop" role="presentation" onClick={onClose}>
      <div className="promotion-dialog account-panel" role="dialog" aria-modal="true" aria-labelledby="account-title" onClick={(event) => event.stopPropagation()}>
        <div className="dialog-header">
          <h2 id="account-title">Account</h2>
          <button type="button" className="icon-button" onClick={onClose} aria-label="Close account">
            ×
          </button>
        </div>
        {signedIn ? (
          <>
            <p>Signed in as {signedIn}</p>
            <button
              type="button"
              className="secondary-button full-width"
              onClick={() =>
                void run(async () => {
                  await signOut()
                  setSignedIn(null)
                  setGames([])
                  setMode('in')
                  setPassword('')
                })
              }
            >
              Sign out
            </button>
            <h3>Saved online games</h3>
            {games.length === 0 ? <p className="home-note">Finished online games will appear here.</p> : null}
            <ul className="saved-games">
              {games.map((game) => (
                <li key={game.code}>
                  {game.code} · {game.opponent_name || 'Opponent'} · {game.result ?? 'Finished'}
                </li>
              ))}
            </ul>
          </>
        ) : mode === 'recover' ? (
          <>
            <label className="name-field">
              New password
              <input type="password" value={password} onChange={(event) => setPassword(event.target.value)} />
            </label>
            <button
              type="button"
              className="primary-button full-width"
              onClick={() =>
                void run(async () => {
                  await updatePassword(password)
                  setMessage('Password updated.')
                  setMode('in')
                })
              }
            >
              Save new password
            </button>
          </>
        ) : (
          <>
            <label className="name-field">
              Email
              <input type="email" value={email} autoComplete="email" onChange={(event) => setEmail(event.target.value)} />
            </label>
            {mode !== 'reset' ? (
              <label className="name-field">
                Password
                <input type="password" value={password} minLength={6} autoComplete={mode === 'up' ? 'new-password' : 'current-password'} onChange={(event) => setPassword(event.target.value)} />
              </label>
            ) : null}
            {mode === 'in' ? (
              <button
                type="button"
                className="primary-button full-width"
                onClick={() =>
                  void run(async () => {
                    await signIn(email, password)
                    const account = await currentAccount()
                    setSignedIn(account.email)
                    onSignedIn()
                  })
                }
              >
                Sign in
              </button>
            ) : null}
            {mode === 'up' ? (
              <button
                type="button"
                className="primary-button full-width"
                onClick={() =>
                  void run(async () => {
                    const result = await signUp(email, password)
                    if (result === 'confirm') {
                      setMessage('Check your email to confirm the account. You can keep playing as a guest until then.')
                      return
                    }
                    const account = await currentAccount()
                    setSignedIn(account.email)
                    onSignedIn()
                  })
                }
              >
                Create account
              </button>
            ) : null}
            {mode === 'reset' ? (
              <button
                type="button"
                className="primary-button full-width"
                onClick={() =>
                  void run(async () => {
                    await requestPasswordReset(email)
                    setMessage('If that email has an account, a reset link is on its way.')
                  })
                }
              >
                Send reset link
              </button>
            ) : null}
            <div className="account-links">
              <button type="button" className="text-button" onClick={() => setMode(mode === 'up' ? 'in' : 'up')}>
                {mode === 'up' ? 'Have an account? Sign in' : 'Create account'}
              </button>
              <button type="button" className="text-button" onClick={() => setMode('reset')}>
                Forgot password
              </button>
            </div>
          </>
        )}
        {message ? <p className="home-note">{message}</p> : null}
        {error ? <p className="form-error">{error}</p> : null}
        <p className="home-note">Guests can still play and join by link without an account.</p>
      </div>
    </div>
  )
}
