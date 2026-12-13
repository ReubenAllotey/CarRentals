import { createClient } from 'npm:@supabase/supabase-js@2.119.2'
import { createEnquiryHandler } from './handler.mjs'

const projectUrl = Deno.env.get('SUPABASE_URL')
const serviceKey = Deno.env.get('CONTACT_SUPABASE_SECRET_KEY') || Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
const rateSecret = Deno.env.get('CONTACT_RATE_LIMIT_SECRET')
const origins = (Deno.env.get('CONTACT_ALLOWED_ORIGINS') ?? '').split(',').map((value) => value.trim()).filter(Boolean)

const client = projectUrl && serviceKey ? createClient(projectUrl, serviceKey, {
  auth: { persistSession: false, autoRefreshToken: false },
}) : null

Deno.serve(createEnquiryHandler({ client, rateSecret, origins }))
