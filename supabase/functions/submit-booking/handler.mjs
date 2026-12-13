const maxFileSize = 5 * 1024 * 1024
const maxBodySize = 2 * maxFileSize + 64 * 1024
const bucketName = 'booking-identity'
const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i
const encoder = new TextEncoder()

const statuses = { invalid: 400, dates: 422, vehicle: 409, upload: 503, conflict: 409, processing: 409, limited: 429, unavailable: 503 }

function ghanaTimestamp(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)) return null
  const date = new Date(`${value}:00Z`)
  if (!Number.isFinite(date.getTime()) || date.toISOString().slice(0, 16) !== value) return null
  return date.toISOString()
}

function detailsFrom(raw) {
  if (!raw || typeof raw !== 'object') return null
  const { requestId, vehicleId, rentalMode, area, contactPreference, documentType } = raw
  if (typeof requestId !== 'string' || !uuid.test(requestId) || typeof vehicleId !== 'string' || !uuid.test(vehicleId)
    || !['self-drive', 'with-driver'].includes(rentalMode) || !['accra', 'outside-accra'].includes(area)
    || !['call', 'whatsapp'].includes(contactPreference) || !['ghana-card', 'passport', 'voter-id'].includes(documentType)) return null

  function read(name, maxLength) {
    const value = raw[name]
    if (typeof value !== 'string' || value.length > maxLength || value.includes('\0')) return ''
    return value.trim()
  }

  const fullName = read('fullName', 120)
  const phone = read('phone', 32)
  const digits = phone.replace(/\D/g, '')
  const email = read('email', 254) || null
  const pickupLocation = read('pickupLocation', 240)
  const dropoffLocation = read('dropoffLocation', 240)
  const destinationTown = area === 'outside-accra' ? read('destinationTown', 120) : null
  if (!fullName || !pickupLocation || !dropoffLocation || (area === 'outside-accra' && !destinationTown)
    || !/^\+?[0-9().\s-]+$/.test(phone) || digits.length < 7 || digits.length > 15
    || (raw.email !== '' && raw.email !== undefined && (!email || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)))) return null

  return { requestId: requestId.toLowerCase(), vehicleId: vehicleId.toLowerCase(), rentalMode, area, destinationTown,
    pickupLocation, dropoffLocation, pickupAt: ghanaTimestamp(raw.pickupAt), dropoffAt: ghanaTimestamp(raw.dropoffAt),
    fullName, phone, email, contactPreference, documentType }
}

async function readForm(request) {
  const contentType = request.headers.get('content-type')
  if (!contentType?.startsWith('multipart/form-data;') || !request.body) return null
  if (Number(request.headers.get('content-length')) > maxBodySize) return null
  const reader = request.body.getReader()
  let totalBytes = 0
  const chunks = []
  try {
    for (;;) {
      const { value, done } = await reader.read()
      if (done) break
      totalBytes += value.byteLength
      if (totalBytes > maxBodySize) {
        await reader.cancel()
        return null
      }
      chunks.push(value)
    }
    return await new Response(new Blob(chunks), { headers: { 'content-type': contentType } }).formData()
  } catch {
    return null
  }
}

function imageType(data) {
  const starts = (...bytes) => bytes.every((value, index) => data[index] === value)
  if (data.length > 4 && starts(255, 216, 255)) return 'image/jpeg'
  if (data.length > 24 && starts(137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 13, 73, 72, 68, 82)) return 'image/png'
  if (data.length > 20 && starts(82, 73, 70, 70) && [87, 69, 66, 80, 86, 80, 56].every((byte, index) => data[index + 8] === byte)) {
    return 'image/webp'
  }
  return null
}

async function readUpload(part) {
  if (!(part instanceof File) || part.size === 0 || part.size > maxFileSize) return null
  const bytes = new Uint8Array(await part.arrayBuffer())
  const type = imageType(bytes)
  return type && type === part.type ? { bytes, type } : null
}

function hex(bytes) {
  return Array.from(new Uint8Array(bytes), (byte) => byte.toString(16).padStart(2, '0')).join('')
}

async function sha256(bytes) {
  return hex(await crypto.subtle.digest('SHA-256', bytes))
}

