import { useEffect, useRef, useState, useCallback } from 'react'

function getToken() {
  try {
    const raw = localStorage.getItem('ekynor-auth')
    if (raw) return JSON.parse(raw)?.state?.token ?? null
  } catch (_) {}
  return null
}

/**
 * WebSocket de progression — se connecte à /api/ws/{jobId}?token=<jwt>
 * Retourne { percent, message, status, connected }
 */
export function useJobWebSocket(jobId) {
  const [state, setState] = useState({
    percent: 0,
    message: 'En attente...',
    status: 'pending',
    connected: false,
  })
  const wsRef = useRef(null)

  const connect = useCallback(() => {
    if (!jobId) return
    if (wsRef.current?.readyState === WebSocket.OPEN) return

    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:'
    const host = window.location.host
    const token = getToken()
    const query = token ? `?token=${encodeURIComponent(token)}` : ''
    const url = `${protocol}//${host}/api/ws/${jobId}${query}`

    const ws = new WebSocket(url)
    wsRef.current = ws

    ws.onopen = () => setState((s) => ({ ...s, connected: true }))

    ws.onmessage = (e) => {
      try {
        const data = JSON.parse(e.data)
        setState({
          percent: data.percent ?? 0,
          message: data.message ?? '',
          status: data.status ?? 'running',
          connected: true,
        })
      } catch (_) {}
    }

    ws.onclose = () => setState((s) => ({ ...s, connected: false }))
    ws.onerror = () => setState((s) => ({ ...s, connected: false }))
  }, [jobId])

  useEffect(() => {
    connect()
    return () => {
      wsRef.current?.close()
    }
  }, [connect])

  return state
}
