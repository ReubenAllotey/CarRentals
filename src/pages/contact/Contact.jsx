import BusinessContact from '../../BusinessContact.jsx'
import ContactFaq from './ContactFaq.jsx'
import ContactForm from './ContactForm.jsx'
import './Contact.css'

function Contact() {
  return (
    <div className="contact-page">
      <BusinessContact standalone />
      <div className="contact-page__details section-wrap">
        <ContactForm />
        <ContactFaq />
      </div>
    </div>
  )
}

export default Contact
