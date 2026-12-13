import { useEffect, useState } from 'react'
import { supabase } from '../../supabaseClient.js'

export function useStaffSession() {
  const [user, setUser] = useState(undefined)
  const [access, setAccess] = useState(null)
  const [error, setError] = useState('')
  const [signingOut, setSigningOut] = useState(false)
  const userId = user?.id

  useEffect(() => {
    if (!supabase) return
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      setUser(session?.user ?? null)
      if (!session) setAccess(null)
    })
    return () => subscription.unsubscribe()
  }, [])

  useEffect(() => {
    if (!userId) return
    let active = true
    let checking = false
    async function check() {
      if (checking) return
      checking = true
      try {
        const { data, error: failure } = await supabase.rpc('is_fleet_staff')
        if (active) setAccess({ userId, state: failure ? 'error' : data === true ? 'staff' : 'denied' })
      } catch {
        if (active) setAccess({ userId, state: 'error' })
      } finally {
        checking = false
      }
    }
    check()
    window.addEventListener('focus', check)
    return () => {
      active = false
      window.removeEventListener('focus', check)
    }
  }, [userId])

  async function signOut() {
    setError('')
    setSigningOut(true)
    try {
      const { error: failure } = await supabase.auth.signOut({ scope: 'local' })
      if (failure) throw failure
    } catch {
      setError('Could not sign out. Please try again.')
    } finally {
      setSigningOut(false)
    }
  }

  let state = 'loading'
  if (!supabase) state = 'setup'
  else if (user === null) state = 'guest'
  else if (userId && access?.userId === userId) state = access.state
  return { state, user, error, signingOut, signOut }
}
