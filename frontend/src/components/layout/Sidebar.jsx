import { NavLink, useNavigate } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import useAuthStore from '../../store/authStore'
import { getPlan } from '../../api/billing'

/* ── Ekynor Logo SVG ────────────────────────────────────────────────────── */
function EkynorLogo() {
  return (
    <svg width="36" height="36" viewBox="0 0 44 44" fill="none">
      <defs>
        <linearGradient id="lg-sb" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#FF6B2C" />
          <stop offset="100%" stopColor="#FF3D00" />
        </linearGradient>
        <clipPath id="clip-sb">
          <rect x="17" y="9" width="27" height="27" rx="6" />
        </clipPath>
      </defs>
      <rect x="3" y="12" width="27" height="27" rx="6"
        fill="rgba(255,107,44,0.22)" transform="rotate(-11 16.5 25.5)" />
      <rect x="17" y="9" width="27" height="27" rx="6" fill="url(#lg-sb)" />
      <g clipPath="url(#clip-sb)">
        <rect x="17" y="9" width="27" height="27" fill="url(#lg-sb)" />
        <rect x="17" y="9" width="27" height="15" fill="rgba(0,0,0,0.15)" />
        <circle cx="36" cy="17" r="3.5" fill="rgba(255,255,255,0.9)" />
        <path d="M17 36 L25 22 L31 30 L36 24 L44 36Z" fill="rgba(0,0,0,0.25)" />
      </g>
    </svg>
  )
}

/* ── Icons ──────────────────────────────────────────────────────────────── */
const IC = {
  Dashboard: () => (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <rect x="3" y="3" width="7" height="7" rx="1" /><rect x="14" y="3" width="7" height="7" rx="1" />
      <rect x="3" y="14" width="7" height="7" rx="1" /><rect x="14" y="14" width="7" height="7" rx="1" />
    </svg>
  ),
  Scan: () => (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="11" cy="11" r="8" /><path d="m21 21-4.35-4.35" />
    </svg>
  ),
  Results: () => (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <polygon points="12 2 2 7 12 12 22 7 12 2" />
      <polyline points="2 17 12 22 22 17" /><polyline points="2 12 12 17 22 12" />
    </svg>
  ),
  History: () => (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="10" /><polyline points="12 6 12 12 16 14" />
    </svg>
  ),
  Billing: () => (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <rect x="1" y="4" width="22" height="16" rx="2" /><line x1="1" y1="10" x2="23" y2="10" />
    </svg>
  ),
  Logout: () => (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
      <polyline points="16 17 21 12 16 7" /><line x1="21" y1="12" x2="9" y2="12" />
    </svg>
  ),
}

const NAV = [
  { to: '/',        label: 'Tableau de bord',  Icon: IC.Dashboard, end: true },
  { to: '/scan',    label: 'Scan en cours',    Icon: IC.Scan },
  { to: '/results', label: 'Résultats',        Icon: IC.Results },
  { to: '/history', label: 'Historique',       Icon: IC.History },
  { to: '/billing', label: 'Abonnement',       Icon: IC.Billing, authOnly: true },
]

/* ── Plan badge color ───────────────────────────────────────────────────── */
const PLAN_COLORS = {
  starter:    { color: '#94A3B8', bg: 'rgba(148,163,184,0.12)', label: 'Starter' },
  free:       { color: '#94A3B8', bg: 'rgba(148,163,184,0.12)', label: 'Starter' },
  premium:    { color: '#FF6B2C', bg: 'rgba(255,107,44,0.14)',  label: 'Premium' },
  pro:        { color: '#7C4DFF', bg: 'rgba(124,77,255,0.14)',  label: 'Pro' },
  studio:     { color: '#0EA5E9', bg: 'rgba(14,165,233,0.14)',  label: 'Studio' },
  enterprise: { color: '#0EA5E9', bg: 'rgba(14,165,233,0.14)',  label: 'Studio' },
}

