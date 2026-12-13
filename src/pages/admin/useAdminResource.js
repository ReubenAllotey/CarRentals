import { useEffect, useState } from 'react'

export function useAdminResource(load, { delay = 0, revision = 0 } = {}) {
  const [result, setResult] = useState(null)
  useEffect(() => {
    const controller = new AbortController()
    const timer = window.setTimeout(async () => {
      try {
        const data = await load(controller.signal)
        if (!controller.signal.aborted) setResult({ load, revision, data })
      } catch {
        if (!controller.signal.aborted) setResult({ load, revision, failed: true })
      }
    }, delay)
    return () => {
      window.clearTimeout(timer)
      controller.abort()
    }
  }, [load, delay, revision])
  return result?.load === load && result.revision === revision ? result : null
}
