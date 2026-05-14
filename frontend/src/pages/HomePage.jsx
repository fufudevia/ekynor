import { useState, useMemo } from 'react'
import { useNavigate } from 'react-router-dom'
import { useQuery, useMutation } from '@tanstack/react-query'
import { listJobs, createScan, getHealth } from '../api/jobs'
import ScanForm from '../components/ScanForm'
import useScanStore from '../store/scanStore'
import useAuthStore from '../store/authStore'

/* ── Bar chart (HTML/CSS) ────────────────────────────────────────────────── */
function BarChart({ data }) {
  const max = Math.max(...data.map(d => d.value), 1)

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
      <div style={{ display: 'flex', alignItems: 'flex-end', gap: 8, height: 80 }}>
        {data.map((d, i) => {
          const pct = d.value > 0 ? Math.max((d.value / max) * 100, 14) : 0
          const isActive = d.value > 0
          return (
            <div
              key={i}
              style={{ flex: 1, height: '100%', display: 'flex', flexDirection: 'column', justifyContent: 'flex-end', position: 'relative' }}
              title={isActive ? `${d.value} scan${d.value > 1 ? 's' : ''}` : undefined}
            >
              <div style={{
                position: 'absolute', inset: 0, borderRadius: 7,
                background: 'rgba(255,255,255,0.035)',
              }} />
              {isActive && (
                <div style={{
                  height: `${pct}%`, borderRadius: 7, position: 'relative', zIndex: 1,
                  background: 'linear-gradient(180deg, #FF6B2C 0%, rgba(255,61,0,0.55) 100%)',
                  boxShadow: '0 2px 14px rgba(255,107,44,0.32)',
                  transition: 'height .45s cubic-bezier(.4,0,.2,1)',
                }} />
              )}
              {isActive && (
                <div style={{
                  position: 'absolute', top: -19, left: 0, right: 0,
                  textAlign: 'center', fontSize: '.7rem', fontWeight: 800,
                  color: 'rgba(255,255,255,0.78)', letterSpacing: '-.01em',
                }}>
                  {d.value}
                </div>
              )}
            </div>
          )
        })}
      </div>
      <div style={{ height: 1, background: 'rgba(255,255,255,0.06)', margin: '0 0 2px' }} />
      <div style={{ display: 'flex', gap: 8 }}>
        {data.map((d, i) => (
          <div key={i} style={{
            flex: 1, textAlign: 'center',
            fontSize: '.72rem', letterSpacing: '.04em',
            color: d.value > 0 ? 'rgba(255,255,255,0.65)' : 'rgba(255,255,255,0.25)',
            fontWeight: d.value > 0 ? 700 : 500, textTransform: 'capitalize',
          }}>
            {d.label}
          </div>
        ))}
      </div>
    </div>
  )
}

/* ── SVG Donut chart ────────────────────────────────────────────────────── */
function DonutChart({ segments }) {
  const realTotal = segments.reduce((s, g) => s + g.value, 0)
  const total = realTotal || 1
  const r = 46, cx = 58, cy = 58, circ = 2 * Math.PI * r
  let acc = 0

  return (
    <svg width={116} height={116} viewBox="0 0 116 116">
      <circle cx={cx} cy={cy} r={r} fill="none"
        stroke="rgba(255,255,255,0.06)" strokeWidth={12} />
      {segments.map((seg, i) => {
        if (seg.value === 0) return null
        const portion = seg.value / total
        const dash = circ * portion
        const offset = circ * (1 - acc)
        acc += portion
        return (
          <circle key={i} cx={cx} cy={cy} r={r} fill="none"
            stroke={seg.color} strokeWidth={12}
            strokeDasharray={`${dash} ${circ - dash}`}
            strokeDashoffset={offset}
            transform={`rotate(-90 ${cx} ${cy})`}
            strokeLinecap="round"
          />
        )
      })}
      <text x={cx} y={cy + 2} textAnchor="middle" dominantBaseline="middle"
        fill="#fff" fontSize={30} fontWeight={900} fontFamily="Inter, sans-serif"
        letterSpacing="-0.03em">
        {realTotal}
      </text>
      <text x={cx} y={cy + 24} textAnchor="middle"
        fill="rgba(255,255,255,0.32)" fontSize={9.5} letterSpacing="1.2"
        fontFamily="Inter, sans-serif" fontWeight={700}>
        SCANS
      </text>
    </svg>
  )
}

