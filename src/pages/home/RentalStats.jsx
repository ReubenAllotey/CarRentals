import { useEffect, useRef, useState } from 'react'
import './RentalStats.css'

const stats = [
  {
    label: 'Reliable & Convenient',
    icon: (
      <>
        <path d="M12 22s7-3.5 7-10V6l-7-3-7 3v6c0 6.5 7 10 7 10Z" />
        <path d="m9 12 2 2 4-4" />
      </>
    ),
  },
  {
    label: 'Customers',
    total: 100,
    icon: (
      <>
        <circle cx="9" cy="7" r="4" />
        <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2m20 0v-2a4 4 0 0 0-3-3.9M16 3.1a4 4 0 0 1 0 7.8" />
      </>
    ),
  },
  {
    label: 'Cars',
    total: 50,
    icon: (
      <>
        <path d="M3 16v-3l2-2 2-5h10l2 5 2 2v3a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1Z" />
        <path d="M5 17v2m14-2v2M5 11h14M7 14h1m8 0h1" />
      </>
    ),
  },
  {
    label: 'Trips',
    total: 1000,
    icon: (
      <>
        <circle cx="5" cy="5" r="2" />
        <circle cx="19" cy="19" r="2" />
        <path d="M7 5h9a3.5 3.5 0 0 1 0 7H8a3.5 3.5 0 0 0 0 7h9" />
      </>
    ),
  },
]

const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)')
const formatter = new Intl.NumberFormat('en')
const animationDuration = 1500
// The homepage can remount during client navigation within the same document.
let countingStarted = false

function formatCount(value) {
  return `${formatter.format(value)}+`
}

function canAnimate() {
  return typeof window.IntersectionObserver === 'function' && !reducedMotion.matches
}

function RentalStats() {
  const banner = useRef(null)
  const [progress, setProgress] = useState(() => countingStarted || !canAnimate() ? 1 : 0)

  useEffect(() => {
    if (countingStarted || !canAnimate()) return

    let frame
    let startedAt
    let stopped = false

    function count(timestamp) {
      startedAt ??= timestamp
      const nextProgress = Math.min((timestamp - startedAt) / animationDuration, 1)
      setProgress(nextProgress)
      frame = nextProgress < 1 ? window.requestAnimationFrame(count) : undefined
    }

    const observer = new IntersectionObserver((entries) => {
      if (stopped || countingStarted || !entries.some((entry) => entry.isIntersecting)) return

      countingStarted = true
      observer.disconnect()
      frame = window.requestAnimationFrame(count)
    })

    function stop() {
      stopped = true
      observer.disconnect()
      if (frame !== undefined) window.cancelAnimationFrame(frame)
    }

    function handleMotionChange(event) {
      if (!event.matches) return

      countingStarted = true
      stop()
      setProgress(1)
    }

    observer.observe(banner.current)
    reducedMotion.addEventListener('change', handleMotionChange)
    return () => {
      stop()
      reducedMotion.removeEventListener('change', handleMotionChange)
    }
  }, [])

  return (
    <section className="rental-stats section-wrap" aria-label="Rental statistics" ref={banner}>
      <ul className="rental-stats__grid" role="list">
        {stats.map(({ label, total, icon }) => (
          <li className="rental-stats__item" key={label}>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              {icon}
            </svg>
            {total === undefined ? (
              <p className="rental-stats__promise">{label}</p>
            ) : (
              <>
                <p className="visually-hidden">{`${formatCount(total)} ${label}`}</p>
                <p aria-hidden="true">
                  <span className="rental-stats__value">{formatCount(Math.floor(total * progress))}</span>
                  {label}
                </p>
              </>
            )}
          </li>
        ))}
      </ul>
    </section>
  )
}

export default RentalStats
