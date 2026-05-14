import { Routes, Route, Navigate, Outlet, useLocation } from 'react-router-dom'
import { useState, useEffect } from 'react'
import Sidebar from './components/layout/Sidebar'
import useAuthStore from './store/authStore'
import { loginAsGuest } from './api/auth'

import HomePage    from './pages/HomePage'
import ScanPage    from './pages/ScanPage'
import ResultsPage from './pages/ResultsPage'
import HistoryPage from './pages/HistoryPage'
import BillingPage from './pages/BillingPage'
import PricingPage from './pages/PricingPage'
import LoginPage   from './pages/LoginPage'
import RegisterPage from './pages/RegisterPage'

/* ── Page title mapping ──────────────────────────────────────────────────── */
const PAGE_TITLES = {
  '/':         'Tableau de bord',
  '/scan':     'Scan en cours',
  '/results':  'Résultats',
  '/history':  'Historique',
  '/billing':  'Abonnement',
  '/pricing':  'Tarifs',
}

/* ── Top bar ─────────────────────────────────────────────────────────────── */
function TopBar() {
  const { pathname } = useLocation()
  const title = PAGE_TITLES[pathname] ?? 'Ekynor'

  return (
    <header style={{
      height: 62,
      borderBottom: '1px solid var(--border)',
      background: 'rgba(13,15,30,0.78)',
      backdropFilter: 'blur(18px)',
      WebkitBackdropFilter: 'blur(18px)',
      display: 'flex', alignItems: 'center',
      padding: '0 2rem',
      position: 'sticky', top: 0, zIndex: 50,
    }}>
      <h2 style={{ margin: 0, fontSize: '1.0625rem', fontWeight: 700, color: '#fff', letterSpacing: '-.01em' }}>
        {title}
      </h2>
    </header>
  )
}

/* ── Layout with sidebar ─────────────────────────────────────────────────── */
function AppLayout() {
  return (
    <div style={{ display: 'flex', minHeight: '100dvh', background: 'var(--bg)' }}>
      <Sidebar />
      <div style={{ flex: 1, marginLeft: 244, display: 'flex', flexDirection: 'column', minHeight: '100dvh', minWidth: 0 }}>
        <TopBar />
        <main style={{ flex: 1, padding: '2rem', width: '100%' }}>
          <Outlet />
        </main>
      </div>
    </div>
  )
}

/* ── Protected layout (auto-login invité si pas de token) ────────────────── */
function ProtectedLayout() {
  const { token, setAuth } = useAuthStore()
  const [loading, setLoading] = useState(!token)

  useEffect(() => {
    if (token) return
    loginAsGuest()
      .then(({ access_token, user_id, email }) => setAuth(access_token, { user_id, email }))
      .catch(() => {})
      .finally(() => setLoading(false))
  }, [])

  if (loading) return (
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100dvh', background: 'var(--bg)' }}>
      <div style={{ textAlign: 'center' }}>
        <div style={{
          width: 36, height: 36, border: '3px solid rgba(255,107,44,0.2)',
          borderTopColor: '#FF6B2C', borderRadius: '50%',
          animation: 'spin .7s linear infinite',
          margin: '0 auto 12px',
        }} />
        <span style={{ color: 'rgba(255,255,255,0.35)', fontSize: '.875rem', fontFamily: 'Inter, sans-serif' }}>
          Chargement…
        </span>
      </div>
      <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
    </div>
  )

  return <AppLayout />
}

/* ── App ─────────────────────────────────────────────────────────────────── */
export default function App() {
  return (
    <Routes>
      {/* Auth pages (sans layout) */}
      <Route path="/login"    element={<LoginPage />} />
      <Route path="/register" element={<RegisterPage />} />

      {/* Pages publiques avec sidebar */}
      <Route element={<AppLayout />}>
        <Route path="/pricing"  element={<PricingPage />} />
      </Route>

      {/* Pages protégées avec sidebar */}
      <Route element={<ProtectedLayout />}>
        <Route path="/"        element={<HomePage />} />
        <Route path="/scan"    element={<ScanPage />} />
        <Route path="/results" element={<ResultsPage />} />
        <Route path="/history" element={<HistoryPage />} />
        <Route path="/billing" element={<BillingPage />} />
      </Route>

      {/* Fallback */}
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}
