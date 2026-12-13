import { useEffect, useState } from 'react'

const whatsappNumber = (import.meta.env.VITE_BUSINESS_WHATSAPP_NUMBER ?? '').trim()
const whatsappUrl = /^\+?[1-9]\d{6,14}$/.test(whatsappNumber)
  ? `https://wa.me/${whatsappNumber.replace(/^\+/, '')}`
  : null

const contactMethods = [
  {
    type: 'email',
    title: 'Email Us',
    action: 'Email',
    links: [{ label: 'reubenallotey434@gmail.com', href: 'mailto:reubenallotey434@gmail.com' }],
    description: 'Email us with questions about rentals or booking requests.',
  },
  {
    type: 'phone',
    title: 'Call Us',
    action: 'Call',
    links: [
      { label: '024 402 7554', href: 'tel:+233244027554' },
      { label: '053 404 8292', href: 'tel:+233534048292' },
    ],
    description: 'Call us to discuss your trip or follow up on a booking.',
  },
]

function ContactIcon({ type }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {type === 'email' ? (
        <>
          <rect x="3" y="5" width="18" height="14" rx="2" />
          <path d="m3.5 6 8.5 7 8.5-7" />
        </>
      ) : (
        <path d="M7 3h3l1.5 4.5-2.3 2.1a14 14 0 0 0 5.2 5.2l2.1-2.3L21 14v3a3 3 0 0 1-3.2 3A17 17 0 0 1 4 6.2 3 3 0 0 1 7 3Z" />
      )}
    </svg>
  )
}

export function WhatsAppLink({ className, tripVisible, children }) {
  if (!whatsappUrl) return null

  return (
    <a className={className} href={whatsappUrl} aria-label="Contact us on WhatsApp" data-trip-visible={tripVisible}>
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M20.8 11.8a8.8 8.8 0 0 1-13.2 7.6L3 20.8l1.4-4.6a8.8 8.8 0 1 1 16.4-4.4Z" />
        <path d="m8.2 7.9 1.5-.4 1.2 2.4-1 1a6.6 6.6 0 0 0 3.2 3.2l1-1 2.4 1.2-.4 1.5c-.2.7-1.1 1-1.8.8a9.7 9.7 0 0 1-6.9-6.9c-.2-.7.1-1.6.8-1.8Z" />
      </svg>
      {children}
    </a>
  )
}

export function FloatingWhatsAppLink({ homePage }) {
  const [tripVisible, setTripVisible] = useState(false)
  const canObserveTrip = typeof window.IntersectionObserver === 'function'

  useEffect(() => {
    if (!whatsappUrl || !homePage || !canObserveTrip) return

    const observer = new IntersectionObserver(([entry]) => setTripVisible(entry.isIntersecting))
    observer.observe(document.getElementById('trip'))
    return () => observer.disconnect()
  }, [homePage, canObserveTrip])

  return <WhatsAppLink className="whatsapp-float" tripVisible={homePage && (tripVisible || !canObserveTrip)} />
}

export function ContactLinks({ className, methods = contactMethods }) {
  return (
    <ul className={className} role="list">
      {methods.flatMap(({ action, links }) => links.map(({ label, href }) => (
        <li key={href}><a href={href} aria-label={`${action} ${label}`}>{label}</a></li>
      )))}
    </ul>
  )
}

export default function BusinessContact({ standalone = false }) {
  const Heading = standalone ? 'h1' : 'h2'
  const CardHeading = standalone ? 'h2' : 'h3'
  return (
    <section id="contact" className="contact" aria-labelledby="contact-heading" tabIndex={-1}>
      <div className="section-wrap contact__inner">
        <Heading id="contact-heading" className={standalone ? 'page-title' : 'home-section-heading'} tabIndex={standalone ? -1 : undefined}>Contact</Heading>
        {whatsappUrl && (
          <p className="contact__whatsapp">For questions about your rental, message us on WhatsApp at <strong>{whatsappNumber}</strong>.</p>
        )}
        <div className="contact__cards">
          {contactMethods.map((method) => (
            <article className="contact-card" key={method.type}>
              <header className="contact-card__header">
                <span className="contact-card__icon"><ContactIcon type={method.type} /></span>
                <CardHeading>{method.title}</CardHeading>
              </header>
              <ContactLinks className="contact-card__links" methods={[method]} />
              <p className="contact-card__description">{method.description}</p>
            </article>
          ))}
        </div>
      </div>
    </section>
  )
}
