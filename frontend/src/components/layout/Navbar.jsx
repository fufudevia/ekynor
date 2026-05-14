import { NavLink, useNavigate } from 'react-router-dom'
import useAuthStore from '../../store/authStore'

const links = [
  { to: '/',         label: 'Scanner' },
  { to: '/results',  label: 'Résultats' },
  { to: '/history',  label: 'Historique' },
  { to: '/billing',  label: 'Abonnement', authOnly: true },
]

export default function Navbar() {
  const navigate = useNavigate()
  const { user, logout } = useAuthStore()

  function handleLogout() {
    logout()
    navigate('/login')
  }

  return (
    <nav
      style={{ borderBottom: '1px solid var(--border)', background: 'var(--surface)' }}
      className="sticky top-0 z-50"
    >
      <div className="max-w-6xl mx-auto px-6 h-14 flex items-center justify-between">
        {/* Logo */}
        <div className="flex items-center gap-2">
          <span className="text-2xl">🖼️</span>
          <span className="font-bold text-lg gradient-text">Ekynor</span>
          <span className="text-xs px-2 py-0.5 rounded-full gradient-bg text-white font-semibold">
            v1.0
          </span>
        </div>

        {/* Links */}
        <div className="flex items-center gap-1">
          {links.filter(({ authOnly }) => !authOnly || !!user).map(({ to, label }) => (
            <NavLink
              key={to}
              to={to}
              end
              style={({ isActive }) => ({
                padding: '.4rem 1rem',
                borderRadius: 8,
                fontWeight: 500,
                fontSize: '.875rem',
                textDecoration: 'none',
                color: isActive ? 'var(--primary)' : 'var(--muted)',
                background: isActive ? '#eef2ff' : 'transparent',
                transition: 'all .15s',
              })}
            >
              {label}
            </NavLink>
          ))}
        </div>

        {/* User */}
        {user ? (
          <div className="flex items-center gap-3">
            <span
              className="text-sm hidden sm:block truncate max-w-[160px]"
              style={{ color: 'var(--muted)' }}
              title={user.email}
            >
              {user.email}
            </span>
            <button
              className="btn btn-ghost"
              style={{ fontSize: 13, padding: '4px 12px' }}
              onClick={handleLogout}
            >
              Déconnexion
            </button>
          </div>
        ) : (
          <NavLink
            to="/login"
            style={{
              padding: '.4rem 1rem',
              borderRadius: 8,
              fontWeight: 600,
              fontSize: '.875rem',
              textDecoration: 'none',
              color: 'var(--primary)',
            }}
          >
            Connexion
          </NavLink>
        )}
      </div>
    </nav>
  )
}
