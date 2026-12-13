import { useCallback, useState } from 'react'
import AdminDialog from '../AdminDialog.jsx'
import { StatusLabel } from '../AdminListTools.jsx'
import { actionError, adminRpc, enquiryStatuses, formatTime } from '../adminApi.js'
import { useAdminResource } from '../useAdminResource.js'

function Message({ initial, onSaved, onReload }) {
  const [enquiry, setEnquiry] = useState(initial)
  const [status, setStatus] = useState(initial.status)
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')
  const address = encodeURIComponent(enquiry.email).replace('%40', '@')
  const subject = encodeURIComponent(`Re: ${enquiry.subject.replace(/[\r\n]+/g, ' ')}`)

  async function save(event) {
    event.preventDefault()
    setBusy(true)
    setError('')
    setNotice('')
    try {
      const saved = await adminRpc('staff_update_enquiry', { enquiry_id: enquiry.id, new_status: status, expected_status: enquiry.status })
      setEnquiry(saved)
      setNotice('Enquiry status saved.')
      onSaved()
    } catch (failure) {
      setError(actionError(failure))
    } finally { setBusy(false) }
  }

  return (
    <>
      <StatusLabel value={enquiry.status} labels={enquiryStatuses} />
      <h3>{enquiry.subject}</h3>
      <dl>
        <div><dt>Sender</dt><dd>{enquiry.full_name}</dd></div>
        <div><dt>Email</dt><dd>{enquiry.email}</dd></div>
        {enquiry.phone && <div><dt>Phone</dt><dd>{enquiry.phone}</dd></div>}
        <div><dt>Received</dt><dd>{formatTime(enquiry.created_at)}</dd></div>
      </dl>
      <p className="admin-enquiry-message">{enquiry.message}</p>
      <div className="admin-actions"><a className="button button--amber" href={`mailto:${address}?subject=${subject}`}>Reply by email</a></div>
      <form className="admin-form" onSubmit={save}>
        <label>Enquiry status<select className="admin-input" value={status} onChange={(event) => setStatus(event.target.value)} disabled={busy}>
          {Object.entries(enquiryStatuses).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select></label>
        <button className="button button--outline" type="submit" disabled={busy || status === enquiry.status}>Save status</button>
      </form>
      {notice && <p role="status">{notice}</p>}
      {error && <p className="admin-error" role="alert">{error} <button className="button button--outline" onClick={onReload}>Reload enquiry</button></p>}
    </>
  )
}

export default function EnquiryDetails({ id, onClose, onSaved }) {
  const [revision, setRevision] = useState(0)
  const load = useCallback((signal) => adminRpc('staff_get_enquiry', { enquiry_id: id }, signal), [id])
  const result = useAdminResource(load, { revision })
  const reload = () => setRevision((value) => value + 1)
  return (
    <AdminDialog title="Enquiry" onClose={onClose}>
      {!result && <p role="status">Loading enquiry…</p>}
      {result?.failed && <p className="admin-error" role="alert">The enquiry could not be opened. <button className="button button--outline" onClick={reload}>Try again</button></p>}
      {result && !result.failed && !result.data && <p>This enquiry could not be found.</p>}
      {result?.data && <Message initial={result.data} onSaved={onSaved} onReload={reload} />}
    </AdminDialog>
  )
}