/* ── Stat card ───────────────────────────────────────────────────────────── */
function StatCard({ icon, label, value, sub, color }) {
  return (
    <div style={{
      background: 'var(--surface)',
      border: '1px solid var(--border)',
      borderRadius: 16,
      padding: '1.25rem 1.375rem',
      display: 'flex', alignItems: 'flex-start', gap: 14,
      transition: 'border-color .2s, transform .2s',
    }}
      onMouseEnter={e => { e.currentTarget.style.borderColor = `${color}40` }}
      onMouseLeave={e => { e.currentTarget.style.borderColor = 'var(--border)' }}
    >
      <div style={{
        width: 46, height: 46, borderRadius: 13, flexShrink: 0,
        background: `${color}1A`,
        border: `1px solid ${color}33`,
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        color,
      }}>
        {icon}
      </div>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ fontSize: '1.75rem', fontWeight: 800, color: '#fff', lineHeight: 1, letterSpacing: '-.025em' }}>
          {value}
        </div>
        <div style={{ fontSize: '.875rem', color: 'rgba(255,255,255,0.55)', marginTop: 6, fontWeight: 500 }}>
          {label}
        </div>
        {sub && (
          <div style={{ fontSize: '.78rem', color: 'rgba(255,255,255,0.3)', marginTop: 3 }}>{sub}</div>
        )}
      </div>
    </div>
  )
}

/* ── Status meta ─────────────────────────────────────────────────────────── */
const STATUS = {
  pending: { label: 'En attente', color: '#F59E0B', bg: 'rgba(245,158,11,0.12)' },
  running: { label: 'En cours',   color: '#818CF8', bg: 'rgba(129,140,248,0.12)' },
  done:    { label: 'Terminé',    color: '#22C55E', bg: 'rgba(34,197,94,0.12)'   },
  failed:  { label: 'Échoué',     color: '#EF4444', bg: 'rgba(239,68,68,0.12)'   },
}

function fmtDate(iso) {
  if (!iso) return '—'
  return new Date(iso).toLocaleString('fr-FR', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })
}

/* ── Icons (inline SVG) ─────────────────────────────────────────────────── */
const ScanIco  = () => <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.35-4.35"/></svg>
const CheckIco = () => <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polyline points="20 6 9 17 4 12"/></svg>
const LayIco   = () => <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polygon points="12 2 2 7 12 12 22 7 12 2"/><polyline points="2 17 12 22 22 17"/><polyline points="2 12 12 17 22 12"/></svg>
const CalIco   = () => <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>
const PlusIco  = () => <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>
const FolderIco = () => <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"/></svg>

function baseName(path) {
  return path.replace(/[/\\]+$/, '').split(/[/\\]/).filter(Boolean).pop() || path
}

