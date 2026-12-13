export function AdminFilters({ search, setSearch, searchLabel, status, statuses, onStatusChange }) {
  return (
    <div className="admin-filters">
      <label>{searchLabel}<input type="search" className="admin-input" value={search} maxLength={120} onChange={(event) => setSearch(event.target.value)} /></label>
      <label>Status<select className="admin-input" value={status} onChange={(event) => onStatusChange(event.target.value)}>
        <option value="">All statuses</option>
        {Object.entries(statuses).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
      </select></label>
    </div>
  )
}

export function AdminPager({ page, setPage, more }) {
  if (!page && !more) return null
  return (
    <div className="admin-pager" aria-label="Pagination">
      <button className="button button--outline" type="button" disabled={page === 0} onClick={() => setPage(page - 1)}>Previous</button>
      <button className="button button--outline" type="button" disabled={!more} onClick={() => setPage(page + 1)}>Next</button>
    </div>
  )
}

export function StatusLabel({ value, labels }) {
  return <span className="admin-status" data-status={value}>{labels[value] ?? value}</span>
}
