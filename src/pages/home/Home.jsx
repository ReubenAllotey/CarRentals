import BusinessContact from '../../BusinessContact.jsx'
import Hero from '../../Hero.jsx'
import { DriverIcon, SteeringWheelIcon } from '../../RentalModeIcons.jsx'
import { BookCarLink } from '../../SiteHeader.jsx'
import TripForm from '../../TripForm.jsx'
import VehicleGrid from '../../VehicleGrid.jsx'
import RentalStats from './RentalStats.jsx'
import Testimonials from './Testimonials.jsx'

function HomeFleet({ fleet, onChoose, busy, bookingError }) {
  return (
    <section id="fleet" className="fleet section-wrap" aria-labelledby="fleet-heading" tabIndex={-1}>
      <div className="home-fleet__header">
        <h2 id="fleet-heading" className="home-section-heading">Our Fleet</h2>
        <a href="/fleet">View all</a>
      </div>
      {bookingError && <p className="fleet__notice" role="alert">{bookingError}</p>}
      {fleet.loading && <p className="fleet__notice" role="status">Loading vehicles…</p>}
      {fleet.error && <p className="fleet__notice" role="alert">{fleet.error}</p>}
      {!fleet.loading && !fleet.error && !fleet.vehicles.length && <p className="fleet__notice">No vehicles listed yet.</p>}
      <VehicleGrid vehicles={fleet.vehicles.slice(0, 5)} onChoose={onChoose} busy={busy} />
    </section>
  )
}

const bookingSteps = [
  {
    title: 'Choose your vehicle',
    description: 'Browse our fleet and pick the car you’d like for your trip.',
  },
  {
    title: 'Enter your trip details',
    description: 'Choose self-drive or with a driver, select Accra or Outside Accra, and enter your pickup and drop-off dates. Submit your details as a guest.',
  },
  {
    title: 'Get a call from our team',
    description: 'We’ll review your request and check availability. If we approve it, we’ll call you to agree on the rental price.',
  },
]

function RentalOptions({ onChooseMode }) {
  return (
    <section className="rental-options section-wrap" aria-labelledby="rental-options-heading">
      <h2 id="rental-options-heading" className="home-section-heading">Choose how you travel.</h2>
      <div className="rental-options__grid">
        <article id="self-drive" className="rental-option rental-option--light" tabIndex={-1}>
          <span className="rental-option__icon"><SteeringWheelIcon /></span>
          <h3>Self-drive</h3>
          <p className="rental-option__description">Take the wheel and travel on your own schedule.</p>
          <p className="rental-option__details">Pickup and return locations, dates, and times.</p>
          <button className="button button--amber" type="button" onClick={() => onChooseMode('self-drive')}>
            Choose Self-drive
          </button>
        </article>
        <article id="with-a-driver" className="rental-option rental-option--dark" tabIndex={-1}>
          <span className="rental-option__icon"><DriverIcon /></span>
          <h3>With a driver</h3>
          <p className="rental-option__description">Let a driver handle the road while you focus on your trip.</p>
          <p className="rental-option__details">Pickup location, destination, start time, and trip duration.</p>
          <button className="button button--amber" type="button" onClick={() => onChooseMode('with-driver')}>
            Book With a Driver
          </button>
        </article>
      </div>
    </section>
  )
}

function RentalDetails() {
  return (
    <>
      <section id="how-it-works" className="how-it-works" aria-labelledby="how-heading" tabIndex={-1}>
        <div className="section-wrap how-it-works__inner">
          <h2 id="how-heading" className="home-section-heading">How it works</h2>
          <ol className="steps" role="list">
            {bookingSteps.map((step, index) => (
              <li className="step" key={step.title}>
                <span className="step__number" aria-hidden="true">{String(index + 1).padStart(2, '0')}</span>
                <h3>{step.title}</h3>
                <p>{step.description}</p>
              </li>
            ))}
          </ol>
          <BookCarLink />
        </div>
      </section>

      <RentalStats />

      <Testimonials />

      <BusinessContact />
    </>
  )
}

function Home({ draft, onFieldChange, onChoose, onChooseMode, onTripSubmit, fleet, busy, bookingError }) {
  const slides = fleet.vehicles.filter((vehicle) => vehicle.image).slice(0, 5)
  return (
    <>
      <Hero key={slides.map(({ id }) => id).join(',')} vehicles={slides} />
      <TripForm draft={draft} onFieldChange={onFieldChange} onTripSubmit={onTripSubmit} busy={busy} />
      <HomeFleet fleet={fleet} onChoose={onChoose} busy={busy} bookingError={bookingError} />
      <RentalOptions onChooseMode={onChooseMode} />
      <RentalDetails />
    </>
  )
}

export default Home
