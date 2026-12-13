import { useEffect, useState } from 'react'
import { loadPublishedFleet } from './fleetApi.js'
import { supabase } from './supabaseClient.js'
import { vehicles } from './vehicles.js'

export function usePublishedFleet(path) {
  const [fleet, setFleet] = useState({ vehicles: supabase ? [] : vehicles, loading: Boolean(supabase), error: '' })
  const [revision, setRevision] = useState(0)

  useEffect(() => {
    if (!supabase || (path !== '/' && path !== '/fleet')) return
    let mounted = true
    let pending = false

    async function refresh() {
      if (pending || document.hidden) return
      pending = true
      try {
        const published = await loadPublishedFleet()
        if (mounted) setFleet({ vehicles: published, loading: false, error: '' })
      } catch {
        if (mounted) setFleet({ vehicles: [], loading: false, error: 'The fleet could not be loaded. Please try again.' })
      } finally {
        pending = false
      }
    }

    refresh()
    const timer = window.setInterval(refresh, 15000)
    window.addEventListener('focus', refresh)
    document.addEventListener('visibilitychange', refresh)
    return () => {
      mounted = false
      window.clearInterval(timer)
      window.removeEventListener('focus', refresh)
      document.removeEventListener('visibilitychange', refresh)
    }
  }, [path, revision])

  return { ...fleet, refresh: () => setRevision((value) => value + 1) }
}