async function keyFor(secret) {
  return crypto.subtle.importKey('raw', encoder.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
}

async function equalSecret(value, secret) {
  if (!value || !secret || value.length > 512) return false
  const [left, right] = await Promise.all([value, secret].map(async (part) => new Uint8Array(await crypto.subtle.digest('SHA-256', encoder.encode(part)))))
  return left.reduce((difference, byte, index) => difference | (byte ^ right[index]), 0) === 0
}

export function createBookingHandler({ client, rateSecret, cleanupSecret, origins = [] }) {
  const rateKey = rateSecret?.length >= 32 ? keyFor(rateSecret) : null
  const storage = client?.storage.from(bucketName)

  async function rpc(name, parameters) {
    const { data, error } = await client.rpc(name, parameters)
    if (error) throw new Error('Booking storage is unavailable.')
    return data
  }

  function removeUploads(attemptId) {
    return storage.remove([`${attemptId}/front`, `${attemptId}/back`])
  }

  async function abandon(attemptId) {
    try {
      const abandoned = await rpc('booking_abandon', { attempt_id: attemptId })
      if (abandoned.reference) return abandoned.reference
      if (abandoned.remove) await removeUploads(attemptId)
    } catch {
      // The cleanup job recovers interrupted attempts. Never remove files without a DB decision.
    }
    return null
  }

  async function sweepUploads() {
    const stale = await rpc('booking_cleanup_candidates')
    let removed = 0
    for (const attemptId of stale) {
      const { error } = await removeUploads(attemptId)
      if (error) continue
      await rpc('booking_finish_cleanup', { attempt_id: attemptId })
      removed += 1
    }
    return removed
  }

  return async function handleRequest(request) {
    const origin = request.headers.get('origin')
    const allowedOrigin = origin && origins.includes(origin) ? origin : origins.length ? null : '*'
    const headers = {
      'cache-control': 'no-store', vary: 'Origin',
      'access-control-allow-headers': 'apikey, content-type', 'access-control-allow-methods': 'GET, POST, OPTIONS',
      ...(allowedOrigin && { 'access-control-allow-origin': allowedOrigin }),
    }
    const json = (body, status = 200) => Response.json(body, { status, headers })
    const fail = (code) => json({ code }, statuses[code] ?? 503)
    if (origin && !allowedOrigin) return json({ code: 'unavailable' }, 403)
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers })
    if (!['GET', 'POST'].includes(request.method)) return json({ code: 'invalid' }, 405)
    if (!storage || !rateKey) return fail('unavailable')

    try {
      if (request.method === 'GET') {
        const [databaseReady, bucket] = await Promise.all([
          rpc('booking_submission_ready'), client.storage.getBucket(bucketName),
        ])
        if (databaseReady !== true || bucket.error || bucket.data?.public !== false) return fail('unavailable')
        return json({ status: 'ready' })
      }

      const cleanup = request.headers.get('x-booking-cleanup-key')
      if (cleanup) {
        if (!await equalSecret(cleanup, cleanupSecret)) return json({ code: 'unavailable' }, 403)
        return json({ removed: await sweepUploads() })
      }

      // Hosted Supabase supplies this header at its gateway, unlike client-set forwarded headers.
      const ip = request.headers.get('cf-connecting-ip')?.trim().toLowerCase()
      const source = ip && /^[0-9a-f:.]{3,45}$/.test(ip) ? ip : 'unknown'
      const sourceKey = hex(await crypto.subtle.sign('HMAC', await rateKey, encoder.encode(source)))
      if (!await rpc('booking_rate_hit', { source: sourceKey })) return fail('limited')

      const form = await readForm(request)
      const payload = form?.get('booking')
      if (typeof payload !== 'string' || payload.length > 6000) return fail('invalid')
      let details
      try { details = detailsFrom(JSON.parse(payload)) } catch { return fail('invalid') }
      if (!details) return fail('invalid')
      if (!details.pickupAt || !details.dropoffAt || details.dropoffAt <= details.pickupAt) return fail('dates')

      const sides = details.documentType === 'passport' ? ['front'] : ['front', 'back']
      if ([...form.keys()].length !== sides.length + 1 || form.getAll('booking').length !== 1) return fail('invalid')
      const uploads = await Promise.all(sides.map((side) => readUpload(form.get(side))))
      if (uploads.some((upload) => !upload)) return fail('invalid')
      const uploadHashes = await Promise.all(uploads.map(({ bytes }) => sha256(bytes)))
      const fingerprint = await sha256(encoder.encode(JSON.stringify([details, uploadHashes])))

      const claim = await rpc('booking_begin', {
        request_key: details.requestId, payload_hash: fingerprint, vehicle: details.vehicleId, mode: details.rentalMode,
      })
      if (claim.reference) return json({ reference: claim.reference })
      if (!claim.attemptId) return fail(claim.code)
      const attemptId = claim.attemptId
      let failure = 'unavailable'
      try {
        if (Date.parse(details.pickupAt) <= Date.now()) {
          failure = 'dates'
        } else {
          failure = 'upload'
          for (const [index, side] of sides.entries()) {
            const { bytes, type } = uploads[index]
            const { error } = await storage.upload(`${attemptId}/${side}`, bytes, { contentType: type, cacheControl: '0', upsert: false })
            if (error) throw new Error('Unable to upload document.')
          }
          failure = 'unavailable'
          const saved = await rpc('booking_finish', { attempt_id: attemptId, details })
          if (saved.reference) return json({ reference: saved.reference }, 201)
          failure = saved.code
        }
      } catch {
        // Do not expose SDK errors or log request data, object paths, or document URLs.
      }
      const reference = await abandon(attemptId)
      return reference ? json({ reference }) : fail(failure)
    } catch {
      return fail('unavailable')
    }
  }
}
