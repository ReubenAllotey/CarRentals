import { useEffect, useRef, useState } from 'react'
import { WhatsAppLink } from './BusinessContact.jsx'
import { bookingFleetHref } from './pages/booking/validation.js'

const sections = [
  { href: '/#home', label: 'Home' },
  { href: '/fleet', label: 'Our Fleet' },
  { href: '/about', label: 'About Us' },
  { href: '/terms', label: 'Terms & Conditions' },
  { href: '/contact', label: 'Contact' },
]

export function SectionLinks({ activePath, onSelect, links = sections }) {
  return links.map(({ href, label }) => (
    <a
      key={href}
      href={href}
      aria-current={activePath === href.split('#')[0] ? 'page' : undefined}
      onClick={onSelect}
    >
      {label}
    </a>
  ))
}

export function BookCarLink({ className = '', onClick }) {
  return <a className={`button button--amber ${className}`.trim()} href={bookingFleetHref} onClick={onClick}>Book a Car</a>
}

function SiteHeader({ companyName, activePath }) {
  const [menuOpen, setMenuOpen] = useState(false)
  const [scrolled, setScrolled] = useState(false)
  const menuButtonRef = useRef(null)
  const navigationRef = useRef(null)

  useEffect(() => {
    let frame = 0

    function update() {
      frame = 0
      setScrolled(window.scrollY > 8)
    }

    function scheduleUpdate() {
      if (!frame) frame = window.requestAnimationFrame(update)
    }

    scheduleUpdate()
    window.addEventListener('scroll', scheduleUpdate, { passive: true })
    return () => {
      window.cancelAnimationFrame(frame)
      window.removeEventListener('scroll', scheduleUpdate)
    }
  }, [])

  useEffect(() => {
    if (menuOpen) navigationRef.current.querySelector('a').focus()
  }, [menuOpen])

  function closeMenu() {
    setMenuOpen(false)
  }

  function handleKeyDown(event) {
    if (event.key === 'Escape' && menuOpen) {
      closeMenu()
      menuButtonRef.current.focus()
    }
  }

  return (
    <header className="site-header" data-scrolled={scrolled} data-menu-open={menuOpen} onKeyDown={handleKeyDown}>
      <div className="section-wrap site-header__inner">
        <a className="brand" href="/#home" onClick={closeMenu}>{companyName}</a>
        <nav
          id="main-navigation"
          className="site-nav site-header__nav"
          aria-label="Main navigation"
          data-open={menuOpen}
          ref={navigationRef}
        >
          <SectionLinks activePath={activePath} onSelect={closeMenu} />
          <BookCarLink className="site-header__menu-book" onClick={closeMenu} />
        </nav>
        <div className="site-header__actions">
          <BookCarLink className="site-header__quick-book" onClick={closeMenu} />
          <WhatsAppLink className="site-nav__whatsapp" />
          <button
            className="menu-toggle"
            type="button"
            ref={menuButtonRef}
            aria-label={menuOpen ? 'Close menu' : 'Open menu'}
            aria-expanded={menuOpen}
            aria-controls="main-navigation"
            onClick={() => setMenuOpen(!menuOpen)}
          >
            <span aria-hidden="true" />
          </button>
        </div>
      </div>
    </header>
  )
}

export default SiteHeader
