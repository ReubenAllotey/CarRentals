import { AdminFilters, AdminPager, StatusLabel } from '../AdminListTools.jsx'
import { adminPageSize, enquiryStatuses, formatDate } from '../adminApi.js'
import { useAdminRecords } from '../useAdminRecords.js'
import EnquiryDetails from './EnquiryDetails.jsx'
import './AdminEnquiries.css'

export default function AdminEnquiries({ query, navigate }) {
  const list = useAdminRecords({ procedure: 'staff_list_enquiries', path: '/admin/enquiries', query, statuses: enquiryStatuses, navigate })
  const rows = list.result?.data ?? []
  return (
    <section className="admin-page" aria-labelledby="admin-enquiries-heading">
      <header><h1 className="page-title" id="admin-enquiries-heading" tabIndex={-1}>Enquiries</h1></header>
      <AdminFilters {...list} searchLabel="Search enquiries" statuses={enquiryStatuses} />
      <div className="admin-panel">
        {!list.result && <p role="status">Loading enquiries…</p>}
        {list.result?.failed && <p className="admin-error" role="alert">Enquiries could not be loaded. <button className="button button--outline" onClick={list.refresh}>Try again</button></p>}
        {list.result && !list.result.failed && !rows.length && <p>No enquiries match this view.</p>}
        {!!rows.length && <>
          <div className="admin-list__row admin-list__labels admin-enquiries-row" aria-hidden="true">
            <span>Sender</span><span>Subject</span><span>Date</span><span>Status</span>
          </div>
          <ul className="admin-list" role="list">
            {rows.slice(0, adminPageSize).map((row) => <li key={row.id}>
              <a className="admin-list__row admin-enquiries-row" data-selected={list.selected === row.id} href={list.recordHref(row.id)}>
                <span><strong>{row.full_name}</strong><small>{row.email}</small></span>
                <span>{row.subject}</span><span>{formatDate(row.created_at)}</span>
                <StatusLabel value={row.status} labels={enquiryStatuses} />
              </a>
            </li>)}
          </ul>
        </>}
        {list.result && !list.result.failed && <AdminPager page={list.page} setPage={list.setPage} more={rows.length > adminPageSize} />}
      </div>
      {list.selected && <EnquiryDetails key={list.selected} id={list.selected} onClose={list.close} onSaved={list.refresh} />}
    </section>
  )
}
