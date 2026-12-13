import { useCallback, useState } from 'react'
import { documentFields, documentTypes, rentalLabel } from '../../booking/validation.js'
import AdminDialog from '../AdminDialog.jsx'
import { StatusLabel } from '../AdminListTools.jsx'
import { actionError, adminRpc, bookingStatuses, formatRate, formatTime, loadBooking } from '../adminApi.js'
import { useAdminResource } from '../useAdminResource.js'
import DocumentPreview from './DocumentPreview.jsx'

const availabilityMessages = {
  available: 'No confirmed rental overlaps these dates. Availability will be checked again at confirmation.',
  conflict: 'This vehicle already has a confirmed rental that overlaps the requested dates.',
  vehicle_unavailable: 'This vehicle is hidden or no longer supports the requested rental type.',
  dates_passed: 'The pickup time has already passed.',
  not_found: 'The booking request could not be found.',
}

function BookingFacts({ booking }) {
  const fields = [
    ['Reference', booking.reference], ['Vehicle', booking.vehicle_name], ['Customer', booking.full_name],
    ['Phone', <a className="admin-text-link" href={`tel:${booking.phone.replace(/[^+0-9]/g, '')}`}>{booking.phone}</a>],
    ['Email', booking.email && <a className="admin-text-link" href={`mailto:${encodeURIComponent(booking.email).replace('%40', '@')}`}>{booking.email}</a>],
    ['Contact preference', booking.contact_preference === 'whatsapp' ? 'WhatsApp' : 'Call'],
    ['Rental type', rentalLabel(booking.rental_mode)], ['Trip area', booking.area === 'accra' ? 'Within Accra' : `Outside Accra · ${booking.destination_town}`],
    ['Pickup', `${booking.pickup_location} · ${formatTime(booking.pickup_at)}`],
    ['Drop-off', `${booking.dropoff_location} · ${formatTime(booking.dropoff_at)}`],
  ]
  return (
    <section className="admin-booking-section" aria-labelledby="admin-trip-heading">
      <h3 id="admin-trip-heading">Trip and contact details</h3>
      <dl>{fields.filter(([, value]) => value).map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
      <p>All times are Ghana time.</p>
    </section>
  )
}

function PaymentDetails({ booking, user }) {
  if (booking.agreed_rate == null) return null
  const verifier = booking.payment_verified_by === user.id ? user.email || user.id : booking.payment_verified_by
  return (
    <dl>
      <div><dt>Agreed rate</dt><dd>{formatRate(booking.agreed_rate)}</dd></div>
      <div><dt>Deposit</dt><dd>{formatRate(booking.required_deposit)}</dd></div>
      {booking.payment_verified_at && <>
        <div><dt>Amount verified</dt><dd>{formatRate(booking.verified_amount)}</dd></div>
        {booking.payment_reference && <div><dt>Payment reference</dt><dd>{booking.payment_reference}</dd></div>}
        <div><dt>Verified by</dt><dd>{verifier || 'Former staff account'}</dd></div>
        <div><dt>Verified at</dt><dd>{formatTime(booking.payment_verified_at)}</dd></div>
      </>}
    </dl>
  )
}

function Workflow({ initial, user, onSaved, onReload }) {
  const [booking, setBooking] = useState(initial)
  const [reviewId, setReviewId] = useState(false)
  const [availability, setAvailability] = useState('')
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')
  const awaiting = booking.status === 'awaiting_payment'
  const verified = Boolean(booking.payment_verified_at)
  const confirmed = booking.status === 'confirmed'
  const due = Number(booking.required_deposit) || Number(booking.agreed_rate)

  async function checkAvailability() {
    setBusy(true)
    setError('')
    setAvailability('')
    try {
      const result = await adminRpc('staff_booking_availability', { booking_id: booking.id })
      if (!Object.hasOwn(availabilityMessages, result)) throw new Error()
      setAvailability(result)
    } catch {
      setError('Availability could not be checked. Please try again.')
    } finally { setBusy(false) }
  }

  async function update(action, params, message) {
    setBusy(true)
    setNotice('')
    setError('')
    try {
      const saved = await adminRpc('staff_update_booking', { booking_id: booking.id, expected_version: booking.workflow_version, action, ...params })
      setBooking(saved)
      setNotice(message)
      onSaved()
    } catch (failure) {
      setError(actionError(failure))
    } finally { setBusy(false) }
  }

  function saveTerms(event) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    update('set_terms', { rate: Number(form.get('rate')), deposit: Number(form.get('deposit')) }, 'Agreed amounts saved. Booking is awaiting payment.')
  }

  function verifyPayment(event) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    update('verify_payment', { paid_amount: Number(form.get('paid')), receipt_reference: form.get('reference') }, 'Payment verification recorded.')
  }

  return (
    <>
      <StatusLabel value={booking.status} labels={bookingStatuses} />
      <BookingFacts booking={booking} />
      <section className="admin-booking-section" aria-labelledby="admin-id-heading">
        <h3 id="admin-id-heading">Identity document</h3>
        <p>{documentTypes[booking.document_type]}</p>
        <button type="button" className="button button--outline" aria-expanded={reviewId} aria-controls="admin-id-photos" onClick={() => setReviewId(!reviewId)}>
          {reviewId ? 'Close ID review' : 'Review ID'}
        </button>
        <div id="admin-id-photos" className="admin-documents" hidden={!reviewId}>
          {reviewId && documentFields(booking.document_type).map(([side, label]) => <DocumentPreview key={side} id={booking.id} side={side} label={label} />)}
        </div>
      </section>
      {!confirmed && <section className="admin-booking-section" aria-labelledby="admin-availability-heading">
        <h3 id="admin-availability-heading">Availability</h3>
        <button className="button button--outline" type="button" disabled={busy} onClick={checkAvailability}>Check availability</button>
        {availability && <p className={availability === 'available' ? '' : 'admin-error'} role="status">{availabilityMessages[availability]}</p>}
      </section>}
      <section className="admin-booking-section" aria-labelledby="admin-payment-heading">
        <h3 id="admin-payment-heading">Rental terms and payment</h3>
        <PaymentDetails booking={booking} user={user} />
        {!confirmed && !verified && <form className="admin-form" onSubmit={saveTerms}>
          <p>Check availability and agree the amounts with the customer before marking the request Awaiting payment.</p>
          <div className="admin-filters">
            <label>Agreed rental rate (GHS)<input name="rate" className="admin-input" type="number" min="0.01" max="9999999999.99" step="0.01" defaultValue={booking.agreed_rate ?? ''} required disabled={busy} /></label>
            <label>Required deposit (GHS)<input name="deposit" className="admin-input" type="number" min="0" max="9999999999.99" step="0.01" defaultValue={booking.required_deposit ?? 0} disabled={busy} /></label>
          </div>
          <button className="button button--amber" type="submit" disabled={busy || availability !== 'available'}>{awaiting ? 'Update agreed amounts' : 'Mark Awaiting payment'}</button>
        </form>}
        {awaiting && !verified && <form key={booking.workflow_version} className="admin-form admin-payment-form" onSubmit={verifyPayment}>
          <p>Required payment <strong>{formatRate(due)}</strong>. Verify payment made directly to the authorized admin.</p>
          <label>Amount received (GHS)<input name="paid" className="admin-input" type="number" min={due} max={booking.agreed_rate} step="0.01" required disabled={busy} /></label>
          <label>Payment reference (optional)<input name="reference" className="admin-input" maxLength={120} disabled={busy} /></label>
          <label className="admin-payment-confirmation"><input type="checkbox" required disabled={busy} /> I verified the payment received.</label>
          <button className="button button--outline" type="submit" disabled={busy}>Record payment verification</button>
        </form>}
        {awaiting && verified && <button className="button button--amber" type="button" disabled={busy}
          onClick={() => update('confirm', {}, 'Booking confirmed.')}>Confirm booking</button>}
        {confirmed && booking.confirmed_at && <p>Confirmed {formatTime(booking.confirmed_at)}</p>}
      </section>
      {notice && <p role="status">{notice}</p>}
      {error && <p className="admin-error" role="alert">{error}</p>}
      <button className="button button--outline admin-booking-reload" type="button" onClick={onReload} disabled={busy}>Reload request</button>
    </>
  )
}

export default function BookingDetails({ id, onClose, onSaved, user }) {
  const [revision, setRevision] = useState(0)
  const load = useCallback((signal) => loadBooking(id, signal), [id])
  const result = useAdminResource(load, { revision })
  const reload = () => setRevision((value) => value + 1)
  return (
    <AdminDialog title="Booking request" onClose={onClose}>
      {!result && <p role="status">Loading request…</p>}
      {result?.failed && <p className="admin-error" role="alert">The request could not be opened. <button className="button button--outline" onClick={reload}>Try again</button></p>}
      {result && !result.failed && !result.data && <p>This booking request could not be found.</p>}
      {result?.data && <Workflow initial={result.data} user={user} onSaved={onSaved} onReload={reload} />}
    </AdminDialog>
  )
}
