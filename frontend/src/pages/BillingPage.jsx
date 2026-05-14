import { useNavigate, useSearchParams } from 'react-router-dom'
import { useQuery, useMutation } from '@tanstack/react-query'
import { getPlan, createPortal, createCheckout } from '../api/billing'

/* ── Color theme per plan ──────────────────────────────────────────────── */
const PLAN_THEME = {
  starter:    { color: '#94A3B8', gradient: 'linear-gradient(135deg, #64748B, #334155)', upgrade: 'premium' },
  premium:    { color: '#FF6B2C', gradient: 'linear-gradient(135deg, #FF6B2C, #FF3D00)', upgrade: 'pro' },
  pro:        { color: '#7C4DFF', gradient: 'linear-gradient(135deg, #7C4DFF, #5F36DB)', upgrade: 'studio' },
  studio:     { color: '#0EA5E9', gradient: 'linear-gradient(135deg, #0EA5E9, #0369A1)', upgrade: null },
  // aliases (rétro-compat)
  free:       { color: '#94A3B8', gradient: 'linear-gradient(135deg, #64748B, #334155)', upgrade: 'premium' },
  enterprise: { color: '#0EA5E9', gradient: 'linear-gradient(135deg, #0EA5E9, #0369A1)', upgrade: null },
}

const PLAN_UPGRADE_LABEL = {
  premium: 'Passer Premium',
  pro:     'Passer Pro',
  studio:  'Contacter pour Studio',
}

const STATUS_LABEL = {
  active:    { text: 'Actif',                 color: '#22C55E', bg: 'rgba(34,197,94,0.12)' },
  trialing:  { text: 'Période d\'essai',      color: '#0EA5E9', bg: 'rgba(14,165,233,0.12)' },
  past_due:  { text: 'Paiement en attente',   color: '#F59E0B', bg: 'rgba(245,158,11,0.12)' },
  canceled:  { text: 'Résilié',               color: '#EF4444', bg: 'rgba(239,68,68,0.12)' },
  incomplete:{ text: 'Incomplet',             color: '#F59E0B', bg: 'rgba(245,158,11,0.12)' },
}

function fmtNumber(n) {
  if (n === -1 || n == null) return '∞'
  return n.toLocaleString('fr-FR')
}

