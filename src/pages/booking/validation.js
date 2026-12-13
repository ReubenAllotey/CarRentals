export const bookingFleetHref = '/fleet?booking=1'
export const plannedFleetHref = `${bookingFleetHref}&from=trip`
export const maxDocumentBytes = 5 * 1024 * 1024
export const documentMimeTypes = ['image/jpeg', 'image/png', 'image/webp']
export const documentTypes = {
  'ghana-card': 'Ghana Card',
  passport: 'Passport',
  'voter-id': 'Voter ID',
}

export const rentalLabel = (mode) => mode === 'self-drive' ? 'Self-drive' : 'With a driver'

export function supportsMode(vehicle, mode) {
  return mode === 'self-drive' ? vehicle.selfDrive : mode === 'with-driver' && vehicle.withDriver
}

export function documentFields(type) {
  if (type === 'passport') return [['front', 'Passport photo page']]
  return type === 'ghana-card' || type === 'voter-id' ? [['front', 'Front photo'], ['back', 'Back photo']] : []
}

export function validatePhoto(file) {
  return !documentMimeTypes.includes(file.type) || file.size < 1 || file.size > maxDocumentBytes
    ? 'Choose a JPEG, PNG, or WebP photo up to 5 MB.' : ''
}

export function ghanaTime(value) {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)) return NaN
  const time = Date.parse(`${value}:00Z`)
  return Number.isFinite(time) && new Date(time).toISOString().slice(0, 16) === value ? time : NaN
}

export function dropoffFromDuration(pickupAt, duration) {
  const match = /^(\d+(?:\.\d+)?)\s*(minutes?|mins?|m|hours?|hrs?|h|days?|d)$/i.exec(duration.trim())
  if (!match) return ''
  const unit = match[2].toLowerCase()[0]
  const minutes = Number(match[1]) * (unit === 'd' ? 1440 : unit === 'h' ? 60 : 1)
  const dropoff = new Date(ghanaTime(pickupAt) + minutes * 60_000)
  if (minutes < 1 || !Number.isInteger(minutes) || !Number.isFinite(dropoff.getTime())) return ''
  const result = dropoff.toISOString().slice(0, 16)
  return Number.isFinite(ghanaTime(result)) ? result : ''
}

const ghanaDate = new Intl.DateTimeFormat('en-GH', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Africa/Accra' })
export const formatGhanaTime = (value) => Number.isFinite(ghanaTime(value)) ? ghanaDate.format(ghanaTime(value)) : '—'

export function validateTrip(draft) {
  if (draft.area !== 'accra' && draft.area !== 'outside-accra') return 'Choose a trip area.'
  if (draft.area === 'outside-accra' && !draft.destinationTown.trim()) return 'Enter the destination town.'
  if (!draft.pickupLocation.trim() || !draft.dropoffLocation.trim()) return 'Enter both pickup and drop-off locations.'
  const pickup = ghanaTime(draft.pickupAt)
  const dropoff = ghanaTime(draft.dropoffAt)
  if (!Number.isFinite(pickup) || pickup <= Date.now()) return 'Choose a pickup date and time in the future (Ghana time).'
  if (!Number.isFinite(dropoff) || dropoff <= pickup) return 'Drop-off must be after pickup.'
  return ''
}

export function validateGuest(draft, files) {
  if (!draft.fullName.trim()) return 'Enter your full name.'
  const phone = draft.phone.trim()
  const digits = phone.replace(/\D/g, '')
  if (!/^\+?[0-9().\s-]+$/.test(phone) || digits.length < 7 || digits.length > 15) return 'Enter a reachable phone or WhatsApp number, including the country code if outside Ghana.'
  if (draft.email.trim() && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(draft.email.trim())) return 'Enter a valid email address or leave it blank.'
  const required = documentFields(draft.documentType)
  if (!required.length) return 'Choose an identity document.'
  for (const [key, label] of required) {
    if (!files[key]) return `Add the ${label.toLowerCase()}.`
    const error = validatePhoto(files[key])
    if (error) return error
  }
  return ''
}
