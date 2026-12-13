import { useCallback, useState } from 'react'
import { adminPageSize, adminRpc } from './adminApi.js'
import { useAdminResource } from './useAdminResource.js'

export function useAdminRecords({ procedure, path, query, statuses, navigate }) {
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(0)
  const [revision, setRevision] = useState(0)
  const params = new URLSearchParams(query)
  const requested = params.get('status')
  const status = Object.hasOwn(statuses, requested) ? requested : ''
  const selected = params.get('id')

  const load = useCallback((signal) => {
    return adminRpc(procedure, { search_query: search, status_filter: status, page_offset: page * adminPageSize }, signal)
  }, [procedure, search, status, page])
  const result = useAdminResource(load, { delay: 120, revision })

  function href(nextStatus, id) {
    const next = new URLSearchParams()
    if (nextStatus) next.set('status', nextStatus)
    if (id) next.set('id', id)
    return next.size ? `${path}?${next}` : path
  }

  return {
    result, selected, search, status, page, setPage,
    setSearch: (value) => { setPage(0); setSearch(value) },
    onStatusChange: (value) => { setPage(0); navigate(href(value)) },
    recordHref: (id) => href(status, id),
    close: () => navigate(href(status), { replace: true }),
    refresh: () => setRevision((current) => current + 1),
  }
}
