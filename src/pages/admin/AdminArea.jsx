import { useEffect } from 'react'
import AdminLayout from './AdminLayout.jsx'
import AdminLogin from './login/AdminLogin.jsx'
import ManageFleet from './manage-fleet/ManageFleet.jsx'
import AdminBookings from './bookings/AdminBookings.jsx'
import AdminEnquiries from './enquiries/AdminEnquiries.jsx'
import AdminOverview from './overview/AdminOverview.jsx'
import { adminHomePath, adminLoginPath, adminReturnPath } from './routes.js'
import { useStaffSession } from './useStaffSession.js'
import './AdminLayout.css'

const pages = {
  [adminHomePath]: AdminOverview,
  '/admin/fleet': ManageFleet,
  '/admin/bookings': AdminBookings,
  '/admin/enquiries': AdminEnquiries,
}

export default function AdminArea({ path, query, navigate, companyName }) {
  const session = useStaffSession()
  const login = path === adminLoginPath
  const { state } = session

  useEffect(() => {
    if (login && state === 'staff') {
      navigate(adminReturnPath(new URLSearchParams(query).get('next')), { replace: true })
    } else if (!login && (state === 'guest' || state === 'setup')) {
      const next = query ? `${path}?${query}` : path
      navigate(`${adminLoginPath}?${new URLSearchParams({ next })}`, { replace: true })
    } else if (path === '/admin' && state === 'staff') {
      navigate(adminHomePath, { replace: true })
    }
  }, [login, navigate, path, query, state])

  const Page = pages[path]
  if (state !== 'staff' || login || !Page) return <AdminLogin companyName={companyName} session={session} />

  return (
    <AdminLayout companyName={companyName} path={path} session={session}>
      <Page key={session.user.id} query={query} navigate={navigate} user={session.user} />
    </AdminLayout>
  )
}
