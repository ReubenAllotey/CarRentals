import { useLayoutEffect, useRef } from 'react'

export default function AdminDialog({ title, onClose, children }) {
  const dialog = useRef(null)

  useLayoutEffect(() => {
    const element = dialog.current
    const previous = document.activeElement
    element.showModal()
    return () => {
      element.close()
      const focusTarget = previous?.isConnected ? previous : document.querySelector('.admin-workspace .page-title')
      focusTarget?.focus({ preventScroll: true })
    }
  }, [])

  return (
    <dialog className="admin-dialog" ref={dialog} aria-labelledby="admin-dialog-heading" onCancel={(event) => {
      event.preventDefault()
      onClose()
    }}>
      <header className="admin-dialog__header">
        <h2 id="admin-dialog-heading">{title}</h2>
        <button className="button button--outline" type="button" onClick={onClose}>Close</button>
      </header>
      <div className="admin-dialog__body">{children}</div>
    </dialog>
  )
}
