import { createClient } from 'npm:@supabase/supabase-js@2.119.2'
import { createBookingHandler } from './handler.mjs'

const projectUrl = Deno.env.get('SUPABASE_URL')
const serviceKey = Deno.env.get('BOOKING_SUPABASE_SECRET_KEY') || Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
const rateSecret = Deno.env.get('BOOKING_RATE_LIMIT_SECRET')
const cleanupSecret = Deno.env.get('BOOKING_CLEANUP_SECRET')
const origins = (Deno.env.get('BOOKING_ALLOWED_ORIGINS') ?? '').split(',').map((value) => value.trim()).filter(Boolean)

const client = projectUrl && serviceKey ? createClient(projectUrl, serviceKey, {
  auth: { persistSession: false, autoRefreshToken: false },
}) : null

Deno.serve(createBookingHandler({ client, rateSecret, cleanupSecret, origins }))
