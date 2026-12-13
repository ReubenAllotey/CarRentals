import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { test } from 'node:test'
import { PGlite } from '@electric-sql/pglite'
import { createBookingHandler } from '../supabase/functions/submit-booking/handler.mjs'

import { queryAs as fixtureQuery, setupDatabase } from './local-db-fixture.mjs'
const bucketName = 'booking-identity'
const origin = 'http://localhost:5173'
const endpoint = 'http://localhost:54321/functions/v1/submit-booking'
const syntheticPhoto = new Blob([
  Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+j4uoAAAAASUVORK5CYII=', 'base64'),
], { type: 'image/png' })
const rpcArguments = {
  booking_submission_ready: [],
  booking_rate_hit: ['source'],
  booking_begin: ['request_key', 'payload_hash', 'vehicle', 'mode'],
  booking_finish: ['attempt_id', 'details'],
  booking_abandon: ['attempt_id'],
}

function booking(vehicleId) {
  const futureDate = (days) => new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 16)
  return {
    requestId: randomUUID(), vehicleId, rentalMode: 'self-drive', area: 'accra',
    pickupLocation: 'Test pickup', dropoffLocation: 'Test return', pickupAt: futureDate(2), dropoffAt: futureDate(3),
    fullName: 'Test Customer', phone: '020 000 0000', email: '', contactPreference: 'call', documentType: 'ghana-card',
  }
}

function submission(details, { front = syntheticPhoto, back = syntheticPhoto } = {}) {
  const body = new FormData()
  body.set('booking', JSON.stringify(details))
  body.set('front', front, 'synthetic-front.png')
  if (back) body.set('back', back, 'synthetic-back.png')
  return new Request(endpoint, { method: 'POST', headers: { origin }, body })
}

