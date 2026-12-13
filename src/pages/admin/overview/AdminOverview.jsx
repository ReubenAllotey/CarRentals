import { useCallback, useState } from 'react'
import { StatusLabel } from '../AdminListTools.jsx'
import { adminRpc, bookingStatuses, enquiryStatuses, formatDate } from '../adminApi.js'
import { useAdminResource } from '../useAdminResource.js'
import './AdminOverview.css'

const metrics = [
  { key: 'pending_review', title: 'Pending booking requests', href: '/admin/bookings?status=pending_review' },
  { key: 'awaiting_payment', title: 'Bookings awaiting payment', href: '/admin/bookings?status=awaiting_payment' },
  { key: 'confirmed', title: 'Confirmed bookings', href: '/admin/bookings?status=confirmed' },
  { key: 'published', title: 'Published vehicles', href: '/admin/fleet?status=published' },
  { key: 'new_enquiries', title: 'New enquiries', href: '/admin/enquiries?status=new' },
]
const formatCount = new Intl.NumberFormat('en-GH')

export default function AdminOverview() {
  const [revision, setRevision] = useState(0)
  const load = useCallback((signal) => adminRpc('staff_admin_overview', {}, signal), [])
  const result = useAdminResource(load, { revision })
  const data = result?.data

  return (
    <section className="admin-page" aria-labelledby="admin-overview-heading">
      <header><h1 className="page-title" id="admin-overview-heading" tabIndex={-1}>Overview</h1></header>
      {!result && <p role="status">Loading overview…</p>}
      {result?.failed && <p className="admin-error" role="alert">The overview could not be loaded. <button className="button button--outline" onClick={() => setRevision((value) => value + 1)}>Try again</button></p>}
      {data && <>
        <div className="admin-overview__metrics">
          {metrics.map(({ key, title, href }) => (
            <a className="admin-panel admin-overview__metric" key={key} href={href}>
              <span>{title}</span><strong>{formatCount.format(data.counts[key])}</strong>
            </a>
          ))}
        </div>
        <div className="admin-overview__recent">
          <section className="admin-panel" aria-labelledby="recent-bookings-heading">
            <h2 id="recent-bookings-heading">Recent booking requests</h2>
            {data.bookings.length ? <ul className="admin-list" role="list">
              {data.bookings.map((row) => <li key={row.id}>
                <a className="admin-list__row" href={`/admin/bookings?id=${row.id}`}>
                  <strong>{row.full_name}</strong><span>{row.vehicle_name} · {formatDate(row.created_at)}</span>
                  <StatusLabel value={row.status} labels={bookingStatuses} />
                </a>
              </li>)}
            </ul> : <p>No booking requests yet.</p>}
          </section>
          <section className="admin-panel" aria-labelledby="recent-enquiries-heading">
            <h2 id="recent-enquiries-heading">Recent enquiries</h2>
            {data.enquiries.length ? <ul className="admin-list" role="list">
              {data.enquiries.map((row) => <li key={row.id}>
                <a className="admin-list__row" href={`/admin/enquiries?id=${row.id}`}>
                  <strong>{row.subject}</strong><span>{row.full_name} · {formatDate(row.created_at)}</span>
                  <StatusLabel value={row.status} labels={enquiryStatuses} />
                </a>
              </li>)}
            </ul> : <p>No enquiries yet.</p>}
          </section>
        </div>
      </>}
    </section>
  )
}
