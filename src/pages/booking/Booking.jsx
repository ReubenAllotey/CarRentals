import { useEffect, useRef, useState } from 'react'
import { DriverIcon, SteeringWheelIcon } from '../../RentalModeIcons.jsx'
import BookingProgress from './BookingProgress.jsx'
import { bookingPreviewMessage } from './useGuestBooking.js'
import {
  documentFields, documentMimeTypes, documentTypes, formatGhanaTime, rentalLabel,
  supportsMode, validateGuest, validatePhoto, validateTrip,
} from './validation.js'

const titles = { 2: 'Rental type', 3: 'Trip details', 4: 'Your information' }

function RentalType({ vehicle, draft, update }) {
  return (
    <fieldset className="booking-options">
      <legend>How would you like to travel?</legend>
      <div className="booking-grid">
        {[['self-drive', SteeringWheelIcon], ['with-driver', DriverIcon]].map(([mode, Icon]) => {
          const enabled = supportsMode(vehicle, mode)
          return (
            <label key={mode} className="booking-option" data-disabled={!enabled}>
              <input type="radio" name="rentalMode" value={mode} checked={draft.rentalMode === mode}
                disabled={!enabled} onChange={() => update('rentalMode', mode)} />
              <Icon />
              <span>{rentalLabel(mode)}{!enabled && <small>This vehicle is not offered with this rental option.</small>}</span>
            </label>
          )
        })}
      </div>
    </fieldset>
  )
}

function TripDetails({ draft, update }) {
  return (
    <>
      <fieldset className="booking-options">
        <legend>Where are you travelling?</legend>
        <div className="booking-grid">
          {[['accra', 'Within Accra'], ['outside-accra', 'Outside Accra']].map(([value, label]) => (
            <label className="booking-option" key={value}>
              <input type="radio" name="tripArea" value={value} checked={draft.area === value} onChange={() => update('area', value)} />
              <span>{label}</span>
            </label>
          ))}
        </div>
      </fieldset>
      {draft.area === 'outside-accra' && <Field label="Destination town" name="destinationTown" draft={draft} update={update} maxLength={120} required />}
      <div className="booking-grid">
        <Field label="Pickup location" name="pickupLocation" draft={draft} update={update} maxLength={240} required />
        <Field label="Drop-off location" name="dropoffLocation" draft={draft} update={update} maxLength={240} required />
      </div>
      <fieldset className="booking-options">
        <legend>Pickup and drop-off times <span>(Ghana time)</span></legend>
        {draft.rentalMode === 'with-driver' && draft.tripDuration.trim() && <p><strong>Planned duration </strong>{draft.tripDuration}</p>}
        <div className="booking-grid">
          <Field label="Pickup date and time" name="pickupAt" type="datetime-local" draft={draft} update={update} required />
          <Field label="Drop-off date and time" name="dropoffAt" type="datetime-local" draft={draft} update={update} required />
        </div>
      </fieldset>
    </>
  )
}

function Field({ label, name, draft, update, ...attributes }) {
  return (
    <label className="booking-field">
      <span>{label}</span>
      <input {...attributes} name={name} value={draft[name]} onChange={(event) => update(name, event.target.value)} />
    </label>
  )
}

function DocumentUpload({ side, label, file, updateFile, canAttach }) {
  const input = useRef(null)
  const preview = useRef(null)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!file) return undefined
    const url = URL.createObjectURL(file)
    preview.current.src = url
    return () => URL.revokeObjectURL(url)
  }, [file])

  function selectPhoto(event) {
    const selected = event.target.files[0]
    event.target.value = ''
    if (!selected || !canAttach) return
    const problem = validatePhoto(selected)
    setError(problem)
    if (!problem) updateFile(side, selected)
  }

  return (
    <div className="booking-upload">
      <h3 id={`document-${side}`}>{label}</h3>
      <input type="file" className="visually-hidden" tabIndex={-1} ref={input} accept={documentMimeTypes.join(',')} disabled={!canAttach}
        aria-labelledby={`document-${side}`} onChange={selectPhoto} />
      {file && <img ref={preview} alt={`${label} preview`} />}
      <div className="booking-buttons">
        <button type="button" className="button button--outline" disabled={!canAttach} onClick={() => input.current.click()} aria-label={`${file ? 'Replace' : 'Upload'} ${label.toLowerCase()}`}>
          {file ? 'Replace' : 'Upload photo'}
        </button>
        {file && <button type="button" className="booking-edit" onClick={() => { updateFile(side, null); setError('') }} aria-label={`Remove ${label.toLowerCase()}`}>Remove</button>}
      </div>
      {error && <p className="booking-error" role="alert">{error}</p>}
    </div>
  )
}

