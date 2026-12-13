import { useEffect, useRef, useState } from 'react'
import { supabase } from '../../../supabaseClient.js'

export default function DocumentPreview({ id, side, label }) {
  const [preview, setPreview] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const request = useRef(null)

  useEffect(() => () => request.current?.abort(), [])
  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview) }, [preview])

  async function open() {
    const operation = new AbortController()
    request.current = operation
    setLoading(true)
    setError('')
    try {
      const { data, error: failure } = await supabase.storage.from('booking-identity')
        .download(`${id}/${side}`, {}, { signal: operation.signal, cache: 'no-store' })
      if (!operation.signal.aborted) {
        if (failure) throw new Error()
        setPreview(URL.createObjectURL(data))
      }
    } catch {
      if (!operation.signal.aborted) setError('The document could not be opened securely.')
    } finally {
      if (!operation.signal.aborted) setLoading(false)
    }
  }

  return (
    <div className="admin-document">
      <h3>{label}</h3>
      {preview && <img src={preview} alt={`${label} preview`} />}
      <button type="button" className="button button--outline" disabled={loading}
        onClick={preview ? () => setPreview('') : open} aria-label={`${preview ? 'Close' : 'View'} ${label.toLowerCase()}`}>
        {preview ? 'Close preview' : loading ? 'Opening…' : 'View photo'}
      </button>
      {error && <p className="admin-error" role="alert">{error}</p>}
    </div>
  )
}
