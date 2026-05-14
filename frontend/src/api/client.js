import axios from 'axios'
import platform from '../platform'

// baseURL :
//  - Desktop (Electron + sidecar) : http://127.0.0.1:<port>/api
//  - Dev sans Electron            : "" + "/api" → proxy Vite vers localhost:8001
const baseURL = `${platform.getApiBaseUrl()}/api`

const client = axios.create({
  baseURL,
  timeout: 30000,
  headers: { 'Content-Type': 'application/json' },
})

console.info(`[API] desktop=${platform.isDesktop()} baseURL=${baseURL}`)

// Inject JWT + log every request
client.interceptors.request.use((config) => {
  try {
    const raw = localStorage.getItem('ekynor-auth')
    if (raw) {
      const { state } = JSON.parse(raw)
      if (state?.token) config.headers.Authorization = `Bearer ${state.token}`
    }
  } catch (_) {}
  config._t0 = Date.now()
  console.debug(`[API] → ${config.method?.toUpperCase()} ${config.baseURL}${config.url}`, config.data ?? '')
  return config
})

client.interceptors.response.use(
  (res) => {
    const ms = res.config._t0 ? Date.now() - res.config._t0 : '?'
    console.debug(`[API] ← ${res.status} ${res.config.url} [${ms}ms]`)
    return res
  },
  (err) => {
    const ms = err.config?._t0 ? Date.now() - err.config._t0 : '?'
    const status = err.response?.status ?? 'timeout/network'
    const detail = err.response?.data?.detail
    const msg = Array.isArray(detail)
      ? detail.map(e => e?.msg ?? JSON.stringify(e)).join(' · ')
      : (detail ?? err.message ?? 'Erreur réseau')
    console.error(`[API] ✗ ${status} ${err.config?.url ?? ''} [${ms}ms] —`, msg)
    return Promise.reject(Object.assign(new Error(msg), { status, response: err.response }))
  }
)

export default client