/* ── Dashboard ───────────────────────────────────────────────────────────── */
export default function HomePage() {
  const navigate = useNavigate()
  const { user } = useAuthStore()
  const { directories, config, setCurrentJob, viewJobResults } = useScanStore()
  const [showForm, setShowForm] = useState(false)
  const [scanError, setScanError] = useState(null)
  const [hidePaths, setHidePaths] = useState(false)

  const { data, isLoading } = useQuery({
    queryKey: ['jobs'],
    queryFn: () => listJobs({ limit: 50 }),
    staleTime: 30_000,
  })

  const mutation = useMutation({
    mutationFn: async () => {
      const health = await getHealth()
      if (health.status !== 'ok') {
        const badServices = Object.entries(health.services ?? {})
          .filter(([, v]) => v !== 'ok')
          .map(([k, v]) => `${k}: ${v}`)
          .join(', ')
        throw Object.assign(
          new Error(`Services indisponibles — ${badServices || 'backend dégradé'}.`),
          { status: 'preflight' }
        )
      }
      return createScan(directories, config)
    },
    onSuccess: (d) => {
      setScanError(null)
      setCurrentJob(d.job_id)
      navigate('/scan')
    },
    onError: (err) => {
      setScanError(err?.message ?? 'Erreur inconnue')
    },
  })

  const jobs = data?.jobs ?? []

  const stats = useMemo(() => {
    const now = new Date()
    const monthKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`
    const done = jobs.filter(j => j.status === 'done').length
    const total = jobs.length
    return {
      total,
      done,
      groups: jobs.reduce((s, j) => s + (j.total_groups ?? 0), 0),
      thisMonth: jobs.filter(j => j.created_at?.startsWith(monthKey)).length,
      rate: total ? Math.round((done / total) * 100) : 0,
    }
  }, [jobs])

  const last7 = useMemo(() => Array.from({ length: 7 }, (_, i) => {
    const d = new Date()
    d.setDate(d.getDate() - (6 - i))
    const dateStr = d.toISOString().slice(0, 10)
    const label = d.toLocaleDateString('fr-FR', { weekday: 'short' }).replace('.', '').slice(0, 3)
    return { label, value: jobs.filter(j => j.created_at?.slice(0, 10) === dateStr).length }
  }), [jobs])

  const donut = useMemo(() => [
    { label: 'Terminés', value: jobs.filter(j => j.status === 'done').length,    color: '#22C55E' },
    { label: 'Échoués',  value: jobs.filter(j => j.status === 'failed').length,  color: '#EF4444' },
    { label: 'Actifs',   value: jobs.filter(j => ['pending','running'].includes(j.status)).length, color: '#F59E0B' },
  ], [jobs])

  const recentJobs = jobs.slice(0, 7)
  const isGuest = user?.email === 'guest@ekynor.dev'
  const greeting = isGuest ? 'Invité' : (user?.email?.split('@')[0] ?? '')

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 22 }}>

      {/* ── Header ── */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12 }}>
        <div>
          <h1 style={{ margin: 0, fontSize: '1.625rem', fontWeight: 900, color: '#fff', letterSpacing: '-.03em' }}>
            Bonjour, <span style={{
              background: 'linear-gradient(135deg, #FF6B2C, #FF3D00)',
              WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent',
            }}>{greeting}</span>
          </h1>
          <p style={{ margin: '5px 0 0', fontSize: '.875rem', color: 'rgba(255,255,255,0.45)' }}>
            {new Date().toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}
          </p>
        </div>
        <button
          onClick={() => setShowForm(v => !v)}
          style={{
            display: 'flex', alignItems: 'center', gap: 7,
            padding: '.68rem 1.35rem', borderRadius: 11,
            background: showForm ? 'rgba(255,107,44,0.13)' : 'linear-gradient(135deg, #FF6B2C, #FF3D00)',
            color: showForm ? '#FF6B2C' : '#fff',
            fontWeight: 700, fontSize: '.9375rem', cursor: 'pointer', fontFamily: 'Inter, sans-serif',
            boxShadow: showForm ? 'none' : '0 6px 20px rgba(255,107,44,0.33)',
            border: showForm ? '1px solid rgba(255,107,44,0.35)' : 'none',
            transition: 'all .2s',
          }}
        >
          <PlusIco />
          {showForm ? 'Fermer' : 'Nouveau scan'}
        </button>
      </div>

      {/* ── Scan form panel ── */}
      {showForm && (
        <div style={{
          background: 'var(--surface)',
          border: '1px solid rgba(255,107,44,0.22)',
          borderRadius: 18, padding: '1.75rem',
          boxShadow: '0 0 0 1px rgba(255,107,44,0.07) inset, 0 12px 40px -10px rgba(255,107,44,0.18)',
        }}>
          <p style={{ margin: '0 0 1.25rem', fontSize: '1rem', fontWeight: 700, color: '#fff' }}>
            Configurer le scan
          </p>
          {scanError && (
            <div style={{
              marginBottom: '1.25rem',
              padding: '.875rem 1rem',
              borderRadius: 10,
              background: 'rgba(239,68,68,0.08)',
              border: '1px solid rgba(239,68,68,0.25)',
              color: '#EF4444',
              fontSize: '.9375rem',
              display: 'flex', alignItems: 'flex-start', gap: 10,
            }}>
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0, marginTop: 1 }}>
                <circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/>
              </svg>
              <span style={{ lineHeight: 1.45 }}>{String(scanError)}</span>
            </div>
          )}
          <ScanForm onLaunch={() => { setScanError(null); mutation.mutate() }} loading={mutation.isPending} />
        </div>
      )}

      {/* ── Stat cards ── */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 16 }}>
        <StatCard icon={<ScanIco />}  label="Total scans"     value={isLoading ? '…' : stats.total}     sub="depuis le début"         color="#FF6B2C" />
        <StatCard icon={<CheckIco />} label="Scans terminés"  value={isLoading ? '…' : stats.done}      sub={`${stats.rate}% de réussite`} color="#22C55E" />
        <StatCard icon={<LayIco />}   label="Groupes trouvés" value={isLoading ? '…' : stats.groups}    sub="doublons détectés"       color="#7C4DFF" />
        <StatCard icon={<CalIco />}   label="Ce mois-ci"      value={isLoading ? '…' : stats.thisMonth} sub="scans ce mois"          color="#0EA5E9" />
      </div>

      {/* ── Charts row ── */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 280px', gap: 16 }}>

        <div style={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 16, padding: '1.375rem 1.5rem 1.25rem' }}>
          <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: '1.25rem' }}>
            <div>
              <div style={{ fontSize: '.9375rem', fontWeight: 700, color: '#fff' }}>Activité — 7 jours</div>
              <div style={{ fontSize: '.8rem', color: 'rgba(255,255,255,0.35)', marginTop: 3 }}>Scans lancés par jour</div>
            </div>
            <div style={{ fontSize: '.7rem', fontWeight: 700, padding: '.22rem .7rem', borderRadius: 999, background: 'rgba(255,107,44,0.1)', color: '#FF6B2C', border: '1px solid rgba(255,107,44,0.2)', letterSpacing: '.05em' }}>
              7J
            </div>
          </div>
          <BarChart data={last7} />
        </div>

        <div style={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 16, padding: '1.375rem 1.5rem', display: 'flex', flexDirection: 'column' }}>
          <div style={{ fontSize: '.9375rem', fontWeight: 700, color: '#fff', marginBottom: '1rem' }}>Répartition</div>
          <div style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 16 }}>
            <DonutChart segments={donut} />
            <div style={{ width: '100%', display: 'flex', flexDirection: 'column', gap: 9 }}>
              {donut.map(seg => (
                <div key={seg.label} style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
                  <div style={{ width: 8, height: 8, borderRadius: '50%', background: seg.color, flexShrink: 0, boxShadow: `0 0 8px ${seg.color}66` }} />
                  <span style={{ fontSize: '.875rem', color: 'rgba(255,255,255,0.55)', flex: 1 }}>{seg.label}</span>
                  <span style={{ fontSize: '.9375rem', fontWeight: 800, color: '#fff' }}>{seg.value}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* ── Recent jobs table ── */}
      <div style={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 16, overflow: 'hidden' }}>

        <div style={{
          padding: '1.125rem 1.5rem',
          borderBottom: '1px solid var(--border)',
          display: 'flex', alignItems: 'center', justifyContent: 'space-between',
        }}>
          <div style={{ fontSize: '.9375rem', fontWeight: 700, color: '#fff' }}>Activité récente</div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <button
              onClick={() => setHidePaths(v => !v)}
              title={hidePaths ? 'Afficher les chemins' : 'Masquer les chemins'}
              style={{ background: 'none', border: 'none', cursor: 'pointer', color: hidePaths ? '#FF6B2C' : 'rgba(255,255,255,0.3)', padding: '2px 3px', display: 'flex', transition: 'color .15s' }}
              onMouseEnter={e => e.currentTarget.style.color = hidePaths ? '#FF6B2C' : 'rgba(255,255,255,0.6)'}
              onMouseLeave={e => e.currentTarget.style.color = hidePaths ? '#FF6B2C' : 'rgba(255,255,255,0.3)'}
            >
              {hidePaths ? (
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94"/>
                  <path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19"/>
                  <line x1="1" y1="1" x2="23" y2="23"/>
                </svg>
              ) : (
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/>
                  <circle cx="12" cy="12" r="3"/>
                </svg>
              )}
            </button>
            <button
              onClick={() => navigate('/history')}
              style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#FF6B2C', fontSize: '.875rem', fontWeight: 600, fontFamily: 'Inter, sans-serif', padding: 0 }}
            >
              Voir tout →
            </button>
          </div>
        </div>

        {isLoading ? (
          <div style={{ padding: '3rem', textAlign: 'center', color: 'rgba(255,255,255,0.3)', fontSize: '.9375rem' }}>
            Chargement…
          </div>
        ) : recentJobs.length === 0 ? (
          <div style={{ padding: '3.5rem 2rem', textAlign: 'center' }}>
            <div style={{ display:'flex', justifyContent:'center', marginBottom:18 }}>
              <div style={{ width:62,height:62,borderRadius:18,background:'rgba(255,107,44,0.09)',border:'1px solid rgba(255,107,44,0.2)',display:'flex',alignItems:'center',justifyContent:'center',color:'#FF6B2C' }}>
                <FolderIco />
              </div>
            </div>
            <h3 style={{ color: '#fff', fontSize: '1.0625rem', fontWeight: 800, margin: '0 0 6px', letterSpacing: '-.01em' }}>
              Aucun scan pour l'instant
            </h3>
            <p style={{ color: 'rgba(255,255,255,0.42)', fontSize: '.9375rem', margin: '0 0 20px', maxWidth: 360, marginLeft: 'auto', marginRight: 'auto' }}>
              Lancez votre premier scan pour détecter les doublons dans vos dossiers locaux.
            </p>
            <button
              onClick={() => setShowForm(true)}
              style={{ padding: '.65rem 1.5rem', borderRadius: 10, border: 'none', background: 'linear-gradient(135deg, #FF6B2C, #FF3D00)', color: '#fff', fontSize: '.9375rem', fontWeight: 700, cursor: 'pointer', fontFamily: 'Inter, sans-serif', boxShadow: '0 6px 20px rgba(255,107,44,0.32)' }}
            >
              Lancer mon premier scan
            </button>
          </div>
        ) : (
          <table style={{ width: '100%', borderCollapse: 'collapse' }}>
            <thead>
              <tr style={{ background: 'rgba(255,255,255,0.02)' }}>
                {['Job', 'Dossier', 'Statut', 'Date', 'Groupes'].map(h => (
                  <th key={h} style={{ padding: '.6rem 1.5rem', textAlign: 'left', fontSize: '.7rem', fontWeight: 700, color: 'rgba(255,255,255,0.3)', letterSpacing: '.1em', textTransform: 'uppercase' }}>
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {recentJobs.map((job, idx) => {
                const meta = STATUS[job.status] ?? STATUS.pending
                const dirs = Array.isArray(job.directories) ? job.directories : []
                return (
                  <tr
                    key={job.id}
                    onClick={() => {
                      if (job.status === 'done') {
                        viewJobResults(job.id)
                        navigate('/results')
                      } else {
                        setCurrentJob(job.id)
                        navigate('/scan')
                      }
                    }}
                    style={{ cursor: 'pointer', borderTop: idx > 0 ? '1px solid var(--border)' : 'none', transition: 'background .12s' }}
                    onMouseEnter={e => e.currentTarget.style.background = 'rgba(255,255,255,0.025)'}
                    onMouseLeave={e => e.currentTarget.style.background = 'transparent'}
                  >
                    <td style={{ padding: '.875rem 1.5rem', fontSize: '.8125rem', color: 'rgba(255,255,255,0.4)', fontFamily: 'monospace' }}>
                      #{job.id.slice(0, 8)}
                    </td>
                    <td style={{ padding: '.875rem 1.5rem', fontSize: '.875rem', color: 'rgba(255,255,255,0.7)', maxWidth: 240 }}>
                      <span style={{ display: 'block', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={dirs[0]}>
                        {dirs[0] ? (hidePaths ? baseName(dirs[0]) : dirs[0]) : '—'}
                        {dirs.length > 1 && <span style={{ color: 'rgba(255,255,255,0.32)', marginLeft: 5 }}>+{dirs.length - 1}</span>}
                      </span>
                    </td>
                    <td style={{ padding: '.875rem 1.5rem' }}>
                      <span style={{ padding: '.25rem .65rem', borderRadius: 999, fontSize: '.75rem', fontWeight: 700, background: meta.bg, color: meta.color }}>
                        {meta.label}
                      </span>
                    </td>
                    <td style={{ padding: '.875rem 1.5rem', fontSize: '.8125rem', color: 'rgba(255,255,255,0.42)', whiteSpace: 'nowrap' }}>
                      {fmtDate(job.created_at)}
                    </td>
                    <td style={{ padding: '.875rem 1.5rem', fontSize: '.875rem', fontWeight: 700, color: job.total_groups > 0 ? '#FF6B2C' : 'rgba(255,255,255,0.28)' }}>
                      {job.total_groups ?? '—'}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        )}
      </div>
    </div>
  )
}
