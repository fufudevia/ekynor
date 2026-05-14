import { useState } from 'react'
import { useNavigate, Link } from 'react-router-dom'
import { useMutation } from '@tanstack/react-query'
import { login, loginAsGuest } from '../api/auth'
import useAuthStore from '../store/authStore'

/* ── SVG Logo inline ─────────────────────────────────────────────────────── */
function EkynorLogo({ size = 40 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 44 44" fill="none" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <linearGradient id="lg-login" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#FF6B2C" />
          <stop offset="100%" stopColor="#FF3D00" />
        </linearGradient>
        <clipPath id="clip-login">
          <rect x="17" y="9" width="27" height="27" rx="6" transform="rotate(0 17 9)" />
        </clipPath>
      </defs>
      {/* Back frame */}
      <rect
        x="3" y="12" width="27" height="27" rx="6"
        fill="rgba(255,107,44,0.22)"
        transform="rotate(-11 16.5 25.5)"
      />
      {/* Front frame */}
      <rect x="17" y="9" width="27" height="27" rx="6" fill="url(#lg-login)" />
      {/* Mountain scene */}
      <g clipPath="url(#clip-login)">
        <rect x="17" y="9" width="27" height="27" fill="url(#lg-login)" />
        {/* Sky */}
        <rect x="17" y="9" width="27" height="15" fill="rgba(0,0,0,0.15)" />
        {/* Sun */}
        <circle cx="36" cy="17" r="3.5" fill="rgba(255,255,255,0.9)" />
        {/* Mountains */}
        <path d="M17 36 L25 22 L31 30 L36 24 L44 36Z" fill="rgba(0,0,0,0.25)" />
      </g>
    </svg>
  )
}

/* ── Feature bullet ──────────────────────────────────────────────────────── */
function Feature({ icon, text }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
      <div style={{
        width: 36, height: 36, borderRadius: 10,
        background: 'rgba(255,107,44,0.15)',
        border: '1px solid rgba(255,107,44,0.3)',
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        flexShrink: 0,
      }}>
        <span style={{ fontSize: 16 }}>{icon}</span>
      </div>
      <span style={{ fontSize: '.875rem', color: 'rgba(255,255,255,0.75)', lineHeight: 1.4 }}>{text}</span>
    </div>
  )
}

/* ── Input field ─────────────────────────────────────────────────────────── */
function Field({ label, type, value, onChange, placeholder, autoComplete, right }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
      <label style={{ fontSize: '.8125rem', fontWeight: 600, color: 'var(--fg)', letterSpacing: '.01em' }}>
        {label}
      </label>
      <div style={{ position: 'relative' }}>
        <input
          type={type}
          required
          value={value}
          onChange={onChange}
          placeholder={placeholder}
          autoComplete={autoComplete}
          style={{
            width: '100%',
            padding: right ? '.625rem 2.75rem .625rem .875rem' : '.625rem .875rem',
            borderRadius: 10,
            border: '1.5px solid var(--border)',
            background: 'var(--bg)',
            color: 'var(--fg)',
            fontSize: '.875rem',
            outline: 'none',
            transition: 'border-color .15s',
            boxSizing: 'border-box',
          }}
          onFocus={e => e.target.style.borderColor = 'var(--primary)'}
          onBlur={e => e.target.style.borderColor = 'var(--border)'}
        />
        {right}
      </div>
    </div>
  )
}

/* ── Eye icon ────────────────────────────────────────────────────────────── */
function EyeIcon({ open }) {
  return open ? (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/>
      <circle cx="12" cy="12" r="3"/>
    </svg>
  ) : (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94"/>
      <path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19"/>
      <line x1="1" y1="1" x2="23" y2="23"/>
    </svg>
  )
}

