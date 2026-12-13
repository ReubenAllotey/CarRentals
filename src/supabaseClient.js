import { createClient } from '@supabase/supabase-js'

function projectUrl(value) {
  if (!value) return null
  try {
    const url = new URL(value)
    if (['http:', 'https:'].includes(url.protocol) && !url.username && !url.password && !url.search && !url.hash) {
      return url.href.replace(/\/+$/, '')
    }
  } catch {
    // An incomplete local setup uses the bundled catalogue.
  }
  return null
}

const url = projectUrl(import.meta.env.VITE_SUPABASE_URL?.trim())
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim()

export const supabaseConfig = url && key ? { url, key } : null
export const supabase = supabaseConfig ? createClient(url, key) : null
