import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { test } from 'node:test'
import { PGlite } from '@electric-sql/pglite'
import { createEnquiryHandler } from '../supabase/functions/submit-enquiry/handler.mjs'
import { queryAs, setupDatabase } from './local-db-fixture.mjs'

const origin = 'http://localhost:5173'
const url = 'http://localhost:54321/functions/v1/submit-enquiry'

test('contact enquiries use private storage and a durable submission limit', async (suite) => {
  const db = new PGlite()
  suite.after(() => db.close())
  await setupDatabase(db)

  async function serviceQuery(sql, params = []) {
    return db.transaction(async (tx) => {
      await tx.exec('set local role service_role')
      return (await tx.query(sql, params)).rows
    })
  }

  let databaseUnavailable = false
  const handler = createEnquiryHandler({
    origins: [origin], rateSecret: 'test-fixture-enquiry-rate-limit-key',
    client: {
      async rpc(name, { request_id, source, full_name, email, phone, subject, message }) {
        assert.equal(name, 'save_contact_enquiry')
        assert.match(source, /^[0-9a-f]{64}$/)
        if (databaseUnavailable) return { error: new Error('Simulated database outage') }
        const [{ value }] = await serviceQuery('select public.save_contact_enquiry($1, $2, $3, $4, $5, $6, $7) as value',
          [request_id, source, full_name, email, phone, subject, message])
        return { data: value }
      },
    },
  })
  const message = { requestId: randomUUID(), fullName: ' Test Customer ', email: 'test@example.com', phone: '', subject: 'Rental question', message: 'I would like to ask about a rental.' }

  async function submit(details, ip = '192.0.2.1') {
    const result = await handler(new Request(url, { method: 'POST', body: JSON.stringify(details),
      headers: { origin, 'content-type': 'application/json', 'cf-connecting-ip': ip } }))
    assert.equal(result.headers.get('access-control-allow-origin'), origin)
    return [result.status, await result.json()]
  }

  const records = async () => (await db.query('select id, full_name, email, phone, subject, message from fleet_private.contact_enquiries')).rows

  await suite.test('invalid fields, attachments, and a backend outage return errors without saving', async () => {
    const [status, invalid] = await submit({ ...message, email: 'wrong', phone: '12', message: ' ' })
    assert.equal(status, 400)
    assert.deepEqual(Object.keys(invalid.errors).sort(), ['email', 'message', 'phone'])
    assert.deepEqual(await submit({ ...message, attachment: 'not permitted' }), [400, { code: 'invalid' }])
    databaseUnavailable = true
    assert.deepEqual(await submit(message), [503, { code: 'unavailable' }])
    databaseUnavailable = false
    assert.deepEqual(await records(), [])
  })

  await suite.test('success follows a private insert and a retry saves only one row', async () => {
    assert.deepEqual(await submit(message), [201, { status: 'saved' }])
    assert.deepEqual(await records(), [{ id: message.requestId, full_name: 'Test Customer', email: message.email,
      phone: null, subject: message.subject, message: message.message }])
    assert.deepEqual(await submit(message), [200, { status: 'saved' }])
    assert.deepEqual(await submit({ ...message, subject: 'Changed details' }), [409, { code: 'conflict' }])
    assert.equal((await records()).length, 1)
    await assert.rejects(db.transaction(async (tx) => {
      await tx.exec('set local role anon')
      await tx.query('select * from fleet_private.contact_enquiries')
    }), /permission denied/)
  })

  await suite.test('separate source limits apply and a saved retry still succeeds', async () => {
    for (let index = 0; index < 4; index++) {
      assert.deepEqual(await submit({ ...message, requestId: randomUUID() }), [201, { status: 'saved' }])
    }
    assert.deepEqual(await submit({ ...message, requestId: randomUUID() }), [429, { code: 'limited' }])
    assert.deepEqual(await submit(message), [200, { status: 'saved' }])
    assert.deepEqual(await submit({ ...message, requestId: randomUUID() }, '192.0.2.2'), [201, { status: 'saved' }])
    assert.equal((await records()).length, 6)
  })

  await suite.test('contact submissions reach the private staff inbox and support status changes', async () => {
    const staff = randomUUID()
    const member = randomUUID()
    await db.query('insert into auth.users (id) values ($1), ($2)', [staff, member])
    await db.query('insert into fleet_private.staff (user_id) values ($1)', [staff])
    const staffQuery = (sql, params) => queryAs(db, 'authenticated', staff, sql, params)
    await assert.rejects(queryAs(db, 'authenticated', member, 'select public.staff_get_enquiry($1)', [message.requestId]), /Staff access is required/)
    await assert.rejects(queryAs(db, 'anon', null, "select * from public.staff_list_enquiries('', '', 0)"), /permission denied/)
    assert.equal((await staffQuery("select * from public.staff_list_enquiries('rental question','new',0)")).length, 6)
    const [detail] = await staffQuery('select public.staff_get_enquiry($1) as enquiry', [message.requestId])
    assert.equal(detail.enquiry.message, message.message)
    for (const [previous, next] of [['new', 'in_progress'], ['in_progress', 'resolved'], ['resolved', 'new']]) {
      const [result] = await staffQuery('select public.staff_update_enquiry($1,$2,$3) as enquiry', [message.requestId, next, previous])
      assert.equal(result.enquiry.status, next)
    }
  })
})
