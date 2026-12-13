export function VehicleCard({ vehicle, children }) {
  return (
    <article className="vehicle-card">
      {vehicle.image ? (
        <img src={vehicle.image} alt={vehicle.name} style={{ objectPosition: vehicle.fleetPosition }} loading="lazy" decoding="async" />
      ) : (
        <div className="vehicle-card__placeholder">Photo unavailable</div>
      )}
      <div className="vehicle-card__body">
        <div>
          <h3>{vehicle.name || 'Untitled vehicle'}</h3>
          {vehicle.category && <p className="vehicle-card__category">{vehicle.category}</p>}
        </div>
        {children}
      </div>
    </article>
  )
}

function VehicleGrid({ vehicles, onChoose, busy, catalogue = false, detailsQuery = '' }) {
  const label = catalogue ? 'Book This Car' : 'Choose vehicle'

  return (
    <div className={`fleet__grid${catalogue ? ' fleet__grid--catalogue' : ''}`}>
      {vehicles.map((vehicle) => (
        <VehicleCard key={vehicle.id} vehicle={vehicle}>
          <div className="vehicle-card__actions">
            <button
              className={`button ${catalogue ? 'button--amber' : 'button--outline'}`}
              type="button"
              aria-label={`${label}: ${vehicle.name}`}
              disabled={busy}
              onClick={() => onChoose(vehicle.id)}
            >
              {label}
            </button>
            {catalogue && (
              <a className="button button--outline" href={`/fleet/${encodeURIComponent(vehicle.id)}${detailsQuery}`} aria-label={`View More: ${vehicle.name}`}>
                View More
              </a>
            )}
          </div>
        </VehicleCard>
      ))}
    </div>
  )
}

export default VehicleGrid
