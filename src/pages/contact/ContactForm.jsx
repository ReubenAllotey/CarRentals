import { useRef, useState } from 'react'
import { ContactLinks } from '../../BusinessContact.jsx'
import { supabaseConfig } from '../../supabaseClient.js'
import { enquiryFields, validateEnquiry } from '../../../supabase/functions/_shared/enquiry-validation.mjs'

const unavailable = 'The message form is unavailable right now. Please email or call us.'

export default function ContactForm() {
  const [errors, setErrors] = useState({})
  const [status, setStatus] = useState(null)
  const [sending, setSending] = useState(false)
  const pending = useRef(false)
  const attempt = useRef(null)

  function showErrors(form, fieldErrors) {
    setErrors(fieldErrors)
    const name = enquiryFields.find((field) => fieldErrors[field.name])?.name
    if (name) requestAnimationFrame(() => form.elements.namedItem(name)?.focus())
  }

  function clearError(event) {
    const name = event.target.name
    if (errors[name]) setErrors((current) => ({ ...current, [name]: undefined }))
    if (status?.success) setStatus(null)
  }

  async function submit(event) {
    event.preventDefault()
    if (!supabaseConfig || pending.current) return
    const form = event.currentTarget
    const { errors: fieldErrors, values } = validateEnquiry(Object.fromEntries(new FormData(form)))
    setStatus(null)
    if (Object.keys(fieldErrors).length) {
      showErrors(form, fieldErrors)
      return
    }

    pending.current = true
    setSending(true)
    setErrors({})
    try {
      const payload = JSON.stringify(values)
      if (attempt.current?.payload !== payload) attempt.current = { payload, id: crypto.randomUUID() }
      const response = await fetch(`${supabaseConfig.url}/functions/v1/submit-enquiry`, {
        method: 'POST', headers: { apikey: supabaseConfig.key, 'content-type': 'application/json' },
        body: JSON.stringify({ ...values, requestId: attempt.current.id }),
        signal: AbortSignal.timeout(15_000), cache: 'no-store',
      })
      const result = await response.json()
      if ((response.status === 200 || response.status === 201) && result?.status === 'saved') {
        form.reset()
        attempt.current = null
        setStatus({ success: true, message: 'Message received. Our team will reply using your contact details.' })
      } else if (response.status === 400 && result?.errors && Object.keys(result.errors).length) {
        showErrors(form, result.errors)
      } else if (response.status === 429) {
        setStatus({ message: 'Too many messages were sent recently. Please wait a few minutes or contact us directly.' })
      } else if (response.status === 409) {
        attempt.current = null
        setStatus({ message: 'Please review your message and try again, or contact us directly.' })
      } else {
        setStatus({ message: unavailable })
      }
    } catch {
      setStatus({ message: unavailable })
    } finally {
      pending.current = false
      setSending(false)
    }
  }

  return (
    <section className="contact-page__panel" aria-labelledby="contact-form-heading">
      <h2 id="contact-form-heading">Send us a message</h2>
      <p>Use the booking form for identity documents.</p>
      <form className="contact-form" method="post" noValidate onSubmit={submit} onChange={clearError}>
        <fieldset className="contact-form__fields" disabled={sending}>
          <legend className="visually-hidden">Your enquiry</legend>
          {enquiryFields.map(({ name, type = 'text', label, maxLength, autoComplete }) => {
            const props = { id: `enquiry-${name}`, name, maxLength, autoComplete, required: name !== 'phone',
              'aria-invalid': errors[name] ? true : undefined, 'aria-describedby': errors[name] ? `enquiry-error-${name}` : undefined }
            return (
              <div className="contact-form__field" key={name}>
                <label htmlFor={props.id}>{label}</label>
                {name === 'message' ? <textarea {...props} rows={5} /> : <input {...props} type={type} />}
                {errors[name] && <span id={props['aria-describedby']} role="alert">{errors[name]}</span>}
              </div>
            )
          })}
        </fieldset>

        <div aria-live="polite" aria-atomic="true">
          {status?.success && <p className="contact-form__notice contact-form__notice--success">{status.message}</p>}
          {(!supabaseConfig || (status && !status.success)) && (
            <div className="contact-form__notice">
              <p>{status?.message ?? unavailable}</p>
              <ContactLinks className="contact-form__alternatives" />
            </div>
          )}
        </div>
        <button className="button button--amber" type="submit" disabled={!supabaseConfig || sending}>
          {sending ? 'Sending…' : 'Send message'}
        </button>
      </form>
    </section>
  )
}
