import { lazy, Suspense, useCallback, useEffect, useLayoutEffect, useState } from 'react'
import { FloatingWhatsAppLink } from './BusinessContact.jsx'
import SiteFooter from './SiteFooter.jsx'
import SiteHeader from './SiteHeader.jsx'
import About from './pages/about/About.jsx'
import Contact from './pages/contact/Contact.jsx'
import Terms from './pages/terms/Terms.jsx'
import Fleet from './pages/fleet/Fleet.jsx'
import VehicleDetails from './pages/vehicle-details/VehicleDetails.jsx'
import Home from './pages/home/Home.jsx'
import Booking from './pages/booking/Booking.jsx'
import { useGuestBooking } from './pages/booking/useGuestBooking.js'
import { bookingFleetHref, plannedFleetHref, supportsMode } from './pages/booking/validation.js'
import { adminLinks, adminRoutes } from './pages/admin/routes.js'
import { findBookableVehicle } from './fleetApi.js'
import { usePublishedFleet } from './usePublishedFleet.js'
import './App.css'

const companyName = 'Joshllotey Car Rentals'
const AdminArea = lazy(() => import('./pages/admin/AdminArea.jsx'))
const pageTitles = new Map([
  ['/', companyName],
  ['/fleet', `Our Fleet | ${companyName}`],
  ['/booking', `Book a Car | ${companyName}`],
  ['/about', `About Us | ${companyName}`],
  ['/terms', `Terms & Conditions | ${companyName}`],
  ['/contact', `Contact | ${companyName}`],
  ['/admin', `Admin | ${companyName}`],
  ['/admin/login', `Staff sign-in | ${companyName}`],
  ...adminLinks.map(({ path, label }) => [path, `${label} | ${companyName}`]),
])

function normalizePath(path) {
  return path.replace(/\/+$/, '') || '/'
}

function fleetVehicleId(path) {
  return /^\/fleet\/([^/]+)$/.exec(path)?.[1] ?? null
}

function isKnownPath(path) {
  return pageTitles.has(path) || fleetVehicleId(path) !== null
}

function currentLocation() {
  const path = normalizePath(window.location.pathname)
  return isKnownPath(path) ? `${path}${window.location.search}` : '/'
}

function goToSection(section) {
  section.focus({ preventScroll: true })
  section.scrollIntoView({ block: 'start' })
}

