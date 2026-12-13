import { enquiryFields, validateEnquiry } from '../_shared/enquiry-validation.mjs'

const maxBodyBytes = 24 * 1024
const fields = new Set(['requestId', ...enquiryFields.map(({ name }) => name)])
const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i
const encoder = new TextEncoder()

async function readEnquiry(request) {
  if (!request.body || request.headers.get('content-type')?.split(';')[0].trim().toLowerCase() !== 'application/json') return null
  if (Number(request.headers.get('content-length')) > maxBodyBytes) return null
  const reader = request.body.getReader()
  const decoder = new TextDecoder('utf-8', { fatal: true })
  let bytes = 0
  let text = ''
  try {
    for (;;) {
      const { done, value } = await reader.read()
      if (done) break
      bytes += value.byteLength
      if (bytes > maxBodyBytes) {
        await reader.cancel()
        return null
      }
      text += decoder.decode(value, { stream: true })
    }
    return JSON.parse(text + decoder.decode())
  } catch {
    return null
  }
}

export function createEnquiryHandler({ client, rateSecret, origins = [] }) {
  const rateKey = rateSecret?.length >= 32
    ? crypto.subtle.importKey('raw', encoder.encode(rateSecret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
    : null

  return async function handleEnquiry(request) {
    const origin = request.headers.get('origin')
    const allowedOrigin = origin && origins.includes(origin) ? origin : origins.length ? null : '*'
    const headers = {
      'cache-control': 'no-store', vary: 'Origin',
      'access-control-allow-headers': 'apikey, content-type', 'access-control-allow-methods': 'POST, OPTIONS',
      ...(allowedOrigin && { 'access-control-allow-origin': allowedOrigin }),
    }
    const json = (status, body) => Response.json(body, { status, headers })
    if (origin && !allowedOrigin) return json(403, { code: 'unavailable' })
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers })
    if (request.method !== 'POST') return json(405, { code: 'invalid' })
    if (!client || !rateKey) return json(503, { code: 'unavailable' })

    const input = await readEnquiry(request)
    if (!input || typeof input !== 'object' || Array.isArray(input) || Object.keys(input).some((key) => !fields.has(key))
      || typeof input.requestId !== 'string' || !uuid.test(input.requestId)) return json(400, { code: 'invalid' })
    const { errors, values } = validateEnquiry(input)
    if (Object.keys(errors).length) return json(400, { code: 'invalid', errors })

    try {
      // The hosted gateway supplies this header. Ignore client-supplied forwarding chains.
      const ip = request.headers.get('cf-connecting-ip')?.trim().toLowerCase()
      const source = ip && /^[0-9a-f:.]{3,45}$/.test(ip) ? ip : 'unknown'
      const digest = new Uint8Array(await crypto.subtle.sign('HMAC', await rateKey, encoder.encode(source)))
      const sourceKey = Array.from(digest, (byte) => byte.toString(16).padStart(2, '0')).join('')
      const { data, error } = await client.rpc('save_contact_enquiry', {
        request_id: input.requestId, source: sourceKey, full_name: values.fullName, email: values.email,
        phone: values.phone || null, subject: values.subject, message: values.message,
      })
      if (!error && (data === 'saved' || data === 'replayed')) return json(data === 'saved' ? 201 : 200, { status: 'saved' })
      if (!error && data === 'limited') return json(429, { code: 'limited' })
      if (!error && data === 'conflict') return json(409, { code: 'conflict' })
    } catch {
      // Keep enquiry and contact details out of logs and public error responses.
    }
    return json(503, { code: 'unavailable' })
  }
}
