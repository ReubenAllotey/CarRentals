export const enquiryFields = [
  { name: 'fullName', label: 'Full name', maxLength: 120, autoComplete: 'name' },
  { name: 'email', label: 'Email', type: 'email', maxLength: 254, autoComplete: 'email' },
  { name: 'phone', label: 'Phone (optional)', type: 'tel', maxLength: 32, autoComplete: 'tel' },
  { name: 'subject', label: 'Subject', maxLength: 120 },
  { name: 'message', label: 'Message', maxLength: 3000 },
]

export function validateEnquiry(input) {
  const errors = {}
  const values = {}
  for (const { name, label, maxLength } of enquiryFields) {
    const raw = input[name] ?? ''
    const value = typeof raw === 'string' ? raw.trim() : ''
    values[name] = value
    if (typeof raw !== 'string' || value.includes('\0')) errors[name] = `Enter a valid ${label.toLowerCase()}.`
    else if (Array.from(value).length > maxLength) errors[name] = `Use ${maxLength} characters or fewer.`
    else if (name !== 'phone' && !value) errors[name] = `Enter your ${label.toLowerCase()}.`
  }

  if (!errors.email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(values.email)) errors.email = 'Enter a valid email address.'
  if (!errors.phone && values.phone) {
    const digits = values.phone.replace(/\D/g, '')
    if (!/^\+?[0-9().\s-]+$/.test(values.phone) || digits.length < 7 || digits.length > 15) errors.phone = 'Enter a valid phone number.'
  }
  return { errors, values }
}
