import './Booking.css'

const labels = ['Choose a car', 'Rental type', 'Trip details', 'Your information']

export default function BookingProgress({ step }) {
  return (
    <ol className="booking-progress" aria-label="Booking progress" role="list">
      {labels.map((label, index) => {
        const number = index + 1
        return (
          <li key={label} aria-current={number === step ? 'step' : undefined} data-complete={number < step}>
            <span className="booking-progress__number" aria-hidden="true">{number}</span>
            <span>{label}</span>
            {number < step && <span className="visually-hidden"> (complete)</span>}
          </li>
        )
      })}
    </ol>
  )
}
