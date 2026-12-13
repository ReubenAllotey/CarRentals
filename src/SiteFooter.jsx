import { ContactLinks, WhatsAppLink } from './BusinessContact.jsx'
import { BookCarLink, SectionLinks } from './SiteHeader.jsx'

const rentalLinks = [
  { href: '/#self-drive', label: 'Self-drive' },
  { href: '/#with-a-driver', label: 'With a Driver' },
]

const yearFormatter = new Intl.DateTimeFormat('en-GH', { year: 'numeric', timeZone: 'Africa/Accra' })

function SiteFooter({ companyName }) {
  return (
    <footer className="site-footer">
      <div className="section-wrap site-footer__inner">
        <div>
          <h2 className="site-footer__name">{companyName}</h2>
          <p className="site-footer__description">Self-drive and car rentals with a driver in Ghana.</p>
        </div>

        <nav aria-labelledby="footer-quick-links">
          <h2 id="footer-quick-links">Quick Links</h2>
          <div className="site-footer__links">
            <SectionLinks />
            <a href="/#how-it-works">How It Works</a>
          </div>
        </nav>

        <nav aria-labelledby="footer-rental-options">
          <h2 id="footer-rental-options">Rental Options</h2>
          <div className="site-footer__links"><SectionLinks links={rentalLinks} /></div>
          <BookCarLink />
        </nav>

        <section aria-labelledby="footer-contact">
          <h2 id="footer-contact">Contact</h2>
          <ContactLinks className="site-footer__contact" />
          <WhatsAppLink className="site-footer__whatsapp">WhatsApp</WhatsAppLink>
        </section>
      </div>

      <div className="section-wrap site-footer__bottom">
        <p>© {yearFormatter.format(new Date())} {companyName}.</p>
      </div>
    </footer>
  )
}

export default SiteFooter
