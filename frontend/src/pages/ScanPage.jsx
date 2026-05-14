import { useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import ProgressBar from '../components/ProgressBar'
import { useJobWebSocket } from '../hooks/useWebSocket'
import { useJobStatus } from '../hooks/useJobStatus'
import useScanStore from '../store/scanStore'

const STATUS_META = {
  pending: { color: '#F59E0B', bg: 'rgba(245,158,11,0.12)', label: 'En attente' },
  running: { color: '#818CF8', bg: 'rgba(129,140,248,0.12)', label: 'En cours' },
  done:    { color: '#22C55E', bg: 'rgba(34,197,94,0.12)',   label: 'Terminé' },
  failed:  { color: '#EF4444', bg: 'rgba(239,68,68,0.12)',   label: 'Échoué' },
}

/* ── Empty state when no scan is active ────────────────────────────────── */
function IdleState({ onStart }) {
  return (
    <div style={{
      display: 'flex', flexDirection: 'column', alignItems: 'center',
      justifyContent: 'center', minHeight: 480, textAlign: 'center', gap: 24,
    }}>
      <div style={{
        width: 96, height: 96, borderRadius: 28,
        background: 'radial-gradient(circle, rgba(255,107,44,0.18) 0%, rgba(255,107,44,0.04) 70%)',
        border: '1px solid rgba(255,107,44,0.22)',
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        color: '#FF6B2C',
        boxShadow: '0 0 60px -10px rgba(255,107,44,0.25)',
      }}>
        <svg width="42" height="42" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="11" cy="11" r="8"/><path d="m21 21-4.35-4.35"/>
        </svg>
      </div>
      <div style={{ maxWidth: 440 }}>
        <h2 style={{
          margin: '0 0 10px', fontSize: '1.5rem', fontWeight: 900,
          color: '#fff', letterSpacing: '-.025em',
        }}>
          En attente d'un nouveau scan
        </h2>
        <p style={{ margin: 0, fontSize: '1rem', color: 'rgba(255,255,255,0.5)', lineHeight: 1.55 }}>
          Lance un scan depuis le tableau de bord pour suivre sa progression en temps réel ici.
        </p>
      </div>
      <button
        onClick={onStart}
        style={{
          display: 'inline-flex', alignItems: 'center', gap: 8,
          padding: '.7rem 1.625rem', borderRadius: 11,
          background: 'linear-gradient(135deg, #FF6B2C, #FF3D00)',
          color: '#fff', border: 'none',
          fontSize: '.9375rem', fontWeight: 700, cursor: 'pointer', fontFamily: 'Inter, sans-serif',
          boxShadow: '0 6px 20px rgba(255,107,44,0.33)',
        }}
      >
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round">
          <line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/>
        </svg>
        Lancer un scan
      </button>
    </div>
  )
}

export default function ScanPage() {
  const navigate = useNavigate()
  const { currentJobId, scanDismissed, updateJobInHistory, dismissScanView } = useScanStore()

  // Si aucune session active OU si la session a été "consultée" (clic résultats /
  // annulation), on tombe en IdleState. /results continue de lire currentJobId
  // pour ses besoins propres.
  const isActiveView = !!currentJobId && !scanDismissed

  const { data: jobData } = useJobStatus(isActiveView ? currentJobId : null)
  const ws = useJobWebSocket(isActiveView ? currentJobId : null)

  const rawPercent = ws.connected ? ws.percent : (jobData?.progress?.percent ?? 0)
  const rawMessage = ws.connected ? ws.message : (jobData?.progress?.message ?? '')
  const status     = ws.connected ? ws.status  : (jobData?.status ?? 'pending')

  const percent = status === 'done' ? 100 : rawPercent
  const message = status === 'done'
    ? 'Analyse terminée'
    : status === 'failed'
    ? (rawMessage || 'Une erreur est survenue')
    : (rawMessage || 'Initialisation…')

  useEffect(() => {
    if (isActiveView && (status === 'done' || status === 'failed')) {
      updateJobInHistory(currentJobId, { status })
    }
  }, [status, currentJobId, isActiveView, updateJobInHistory])

  if (!isActiveView) {
    return <IdleState onStart={() => navigate('/')} />
  }

  const sc = STATUS_META[status] ?? STATUS_META.pending

  function handleSeeResults() {
    // L'user quitte la vue scan pour /results. On dismiss la vue scan AVANT
    // de naviguer : la prochaine fois qu'il revient sur /scan, il verra
    // "En attente d'un nouveau scan" — mais /results, qui lit aussi
    // currentJobId, conserve le contexte du job à afficher.
    dismissScanView()
    navigate('/results')
  }

  function handleAbandon() {
    dismissScanView()
    navigate('/')
  }

  return (
    <div style={{ maxWidth: 700, margin: '0 auto', padding: '1rem 0' }}>

      {/* ── Hero ── */}
      <div style={{ textAlign: 'center', marginBottom: '2.5rem' }}>
        <h1 style={{
          margin: 0, fontSize: '2rem', fontWeight: 900, letterSpacing: '-.03em',
          backgroundImage: status === 'done'
            ? 'linear-gradient(135deg,#22C55E,#16A34A)'
            : status === 'failed'
            ? 'linear-gradient(135deg,#EF4444,#DC2626)'
            : 'linear-gradient(135deg,#FF6B2C,#FF3D00)',
          WebkitBackgroundClip: 'text', backgroundClip: 'text',
          WebkitTextFillColor: 'transparent', color: 'transparent',
        }}>
          {status === 'done' ? 'Scan terminé' : status === 'failed' ? 'Scan échoué' : 'Scan en cours'}
        </h1>
        <p style={{ margin: '8px 0 0', fontSize: '.875rem', fontFamily: 'monospace', color: 'rgba(255,255,255,0.4)' }}>
          Job #{currentJobId.slice(0, 8)}
        </p>
      </div>

      {/* ── Card ── */}
      <div style={{
        background: 'var(--surface)',
        border: '1px solid var(--border)',
        borderRadius: 20, padding: '2rem',
        display: 'flex', flexDirection: 'column', gap: '1.5rem',
        boxShadow: '0 30px 60px -20px rgba(0,0,0,0.5)',
      }}>

        <ProgressBar percent={percent} message={message} status={status} />

        {/* Status row */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
            <span style={{
              width: 9, height: 9, borderRadius: '50%',
              background: ws.connected ? '#22c55e' : 'rgba(255,255,255,0.3)',
              display: 'inline-block',
              boxShadow: ws.connected ? '0 0 0 4px rgba(34,197,94,0.18)' : 'none',
              animation: ws.connected ? 'pulse 1.8s ease-in-out infinite' : 'none',
            }} />
            <span style={{ color: 'rgba(255,255,255,0.55)', fontSize: '.875rem' }}>
              {ws.connected ? 'Connecté en temps réel' : 'Actualisation automatique…'}
            </span>
          </div>
          <span style={{
            padding: '.3rem .8rem', borderRadius: 999,
            fontSize: '.8125rem', fontWeight: 700,
            background: sc.bg, color: sc.color,
          }}>
            {sc.label}
          </span>
        </div>

        {/* Percent large */}
        <div style={{ textAlign: 'center', padding: '0.5rem 0' }}>
          <span className={status === 'done' ? 'scan-pct scan-pct--done' : 'scan-pct scan-pct--active'}>
            {percent}
          </span>
          <span style={{ fontSize: '1.5rem', fontWeight: 700, color: 'rgba(255,255,255,0.35)', marginLeft: 6 }}>%</span>
        </div>

        {status === 'done' && (
          <button
            onClick={handleSeeResults}
            style={{
              width: '100%', padding: '.85rem', fontSize: '1rem', fontWeight: 700,
              borderRadius: 11, border: 'none',
              background: 'linear-gradient(135deg, #22C55E, #16A34A)',
              color: '#fff', cursor: 'pointer', fontFamily: 'Inter, sans-serif',
              boxShadow: '0 6px 22px rgba(34,197,94,0.32)',
              display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 8,
            }}
          >
            <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
              <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/>
              <circle cx="12" cy="12" r="3"/>
            </svg>
            Voir les résultats
          </button>
        )}

        {status === 'failed' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div style={{ background: 'rgba(239,68,68,0.08)', border: '1px solid rgba(239,68,68,0.22)', borderRadius: 11, padding: '0.875rem 1rem', fontSize: '.9375rem', color: '#EF4444', whiteSpace: 'pre-line', fontFamily: 'Inter, sans-serif', lineHeight: 1.5 }}>
              {jobData?.error ?? 'Une erreur est survenue lors du scan.'}
            </div>
            <button onClick={handleAbandon} className="btn btn-ghost" style={{ width: '100%' }}>
              Retour au tableau de bord
            </button>
          </div>
        )}

        {(status === 'pending' || status === 'running') && (
          <button onClick={handleAbandon} className="btn btn-ghost" style={{ width: '100%' }}>
            Annuler
          </button>
        )}
      </div>

      <style>{`
        @keyframes pulse { 0%,100% { opacity: 1 } 50% { opacity: .55 } }
        .scan-pct {
          display: inline-block;
          font-size: 4rem;
          font-weight: 900;
          letter-spacing: -.045em;
          line-height: 1;
          -webkit-background-clip: text !important;
          background-clip: text !important;
          -webkit-text-fill-color: transparent !important;
          color: transparent !important;
        }
        .scan-pct--done  { background: linear-gradient(135deg, #22C55E, #16A34A); }
        .scan-pct--active { background: linear-gradient(135deg, #FF6B2C, #FF3D00); }
      `}</style>
    </div>
  )
}