/* ── Sidebar ─────────────────────────────────────────────────────────────── */
export default function Sidebar() {
  const navigate = useNavigate()
  const { user, logout } = useAuthStore()
  const isGuest = user?.email === 'guest@ekynor.dev'

  const { data: plan } = useQuery({
    queryKey: ['plan'],
    queryFn: getPlan,
    enabled: !!user,
    staleTime: 60_000,
  })

  function handleLogout() { logout(); navigate('/login') }

  const planMeta = plan ? (PLAN_COLORS[plan.plan] ?? PLAN_COLORS.starter) : null

  return (
    <aside style={{
      position: 'fixed', inset: '0 auto 0 0',
      width: 244,
      background: 'var(--surface)',
      borderRight: '1px solid var(--border)',
      display: 'flex', flexDirection: 'column',
      zIndex: 100,
    }}>

      {/* Logo */}
      <div style={{ padding: '1.5rem 1.25rem 1.125rem', display: 'flex', alignItems: 'center', gap: 12 }}>
        <EkynorLogo />
        <div style={{ minWidth: 0 }}>
          <div style={{ fontSize: '1.1875rem', fontWeight: 800, color: '#fff', letterSpacing: '-.025em', lineHeight: 1 }}>
            Eky<span style={{ color: '#FF6B2C' }}>nor</span>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 5 }}>
            <span style={{ fontSize: '.66rem', color: 'rgba(255,255,255,0.32)', letterSpacing: '.08em', textTransform: 'uppercase', fontWeight: 600 }}>
              v1.0
            </span>
            <span
              title="Application desktop — accès filesystem natif"
              style={{
                fontSize: '.62rem', fontWeight: 800, letterSpacing: '.08em',
                color: '#FF6B2C',
                background: 'rgba(255,107,44,0.14)',
                border: '1px solid rgba(255,107,44,0.4)',
                padding: '1px 6px', borderRadius: 4,
                textTransform: 'uppercase', lineHeight: 1.4,
              }}
            >
              Desktop
            </span>
          </div>
        </div>
      </div>

      <div style={{ height: 1, background: 'var(--border)', margin: '0 1.125rem .75rem' }} />

      {/* Nav */}
      <nav style={{ flex: 1, padding: '0 .625rem', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 2 }}>
        <p style={{ fontSize: '.62rem', fontWeight: 700, color: 'rgba(255,255,255,0.22)', letterSpacing: '.12em', textTransform: 'uppercase', padding: '.375rem .75rem .375rem', margin: 0 }}>
          Navigation
        </p>
        {NAV.filter(({ authOnly }) => !authOnly || !!user).map(({ to, label, Icon, end }) => (
          <NavLink
            key={to}
            to={to}
            end={end}
            className={({ isActive }) => `sidebar-link${isActive ? ' active' : ''}`}
          >
            <Icon />
            {label}
          </NavLink>
        ))}
      </nav>

      {/* Guest upgrade CTA */}
      {isGuest && (
        <div style={{
          margin: '.75rem',
          padding: '1rem 1.125rem',
          borderRadius: 13,
          background: 'linear-gradient(135deg, rgba(255,107,44,0.13), rgba(124,77,255,0.13))',
          border: '1px solid rgba(255,107,44,0.25)',
        }}>
          <div style={{ fontSize: '.78rem', fontWeight: 800, color: '#FF6B2C', marginBottom: 4, letterSpacing: '.02em' }}>
            Mode Invité
          </div>
          <p style={{ fontSize: '.78rem', color: 'rgba(255,255,255,0.5)', margin: '0 0 10px', lineHeight: 1.55 }}>
            Créez un compte pour sauvegarder vos scans entre les sessions.
          </p>
          <NavLink
            to="/register"
            style={{
              display: 'block', textAlign: 'center', padding: '.5rem',
              borderRadius: 9,
              background: 'linear-gradient(135deg, #FF6B2C, #FF3D00)',
              color: '#fff', fontSize: '.8125rem', fontWeight: 700, textDecoration: 'none',
              boxShadow: '0 4px 12px rgba(255,107,44,0.32)',
            }}
          >
            Créer un compte →
          </NavLink>
        </div>
      )}

      {/* User footer */}
      <div style={{ padding: '.875rem 1rem', borderTop: '1px solid var(--border)', display: 'flex', alignItems: 'center', gap: 11 }}>
        <div style={{
          width: 36, height: 36, borderRadius: 10, flexShrink: 0,
          background: 'linear-gradient(135deg, #FF6B2C, #7C4DFF)',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          fontSize: '.8125rem', fontWeight: 800, color: '#fff',
          boxShadow: '0 4px 10px rgba(255,107,44,0.2)',
        }}>
          {user?.email?.[0]?.toUpperCase() ?? '?'}
        </div>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontSize: '.8125rem', fontWeight: 600, color: '#fff', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            {isGuest ? 'Invité' : (user?.email ?? '—')}
          </div>
          {planMeta && (
            <div style={{
              display: 'inline-flex', alignItems: 'center', gap: 4,
              fontSize: '.66rem', fontWeight: 800, letterSpacing: '.06em',
              padding: '1px 7px', borderRadius: 5, marginTop: 3,
              background: planMeta.bg, color: planMeta.color,
              textTransform: 'uppercase',
            }}>
              {planMeta.label}
            </div>
          )}
        </div>
        <button
          onClick={handleLogout}
          title="Déconnexion"
          style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'rgba(255,255,255,0.3)', padding: 4, display: 'flex', transition: 'color .15s', flexShrink: 0 }}
          onMouseEnter={e => e.currentTarget.style.color = '#EF4444'}
          onMouseLeave={e => e.currentTarget.style.color = 'rgba(255,255,255,0.3)'}
        >
          <IC.Logout />
        </button>
      </div>
    </aside>
  )
}
