import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useMutation, useQuery } from '@tanstack/react-query'
import { getPlan, createCheckout } from '../api/billing'
import useAuthStore from '../store/authStore'

/* ── Plans (front-side meta — doit refléter PLAN_LIMITS backend) ─────────── */
const PLANS = [
  {
    key: 'starter',
    label: 'Starter',
    tagline: 'Pour découvrir',
    price: 0,
    priceYearly: 0,
    color: '#94A3B8',
    gradient: 'linear-gradient(135deg, #475569, #1E293B)',
    features: [
      { text: '5 scans / mois',                         included: true },
      { text: 'Jusqu\'à 1 000 images par scan',         included: true },
      { text: 'Détection multi-signatures',             included: true },
      { text: 'Historique 14 jours',                    included: true },
      { text: 'Suppression intelligente',               included: false },
      { text: 'Export CSV',                             included: false },
      { text: 'Auto-clean planifié',                    included: false },
    ],
    cta: 'Plan actuel',
  },
  {
    key: 'premium',
    label: 'Premium',
    tagline: 'Le plus populaire',
    price: 9.99,
    priceYearly: 7.99,    // ~ -20% en annuel
    color: '#FF6B2C',
    gradient: 'linear-gradient(135deg, #FF6B2C, #FF3D00)',
    highlight: true,
    badge: 'POPULAIRE',
    features: [
      { text: '80 scans / mois',                        included: true },
      { text: 'Jusqu\'à 25 000 images par scan',        included: true },
      { text: 'Suppression intelligente (auto-select)', included: true },
      { text: 'Export CSV des résultats',               included: true },
      { text: 'Historique 6 mois',                      included: true },
      { text: 'Support email sous 24h',                 included: true },
      { text: 'Auto-clean planifié',                    included: false },
    ],
    cta: 'Passer Premium',
  },
  {
    key: 'pro',
    label: 'Pro',
    tagline: 'Power users',
    price: 19.99,
    priceYearly: 16.99,
    color: '#7C4DFF',
    gradient: 'linear-gradient(135deg, #7C4DFF, #5F36DB)',
    features: [
      { text: 'Scans illimités',                        included: true },
      { text: 'Jusqu\'à 100 000 images / scan',         included: true },
      { text: 'Scan en batch (file d\'attente)',        included: true },
      { text: 'Auto-clean planifié (hebdo / mensuel)',  included: true },
      { text: 'Sauvegarde cloud des résultats',         included: true },
      { text: 'Historique illimité',                    included: true },
      { text: 'Support email prioritaire (4h)',         included: true },
    ],
    cta: 'Passer Pro',
  },
  {
    key: 'studio',
    label: 'Studio',
    tagline: 'Studios & équipes',
    price: 49,
    priceYearly: 41,
    color: '#0EA5E9',
    gradient: 'linear-gradient(135deg, #0EA5E9, #0369A1)',
    features: [
      { text: 'Tout du plan Pro',                       included: true },
      { text: 'Images illimitées par scan',             included: true },
      { text: 'Licence multi-postes (5)',               included: true },
      { text: 'API & ligne de commande',                included: true },
      { text: 'Tableau de bord équipe',                 included: true },
      { text: 'SLA 99,9% & onboarding dédié',           included: true },
      { text: 'Support téléphone 7j/7',                 included: true },
    ],
    cta: 'Contacter',
  },
]

/* ── Icons ─────────────────────────────────────────────────────────────── */
const Check = ({ color = '#22C55E' }) => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
    <polyline points="20 6 9 17 4 12" />
  </svg>
)
const Cross = () => (
  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="rgba(255,255,255,0.22)" strokeWidth="2.5" strokeLinecap="round">
    <line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>
  </svg>
)

/* ── FAQ ───────────────────────────────────────────────────────────────── */
const FAQ = [
  {
    q: "Puis-je changer de plan à tout moment ?",
    a: "Oui, vous pouvez upgrader ou downgrader à tout moment. Les changements sont au prorata sur votre prochaine facture.",
  },
  {
    q: "Qu'arrive-t-il si je dépasse ma limite mensuelle ?",
    a: "Le scan sera bloqué jusqu'au renouvellement (1er du mois) ou jusqu'à votre passage à un plan supérieur. Aucune surcharge surprise.",
  },
  {
    q: "Mes données restent-elles privées ?",
    a: "Oui, 100%. Ekynor analyse vos images en local sur votre PC. Aucune photo n'est jamais envoyée vers nos serveurs.",
  },
  {
    q: "Comment puis-je annuler mon abonnement ?",
    a: "Depuis la page Abonnement, en un clic via le portail Stripe. Aucun engagement, aucune question.",
  },
]

