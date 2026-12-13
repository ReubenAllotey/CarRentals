import { useEffect, useRef, useState } from 'react'
import { adminLinks } from './routes.js'

export default function AdminLayout({ companyName, path, session, children }) {
  const [menuOpen, setMenuOpen] = useState(false)
  const toggle = useRef(null)
  const sidebar = useRef(null)
  const content = useRef(null)

  useEffect(() => {
    content.current?.querySelector('.page-title')?.focus({ preventScroll: true })
  }, [path])

  function closeMenu() { setMenuOpen(false) }

  function toggleMenu() {
    if (menuOpen) closeMenu()
    else {
      setMenuOpen(true)
      requestAnimationFrame(() => sidebar.current?.querySelector('[aria-current="page"]')?.focus())
    }
  }

  function handleEscape(event) {
    if (event.key === 'Escape' && menuOpen) {
      closeMenu()
      toggle.current?.focus()
    }
  }

  return (
    <div className="admin-layout" onKeyDown={handleEscape}>
      <a className="admin-skip-link" href="#admin-workspace">Skip to workspace</a>
      <aside className="admin-sidebar">
        <div className="admin-sidebar__top">
          <p className="admin-sidebar__brand">{companyName}</p>
          <button className="admin-sidebar__toggle" type="button" ref={toggle} onClick={toggleMenu}
            aria-expanded={menuOpen} aria-controls="admin-sidebar-menu">{menuOpen ? 'Close menu' : 'Menu'}</button>
        </div>
        <div id="admin-sidebar-menu" className="admin-sidebar__menu" data-open={menuOpen} ref={sidebar}>
          <nav aria-label="Admin navigation">
            {adminLinks.map(({ path: href, label }) => (
              <a key={href} href={href} onClick={closeMenu} aria-current={path === href ? 'page' : undefined}>{label}</a>
            ))}
          </nav>
          <div className="admin-sidebar__account">
            <p>{session.user.email}</p>
            <button type="button" onClick={session.signOut} disabled={session.signingOut}>{session.signingOut ? 'Signing out…' : 'Sign out'}</button>
            <a href="/">View website</a>
            {session.error && <p role="alert">{session.error}</p>}
          </div>
        </div>
      </aside>
      <main id="admin-workspace" className="admin-workspace" tabIndex={-1} ref={content}>{children}</main>
    </div>
  )
}