function TripSummary({ draft, onEdit }) {
  return (
    <section className="booking-summary" aria-labelledby="trip-summary-heading">
      <h2 id="trip-summary-heading">Trip summary</h2>
      <dl>
        <div><dt>Rental type</dt><dd>{rentalLabel(draft.rentalMode)}</dd></div>
        <div><dt>Trip area</dt><dd>{draft.area === 'accra' ? 'Within Accra' : `Outside Accra · ${draft.destinationTown}`}</dd></div>
        <div><dt>Pickup</dt><dd>{draft.pickupLocation} · {formatGhanaTime(draft.pickupAt)}</dd></div>
        <div><dt>Drop-off</dt><dd>{draft.dropoffLocation} · {formatGhanaTime(draft.dropoffAt)}</dd></div>
      </dl>
      <p>All times are Ghana time.</p>
      <div className="booking-buttons">
        <button className="booking-edit" type="button" onClick={() => onEdit(2)}>Edit rental type</button>
        <button className="booking-edit" type="button" onClick={() => onEdit(3)}>Edit trip details</button>
      </div>
    </section>
  )
}

function GuestInformation({ draft, files, update, updateFile, onEdit, canAttach }) {
  return (
    <>
      <TripSummary draft={draft} onEdit={onEdit} />
      <div className="booking-grid">
        <Field label="Full name" name="fullName" draft={draft} update={update} maxLength={120} required />
        <Field label="Phone or WhatsApp number" name="phone" type="tel" draft={draft} update={update} maxLength={32} required />
        <Field label="Email (optional)" name="email" type="email" draft={draft} update={update} maxLength={254} />
        <label className="booking-field">
          <span>Preferred contact method</span>
          <select value={draft.contactPreference} onChange={(event) => update('contactPreference', event.target.value)}>
            <option value="call">Call</option><option value="whatsapp">WhatsApp</option>
          </select>
        </label>
      </div>
      <fieldset className="booking-options" aria-describedby="document-purpose">
        <legend>Identity document</legend>
        <p id="document-purpose">The rental team will use your document to review your request. {canAttach
          ? 'Upload clear JPEG, PNG, or WebP photos up to 5 MB each.'
          : 'Select a document type to preview which photos are required.'}</p>
        <label className="booking-field">
          <span>Document type</span>
          <select required value={draft.documentType} onChange={(event) => update('documentType', event.target.value)}>
            <option value="">Choose a document</option>
            {Object.entries(documentTypes).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
        </label>
        <div className="booking-grid" key={draft.documentType}>
          {documentFields(draft.documentType).map(([key, label]) => (
            <DocumentUpload key={key} side={key} label={label} file={files[key]} updateFile={updateFile} canAttach={canAttach} />
          ))}
        </div>
      </fieldset>
    </>
  )
}

function SelectedVehicle({ vehicle, rentalMode, fleetHref }) {
  return (
    <aside className="booking-selection" aria-label="Selected vehicle">
      {vehicle.image && <img src={vehicle.image} alt="" />}
      <div><p>Selected vehicle</p><strong>{vehicle.name}</strong>{rentalMode && <p>{rentalLabel(rentalMode)}</p>}</div>
      <a className="booking-edit" href={fleetHref}>Change car</a>
    </aside>
  )
}

function BookingAvailability({ availability, checkAgain }) {
  return (
    <div className="booking-availability" hidden={availability === 'ready'}>
      <p role="status">{availability === 'checking' ? 'Checking whether booking submissions are available…' : bookingPreviewMessage}</p>
      {availability === 'unavailable' && <button className="booking-edit" type="button" onClick={checkAgain}>Check again</button>}
    </div>
  )
}

export default function Booking({ booking, fleetHref }) {
  const { step, setStep, vehicle, draft, files, receipt, submitting, availability, checkAgain, update, updateFile, submit } = booking
  const canSubmit = availability === 'ready'
  const [error, setError] = useState('')
  const errorRef = useRef(null)
  const heading = useRef(null)

  useEffect(() => {
    heading.current?.focus({ preventScroll: true })
    window.scrollTo({ top: 0, behavior: 'instant' })
  }, [step, receipt])

  function edit(next) {
    setError('')
    if (next === 4) checkAgain()
    setStep(next)
  }

  async function advance(event) {
    event.preventDefault()
    if (submitting || (step === 4 && !canSubmit)) return
    const rentalError = supportsMode(vehicle, draft.rentalMode) ? '' : 'Choose an available rental type.'
    const problem = rentalError || (step >= 3 && validateTrip(draft)) || (step === 4 && validateGuest(draft, files))
    if (!problem && step < 4) {
      edit(step + 1)
      return
    }
    const message = problem || await submit()
    setError(message)
    if (message) requestAnimationFrame(() => errorRef.current?.focus())
  }

  if (receipt || !vehicle) {
    return (
      <section className="booking section-wrap" aria-labelledby="booking-title">
        <h1 id="booking-title" className="page-title" tabIndex={-1} ref={heading}>{receipt ? 'Booking request received' : 'Choose a car first'}</h1>
        {receipt && <>
          <p>Your booking reference is <strong className="booking-reference">{receipt}</strong>.</p>
          <p>Our team will contact you within 24 hours to discuss availability and the rental rate.</p>
        </>}
        <div><a className="button button--amber" href={receipt ? '/' : fleetHref}>{receipt ? 'Back to Home' : 'Choose a car'}</a></div>
      </section>
    )
  }

  return (
    <section className="booking section-wrap" aria-labelledby="booking-title">
      <BookingProgress step={step} />
      <h1 id="booking-title" className="page-title" tabIndex={-1} ref={heading}>{titles[step]}</h1>
      <SelectedVehicle vehicle={vehicle} rentalMode={step > 2 ? draft.rentalMode : ''} fleetHref={fleetHref} />
      {step < 4 && <BookingAvailability availability={availability} checkAgain={checkAgain} />}
      <form className="booking-form" autoComplete="off" onSubmit={advance}>
        <fieldset className="booking-form__fields" disabled={submitting}>
          <legend className="visually-hidden">{titles[step]}</legend>
          {step === 2 && <RentalType vehicle={vehicle} draft={draft} update={update} />}
          {step === 3 && <TripDetails draft={draft} update={update} />}
          {step === 4 && <>
            <GuestInformation draft={draft} files={files} update={update} updateFile={updateFile} onEdit={edit} canAttach={canSubmit} />
            <BookingAvailability availability={availability} checkAgain={checkAgain} />
          </>}
          {error && <p className="booking-error" role="alert" tabIndex={-1} ref={errorRef}>{error}</p>}
          <div className="booking-form__actions">
            {step === 2 ? <a className="button button--outline" href={fleetHref}>Back</a>
              : <button className="button button--outline" type="button" onClick={() => edit(step - 1)}>Back</button>}
            <button className="button button--amber" type="submit" disabled={step === 4 && !canSubmit}>
              {submitting ? 'Submitting…' : step === 4 ? 'Submit booking request' : 'Continue'}
            </button>
          </div>
        </fieldset>
      </form>
    </section>
  )
}