function FAQItem({ q, a }) {
  const [open, setOpen] = useState(false)
  return (
    <div style={{
      background: 'var(--surface)', border: '1px solid var(--border)',
      borderRadius: 12, overflow: 'hidden',
    }}>
      <button
        onClick={() => setOpen(v => !v)}
        style={{
          width: '100%', padding: '1.1rem 1.25rem',
          background: 'none', border: 'none', cursor: 'pointer',
          display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12,
          color: '#fff', fontSize: '.9375rem', fontWeight: 600, textAlign: 'left',
          fontFamily: 'Inter, sans-serif',
        }}
      >
        {q}
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" style={{ transform: open ? 'rotate(180deg)' : 'none', transition: 'transform .2s', color: 'rgba(255,255,255,0.5)', flexShrink: 0 }}>
          <polyline points="6 9 12 15 18 9" />
        </svg>
      </button>
      {open && (
        <div style={{ padding: '0 1.25rem 1.125rem', fontSize: '.875rem', color: 'rgba(255,255,255,0.55)', lineHeight: 1.6 }}>
          {a}
        </div>
      )}
    </div>
  )
}

/* ── Page ──────────────────────────────────────────────────────────────── */
export default function PricingPage() {
  const navigate = useNavigate()
  const token = useAuthStore((s) => s.token)
  const [billing, setBilling] = useState('monthly') // monthly | yearly

  const { data: planData } = useQuery({
    queryKey: ['plan'],
    queryFn: getPlan,
    enabled: !!token,
  })

  const checkoutMutation = useMutation({
    mutationFn: (plan) => createCheckout(plan),
    onSuccess: (data) => { window.location.href = data.url },
  })

  function handleCta(planKey) {
    if (!token) { navigate('/register'); return }
    if (planKey === 'starter') return
    if (planKey === 'studio') {
      // Studio = vente concertée → mailto pour l'instant
      window.location.href = 'mailto:hello@ekynor.com?subject=Plan%20Studio%20Ekynor'
      return
    }
    checkoutMutation.mutate(planKey)
  }

  // Normaliser le plan courant (free → starter, enterprise → studio)
  const rawPlan = planData?.plan ?? 'starter'
  const currentPlan = { free: 'starter', enterprise: 'studio' }[rawPlan] || rawPlan

  return (
    <div style={{ maxWidth: 1180, margin: '0 auto', padding: '2.5rem 1rem 4rem' }}>

      {/* ── Hero ── */}
      <div style={{ textAlign: 'center', marginBottom: '2.5rem' }}>
        <div style={{
          display: 'inline-flex', alignItems: 'center', gap: 7,
          padding: '.32rem .8rem', borderRadius: 999,
          background: 'rgba(255,107,44,0.1)', border: '1px solid rgba(255,107,44,0.25)',
          fontSize: '.72rem', fontWeight: 800, color: '#FF6B2C',
          letterSpacing: '.1em', textTransform: 'uppercase',
          marginBottom: 16,
        }}>
          <svg width="11" height="11" viewBox="0 0 24 24" fill="currentColor"><polygon points="12 2 15 8.5 22 9.5 17 14.5 18 22 12 18.5 6 22 7 14.5 2 9.5 9 8.5 12 2"/></svg>
          Tarifs Ekynor
        </div>
        <h1 style={{
          margin: 0, fontSize: '2.5rem', fontWeight: 900, letterSpacing: '-.035em', lineHeight: 1.1,
          background: 'linear-gradient(135deg, #fff 30%, rgba(255,255,255,0.55) 100%)',
          WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent',
        }}>
          Un plan pour chaque besoin.
        </h1>
        <p style={{ margin: '14px auto 0', fontSize: '1.0625rem', color: 'rgba(255,255,255,0.5)', maxWidth: 540, lineHeight: 1.5 }}>
          Du particulier curieux au studio pro. Sans engagement. Annulable en un clic.
        </p>

        {/* ── Monthly / Yearly toggle ── */}
        <div style={{
          display: 'inline-flex', marginTop: 26,
          padding: 4, borderRadius: 999,
          background: 'var(--surface)', border: '1px solid var(--border)',
          gap: 2,
        }}>
          {['monthly', 'yearly'].map(opt => {
            const isActive = billing === opt
            return (
              <button
                key={opt}
                onClick={() => setBilling(opt)}
                style={{
                  padding: '.5rem 1.25rem', borderRadius: 999,
                  background: isActive ? 'linear-gradient(135deg, #FF6B2C, #FF3D00)' : 'transparent',
                  color: isActive ? '#fff' : 'rgba(255,255,255,0.55)',
                  border: 'none', cursor: 'pointer',
                  fontSize: '.875rem', fontWeight: 700, fontFamily: 'Inter, sans-serif',
                  boxShadow: isActive ? '0 4px 14px rgba(255,107,44,0.32)' : 'none',
                  display: 'inline-flex', alignItems: 'center', gap: 7,
                  transition: 'all .2s',
                }}
              >
                {opt === 'monthly' ? 'Mensuel' : 'Annuel'}
                {opt === 'yearly' && (
                  <span style={{
                    fontSize: '.7rem', fontWeight: 800,
                    padding: '1px 7px', borderRadius: 6,
                    background: isActive ? 'rgba(255,255,255,0.22)' : 'rgba(34,197,94,0.15)',
                    color: isActive ? '#fff' : '#22C55E',
                    letterSpacing: '.04em',
                  }}>
                    -20%
                  </span>
                )}
              </button>
            )
          })}
        </div>
      </div>

      {/* ── Plans grid ── */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(248px, 1fr))', gap: 18, marginBottom: '4rem' }}>
        {PLANS.map((plan) => {
          const isCurrent = currentPlan === plan.key
          const price = billing === 'yearly' ? plan.priceYearly : plan.price
          const isHighlight = plan.highlight

          return (
            <div
              key={plan.key}
              style={{
                position: 'relative',
                background: isHighlight
                  ? 'linear-gradient(180deg, rgba(255,107,44,0.06) 0%, var(--surface) 60%)'
                  : 'var(--surface)',
                border: isHighlight
                  ? '1.5px solid rgba(255,107,44,0.45)'
                  : isCurrent
                  ? '1.5px solid rgba(34,197,94,0.45)'
                  : '1px solid var(--border)',
                borderRadius: 18,
                padding: '1.75rem 1.5rem',
                display: 'flex', flexDirection: 'column',
                boxShadow: isHighlight ? '0 30px 60px -25px rgba(255,107,44,0.4)' : 'none',
                transform: isHighlight ? 'translateY(-4px)' : 'none',
                transition: 'transform .25s',
              }}
            >
              {/* Badge popular */}
              {isHighlight && (
                <div style={{
                  position: 'absolute', top: -13, left: '50%', transform: 'translateX(-50%)',
                  padding: '4px 12px', borderRadius: 999,
                  background: 'linear-gradient(135deg, #FF6B2C, #FF3D00)',
                  color: '#fff', fontSize: '.65rem', fontWeight: 800,
                  letterSpacing: '.12em',
                  boxShadow: '0 6px 16px rgba(255,107,44,0.4)',
                }}>
                  {plan.badge}
                </div>
              )}

              {/* Badge current */}
              {isCurrent && !isHighlight && (
                <div style={{
                  position: 'absolute', top: -13, left: '50%', transform: 'translateX(-50%)',
                  padding: '4px 12px', borderRadius: 999,
                  background: '#22C55E', color: '#fff', fontSize: '.65rem', fontWeight: 800,
                  letterSpacing: '.12em',
                }}>
                  PLAN ACTUEL
                </div>
              )}

              {/* Plan name */}
              <div style={{ marginBottom: 18 }}>
                <div style={{
                  fontSize: '.72rem', fontWeight: 800, letterSpacing: '.12em',
                  textTransform: 'uppercase', color: plan.color, marginBottom: 4,
                }}>
                  {plan.label}
                </div>
                <div style={{ fontSize: '.875rem', color: 'rgba(255,255,255,0.42)' }}>
                  {plan.tagline}
                </div>
              </div>

              {/* Price */}
              <div style={{ marginBottom: 22 }}>
                <div style={{ display: 'flex', alignItems: 'baseline', gap: 5 }}>
                  <span style={{
                    fontSize: '2.5rem', fontWeight: 900, letterSpacing: '-.03em',
                    color: '#fff', lineHeight: 1,
                  }}>
                    {price === 0 ? 'Gratuit' : `${price.toFixed(2).replace('.00', '').replace('.', ',')}€`}
                  </span>
                  {price > 0 && (
                    <span style={{ fontSize: '.875rem', color: 'rgba(255,255,255,0.4)' }}>
                      / mois
                    </span>
                  )}
                </div>
                {billing === 'yearly' && plan.price > 0 && (
                  <div style={{ fontSize: '.75rem', color: 'rgba(255,255,255,0.35)', marginTop: 4 }}>
                    soit {(plan.priceYearly * 12).toFixed(0)}€/an, facturé annuellement
                  </div>
                )}
                {price === 0 && (
                  <div style={{ fontSize: '.75rem', color: 'rgba(255,255,255,0.35)', marginTop: 4 }}>
                    Pour toujours
                  </div>
                )}
              </div>

              {/* Features */}
              <ul style={{
                listStyle: 'none', padding: 0, margin: '0 0 22px',
                display: 'flex', flexDirection: 'column', gap: 10, flex: 1,
              }}>
                {plan.features.map((f, i) => (
                  <li key={i} style={{
                    display: 'flex', alignItems: 'flex-start', gap: 9,
                    fontSize: '.8125rem', lineHeight: 1.45,
                    color: f.included ? 'rgba(255,255,255,0.85)' : 'rgba(255,255,255,0.32)',
                  }}>
                    <span style={{ flexShrink: 0, marginTop: 4 }}>
                      {f.included ? <Check color={plan.color} /> : <Cross />}
                    </span>
                    <span style={{ textDecoration: f.included ? 'none' : 'line-through' }}>
                      {f.text}
                    </span>
                  </li>
                ))}
              </ul>

              {/* CTA */}
              <button
                onClick={() => handleCta(plan.key)}
                disabled={isCurrent || checkoutMutation.isPending}
                style={{
                  width: '100%', padding: '.75rem', borderRadius: 11,
                  background: isHighlight
                    ? plan.gradient
                    : isCurrent
                    ? 'rgba(255,255,255,0.05)'
                    : 'rgba(255,255,255,0.06)',
                  color: isHighlight ? '#fff' : isCurrent ? 'rgba(255,255,255,0.5)' : '#fff',
                  border: isHighlight ? 'none' : `1px solid ${isCurrent ? 'var(--border)' : 'rgba(255,255,255,0.12)'}`,
                  fontSize: '.9375rem', fontWeight: 700, cursor: isCurrent ? 'default' : 'pointer',
                  fontFamily: 'Inter, sans-serif',
                  boxShadow: isHighlight ? '0 8px 24px rgba(255,107,44,0.3)' : 'none',
                  opacity: isCurrent ? 0.7 : 1,
                  transition: 'all .15s',
                }}
              >
                {isCurrent ? 'Plan actuel' : checkoutMutation.isPending ? 'Redirection…' : plan.cta}
              </button>
            </div>
          )
        })}
      </div>

      {/* ── Reassurance row ── */}
      <div style={{
        display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 16,
        marginBottom: '3.5rem',
      }}>
        {[
          { icon: <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>, title: '100% local', text: 'Vos photos restent sur votre PC, jamais sur nos serveurs.' },
          { icon: <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M21 12a9 9 0 1 1-6.219-8.56"/><polyline points="22 4 12 14.01 9 11.01"/></svg>, title: 'Sans engagement', text: 'Annulez en un clic, à tout moment, sans question.' },
          { icon: <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="1" y="4" width="22" height="16" rx="2"/><line x1="1" y1="10" x2="23" y2="10"/></svg>, title: 'Paiement sécurisé', text: 'Stripe. Cartes, Apple Pay, Google Pay, SEPA.' },
        ].map((card, i) => (
          <div key={i} style={{
            padding: '1.25rem 1.25rem',
            background: 'var(--surface)', border: '1px solid var(--border)',
            borderRadius: 14,
            display: 'flex', alignItems: 'flex-start', gap: 13,
          }}>
            <div style={{
              width: 42, height: 42, borderRadius: 11, flexShrink: 0,
              background: 'rgba(255,107,44,0.1)', color: '#FF6B2C',
              border: '1px solid rgba(255,107,44,0.22)',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
            }}>
              {card.icon}
            </div>
            <div>
              <p style={{ margin: '0 0 4px', fontSize: '.9375rem', fontWeight: 700, color: '#fff' }}>{card.title}</p>
              <p style={{ margin: 0, fontSize: '.8125rem', color: 'rgba(255,255,255,0.5)', lineHeight: 1.45 }}>{card.text}</p>
            </div>
          </div>
        ))}
      </div>

      {/* ── FAQ ── */}
      <div>
        <h2 style={{ margin: '0 0 18px', fontSize: '1.25rem', fontWeight: 800, color: '#fff', letterSpacing: '-.02em', textAlign: 'center' }}>
          Questions fréquentes
        </h2>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10, maxWidth: 720, margin: '0 auto' }}>
          {FAQ.map((item, i) => <FAQItem key={i} {...item} />)}
        </div>
      </div>

      {checkoutMutation.isError && (
        <p style={{ textAlign: 'center', marginTop: '1.5rem', color: '#EF4444', fontSize: '.875rem' }}>
          {checkoutMutation.error?.message}
        </p>
      )}
    </div>
  )
}
