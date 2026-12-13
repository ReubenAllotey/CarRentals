import { AdminFilters, AdminPager, StatusLabel } from '../AdminListTools.jsx'
import { adminPageSize, bookingStatuses, formatDate } from '../adminApi.js'
import { useAdminRecords } from '../useAdminRecords.js'
import { rentalLabel } from '../../booking/validation.js'
import BookingDetails from './BookingDetails.jsx'
import './AdminBookings.css'

export default function AdminBookings({ query, navigate, user }) {
  const list = useAdminRecords({ procedure: 'staff_list_bookings', path: '/admin/bookings', query, statuses: bookingStatuses, navigate })
  const rows = list.result?.data ?? []
  return (
    <section className="admin-page" aria-labelledby="admin-bookings-heading">
      <header><h1 className="page-title" id="admin-bookings-heading" tabIndex={-1}>Bookings</h1></header>
      <AdminFilters {...list} searchLabel="Search bookings" statuses={bookingStatuses} />
      <div className="admin-panel">
        {!list.result && <p role="status">Loading bookings…</p>}
        {list.result?.failed && <p className="admin-error" role="alert">Bookings could not be loaded. <button className="button button--outline" onClick={list.refresh}>Try again</button></p>}
        {list.result && !list.result.failed && !rows.length && <p>No bookings match this view.</p>}
        {!!rows.length && <>
          <div className="admin-list__row admin-list__labels admin-bookings-row" aria-hidden="true">
            <span>Reference</span><span>Customer</span><span>Vehicle</span><span>Pickup date</span><span>Rental type</span><span>Status</span>
          </div>
          <ul className="admin-list" role="list">
            {rows.slice(0, adminPageSize).map((row) => (
              <li key={row.id}>
                <a className="admin-list__row admin-bookings-row" data-selected={list.selected === row.id} href={list.recordHref(row.id)}>
                  <strong className="admin-booking-reference">{row.reference}</strong>
                  <span><span className="admin-list__caption">Customer</span>{row.full_name}</span>
                  <span><span className="admin-list__caption">Vehicle</span>{row.vehicle_name}</span>
                  <span><span className="admin-list__caption">Pickup date</span>{formatDate(row.pickup_at)}</span>
                  <span><span className="admin-list__caption">Rental type</span>{rentalLabel(row.rental_mode)}</span>
                  <StatusLabel value={row.status} labels={bookingStatuses} />
                </a>
              </li>
            ))}
          </ul>
        </>}
        {list.result && !list.result.failed && <AdminPager page={list.page} setPage={list.setPage} more={rows.length > adminPageSize} />}
      </div>
      {list.selected && <BookingDetails key={list.selected} id={list.selected} onClose={list.close} onSaved={list.refresh} user={user} />}
    </section>
  )
}