/* ── Page ────────────────────────────────────────────────────────────────── */
export default function LoginPage() {
  const navigate  = useNavigate()
  const setAuth   = useAuthStore((s) => s.setAuth)
  const [email, setEmail]       = useState('')
  const [password, setPassword] = useState('')
  const [showPwd, setShowPwd]   = useState(false)

  const mutation = useMutation({
    mutationFn: () => login(email, password),
    onSuccess: (data) => {
      setAuth(data.access_token, { user_id: data.user_id, email: data.email })
      navigate('/')
    },
  })

  const guestMutation = useMutation({
    mutationFn: loginAsGuest,
    onSuccess: (data) => {
      setAuth(data.access_token, { user_id: data.user_id, email: data.email })
      navigate('/')
    },
  })

  return (
    <div style={{
      minHeight: '100dvh',
      display: 'grid',
      gridTemplateColumns: '1fr 1fr',
      background: 'var(--bg)',
    }}
    className="auth-grid"
    >
      {/* ── Left panel ── */}
      <div style={{
        background: 'linear-gradient(145deg, #0D0F1E 0%, #141630 50%, #1a1040 100%)',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'center',
        padding: '3rem 3.5rem',
        position: 'relative',
        overflow: 'hidden',
      }}>
        {/* Glow orb */}
        <div style={{
          position: 'absolute', top: '10%', right: '-80px',
          width: 300, height: 300, borderRadius: '50%',
          background: 'radial-gradient(circle, rgba(255,107,44,0.18) 0%, transparent 70%)',
          pointerEvents: 'none',
        }} />
        <div style={{
          position: 'absolute', bottom: '5%', left: '-60px',
          width: 200, height: 200, borderRadius: '50%',
          background: 'radial-gradient(circle, rgba(124,77,255,0.15) 0%, transparent 70%)',
          pointerEvents: 'none',
        }} />

        {/* Brand */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: '3rem' }}>
          <EkynorLogo size={44} />
          <div>
            <div style={{
              fontSize: '1.375rem', fontWeight: 800, letterSpacing: '-.02em',
              color: '#fff',
            }}>
              Eky<span style={{ color: '#FF6B2C' }}>nor</span>
            </div>
            <div style={{ fontSize: '.7rem', color: 'rgba(255,255,255,0.4)', letterSpacing: '.08em', textTransform: 'uppercase' }}>
              v1.0 · Beta
            </div>
          </div>
        </div>

        {/* Headline */}
        <h2 style={{
          fontSize: '2rem', fontWeight: 800, color: '#fff',
          lineHeight: 1.2, marginBottom: '1rem', letterSpacing: '-.03em',
        }}>
          Retrouvez chaque<br />
          <span style={{
            background: 'linear-gradient(135deg, #FF6B2C, #FF3D00)',
            WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent',
          }}>doublon caché.</span>
        </h2>
        <p style={{
          fontSize: '.9375rem', color: 'rgba(255,255,255,0.55)',
          lineHeight: 1.65, marginBottom: '2.5rem', maxWidth: 340,
        }}>
          Analyse multi-signatures ultra-précise pour libérer des gigaoctets d'espace en quelques minutes.
        </p>

        {/* Features */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <Feature icon={<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/></svg>} text="Détection par pHash · dHash · wHash · signatures edge" />
          <Feature icon={<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="10"/><line x1="22" y1="12" x2="18" y2="12"/><line x1="6" y1="12" x2="2" y2="12"/><line x1="12" y1="6" x2="12" y2="2"/><line x1="12" y1="22" x2="12" y2="18"/></svg>} text="99 % de précision, même pour les recadrages et retouches" />
          <Feature icon={<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>} text="Multi-utilisateur · Plans SaaS · Intégration Stripe" />
        </div>

        {/* Stats ribbon */}
        <div style={{
          marginTop: '3rem',
          padding: '1rem 1.25rem',
          borderRadius: 12,
          background: 'rgba(255,255,255,0.05)',
          border: '1px solid rgba(255,255,255,0.08)',
          display: 'flex', gap: '2rem',
        }}>
          {[['47 832', 'images analysées'], ['8 453', 'doublons trouvés'], ['47 GB', 'libérés']].map(([val, lbl]) => (
            <div key={lbl}>
              <div style={{ fontSize: '1.125rem', fontWeight: 800, color: '#FF6B2C' }}>{val}</div>
              <div style={{ fontSize: '.72rem', color: 'rgba(255,255,255,0.4)', marginTop: 2 }}>{lbl}</div>
            </div>
          ))}
        </div>
      </div>

      {/* ── Right panel (form) ── */}
      <div style={{
        display: 'flex', flexDirection: 'column',
        justifyContent: 'center', alignItems: 'center',
        padding: '3rem 2rem',
        background: '#0A0C18',
        borderLeft: '1px solid rgba(255,255,255,0.06)',
      }}>
        <div style={{ width: '100%', maxWidth: 400 }}>

          {/* Header */}
          <div style={{ marginBottom: '2rem' }}>
            <h1 style={{
              fontSize: '1.625rem', fontWeight: 800,
              color: 'var(--fg)', marginBottom: 6, letterSpacing: '-.02em',
            }}>
              Connexion
            </h1>
            <p style={{ fontSize: '.875rem', color: 'var(--muted)' }}>
              Pas encore de compte ?{' '}
              <Link to="/register" style={{ color: 'var(--primary)', fontWeight: 600, textDecoration: 'none' }}>
                Créer un compte
              </Link>
            </p>
          </div>

          {/* Error */}
          {mutation.isError && (
            <div style={{
              padding: '.75rem 1rem', borderRadius: 10, marginBottom: '1.25rem',
              background: 'rgba(239,68,68,0.1)', color: '#EF4444',
              fontSize: '.9rem', border: '1px solid rgba(239,68,68,0.25)',
              display: 'flex', alignItems: 'center', gap: 8,
            }}>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{flexShrink:0}}><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>
              <span>{mutation.error?.message ?? 'Email ou mot de passe incorrect.'}</span>
            </div>
          )}

          {/* Form */}
          <form onSubmit={(e) => { e.preventDefault(); mutation.mutate() }}
            style={{ display: 'flex', flexDirection: 'column', gap: 18 }}
          >
            <Field
              label="Adresse email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="vous@exemple.com"
              autoComplete="email"
            />

            <Field
              label="Mot de passe"
              type={showPwd ? 'text' : 'password'}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              autoComplete="current-password"
              right={
                <button
                  type="button"
                  onClick={() => setShowPwd(v => !v)}
                  style={{
                    position: 'absolute', right: 12, top: '50%', transform: 'translateY(-50%)',
                    background: 'none', border: 'none', cursor: 'pointer',
                    color: 'var(--muted)', padding: 0, display: 'flex', alignItems: 'center',
                  }}
                  tabIndex={-1}
                  aria-label={showPwd ? 'Masquer le mot de passe' : 'Afficher le mot de passe'}
                >
                  <EyeIcon open={showPwd} />
                </button>
              }
            />

            <button
              type="submit"
              disabled={mutation.isPending}
              style={{
                width: '100%',
                padding: '.8rem',
                borderRadius: 10,
                border: 'none',
                background: 'linear-gradient(135deg, var(--primary), var(--accent))',
                color: '#fff',
                fontSize: '.9375rem',
                fontWeight: 700,
                cursor: mutation.isPending ? 'not-allowed' : 'pointer',
                opacity: mutation.isPending ? 0.7 : 1,
                transition: 'opacity .15s, transform .1s',
                marginTop: 4,
                letterSpacing: '.01em',
              }}
              onMouseEnter={e => { if (!mutation.isPending) e.target.style.opacity = '.88' }}
              onMouseLeave={e => { e.target.style.opacity = mutation.isPending ? '0.7' : '1' }}
              onMouseDown={e => { e.target.style.transform = 'scale(.98)' }}
              onMouseUp={e => { e.target.style.transform = 'scale(1)' }}
            >
              {mutation.isPending ? (
                <span style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
                  <span style={{
                    width: 16, height: 16, border: '2px solid rgba(255,255,255,.3)',
                    borderTopColor: '#fff', borderRadius: '50%',
                    display: 'inline-block', animation: 'spin .7s linear infinite',
                  }} />
                  Connexion…
                </span>
              ) : 'Se connecter'}
            </button>
          </form>

          {/* Divider */}
          <div style={{
            display: 'flex', alignItems: 'center', gap: 12,
            margin: '1.5rem 0',
          }}>
            <div style={{ flex: 1, height: 1, background: 'var(--border)' }} />
            <span style={{ fontSize: '.75rem', color: 'var(--muted)' }}>ou</span>
            <div style={{ flex: 1, height: 1, background: 'var(--border)' }} />
          </div>

          {/* Bouton invité */}
          <button
            type="button"
            onClick={() => guestMutation.mutate()}
            disabled={guestMutation.isPending}
            style={{
              width: '100%',
              padding: '.75rem',
              borderRadius: 10,
              border: '1.5px solid rgba(255,107,44,0.4)',
              background: 'rgba(255,107,44,0.08)',
              color: '#FF6B2C',
              fontSize: '.875rem', fontWeight: 600,
              cursor: guestMutation.isPending ? 'not-allowed' : 'pointer',
              opacity: guestMutation.isPending ? 0.7 : 1,
              transition: 'border-color .15s, background .15s',
              display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8,
            }}
            onMouseEnter={e => { if (!guestMutation.isPending) { e.currentTarget.style.borderColor = '#FF6B2C'; e.currentTarget.style.background = 'rgba(255,107,44,0.14)' } }}
            onMouseLeave={e => { e.currentTarget.style.borderColor = 'rgba(255,107,44,0.4)'; e.currentTarget.style.background = 'rgba(255,107,44,0.08)' }}
          >
            {guestMutation.isPending ? (
              <>
                <span style={{
                  width: 14, height: 14, border: '2px solid rgba(255,107,44,.3)',
                  borderTopColor: '#FF6B2C', borderRadius: '50%',
                  display: 'inline-block', animation: 'spin .7s linear infinite',
                }} />
                Connexion…
              </>
            ) : (
              <>
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>
                </svg>
                Continuer en tant qu'invité
              </>
            )}
          </button>

          {/* Pricing CTA */}
          <Link
            to="/pricing"
            style={{
              display: 'block', textAlign: 'center',
              padding: '.75rem',
              marginTop: '0.75rem',
              borderRadius: 10,
              border: '1.5px solid var(--border)',
              color: 'var(--muted)',
              fontSize: '.875rem', fontWeight: 600,
              textDecoration: 'none',
              transition: 'border-color .15s, color .15s',
            }}
            onMouseEnter={e => { e.target.style.borderColor = 'var(--primary)'; e.target.style.color = 'var(--primary)' }}
            onMouseLeave={e => { e.target.style.borderColor = 'var(--border)'; e.target.style.color = 'var(--muted)' }}
          >
            Voir les plans tarifaires →
          </Link>

          <p style={{
            textAlign: 'center', fontSize: '.72rem',
            color: 'var(--muted)', marginTop: '2rem', lineHeight: 1.6,
          }}>
            En vous connectant, vous acceptez nos{' '}
            <span style={{ color: 'var(--primary)', cursor: 'pointer' }}>Conditions d'utilisation</span>
            {' '}et notre{' '}
            <span style={{ color: 'var(--primary)', cursor: 'pointer' }}>Politique de confidentialité</span>.
          </p>
        </div>
      </div>

      {/* Spinner animation */}
      <style>{`
        @keyframes spin { to { transform: rotate(360deg); } }
        @media (max-width: 768px) {
          .auth-grid { grid-template-columns: 1fr !important; }
          .auth-grid > div:first-child { display: none !important; }
        }
      `}</style>
    </div>
  )
}
