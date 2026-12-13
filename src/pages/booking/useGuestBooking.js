import { useEffect, useRef, useState } from 'react'
import { supabaseConfig } from '../../supabaseClient.js'
import { dropoffFromDuration, supportsMode } from './validation.js'

const emptyDraft = {
  rentalMode: '', area: '', destinationTown: '', pickupLocation: '', dropoffLocation: '', pickupAt: '', dropoffAt: '', tripDuration: '',
  fullName: '', phone: '', email: '', contactPreference: 'call', documentType: '',
}

const endpoint = supabaseConfig && `${supabaseConfig.url}/functions/v1/submit-booking`
const referenceFormat = /^JC-[A-F0-9]{32}$/

const submissionErrors = {
  invalid: 'Check your trip, contact details, and document photos, then try again.',
  dates: 'Choose a future pickup and a later drop-off in Trip details, then try again.',
  vehicle: 'This vehicle or rental option is no longer available. Go back to the fleet to choose a car.',
  upload: 'We couldn’t save your document photos securely. Your request was not submitted. Please try again.',
  processing: 'Your request is still being processed. Wait a moment, then retry with the same details.',
  conflict: 'This request changed while it was being submitted. Go back and review your booking details.',
  limited: 'Too many attempts. Please wait a few minutes before trying again.',
}
export const bookingPreviewMessage = 'Booking submissions are unavailable. You can preview the form. Identity photos can only be attached and sent when submissions are available.'

async function canSubmit(signal = AbortSignal.timeout(6000)) {
  try {
    const response = await fetch(endpoint, {
      headers: { apikey: supabaseConfig.key }, cache: 'no-store', signal,
    })
    return response.ok && (await response.json()).status === 'ready'
  } catch {
    return false
  }
}

export function useGuestBooking(active) {
  const [step, setStep] = useState(2)
  const [vehicle, setVehicle] = useState(null)
  const [draft, setDraft] = useState(emptyDraft)
  const [hasPlan, setHasPlan] = useState(false)
  const [files, setFiles] = useState({})
  const [receipt, setReceipt] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [availability, setAvailability] = useState(endpoint ? 'checking' : 'unconfigured')
  const [check, setCheck] = useState(0)
  const attempt = useRef(null)
  const pending = useRef(false)
  const bookingOpen = active && Boolean(vehicle)

  useEffect(() => {
    if (!bookingOpen || !endpoint) return
    const timeout = AbortSignal.timeout(6000)
    const controller = new AbortController()
    canSubmit(AbortSignal.any([controller.signal, timeout])).then((ready) => {
      if (!controller.signal.aborted) setAvailability(ready ? 'ready' : 'unavailable')
    })
    return () => controller.abort()
  }, [bookingOpen, check])

  function checkAgain() {
    if (!endpoint || pending.current) return
    setAvailability('checking')
    setCheck((current) => current + 1)
  }

  function planTrip(rentalMode) {
    const dropoffAt = rentalMode === 'with-driver' ? dropoffFromDuration(draft.pickupAt, draft.tripDuration) : ''
    if (draft.rentalMode !== rentalMode || (dropoffAt && draft.dropoffAt !== dropoffAt)) attempt.current = null
    setDraft((current) => ({ ...current, rentalMode, dropoffAt: dropoffAt || current.dropoffAt }))
    setHasPlan(true)
  }

  function start(selected, tripPlanned) {
    const rentalMode = supportsMode(selected, draft.rentalMode) ? draft.rentalMode : ''
    setVehicle(selected)
    setDraft((current) => ({ ...current, rentalMode }))
    setReceipt('')
    setStep(tripPlanned ? 3 : 2)
    checkAgain()
    // Reopening the same vehicle without edits can retry the same submission.
    if (vehicle?.id !== selected.id || rentalMode !== draft.rentalMode) attempt.current = null
  }

  function update(name, value) {
    if (draft[name] === value) return
    attempt.current = null
    setDraft((current) => ({ ...current, [name]: value }))
    if (name === 'documentType') setFiles({})
  }

  function updateFile(side, file) {
    attempt.current = null
    setFiles((current) => ({ ...current, [side]: file }))
  }

  async function submit() {
    if (pending.current || availability !== 'ready') return ''
    pending.current = true
    setSubmitting(true)
    try {
      // Check the database and private storage before constructing the upload body.
      if (!await canSubmit()) {
        setAvailability('unavailable')
        return ''
      }
      attempt.current ??= crypto.randomUUID()
      const body = new FormData()
      body.set('booking', JSON.stringify({ ...draft, email: draft.email.trim(), vehicleId: vehicle.id, requestId: attempt.current }))
      for (const [side, file] of Object.entries(files)) if (file) body.set(side, file, `${side}-photo`)

      const response = await fetch(endpoint, {
        method: 'POST', headers: { apikey: supabaseConfig.key }, body, cache: 'no-store',
        signal: AbortSignal.timeout(120_000),
      })
      const result = await response.json()
      if (![200, 201].includes(response.status) || typeof result?.reference !== 'string' || !referenceFormat.test(result.reference)) {
        if (Object.hasOwn(submissionErrors, result?.code)) return submissionErrors[result.code]
        setAvailability('unavailable')
        return ''
      }
      setReceipt(result.reference)
      setDraft(emptyDraft)
      setHasPlan(false)
      setFiles({})
      setVehicle(null)
      attempt.current = null
      return ''
    } catch {
      setAvailability('unavailable')
      return ''
    } finally {
      pending.current = false
      setSubmitting(false)
    }
  }

  return { step, setStep, vehicle, draft, hasPlan, files, receipt, submitting, availability, checkAgain, planTrip, start, update, updateFile, submit }
}