test('guest booking handler with local PostgreSQL migrations', async (suite) => {
  const db = new PGlite()
  suite.after(() => db.close())
  await setupDatabase(db)

  const staff = randomUUID()
  const member = randomUUID()
  const vehicle = randomUUID()
  const fleetPhoto = `${vehicle}/synthetic.png`
  await db.query('insert into auth.users (id) values ($1), ($2)', [staff, member])
  await db.query('insert into fleet_private.staff (user_id) values ($1)', [staff])
  await db.query("insert into storage.objects (bucket_id, name) values ('fleet-photos', $1)", [fleetPhoto])
  await db.query(`
    insert into public.fleet_vehicles
      (id, make, model, display_name, category_id, photo_paths, primary_photo_path, self_drive, status)
    select $1, 'Test', 'Car', 'Test Car', id, array[$2]::text[], $2, true, 'published'
    from public.fleet_categories order by id limit 1
  `, [vehicle, fleetPhoto])

  const queryAs = (...args) => fixtureQuery(db, ...args)
  const service = (sql, params) => queryAs('service_role', null, sql, params)
  const documentQuery = "select name, bytes from storage.objects where bucket_id = 'booking-identity' order by name"
  const faults = { storage: false, backUpload: false, finishResponse: false }
  const handler = createBookingHandler({
    origins: [origin], rateSecret: 'local-fixture-rate-key-used-only-in-tests',
    client: {
      async rpc(name, args = {}) {
        const keys = rpcArguments[name]
        assert.ok(keys, `Unexpected RPC ${name}`)
        const placeholders = keys.map((_, index) => `$${index + 1}`).join(', ')
        const [row] = await service(`select public.${name}(${placeholders}) as value`, keys.map((key) => args[key]))
        if (name === 'booking_finish' && faults.finishResponse) {
          faults.finishResponse = false
          return { error: new Error('Simulated lost response after commit') }
        }
        return { data: row.value }
      },
      storage: {
        async getBucket(id) {
          if (faults.storage) return { error: new Error('Simulated Storage API outage') }
          const [data] = await service('select public from storage.buckets where id = $1', [id])
          return { data }
        },
        from(id) {
          assert.equal(id, bucketName)
          return {
            async upload(path, bytes) {
              if (faults.backUpload && path.endsWith('/back')) {
                faults.backUpload = false
                return { error: new Error('Simulated second upload failure') }
              }
              await service('insert into storage.objects values ($1, $2, $3)', [id, path, bytes])
              return {}
            },
            async remove(paths) {
              await service('delete from storage.objects where bucket_id = $1 and name = any($2)', [id, paths])
              return {}
            },
          }
        },
      },
    },
  })
  async function response(request) {
    const result = await handler(request)
    assert.equal(result.headers.get('Cache-Control'), 'no-store')
    return [result.status, await result.json()]
  }

  await suite.test('readiness requires both a reachable Storage API and a private bucket', async () => {
    const check = () => response(new Request(endpoint, { headers: { origin } }))
    assert.deepEqual(await check(), [200, { status: 'ready' }])
    faults.storage = true
    assert.deepEqual(await check(), [503, { code: 'unavailable' }])
    faults.storage = false
    await db.query('update storage.buckets set public = true where id = $1', [bucketName])
    assert.deepEqual(await check(), [503, { code: 'unavailable' }])
    await db.query('update storage.buckets set public = false where id = $1', [bucketName])
    await assert.rejects(queryAs('anon', null, 'select public.booking_submission_ready()'), /permission denied/)
  })

  await suite.test('a partial upload leaves no booking or documents and the request can be retried', async () => {
    const details = booking(vehicle)
    faults.backUpload = true
    assert.deepEqual(await response(submission(details)), [503, { code: 'upload' }])
    assert.equal((await db.query('select id from public.booking_requests')).rows.length, 0)
    assert.deepEqual(await service(documentQuery), [])

    const [status, receipt] = await response(submission(details))
    assert.equal(status, 201)
    assert.match(receipt.reference, /^JC-[A-F0-9]{32}$/)
    assert.deepEqual(Object.keys(receipt), ['reference'])
    assert.deepEqual(await response(submission(details)), [200, receipt])
    assert.deepEqual(await response(submission({ ...details, pickupLocation: 'Changed pickup' })), [409, { code: 'conflict' }])
    assert.equal((await db.query('select id from public.booking_requests')).rows.length, 1)
    assert.equal((await service(documentQuery)).length, 2)
  })

  await suite.test('roles protect stored documents and recovery preserves uploads after a lost commit response', async () => {
    const details = { ...booking(vehicle), documentType: 'passport' }
    faults.finishResponse = true
    const [status, receipt] = await response(submission(details, { back: null }))
    assert.equal(status, 200)
    assert.match(receipt.reference, /^JC-[A-F0-9]{32}$/)
    assert.deepEqual(await response(submission(details, { back: null })), [200, receipt])

    await assert.rejects(queryAs('anon', null, 'select id from public.booking_requests'), /permission denied/)
    assert.deepEqual(await queryAs('authenticated', member, 'select id from public.booking_requests'), [])
    assert.deepEqual(await queryAs('anon', null, documentQuery), [])
    assert.deepEqual(await queryAs('authenticated', member, documentQuery), [])
    const [saved] = await queryAs('authenticated', staff,
      'select id, status from public.booking_requests where reference = $1', [receipt.reference])
    assert.equal(saved.status, 'pending_review')
    const documents = await queryAs('authenticated', staff, documentQuery)
    assert.equal(documents.length, 3)
    const photo = documents.find(({ name }) => name === `${saved.id}/front`)
    assert.deepEqual(photo.bytes, new Uint8Array(await syntheticPhoto.arrayBuffer()))
    await assert.rejects(queryAs('authenticated', member, "select public.staff_update_booking($1, 0, 'confirm')", [saved.id]), /Staff access is required/)
  })

  await suite.test('verified payment is required and only one overlapping booking can be confirmed', async () => {
    const staffQuery = (sql, params) => queryAs('authenticated', staff, sql, params)
    const [{ id: first }, { id: second }] = await staffQuery('select id from public.booking_requests order by created_at')
    const change = async (id, version, action, rate = null, deposit = null, payment = null, reference = null) => {
      const [row] = await staffQuery('select public.staff_update_booking($1,$2,$3,$4,$5,$6,$7) as booking',
        [id, version, action, rate, deposit, payment, reference])
      return row.booking
    }
    assert.deepEqual(await staffQuery('select public.staff_booking_availability($1) as state', [first]), [{ state: 'available' }])
    for (const id of [first, second]) {
      assert.equal((await change(id, 0, 'set_terms', 500, 100)).status, 'awaiting_payment')
      await assert.rejects(change(id, 1, 'confirm'), /Verify the required payment/)
      await assert.rejects(change(id, 1, 'verify_payment', null, null, 50), /must cover the required payment/)
      const paid = await change(id, 1, 'verify_payment', null, null, 100, 'LOCAL-RECEIPT')
      assert.equal(paid.payment_verified_by, staff)
      assert.ok(paid.payment_verified_at)
      assert.equal(paid.verified_amount, 100)
    }
    await assert.rejects(change(first, 1, 'confirm'), { code: '40001' })
    const contenders = await Promise.allSettled([change(first, 2, 'confirm'), change(second, 2, 'confirm')])
    assert.equal(contenders.filter((result) => result.status === 'fulfilled' && result.value.status === 'confirmed').length, 1)
    const rejected = contenders.find((result) => result.status === 'rejected')
    assert.equal(rejected.reason.code, '23P01')
    assert.match(rejected.reason.message, /overlaps the requested dates/)

    const [confirmed] = await staffQuery("select id, vehicle_id from public.booking_requests where status = 'confirmed'")
    await staffQuery("update public.fleet_vehicles set status = 'hidden' where id = $1", [vehicle])
    assert.deepEqual(await queryAs('anon', null, 'select id from public.fleet_vehicles'), [])
    assert.equal((await staffQuery('select vehicle_id from public.booking_requests where id = $1', [confirmed.id]))[0].vehicle_id, vehicle)
    await staffQuery("update public.fleet_vehicles set status = 'published' where id = $1", [vehicle])
    assert.deepEqual(await queryAs('anon', null, 'select id from public.fleet_vehicles'), [{ id: vehicle }])
    const [overview] = await staffQuery('select public.staff_admin_overview() as data')
    assert.equal(overview.data.counts.confirmed, 1)
    assert.equal(overview.data.counts.awaiting_payment, 1)
    assert.equal(overview.data.counts.published, 1)
    assert.equal((await staffQuery("select * from public.staff_list_bookings('Test Car','confirmed',0)")).length, 1)
  })
})
