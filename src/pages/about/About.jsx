import landCruiser from '../../assets/images/car-2.jpg'
import { DriverIcon, SteeringWheelIcon } from '../../RentalModeIcons.jsx'
import { BookCarLink } from '../../SiteHeader.jsx'
import './About.css'

const options = [
  { title: 'Self-drive', description: 'Pick up the car and travel on your own schedule.', Icon: SteeringWheelIcon },
  { title: 'With a driver', description: 'Agree on your itinerary with our team and leave the driving to us.', Icon: DriverIcon },
]

export default function About() {
  return (
    <section className="about-page section-wrap" aria-labelledby="about-heading">
      <div className="about-page__intro">
        <div className="about-page__copy">
          <h1 id="about-heading" className="page-title" tabIndex={-1}>About Us</h1>
          <p>Joshllotey Car Rentals offers self-drive and driver-assisted rentals for trips within and outside Accra. Whether you’re planning a family outing, a business trip, or a few days away, you can browse our fleet and send a booking request as a guest.</p>
          <p>Our team reviews your request and contacts you directly to discuss availability, the rental rate, and the details of your trip.</p>
          <div className="about-page__actions">
            <a className="button button--outline" href="/fleet">Browse Our Fleet</a>
            <BookCarLink />
          </div>
        </div>
        <img className="about-page__photo" src={landCruiser} alt="Toyota Land Cruiser from the Joshllotey Car Rentals fleet" />
      </div>

      <div className="about-page__options">
        {options.map(({ title, description, Icon }) => (
          <article className="about-page__option" key={title}>
            <span className="contact-card__icon"><Icon /></span>
            <h2>{title}</h2>
            <p>{description}</p>
          </article>
        ))}
      </div>
    </section>
  )
}
