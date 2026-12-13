const questions = [
  ['Do I need an account?', 'No. You can browse vehicles and submit a booking request as a guest.'],
  ['Can I rent with a driver?', 'Yes. Choose With a driver when the selected vehicle supports it.'],
  ['Can I travel outside Accra?', 'Yes. Select Outside Accra and enter your destination town so our team can review the trip.'],
  ['How do I get a price?', 'Our team will contact you to discuss the rate and any applicable charges. The website does not accept online payments.'],
  ['When is my booking confirmed?', 'After our team confirms availability and you agree on the rental details.'],
  ['Which identity documents can I use?', 'Choose a Ghana Card, passport, or Voter ID in the booking form. Follow the upload instructions for the document you select.'],
  ['How do I change or cancel my booking?', 'Call or email us with your booking reference and the change you need.'],
]

export default function ContactFaq() {
  return (
    <section className="contact-page__panel" aria-labelledby="contact-faq-heading">
      <h2 id="contact-faq-heading">Frequently asked questions</h2>
      <div className="contact-faq">
        {questions.map(([question, answer]) => (
          <details className="contact-faq__item" key={question}>
            <summary>{question}<span aria-hidden="true" /></summary>
            <p>{answer}</p>
          </details>
        ))}
      </div>
    </section>
  )
}