export default function BillingPage() {
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const success = params.get('success')
  const canceled = params.get('canceled')

  const { data: plan, isLoading, isError } = useQuery({
    queryKey: ['plan'],
    queryFn: getPlan,
    staleTime: 30_000,
  })

  const portalMutation = useMutation({
    mutationFn: createPortal,
    onSuccess: (data) => { window.location.href = data.url },
  })

  const checkoutMutation = useMutation({
    mutationFn: (p) => createCheckout(p),
    onSuccess: (data) => { window.location.href = data.url },
  })

  if (isLoading) {
    return (
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: 400, color: 'rgba(255,255,255,0.5)' }}>
        Chargement…
      </div>
    )
  }

  if (isError) {
    return (
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: 400, color: '#EF4444' }}>
        Impossible de charger les infos de facturation.
      </div>
    )
  }

  const theme = PLAN_THEME[plan.plan] ?? PLAN_THEME.starter
  const isPaid = plan.plan !== 'starter' && plan.plan !== 'free'
  const isMaxedOut = plan.scans_limit !== -1 && plan.scans_used >= plan.scans_limit
  const usedPct = plan.scans_limit === -1
    ? 0
    : Math.min(100, Math.round((plan.scans_used / Math.max(plan.scans_limit, 1)) * 100))

  const statusMeta = plan.subscription_status
    ? STATUS_LABEL[plan.subscription_status]
    : (plan.plan === 'starter' || plan.plan === 'free' ? { text: 'Gratuit', color: '#94A3B8', bg: 'rgba(148,163,184,0.12)' } : null)

  return (
    <div style={{ maxWidth: 880, margin: '0 auto', display: 'flex', flexDirection: 'column', gap: 22 }}>

      {/* ── Stripe feedback banner ── */}
      {success && (
        <div style={{
          padding: '.95rem 1.25rem', borderRadius: 12,
          background: 'rgba(34,197,94,0.08)', border: '1px solid rgba(34,197,94,0.3)',
          color: '#22C55E', fontSize: '.9375rem', fontWeight: 600,
          display: 'flex', alignItems: 'center', gap: 11,
        }}>
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/>
          </svg>
          Paiement réussi — votre plan a été mis à jour.
        </div>
      )}
      {canceled && (
        <div style={{
          padding: '.95rem 1.25rem', borderRadius: 12,
          background: 'rgba(255,255,255,0.03)', border: '1px solid var(--border)',
          color: 'rgba(255,255,255,0.55)', fontSize: '.9375rem',
        }}>
          Paiement annulé. Votre plan reste inchangé.
        </div>
      )}

      {/* ── Header ── */}
      <div>
        <h1 style={{ margin: 0, fontSize: '1.625rem', fontWeight: 900, color: '#fff', letterSpacing: '-.03em' }}>
          Abonnement
        </h1>
        <p style={{ margin: '5px 0 0', fontSize: '.9375rem', color: 'rgba(255,255,255,0.45)' }}>
          Gérez votre plan, vos quotas et votre facturation.
        </p>
      </div>

      {/* ── Plan card (hero) ── */}
      <div style={{
        position: 'relative', overflow: 'hidden',
        background: 'var(--surface)', border: '1px solid var(--border)',
        borderRadius: 20, padding: '1.75rem',
      }}>
        {/* Background glow */}
        <div style={{
          position: 'absolute', top: -120, right: -120, width: 280, height: 280,
          borderRadius: '50%', background: theme.gradient,
          opacity: 0.13, filter: 'blur(60px)', pointerEvents: 'none',
        }} />

        <div style={{ position: 'relative', display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 16, flexWrap: 'wrap' }}>
          <div>
            <div style={{
              fontSize: '.7rem', fontWeight: 800, letterSpacing: '.14em',
              textTransform: 'uppercase', color: 'rgba(255,255,255,0.4)',
            }}>
              Plan actuel
            </div>
            <div style={{
              display: 'flex', alignItems: 'baseline', gap: 14, marginTop: 6,
            }}>
              <h2 style={{
                margin: 0, fontSize: '2rem', fontWeight: 900, letterSpacing: '-.03em',
                background: theme.gradient,
                WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent',
              }}>
                {plan.label}
              </h2>
              {plan.price_monthly > 0 && (
                <span style={{ fontSize: '.9375rem', color: 'rgba(255,255,255,0.5)' }}>
                  {plan.price_monthly.toString().replace('.', ',')}€ / mois
                </span>
              )}
            </div>
            {plan.tagline && (
              <p style={{ margin: '6px 0 0', fontSize: '.875rem', color: 'rgba(255,255,255,0.5)' }}>
                {plan.tagline}
              </p>
            )}
          </div>

          {statusMeta && (
            <span style={{
              padding: '.32rem .85rem', borderRadius: 999,
              fontSize: '.78rem', fontWeight: 700,
              background: statusMeta.bg, color: statusMeta.color,
              letterSpacing: '.02em',
            }}>
              {statusMeta.text}
            </span>
          )}
        </div>

        {/* Quota bar */}
        <div style={{ marginTop: '1.75rem' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 9 }}>
            <span style={{ fontSize: '.8125rem', color: 'rgba(255,255,255,0.55)', fontWeight: 600 }}>
              Scans ce mois
            </span>
            <span style={{ fontSize: '.9375rem', fontWeight: 700, color: '#fff' }}>
              {plan.scans_used}
              <span style={{ color: 'rgba(255,255,255,0.35)', fontWeight: 500 }}>
                {' '}/ {plan.scans_limit === -1 ? '∞' : plan.scans_limit}
              </span>
            </span>
          </div>
          <div style={{
            height: 8, borderRadius: 999, background: 'rgba(255,255,255,0.05)', overflow: 'hidden',
          }}>
            <div style={{
              height: '100%', borderRadius: 999,
              width: `${plan.scans_limit === -1 ? 100 : usedPct}%`,
              background: plan.scans_limit === -1
                ? 'linear-gradient(90deg, #22C55E, #16A34A)'
                : usedPct >= 90
                ? 'linear-gradient(90deg, #EF4444, #DC2626)'
                : theme.gradient,
              transition: 'width .5s cubic-bezier(.4,0,.2,1)',
            }} />
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 8, fontSize: '.75rem' }}>
            <span style={{ color: 'rgba(255,255,255,0.4)' }}>
              {plan.scans_limit === -1 ? 'Scans illimités' : (
                isMaxedOut ? '⚠ Quota atteint' : `${Math.max(0, plan.scans_limit - plan.scans_used)} restants`
              )}
            </span>
            <span style={{ color: 'rgba(255,255,255,0.35)' }}>
              Reset le 1er du mois
            </span>
          </div>
        </div>

        {/* Quota maxed alert */}
        {isMaxedOut && theme.upgrade && (
          <div style={{
            marginTop: 14, padding: '.875rem 1rem', borderRadius: 11,
            background: 'rgba(239,68,68,0.07)', border: '1px solid rgba(239,68,68,0.25)',
            color: '#EF4444', fontSize: '.875rem',
            display: 'flex', alignItems: 'center', gap: 10,
          }}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0 }}>
              <path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/>
              <line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/>
            </svg>
            Vous avez atteint votre limite mensuelle. Passez à un plan supérieur pour relancer des scans immédiatement.
          </div>
        )}
      </div>

      {/* ── Quotas summary ── */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: 12 }}>
        {[
          { label: 'Scans / mois',     value: plan.scans_limit === -1 ? '∞' : plan.scans_limit,    color: '#FF6B2C' },
          { label: 'Images / scan',    value: fmtNumber(plan.max_images),                          color: '#7C4DFF' },
          { label: 'Historique',       value: plan.history_days === -1 ? '∞' : `${plan.history_days}j`, color: '#0EA5E9' },
          { label: 'Stockage local',   value: '∞',                                                  color: '#22C55E' },
        ].map((card, i) => (
          <div key={i} style={{
            padding: '1rem 1.125rem',
            background: 'var(--surface)', border: '1px solid var(--border)',
            borderRadius: 13,
          }}>
            <div style={{ fontSize: '.7rem', fontWeight: 700, letterSpacing: '.08em', textTransform: 'uppercase', color: 'rgba(255,255,255,0.4)', marginBottom: 6 }}>
              {card.label}
            </div>
            <div style={{ fontSize: '1.5rem', fontWeight: 800, color: card.color, letterSpacing: '-.02em', lineHeight: 1 }}>
              {card.value}
            </div>
          </div>
        ))}
      </div>

      {/* ── Features included ── */}
      {plan.features && plan.features.length > 0 && (
        <div style={{
          padding: '1.5rem', background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 16,
        }}>
          <h3 style={{ margin: '0 0 14px', fontSize: '.9375rem', fontWeight: 700, color: '#fff' }}>
            Inclus dans votre plan
          </h3>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 10 }}>
            {plan.features.map((f, i) => (
              <div key={i} style={{ display: 'flex', alignItems: 'flex-start', gap: 9, fontSize: '.875rem', color: 'rgba(255,255,255,0.78)', lineHeight: 1.5 }}>
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke={theme.color} strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0, marginTop: 4 }}>
                  <polyline points="20 6 9 17 4 12" />
                </svg>
                {f}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ── Actions ── */}
      <div style={{
        padding: '1.5rem', background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 16,
        display: 'flex', flexDirection: 'column', gap: 10,
      }}>
        {isPaid && plan.stripe_configured && (
          <button
            disabled={portalMutation.isPending}
            onClick={() => portalMutation.mutate()}
            style={{
              width: '100%', padding: '.75rem 1rem', borderRadius: 11,
              background: 'rgba(255,255,255,0.06)', border: '1px solid var(--border)',
              color: '#fff', fontSize: '.9375rem', fontWeight: 600, cursor: 'pointer',
              fontFamily: 'Inter, sans-serif',
              display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 9,
            }}
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>
            </svg>
            {portalMutation.isPending ? 'Redirection…' : 'Gérer mon abonnement (portail Stripe)'}
          </button>
        )}

        {theme.upgrade && (
          <button
            disabled={checkoutMutation.isPending || (theme.upgrade !== 'studio' && !plan.stripe_configured)}
            onClick={() => {
              if (theme.upgrade === 'studio') {
                window.location.href = 'mailto:hello@ekynor.com?subject=Plan%20Studio%20Ekynor'
              } else {
                checkoutMutation.mutate(theme.upgrade)
              }
            }}
            title={!plan.stripe_configured && theme.upgrade !== 'studio' ? 'Stripe non configuré sur ce serveur' : undefined}
            style={{
              width: '100%', padding: '.75rem 1rem', borderRadius: 11,
              background: 'linear-gradient(135deg, #FF6B2C, #FF3D00)',
              border: 'none', color: '#fff',
              fontSize: '.9375rem', fontWeight: 700, cursor: 'pointer',
              fontFamily: 'Inter, sans-serif',
              boxShadow: '0 6px 20px rgba(255,107,44,0.32)',
              display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 9,
              opacity: checkoutMutation.isPending ? 0.7 : 1,
            }}
          >
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
              <polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/>
            </svg>
            {checkoutMutation.isPending ? 'Redirection…' : PLAN_UPGRADE_LABEL[theme.upgrade]}
          </button>
        )}

        <button
          onClick={() => navigate('/pricing')}
          style={{
            width: '100%', padding: '.7rem 1rem', borderRadius: 11,
            background: 'transparent', border: '1px solid var(--border)',
            color: 'rgba(255,255,255,0.6)', fontSize: '.875rem', fontWeight: 600, cursor: 'pointer',
            fontFamily: 'Inter, sans-serif',
          }}
        >
          Comparer tous les plans →
        </button>
      </div>

      {!plan.stripe_configured && (
        <p style={{ textAlign: 'center', fontSize: '.75rem', color: 'rgba(255,255,255,0.32)', marginTop: -8 }}>
          Paiements non disponibles — Stripe n'est pas configuré sur ce serveur.
        </p>
      )}
    </div>
  )
}
