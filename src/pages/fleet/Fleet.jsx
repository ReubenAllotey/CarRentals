import VehicleGrid from '../../VehicleGrid.jsx'
import BookingProgress from '../booking/BookingProgress.jsx'
import { supportsMode } from '../booking/validation.js'
import './Fleet.css'

function Fleet({ fleet, onChoose, busy, bookingError, bookingMode, fleetHref, rentalMode, onRentalModeChange, search, onSearchChange, categoryId, onCategoryChange }) {
  const eligible = rentalMode ? fleet.vehicles.filter((vehicle) => supportsMode(vehicle, rentalMode)) : fleet.vehicles
  const categories = new Map(eligible.map((vehicle) => [vehicle.categoryId, vehicle.category]))
  const category = categories.has(categoryId) ? categoryId : ''
  const terms = search.trim().toLowerCase().split(/\s+/).filter(Boolean)
  const results = eligible.filter((vehicle) => {
    const description = [vehicle.make, vehicle.model, vehicle.name, vehicle.category].join(' ').toLowerCase()
    return (!category || vehicle.categoryId === category) && terms.every((term) => description.includes(term))
  })

  function clearFilters() {
    onSearchChange('')
    onCategoryChange('')
  }

  return (
    <section className="fleet catalogue section-wrap" aria-labelledby="fleet-page-heading">
      {bookingMode && <BookingProgress step={1} />}
      <h1 id="fleet-page-heading" className="page-title" tabIndex={-1}>Our Fleet</h1>
      <p className="catalogue__lead">Choose a vehicle for your trip. The rental team agrees the rate with you by phone.</p>

      <div className="catalogue__controls">
        {rentalMode && (
          <label className="catalogue__rental-mode">
            Rental type
            <select value={rentalMode} onChange={(event) => onRentalModeChange(event.target.value)} disabled={busy}>
              <option value="self-drive">Self-drive</option>
              <option value="with-driver">With a driver</option>
            </select>
          </label>
        )}
        <label htmlFor="fleet-search">Search vehicles</label>
        <div className="catalogue__search">
          <input id="fleet-search" type="search" placeholder="Try Toyota or SUV" value={search} onChange={(event) => onSearchChange(event.target.value)} />
          {search && <button className="button button--outline" type="button" onClick={() => onSearchChange('')}>Clear search</button>}
        </div>
        <div className="catalogue__filters" role="group" aria-label="Vehicle categories">
          <button type="button" aria-pressed={!category} onClick={() => onCategoryChange('')}>All Vehicles</button>
          {[...categories].sort(([, first], [, second]) => first.localeCompare(second)).map(([id, name]) => (
            <button type="button" key={id} aria-pressed={category === id} onClick={() => onCategoryChange(id)}>{name}</button>
          ))}
        </div>
      </div>

      {bookingError && <p className="fleet__notice" role="alert">{bookingError}</p>}
      {fleet.loading && <p className="catalogue__status" role="status">Loading vehicles…</p>}
      {fleet.error && (
        <div className="catalogue__empty" role="status">
          <p>{fleet.error}</p>
          <button className="button button--outline" type="button" onClick={fleet.refresh}>Try again</button>
        </div>
      )}
      {!fleet.loading && !fleet.error && (
        <>
          <p className="catalogue__status" role="status">{results.length} {results.length === 1 ? 'vehicle' : 'vehicles'} found</p>
          {results.length > 0 ? (
            <VehicleGrid vehicles={results} onChoose={onChoose} busy={busy} catalogue detailsQuery={fleetHref.slice('/fleet'.length)} />
          ) : (
            <div className="catalogue__empty">
              <h2>{fleet.vehicles.length ? 'No matching vehicles' : 'No vehicles listed yet'}</h2>
              <p>{!fleet.vehicles.length ? 'Check back to see the latest fleet.' : !eligible.length
                ? 'Choose a different rental type to see more options. Your trip details will stay in your draft.'
                : 'Try a different search or category.'}</p>
              {!!eligible.length && <button className="button button--outline" type="button" onClick={clearFilters}>Clear filters</button>}
            </div>
          )}
        </>
      )}
    </section>
  )
}

export default Fleet
