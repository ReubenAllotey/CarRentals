import { supabase } from '../../supabaseClient.js'

export const adminPageSize = 25
const ghanaDate = new Intl.DateTimeFormat('en-GH', { dateStyle: 'medium', timeZone: 'Africa/Accra' })
const ghanaTime = new Intl.DateTimeFormat('en-GH', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Africa/Accra' })
const ghanaCurrency = new Intl.NumberFormat('en-GH', { style: 'currency', currency: 'GHS', currencyDisplay: 'code' })
export const formatDate = (date) => ghanaDate.format(new Date(date))
export const formatTime = (date) => ghanaTime.format(new Date(date))
export const formatRate = (amount) => ghanaCurrency.format(Number(amount))

export const bookingStatuses = { pending_review: 'Pending review', awaiting_payment: 'Awaiting payment', confirmed: 'Confirmed' }
export const enquiryStatuses = { new: 'New', in_progress: 'In progress', resolved: 'Resolved' }

export async function adminRpc(name, params, signal) {
  const request = supabase.rpc(name, params)
  const { data, error } = await (signal ? request.abortSignal(signal) : request)
  if (error) throw error
  return data
}

export async function loadBooking(id, signal) {
  const { data, error } = await supabase.from('booking_requests').select('*').eq('id', id).maybeSingle().abortSignal(signal)
  if (error) throw error
  return data
}

export function actionError(error) {
  if (error?.code === '23P01') return 'This vehicle already has a confirmed rental that overlaps the requested dates.'
  if (error?.code === '40001') return 'This record or its schedule changed. Reload it before trying again.'
  if (error?.code === 'P0001') return error.message
  return 'The change could not be saved. Check your staff access and try again.'
}
