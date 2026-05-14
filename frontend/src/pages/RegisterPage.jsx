import { useState } from 'react'
import { useNavigate, Link } from 'react-router-dom'
import { useMutation } from '@tanstack/react-query'
import { register } from '../api/auth'
import useAuthStore from '../store/authStore'

/* ── SVG Logo ────────────────────────────────────────────────────────────── */
function EkynorLogo({ size = 40 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 44 44" fill="none" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <linearGradient id="lg-reg" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#FF6B2C" />
          <stop offset="100%" stopColor="#FF3D00" />
        </linearGradient>
        <clipPath id="clip-reg">
          <rect x="17" y="9" width="27" height="27" rx="6" />
        </clipPath>
      </defs>
      <rect x="3" y="12" width="27" height="27" rx="6"
        fill="rgba(255,107,44,0.22)" transform="rotate(-11 16.5 25.5)" />
      <rect x="17" y="9" width="27" height="27" rx="6" fill="url(#lg-reg)" />
      <g clipPath="url(#clip-reg)">
        <rect x="17" y="9" width="27" height="27" fill="url(#lg-reg)" />
        <rect x="17" y="9" width="27" height="15" fill="rgba(0,0,0,0.15)" />
        <circle cx="36" cy="17" r="3.5" fill="rgba(255,255,255,0.9)" />
        <path d="M17 36 L25 22 L31 30 L36 24 L44 36Z" fill="rgba(0,0,0,0.25)" />
      </g>
    </svg>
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

/* ── Password strength ───────────────────────────────────────────────────── */
function strengthScore(pwd) {
  let s = 0
  if (pwd.length >= 8)  s++
  if (pwd.length >= 12) s++
  if (/[A-Z]/.test(pwd)) s++
  if (/[0-9]/.test(pwd)) s++
  if (/[^A-Za-z0-9]/.test(pwd)) s++
  return s
}
const STRENGTH = [
  { label: '', color: 'var(--border)' },
  { label: 'Très faible', color: '#ef4444' },
  { label: 'Faible',      color: '#f97316' },
  { label: 'Moyen',       color: '#eab308' },
  { label: 'Fort',        color: '#22c55e' },
  { label: 'Très fort',   color: '#16a34a' },
]

function PasswordStrength({ password }) {
  if (!password) return null
  const score = strengthScore(password)
  const { label, color } = STRENGTH[score] ?? STRENGTH[0]
  return (
    <div style={{ marginTop: 6 }}>
      <div style={{ display: 'flex', gap: 4 }}>
        {[1,2,3,4,5].map(i => (
          <div key={i} style={{
            flex: 1, height: 3, borderRadius: 999,
            background: i <= score ? color : 'var(--border)',
            transition: 'background .3s',
          }} />
        ))}
      </div>
      {label && (
        <div style={{ fontSize: '.72rem', color, marginTop: 4, fontWeight: 600 }}>{label}</div>
      )}
    </div>
  )
}

/* ── Field ───────────────────────────────────────────────────────────────── */
function Field({ label, type, value, onChange, placeholder, autoComplete, helper, right }) {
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
      {helper}
    </div>
  )
}

/* ── Page ────────────────────────────────────────────────────────────────── */
export default function RegisterPage() {
  const navigate = useNavigate()
  const setAuth  = useAuthStore((s) => s.setAuth)

  const [email, setEmail]       = useState('')
  const [password, setPassword] = useState('')
  const [confirm, setConfirm]   = useState('')
  const [showPwd, setShowPwd]   = useState(false)
  const [showCfm, setShowCfm]   = useState(false)
  const [localError, setLocalError] = useState(null)

  const mutation = useMutation({
    mutationFn: () => register(email, password),
    onSuccess: (data) => {
      setAuth(data.access_token, { user_id: data.user_id, email: data.email })
      navigate('/')
    },
  })

  function handleSubmit(e) {
    e.preventDefault()
    setLocalError(null)
    if (password !== confirm) {
      setLocalError('Les mots de passe ne correspondent pas.')
      return
    }
    if (password.length < 8) {
      setLocalError('Le mot de passe doit contenir au moins 8 caractères.')
      return
    }
    mutation.mutate()
  }

  const error = localError ?? (mutation.isError ? (mutation.error?.message ?? 'Une erreur est survenue.') : null)

  const eyeBtn = (show, setShow, label) => (
    <button
      type="button"
      onClick={() => setShow(v => !v)}
      style={{
        position: 'absolute', right: 12, top: '50%', transform: 'translateY(-50%)',
        background: 'none', border: 'none', cursor: 'pointer',
        color: 'var(--muted)', padding: 0, display: 'flex', alignItems: 'center',
      }}
      tabIndex={-1}
      aria-label={label}
    >
      <EyeIcon open={show} />
    </button>
  )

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
        display: 'flex', flexDirection: 'column',
        justifyContent: 'center', padding: '3rem 3.5rem',
        position: 'relative', overflow: 'hidden',
      }}>
        {/* Orbs */}
        <div style={{
          position: 'absolute', top: '-5%', right: '-60px',
          width: 280, height: 280, borderRadius: '50%',
          background: 'radial-gradient(circle, rgba(255,107,44,0.2) 0%, transparent 70%)',
          pointerEvents: 'none',
        }} />
        <div style={{
          position: 'absolute', bottom: '10%', left: '-80px',
          width: 240, height: 240, borderRadius: '50%',
          background: 'radial-gradient(circle, rgba(124,77,255,0.15) 0%, transparent 70%)',
          pointerEvents: 'none',
        }} />

        {/* Brand */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: '2.5rem' }}>
          <EkynorLogo size={44} />
          <div>
            <div style={{ fontSize: '1.375rem', fontWeight: 800, letterSpacing: '-.02em', color: '#fff' }}>
              Eky<span style={{ color: '#FF6B2C' }}>nor</span>
            </div>
            <div style={{ fontSize: '.7rem', color: 'rgba(255,255,255,0.4)', letterSpacing: '.08em', textTransform: 'uppercase' }}>
              v1.0 · Beta
            </div>
          </div>
        </div>

        <h2 style={{
          fontSize: '1.875rem', fontWeight: 800, color: '#fff',
          lineHeight: 1.25, marginBottom: '1rem', letterSpacing: '-.03em',
        }}>
          Commencez<br />
          <span style={{
            background: 'linear-gradient(135deg, #FF6B2C, #FF3D00)',
            WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent',
          }}>gratuitement.</span>
        </h2>
        <p style={{
          fontSize: '.9375rem', color: 'rgba(255,255,255,0.55)',
          lineHeight: 1.65, marginBottom: '2rem', maxWidth: 340,
        }}>
          3 scans gratuits par mois pour découvrir Ekynor. Passez au Pro en un clic dès que vous en avez besoin.
        </p>

        {/* Plan cards */}
        {[
          { plan: 'Free', price: '0€', desc: '3 scans / mois · 500 images', highlight: false },
          { plan: 'Pro',  price: '12€', desc: '50 scans / mois · 10 000 images', highlight: true },
        ].map(({ plan, price, desc, highlight }) => (
          <div key={plan} style={{
            padding: '1rem 1.25rem',
            borderRadius: 12,
            marginBottom: 10,
            background: highlight ? 'rgba(255,107,44,0.12)' : 'rgba(255,255,255,0.05)',
            border: `1px solid ${highlight ? 'rgba(255,107,44,0.35)' : 'rgba(255,255,255,0.08)'}`,
            display: 'flex', alignItems: 'center', justifyContent: 'space-between',
          }}>
            <div>
              <div style={{ fontWeight: 700, color: highlight ? '#FF6B2C' : '#fff', fontSize: '.9rem' }}>{plan}</div>
              <div style={{ fontSize: '.75rem', color: 'rgba(255,255,255,0.45)', marginTop: 2 }}>{desc}</div>
            </div>
            <div style={{ fontWeight: 800, color: highlight ? '#FF6B2C' : 'rgba(255,255,255,0.6)', fontSize: '1.125rem' }}>
              {price}<span style={{ fontSize: '.7rem', fontWeight: 500 }}>/mois</span>
            </div>
          </div>
        ))}

        <Link to="/pricing" style={{
          marginTop: 6, fontSize: '.8125rem',
          color: 'rgba(255,255,255,0.4)', textDecoration: 'none',
        }}>
          Voir tous les plans →
        </Link>
      </div>

      {/* ── Right panel ── */}
      <div style={{
        display: 'flex', flexDirection: 'column',
        justifyContent: 'center', alignItems: 'center',
        padding: '3rem 2rem',
        background: '#0A0C18',
        borderLeft: '1px solid rgba(255,255,255,0.06)',
      }}>
        <div style={{ width: '100%', maxWidth: 400 }}>

          <div style={{ marginBottom: '2rem' }}>
            <h1 style={{
              fontSize: '1.625rem', fontWeight: 800,
              color: 'var(--fg)', marginBottom: 6, letterSpacing: '-.02em',
            }}>
              Créer un compte
            </h1>
            <p style={{ fontSize: '.875rem', color: 'var(--muted)' }}>
              Déjà inscrit ?{' '}
              <Link to="/login" style={{ color: 'var(--primary)', fontWeight: 600, textDecoration: 'none' }}>
                Se connecter
              </Link>
            </p>
          </div>

          {/* Error */}
          {error && (
            <div style={{
              padding: '.75rem 1rem', borderRadius: 10, marginBottom: '1.25rem',
              background: 'rgba(239,68,68,0.1)', color: '#EF4444',
              fontSize: '.9rem', border: '1px solid rgba(239,68,68,0.25)',
              display: 'flex', alignItems: 'center', gap: 8,
            }}>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{flexShrink:0}}><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <Field
              label="Adresse email"
              type="email"
              value={email}
              onChange={e => setEmail(e.target.value)}
              placeholder="vous@exemple.com"
              autoComplete="email"
            />

            <Field
              label="Mot de passe"
              type={showPwd ? 'text' : 'password'}
              value={password}
              onChange={e => setPassword(e.target.value)}
              placeholder="8 caractères minimum"
              autoComplete="new-password"
              right={eyeBtn(showPwd, setShowPwd, showPwd ? 'Masquer' : 'Afficher')}
              helper={<PasswordStrength password={password} />}
            />

            <Field
              label="Confirmer le mot de passe"
              type={showCfm ? 'text' : 'password'}
              value={confirm}
              onChange={e => setConfirm(e.target.value)}
              placeholder="Répéter le mot de passe"
              autoComplete="new-password"
              right={eyeBtn(showCfm, setShowCfm, showCfm ? 'Masquer' : 'Afficher')}
            />

            {/* Match indicator */}
            {confirm && (
              <div style={{
                fontSize: '.75rem', fontWeight: 600, marginTop: -8,
                color: confirm === password ? '#22c55e' : '#ef4444',
              }}>
                {confirm === password ? '✔ Les mots de passe correspondent' : '✘ Les mots de passe ne correspondent pas'}
              </div>
            )}

            <button
              type="submit"
              disabled={mutation.isPending}
              style={{
                width: '100%', padding: '.8rem',
                borderRadius: 10, border: 'none',
                background: 'linear-gradient(135deg, var(--primary), var(--accent))',
                color: '#fff', fontSize: '.9375rem', fontWeight: 700,
                cursor: mutation.isPending ? 'not-allowed' : 'pointer',
                opacity: mutation.isPending ? 0.7 : 1,
                transition: 'opacity .15s, transform .1s',
                marginTop: 4, letterSpacing: '.01em',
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
                  Création du compte…
                </span>
              ) : 'Créer mon compte gratuit'}
            </button>
          </form>

          <p style={{
            textAlign: 'center', fontSize: '.72rem',
            color: 'var(--muted)', marginTop: '1.5rem', lineHeight: 1.6,
          }}>
            En créant un compte, vous acceptez nos{' '}
            <span style={{ color: 'var(--primary)', cursor: 'pointer' }}>Conditions d'utilisation</span>
            {' '}et notre{' '}
            <span style={{ color: 'var(--primary)', cursor: 'pointer' }}>Politique de confidentialité</span>.
            <br />Aucune carte bancaire requise.
          </p>
        </div>
      </div>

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
