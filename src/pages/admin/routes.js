export const adminLinks = [
  { path: '/admin/overview', label: 'Overview' },
  { path: '/admin/fleet', label: 'Manage Fleet' },
  { path: '/admin/bookings', label: 'Bookings' },
  { path: '/admin/enquiries', label: 'Enquiries' },
]

export const adminLoginPath = '/admin/login'
export const adminHomePath = adminLinks[0].path
export const adminRoutes = ['/admin', adminLoginPath, ...adminLinks.map(({ path }) => path)]

export function adminReturnPath(value) {
  const requested = value?.split('?')[0]
  return adminLinks.some(({ path }) => requested === path) ? value : adminHomePath
}
