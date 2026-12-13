import { useState } from 'react'
import { supabase } from '../../../supabaseClient.js'
import './AdminLogin.css'

export default function AdminLogin({ companyName, session }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const { state, signOut, signingOut } = session

  async function signIn(event) {
    event.preventDefault()
    if (busy) return
    const fields = new FormData(event.currentTarget)
    setBusy(true)
    setError('')
    try {
      const { error: failure } = await supabase.auth.signInWithPassword({ email: fields.get('email').trim(), password: fields.get('password') })
      if (failure) setError(failure.code === 'invalid_credentials' || failure.status === 400
        ? 'Invalid email or password. Check your staff credentials and try again.'
        : 'Sign-in is temporarily unavailable. Please try again.')
    } catch {
      setError('Sign-in is temporarily unavailable. Please try again.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <main className="admin-login">
      <section className="admin-panel admin-login__panel" aria-labelledby="staff-login-heading">
        <p>{companyName}</p>
        <h1 className="page-title" id="staff-login-heading" tabIndex={-1}>{state === 'denied' ? 'Access denied' : 'Staff sign-in'}</h1>
        {state === 'setup' && <p role="status">Set VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY in .env.local, then restart Vite to enable staff access.</p>}
        {(state === 'loading' || state === 'staff') && <p role="status">Checking staff access…</p>}
        {state === 'denied' && <p role="alert">This account does not have staff access.</p>}
        {state === 'error' && <p role="alert">Staff access could not be verified. Reload the page to try again.</p>}
        {(state === 'denied' || state === 'error') && (
          <button className="button button--outline" type="button" onClick={signOut} disabled={signingOut}>Sign out</button>
        )}
        {state === 'guest' && (
          <form className="admin-login__form" method="post" onSubmit={signIn}>
            <label>Email<input className="admin-input" type="email" name="email" autoComplete="username" required /></label>
            <label>Password<input className="admin-input" type="password" name="password" autoComplete="current-password" required /></label>
            <button className="button button--amber" type="submit" disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</button>
            {error && <p className="admin-error" role="alert">{error}</p>}
          </form>
        )}
        {session.error && <p className="admin-error" role="alert">{session.error}</p>}
        <a className="admin-text-link" href="/">Back to the website</a>
      </section>
    </main>
  )
}