function App() {
  const [location, setLocation] = useState(currentLocation)
  const [path, query] = location.split('?')
  const adminPage = adminRoutes.includes(path)
  const params = new URLSearchParams(query)
  const bookingMode = params.get('booking') === '1'
  const [search, setSearch] = useState('')
  const [categoryId, setCategoryId] = useState('')
  const [busy, setBusy] = useState(false)
  const [bookingError, setBookingError] = useState('')
  const booking = useGuestBooking(path === '/booking')
  const tripPlanned = (bookingMode || path === '/booking') && params.get('from') === 'trip' && booking.hasPlan && Boolean(booking.draft.rentalMode)
  const selectionHref = tripPlanned ? plannedFleetHref : bookingFleetHref
  const homePage = path === '/'
  const vehicleId = fleetVehicleId(path)
  const fleet = usePublishedFleet(path)

  useEffect(() => {
    function restorePage() {
      setLocation(currentLocation())
      setBookingError('')
    }

    window.addEventListener('popstate', restorePage)
    return () => window.removeEventListener('popstate', restorePage)
  }, [])

  useLayoutEffect(() => {
    document.title = pageTitles.get(path) ?? `Vehicle details | ${companyName}`
    const section = document.getElementById(window.location.hash.slice(1))
    const savedScroll = window.history.state?.scrollY

    if (typeof savedScroll === 'number') {
      window.scrollTo(0, savedScroll)
    } else if (section) {
      goToSection(section)
    } else {
      document.querySelector('main .page-title')?.focus({ preventScroll: true })
      window.scrollTo(0, 0)
    }
  }, [location, path])

  const navigate = useCallback((destination, { replace = false } = {}) => {
    const history = window.history
    if (replace) history.replaceState(null, '', destination)
    else {
      history.replaceState({ ...history.state, scrollY: window.scrollY }, '')
      history.pushState(null, '', destination)
    }
    setLocation(currentLocation())
    setBookingError('')
  }, [setBookingError, setLocation])

  function handlePageLink(event) {
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return

    const link = event.target.closest('a[href]')
    if (!link || link.target || link.hasAttribute('download')) return

    const url = new URL(link.href)
    const destination = normalizePath(url.pathname)
    if (url.origin !== window.location.origin || `${destination}${url.search}` === location || !isKnownPath(destination)) return

    event.preventDefault()
    navigate(url)
  }

  async function handleChoose(id, photo) {
    if (busy || booking.submitting) return
    setBusy(true)
    setBookingError('')
    const origin = currentLocation()
    try {
      const vehicle = await findBookableVehicle(id)
      if (currentLocation() !== origin) return
      if (!vehicle || (tripPlanned && !supportsMode(vehicle, booking.draft.rentalMode))) {
        fleet.refresh()
        if (origin !== selectionHref) navigate(selectionHref)
        setBookingError(vehicle ? 'That vehicle no longer offers your selected rental type. Please choose another.'
          : 'That vehicle is no longer listed. Please choose another.')
        return
      }
      booking.start({ ...vehicle, image: photo ?? fleet.vehicles.find((car) => car.id === id)?.image ?? vehicle.image }, tripPlanned)
      navigate(tripPlanned ? '/booking?from=trip' : '/booking')
    } catch {
      if (currentLocation() === origin) setBookingError('We could not check that vehicle. Please try again.')
    } finally {
      setBusy(false)
    }
  }

  function handleChooseMode(rentalMode) {
    booking.update('rentalMode', rentalMode)
    goToSection(document.getElementById('trip'))
  }

  function handlePlanTrip(rentalMode) {
    booking.planTrip(rentalMode)
    navigate(plannedFleetHref)
  }

  return (
    <div className="site-shell" onClick={handlePageLink}>
      {adminPage ? (
        <Suspense fallback={<main className="section-wrap"><p role="status">Loading staff area…</p></main>}>
          <AdminArea path={path} query={query} navigate={navigate} companyName={companyName} />
        </Suspense>
      ) : <>
        <SiteHeader companyName={companyName} activePath={vehicleId !== null ? '/fleet' : path} />

        <main>
          {homePage && (
            <Home
              draft={booking.draft}
              onFieldChange={booking.update}
              onChoose={handleChoose}
              onChooseMode={handleChooseMode}
              onTripSubmit={handlePlanTrip}
              fleet={fleet}
              busy={busy || booking.submitting}
              bookingError={bookingError}
            />
          )}
          {path === '/fleet' && (
            <Fleet bookingMode={bookingMode} fleet={fleet} onChoose={handleChoose} busy={busy || booking.submitting} bookingError={bookingError}
              fleetHref={bookingMode ? selectionHref : '/fleet'} rentalMode={bookingMode && tripPlanned ? booking.draft.rentalMode : ''}
              onRentalModeChange={(mode) => { booking.update('rentalMode', mode); setBookingError('') }}
              search={search} onSearchChange={setSearch} categoryId={categoryId} onCategoryChange={setCategoryId} />
          )}
          {vehicleId !== null && <VehicleDetails bookingMode={bookingMode} fleetHref={bookingMode ? selectionHref : '/fleet'} key={vehicleId}
            vehicleId={vehicleId} onChoose={handleChoose} busy={busy || booking.submitting} bookingError={bookingError} />}
          {path === '/booking' && <Booking booking={booking} fleetHref={selectionHref} />}
          {path === '/about' && <About />}
          {path === '/terms' && <Terms />}
          {path === '/contact' && <Contact />}
        </main>

        <SiteFooter companyName={companyName} />

        <FloatingWhatsAppLink homePage={homePage} />
      </>}
    </div>
  )
}

export default App
