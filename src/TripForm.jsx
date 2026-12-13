import { useState } from 'react'
import { DriverIcon, SteeringWheelIcon } from './RentalModeIcons.jsx'
import { ghanaTime } from './pages/booking/validation.js'

const rentalModes = [
  { value: 'self-drive', label: 'Self-drive', Icon: SteeringWheelIcon },
  { value: 'with-driver', label: 'With a driver', Icon: DriverIcon },
]

function TripForm({ draft, onFieldChange, onTripSubmit, busy }) {
  const [error, setError] = useState(null)
  const rentalMode = draft.rentalMode || 'self-drive'
  const selfDrive = rentalMode === 'self-drive'
  const visibleError = selfDrive || error?.field !== 'dropoffAt' ? error : null

  function handleFieldChange(event) {
    const { name, value } = event.currentTarget
    onFieldChange(name, value)
    if (name === error?.field || name === 'rentalMode' || name === 'pickupAt') setError(null)
  }

  function handleSubmit(event) {
    event.preventDefault()
    const { elements } = event.currentTarget
    const pickup = ghanaTime(draft.pickupAt)
    const dropoff = ghanaTime(draft.dropoffAt)
    if (!Number.isFinite(pickup) || pickup <= Date.now()) {
      setError({ field: 'pickupAt', message: 'Choose a pickup date and time in the future (Ghana time).' })
      elements.pickupAt.focus()
      return
    }
    if (selfDrive && (!Number.isFinite(dropoff) || dropoff <= pickup)) {
      setError({ field: 'dropoffAt', message: 'Return date and time must be after pickup.' })
      elements.dropoffAt.focus()
      return
    }

    onTripSubmit(rentalMode)
  }

  return (
    <section id="trip" className="trip section-wrap" aria-labelledby="trip-heading" tabIndex={-1}>
      <form className="trip__form" onSubmit={handleSubmit}>
        <div className="trip__heading">
          <h2 id="trip-heading">Plan your trip</h2>
          <fieldset className="rental-mode">
            <legend className="visually-hidden">Rental option</legend>
            <div className="rental-mode__choices">
              {rentalModes.map((option) => (
                <label className="rental-mode__choice" key={option.value}>
                  <input
                    className="visually-hidden"
                    type="radio"
                    name="rentalMode"
                    value={option.value}
                    checked={rentalMode === option.value}
                    onChange={handleFieldChange}
                  />
                  <span><option.Icon />{option.label}</span>
                </label>
              ))}
            </div>
          </fieldset>
        </div>

        <div className="trip__fields">
          <label className="trip-field">
            <span>Pickup location</span>
            <input
              type="text"
              name="pickupLocation"
              placeholder="Enter pickup location"
              value={draft.pickupLocation}
              onChange={handleFieldChange}
              maxLength={240}
              pattern={String.raw`.*\S.*`}
              required
            />
          </label>
          <label className="trip-field">
            <span>{selfDrive ? 'Return location' : 'Destination'}</span>
            <input type="text" name="dropoffLocation" placeholder={selfDrive ? 'Enter return location' : 'Enter destination'}
              value={draft.dropoffLocation} onChange={handleFieldChange} maxLength={240} pattern={String.raw`.*\S.*`} required />
          </label>
          <label className="trip-field">
            <span>Pickup date and time</span>
            <input type="datetime-local" name="pickupAt" value={draft.pickupAt} onChange={handleFieldChange}
              aria-invalid={error?.field === 'pickupAt' || undefined} aria-describedby={error?.field === 'pickupAt' ? 'trip-date-error' : undefined} required />
          </label>
          {selfDrive ? (
            <label className="trip-field" key="return-time">
              <span>Return date and time</span>
              <input
                type="datetime-local"
                name="dropoffAt"
                value={draft.dropoffAt}
                onChange={handleFieldChange}
                aria-invalid={error?.field === 'dropoffAt' || undefined}
                aria-describedby={error?.field === 'dropoffAt' ? 'trip-date-error' : undefined}
                required
              />
            </label>
          ) : (
            <label className="trip-field" key="trip-duration">
              <span>Trip duration</span>
              <input
                type="text"
                name="tripDuration"
                placeholder="e.g. 4 hours or 2 days"
                value={draft.tripDuration}
                onChange={handleFieldChange}
                maxLength={100}
                pattern={String.raw`.*\S.*`}
                required
              />
            </label>
          )}
          <button className="button button--amber trip__submit" type="submit" disabled={busy}>Browse Fleet</button>
        </div>

        {visibleError && <p id="trip-date-error" className="trip__error" role="alert">{visibleError.message}</p>}
        <p className="trip__footer">Times are in Ghana time. Choose a car to continue as a guest.</p>
      </form>
    </section>
  )
}

export default TripForm
