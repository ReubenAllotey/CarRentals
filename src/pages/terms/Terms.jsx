import './Terms.css'

const terms = [
  ['Booking requests', 'Submitting a request does not reserve a vehicle. Our team reviews the request and checks availability. We aim to contact you within 24 hours using the phone or WhatsApp number you provided. Your booking is confirmed when we confirm the vehicle, dates, and agreed rental terms with you.'],
  ['Rental rates and payment', 'We discuss the rate with you directly. Payments are not collected on this website. Before you accept the booking, our team will explain the total cost, payment arrangements, and any applicable deposit or additional charges.'],
  ['Self-drive and rentals with a driver', 'Rental options depend on the vehicle selected. For self-drive, the renter must present a valid driving licence before handover. For bookings with a driver, agree on the itinerary and any planned stops with our team before the trip.'],
  ['Pickup, return, and trip changes', 'Provide accurate pickup and return locations and times, and tell us if the trip is outside Accra. All booking times are in Ghana time. Contact us before changing the route, extending the rental, or returning the vehicle late. Changes depend on availability and the agreed rental terms.'],
  ['Cancellations and refunds', 'Contact us with your booking reference if you need to change or cancel. Before you confirm the rental, our team will explain any cancellation charges, deposit conditions, and refund terms that apply.'],
  ['Identity documents and contact details', 'We use your contact details to respond to your request, and the identity document submitted through the booking form to review your booking. Use the booking form for identity documents. The general contact form is for enquiries.'],
  ['Vehicle use and incidents', 'Use the vehicle as agreed for the rental. For self-drive bookings, report any accident, damage, breakdown, or loss to our team as soon as it is safe to do so. Confirm the applicable insurance, damage, and fuel terms with our team before accepting the rental.'],
]

export default function Terms() {
  return (
    <section className="terms-page section-wrap" aria-labelledby="terms-heading">
      <header className="terms-page__heading">
        <h1 id="terms-heading" className="page-title" tabIndex={-1}>Terms &amp; Conditions</h1>
        <p>Draft pending owner approval</p>
      </header>
      <ol className="terms-page__list" role="list">
        {terms.map(([title, description], index) => (
          <li className="terms-page__card" key={title}>
            <span className="terms-page__number" aria-hidden="true">{index + 1}</span>
            <div>
              <h2>{title}</h2>
              <p>{description}</p>
            </div>
          </li>
        ))}
      </ol>
    </section>
  )
}
