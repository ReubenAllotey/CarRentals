import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv } from 'vite'
import { Buffer } from 'node:buffer'
import { cwd } from 'node:process'

// https://vite.dev/config/
function jwtRole(value) {
  const parts = value.split('.')
  if (parts.length !== 3) return undefined
  try {
    return JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8')).role
  } catch {
    return undefined
  }
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, cwd(), 'VITE_')
  const key = env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim()
  if (Object.values(env).some((value) => value.trim().startsWith('sb_secret_') || jwtRole(value.trim()) === 'service_role')) {
    throw new Error('Supabase secret and service-role keys belong in the server environment. Remove them from all VITE variables.')
  }
  if (key && !key.startsWith('sb_publishable_') && jwtRole(key) !== 'anon') {
    throw new Error('Use a publishable or legacy anon key for VITE_SUPABASE_PUBLISHABLE_KEY.')
  }

  return { plugins: [react()] }
})
