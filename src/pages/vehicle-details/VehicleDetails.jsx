import { useEffect, useState } from 'react'
import { loadPublishedVehicle } from '../../fleetApi.js'
import { supabase } from '../../supabaseClient.js'
import BookingProgress from '../booking/BookingProgress.jsx'
import './VehicleDetails.css'

function VehicleGallery({ vehicle }) {
  const [selectedPath, setSelectedPath] = useState(null)
  const photos = vehicle.photos.filter(({ url }) => url)
    .sort((first, second) => Number(second.path === vehicle.primaryPhoto) - Number(first.path === vehicle.primaryPhoto))
  const selected = photos.find(({ path }) => path === selectedPath) ?? photos[0]

  return (
    <div className="vehicle-details__gallery">
      {selected ? (
        <img className="vehicle-details__photo" src={selected.url} alt={`${vehicle.name}, photo ${photos.indexOf(selected) + 1}`} />
      ) : (
        <div className="vehicle-details__photo vehicle-card__placeholder">Photo unavailable</div>
      )}
      {photos.length > 1 && (
        <div className="vehicle-details__thumbnails" role="group" aria-label="Vehicle photos">
          {photos.map((photo, index) => (
            <button
              key={photo.path}
              type="button"
              aria-label={`Show photo ${index + 1}${photo.path === vehicle.primaryPhoto ? ', primary photo' : ''}`}
              aria-pressed={photo === selected}
              onClick={() => setSelectedPath(photo.path)}
            >
              <img src={photo.url} alt="" />
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

function VehicleDetails({ vehicleId, onChoose, busy, bookingError, bookingMode, fleetHref }) {
  const [result, setResult] = useState(null)
  const [attempt, setAttempt] = useState(0)
  const vehicle = result?.vehicle

  useEffect(() => {
    let active = true
    let pending = false
    const photoCache = new Map()

    async function load() {
      if (pending) return
      pending = true
      try {
        const published = await loadPublishedVehicle(vehicleId, photoCache)
        if (active) setResult({ vehicle: published, failed: false })
      } catch {
        if (active) setResult({ vehicle: null, failed: true })
      } finally {
        pending = false
      }
    }

    function refresh() {
      if (!document.hidden) load()
    }

    load()
    if (!supabase) return () => { active = false }
    const timer = window.setInterval(refresh, 15000)
    window.addEventListener('focus', refresh)
    document.addEventListener('visibilitychange', refresh)
    return () => {
      active = false
      window.clearInterval(timer)
      window.removeEventListener('focus', refresh)
      document.removeEventListener('visibilitychange', refresh)
    }
  }, [vehicleId, attempt])

  const rentalOptions = [vehicle?.selfDrive && 'Self-drive', vehicle?.withDriver && 'With a driver'].filter(Boolean).join(' · ')
  const information = [
    ['Category', vehicle?.category?.trim()],
    ['Rental options', rentalOptions],
    ['Seats', vehicle?.seatCount],
    ['Transmission', vehicle?.transmission?.trim()],
  ].filter(([, value]) => value)
  const description = vehicle?.description?.trim()

  return (
    <section className="fleet section-wrap vehicle-details" aria-labelledby="vehicle-details-heading">
      {bookingMode && <BookingProgress step={1} />}
      <a className="vehicle-details__back" href={fleetHref}>Back to Our Fleet</a>
      <h1 id="vehicle-details-heading" className="page-title" tabIndex={-1}>{vehicle?.name ?? (result ? 'Vehicle unavailable' : 'Vehicle details')}</h1>
      {!result && <p role="status">Loading vehicle details…</p>}
      {result?.failed && (
        <div className="vehicle-details__retry">
          <p role="status">The vehicle details could not be loaded.</p>
          <button className="button button--outline" type="button" onClick={() => { setResult(null); setAttempt((value) => value + 1) }}>Try again</button>
        </div>
      )}
      {vehicle && (
        <div className="vehicle-details__layout">
          <VehicleGallery vehicle={vehicle} />
          <div className="vehicle-details__information">
            <dl>
              {information.map(([label, value]) => (
                <div key={label}><dt>{label}</dt><dd>{value}</dd></div>
              ))}
            </dl>
            {description && <p className="vehicle-details__description">{description}</p>}
            <button className="button button--amber" type="button" disabled={busy} onClick={() => onChoose(vehicle.id, vehicle.image)}>Book This Car</button>
            {bookingError && <p className="fleet__notice" role="alert">{bookingError}</p>}
          </div>
        </div>
      )}
    </section>
  )
}

export default VehicleDetails
