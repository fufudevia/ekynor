import { useState, useMemo } from 'react'
import { useNavigate } from 'react-router-dom'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import useScanStore from '../store/scanStore'
import { listJobs, deleteJob, deleteAllJobs } from '../api/jobs'

const STATUS_META = {
  pending: { label: 'En attente', color: '#F59E0B', bg: 'rgba(245,158,11,0.12)', border: 'rgba(245,158,11,0.3)' },
  running: { label: 'En cours',   color: '#818CF8', bg: 'rgba(129,140,248,0.12)', border: 'rgba(129,140,248,0.3)' },
  done:    { label: 'Terminé',    color: '#22C55E', bg: 'rgba(34,197,94,0.12)',   border: 'rgba(34,197,94,0.3)' },
  failed:  { label: 'Échoué',     color: '#EF4444', bg: 'rgba(239,68,68,0.12)',   border: 'rgba(239,68,68,0.3)' },
}

function formatDate(iso) {
  if (!iso) return '—'
  return new Date(iso).toLocaleString('fr-FR', {
    day: '2-digit', month: 'short', year: 'numeric',
    hour: '2-digit', minute: '2-digit',
  })
}

function formatRelative(iso) {
  if (!iso) return ''
  const diff = (Date.now() - new Date(iso).getTime()) / 1000
  if (diff < 60) return 'à l\'instant'
  if (diff < 3600) return `il y a ${Math.floor(diff / 60)} min`
  if (diff < 86400) return `il y a ${Math.floor(diff / 3600)} h`
  if (diff < 604800) return `il y a ${Math.floor(diff / 86400)} j`
  return formatDate(iso)
}

/* ── Icons ─────────────────────────────────────────────────────────────── */
const Trash = ({ size = 14 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
    <polyline points="3 6 5 6 21 6" />
    <path d="M19 6l-2 14a2 2 0 0 1-2 2H9a2 2 0 0 1-2-2L5 6" />
    <line x1="10" y1="11" x2="10" y2="17" />
    <line x1="14" y1="11" x2="14" y2="17" />
  </svg>
)

const Eye = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/>
  </svg>
)

const Search = () => (
  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <circle cx="11" cy="11" r="8"/><path d="m21 21-4.35-4.35"/>
  </svg>
)

/* ── Confirm modal (premium) ───────────────────────────────────────────── */
function ConfirmModal({ open, title, message, confirmLabel = 'Supprimer', danger = true, loading, onConfirm, onCancel }) {
  if (!open) return null
  return (
    <div
      onClick={onCancel}
      style={{
        position: 'fixed', inset: 0, zIndex: 200,
        background: 'rgba(0,0,0,0.65)', backdropFilter: 'blur(8px)', WebkitBackdropFilter: 'blur(8px)',
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        padding: '1rem',
        animation: 'modalFade .18s ease-out',
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          maxWidth: 440, width: '100%',
          background: '#0D0F1E',
          border: '1px solid var(--border)',
          borderRadius: 18,
          padding: '1.75rem',
          boxShadow: '0 40px 80px -20px rgba(0,0,0,0.7), 0 0 0 1px rgba(255,255,255,0.04) inset',
          animation: 'modalSlide .22s cubic-bezier(.4,0,.2,1)',
        }}
      >
        <div style={{
          width: 52, height: 52, borderRadius: 14, marginBottom: 18,
          background: danger ? 'rgba(239,68,68,0.12)' : 'rgba(255,107,44,0.12)',
          border: `1px solid ${danger ? 'rgba(239,68,68,0.3)' : 'rgba(255,107,44,0.3)'}`,
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          color: danger ? '#EF4444' : '#FF6B2C',
        }}>
          {danger ? <Trash size={22} /> : (
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/>
            </svg>
          )}
        </div>
        <h2 style={{ margin: '0 0 8px', fontSize: '1.125rem', fontWeight: 800, color: '#fff', letterSpacing: '-.015em' }}>
          {title}
        </h2>
        <p style={{ margin: '0 0 22px', fontSize: '.9375rem', color: 'rgba(255,255,255,0.55)', lineHeight: 1.55 }}>
          {message}
        </p>
        <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end' }}>
          <button
            onClick={onCancel}
            disabled={loading}
            style={{
              padding: '.575rem 1.125rem', borderRadius: 9,
              background: 'rgba(255,255,255,0.04)',
              border: '1px solid var(--border)',
              color: 'rgba(255,255,255,0.7)',
              fontSize: '.875rem', fontWeight: 600, cursor: 'pointer', fontFamily: 'Inter, sans-serif',
            }}
          >
            Annuler
          </button>
          <button
            onClick={onConfirm}
            disabled={loading}
            style={{
              display: 'inline-flex', alignItems: 'center', gap: 7,
              padding: '.575rem 1.125rem', borderRadius: 9,
              background: danger ? '#EF4444' : 'linear-gradient(135deg, #FF6B2C, #FF3D00)',
              border: 'none', color: '#fff',
              fontSize: '.875rem', fontWeight: 700, cursor: loading ? 'wait' : 'pointer', fontFamily: 'Inter, sans-serif',
              boxShadow: danger ? '0 4px 14px rgba(239,68,68,0.32)' : '0 4px 14px rgba(255,107,44,0.32)',
              opacity: loading ? 0.6 : 1,
            }}
          >
            {loading && (
              <span style={{ width: 13, height: 13, border: '2px solid rgba(255,255,255,0.4)', borderTopColor: '#fff', borderRadius: '50%', display: 'inline-block', animation: 'spin .7s linear infinite' }} />
            )}
            {loading ? 'Suppression…' : confirmLabel}
          </button>
        </div>
      </div>
      <style>{`
        @keyframes modalFade { from { opacity: 0 } to { opacity: 1 } }
        @keyframes modalSlide { from { opacity: 0; transform: translateY(8px) scale(.97) } to { opacity: 1; transform: translateY(0) scale(1) } }
      `}</style>
    </div>
  )
}

function baseName(path) {
  return path.replace(/[/\\]+$/, '').split(/[/\\]/).filter(Boolean).pop() || path
}

/* ── Job row ───────────────────────────────────────────────────────────── */
function JobRow({ job, onOpen, onDelete, hidePaths }) {
  const dirs = Array.isArray(job.directories) ? job.directories : []
  const meta = STATUS_META[job.status] ?? STATUS_META.pending
  const isClickable = job.status === 'done' || job.status === 'failed'

  return (
    <div
      style={{
        background: 'var(--surface)',
        border: '1px solid var(--border)',
        borderRadius: 14,
        padding: '1.05rem 1.25rem',
        display: 'flex', alignItems: 'center', gap: 14,
        transition: 'background .15s, border-color .15s, transform .12s',
      }}
      onMouseEnter={e => {
        e.currentTarget.style.background = 'var(--surface-raised)'
        e.currentTarget.style.borderColor = 'rgba(255,255,255,0.1)'
      }}
      onMouseLeave={e => {
        e.currentTarget.style.background = 'var(--surface)'
        e.currentTarget.style.borderColor = 'var(--border)'
      }}
    >
      {/* Status indicator */}
      <div style={{
        width: 38, height: 38, borderRadius: 11, flexShrink: 0,
        background: meta.bg, border: `1px solid ${meta.border}`, color: meta.color,
        display: 'flex', alignItems: 'center', justifyContent: 'center',
      }}>
        {job.status === 'done' && (
          <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><polyline points="20 6 9 17 4 12"/></svg>
        )}
        {job.status === 'failed' && (
          <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
        )}
        {(job.status === 'pending' || job.status === 'running') && (
          <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>
        )}
      </div>

      {/* Main info */}
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
          <span style={{ fontSize: '.78rem', fontWeight: 700, color: meta.color, letterSpacing: '.03em' }}>
            {meta.label}
          </span>
          <span style={{ fontSize: '.75rem', fontFamily: 'monospace', color: 'rgba(255,255,255,0.32)' }}>
            · #{job.id.slice(0, 8)}
          </span>
        </div>
        <p
          title={dirs.join(' · ')}
          style={{
            margin: 0, fontSize: '.9375rem', fontWeight: 500, color: '#fff',
            overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
          }}
        >
          {dirs.length > 0
            ? (hidePaths ? dirs.map(baseName).join(' · ') : dirs.join(' · '))
            : '—'}
        </p>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginTop: 5 }}>
          <span style={{ fontSize: '.78rem', color: 'rgba(255,255,255,0.42)' }}>
            {formatDate(job.created_at)}
          </span>
          <span style={{ fontSize: '.72rem', color: 'rgba(255,255,255,0.28)' }}>•</span>
          <span style={{ fontSize: '.78rem', color: 'rgba(255,255,255,0.32)' }}>
            {formatRelative(job.created_at)}
          </span>
          {job.total_groups != null && job.total_groups > 0 && (
            <>
              <span style={{ fontSize: '.72rem', color: 'rgba(255,255,255,0.28)' }}>•</span>
              <span style={{ fontSize: '.78rem', color: '#FF6B2C', fontWeight: 700 }}>
                {job.total_groups} groupe{job.total_groups !== 1 ? 's' : ''}
              </span>
            </>
          )}
        </div>
      </div>

      {/* Actions */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0 }}>
        {isClickable && (
          <button
            onClick={() => onOpen(job)}
            title="Voir les résultats"
            style={{
              display: 'inline-flex', alignItems: 'center', gap: 6,
              padding: '.45rem .875rem', borderRadius: 9,
              background: 'rgba(255,107,44,0.1)', color: '#FF6B2C',
              border: '1px solid rgba(255,107,44,0.25)',
              fontSize: '.8125rem', fontWeight: 700, cursor: 'pointer', fontFamily: 'Inter, sans-serif',
              transition: 'all .15s',
            }}
            onMouseEnter={e => { e.currentTarget.style.background = 'rgba(255,107,44,0.2)' }}
            onMouseLeave={e => { e.currentTarget.style.background = 'rgba(255,107,44,0.1)' }}
          >
            <Eye />
            Ouvrir
          </button>
        )}
        <button
          onClick={() => onDelete(job)}
          title="Supprimer ce scan"
          aria-label="Supprimer ce scan"
          style={{
            display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
            width: 34, height: 34, borderRadius: 9,
            background: 'transparent', color: 'rgba(255,255,255,0.32)',
            border: '1px solid var(--border)',
            cursor: 'pointer', transition: 'all .15s',
          }}
          onMouseEnter={e => {
            e.currentTarget.style.color = '#EF4444'
            e.currentTarget.style.background = 'rgba(239,68,68,0.08)'
            e.currentTarget.style.borderColor = 'rgba(239,68,68,0.3)'
          }}
          onMouseLeave={e => {
            e.currentTarget.style.color = 'rgba(255,255,255,0.32)'
            e.currentTarget.style.background = 'transparent'
            e.currentTarget.style.borderColor = 'var(--border)'
          }}
        >
          <Trash />
        </button>
      </div>
    </div>
  )
}

/* ── Page ──────────────────────────────────────────────────────────────── */
export default function HistoryPage() {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const { setCurrentJob, viewJobResults, removeJobFromHistory, clearJobHistory } = useScanStore()

  const [query, setQuery] = useState('')
  const [statusFilter, setStatusFilter] = useState('ALL')
  const [confirmDelete, setConfirmDelete] = useState(null)
  const [confirmDeleteAll, setConfirmDeleteAll] = useState(false)
  const [hidePaths, setHidePaths] = useState(false)

  const { data, isLoading, isError } = useQuery({
    queryKey: ['jobs'],
    queryFn: () => listJobs({ limit: 50, offset: 0 }),
    staleTime: 30_000,
  })

  const deleteOne = useMutation({
    mutationFn: (jobId) => deleteJob(jobId),
    onSuccess: (_, jobId) => {
      removeJobFromHistory(jobId)
      queryClient.invalidateQueries({ queryKey: ['jobs'] })
      setConfirmDelete(null)
    },
  })

  const deleteAll = useMutation({
    mutationFn: () => deleteAllJobs(),
    onSuccess: () => {
      clearJobHistory()
      queryClient.invalidateQueries({ queryKey: ['jobs'] })
      setConfirmDeleteAll(false)
    },
  })

  const allJobs = data?.jobs ?? []

  const stats = useMemo(() => {
    return {
      total: allJobs.length,
      done: allJobs.filter(j => j.status === 'done').length,
      failed: allJobs.filter(j => j.status === 'failed').length,
      groups: allJobs.reduce((s, j) => s + (j.total_groups ?? 0), 0),
    }
  }, [allJobs])

  const filtered = useMemo(() => {
    let out = allJobs
    if (statusFilter !== 'ALL') out = out.filter(j => j.status === statusFilter)
    const q = query.trim().toLowerCase()
    if (q) {
      out = out.filter(j => {
        const dirs = Array.isArray(j.directories) ? j.directories.join(' ').toLowerCase() : ''
        return dirs.includes(q) || j.id.toLowerCase().includes(q)
      })
    }
    return out
  }, [allJobs, query, statusFilter])

  function handleOpen(job) {
    if (job.status === 'done') {
      viewJobResults(job.id)
      navigate('/results')
    } else if (job.status === 'running' || job.status === 'pending') {
      setCurrentJob(job.id)
      navigate('/scan')
    } else {
      // failed → on peut quand même montrer /scan pour voir l'erreur
      navigate('/scan')
    }
  }

  const FILTERS = [
    { id: 'ALL',     label: 'Tous',     count: stats.total },
    { id: 'done',    label: 'Terminés', count: stats.done,   color: '#22C55E' },
    { id: 'failed',  label: 'Échoués',  count: stats.failed, color: '#EF4444' },
  ]

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>

      {/* ── Header ── */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12 }}>
        <div>
          <h1 style={{ margin: 0, fontSize: '1.625rem', fontWeight: 900, color: '#fff', letterSpacing: '-.03em' }}>
            Historique
          </h1>
          <p style={{ margin: '5px 0 0', fontSize: '.9375rem', color: 'rgba(255,255,255,0.45)' }}>
            {stats.total > 0
              ? `${stats.total} scan${stats.total > 1 ? 's' : ''} • ${stats.groups} groupe${stats.groups !== 1 ? 's' : ''} de doublons détectés`
              : 'Vos scans précédents apparaîtront ici'
            }
          </p>
        </div>
        {stats.total > 0 && (
          <button
            onClick={() => setConfirmDeleteAll(true)}
            style={{
              display: 'inline-flex', alignItems: 'center', gap: 8,
              padding: '.6rem 1.2rem', borderRadius: 10,
              background: 'rgba(239,68,68,0.08)', color: '#EF4444',
              border: '1px solid rgba(239,68,68,0.25)',
              fontSize: '.875rem', fontWeight: 700, cursor: 'pointer', fontFamily: 'Inter, sans-serif',
              transition: 'all .15s',
            }}
            onMouseEnter={e => {
              e.currentTarget.style.background = 'rgba(239,68,68,0.16)'
              e.currentTarget.style.borderColor = 'rgba(239,68,68,0.4)'
            }}
            onMouseLeave={e => {
              e.currentTarget.style.background = 'rgba(239,68,68,0.08)'
              e.currentTarget.style.borderColor = 'rgba(239,68,68,0.25)'
            }}
          >
            <Trash />
            Tout supprimer
          </button>
        )}
      </div>

      {/* ── Toolbar (search + filters) — only when there are jobs ── */}
      {stats.total > 0 && (
        <div style={{
          display: 'flex', gap: 12, flexWrap: 'wrap', alignItems: 'center',
          padding: '.875rem 1rem',
          background: 'var(--surface)', border: '1px solid var(--border)',
          borderRadius: 14,
        }}>
          {/* Search */}
          <div style={{
            display: 'flex', alignItems: 'center', gap: 9, flex: 1, minWidth: 200,
            padding: '.45rem .85rem', borderRadius: 10,
            background: 'rgba(255,255,255,0.03)', border: '1px solid var(--border)',
          }}>
            <span style={{ color: 'rgba(255,255,255,0.35)', display: 'flex' }}><Search /></span>
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Rechercher un dossier ou un ID…"
              style={{
                flex: 1, background: 'none', border: 'none', outline: 'none',
                color: '#fff', fontSize: '.875rem', fontFamily: 'Inter, sans-serif',
              }}
            />
            {query && (
              <button
                onClick={() => setQuery('')}
                style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'rgba(255,255,255,0.4)', padding: 0, display: 'flex' }}
              >
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
              </button>
            )}
          </div>

          {/* Hide paths toggle */}
          <button
            onClick={() => setHidePaths(v => !v)}
            title={hidePaths ? 'Afficher les chemins' : 'Masquer les chemins'}
            style={{ background: 'none', border: 'none', cursor: 'pointer', color: hidePaths ? '#FF6B2C' : 'rgba(255,255,255,0.3)', padding: '4px', display: 'flex', flexShrink: 0, transition: 'color .15s' }}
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

          {/* Status pills */}
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            {FILTERS.map(f => {
              const isActive = statusFilter === f.id
              const c = f.color ?? '#FF6B2C'
              return (
                <button
                  key={f.id}
                  onClick={() => setStatusFilter(f.id)}
                  style={{
                    display: 'inline-flex', alignItems: 'center', gap: 7,
                    padding: '.42rem .85rem', borderRadius: 999,
                    background: isActive ? `${c}1f` : 'rgba(255,255,255,0.03)',
                    color: isActive ? c : 'rgba(255,255,255,0.55)',
                    border: `1px solid ${isActive ? `${c}55` : 'var(--border)'}`,
                    fontSize: '.8125rem', fontWeight: 700, cursor: 'pointer', fontFamily: 'Inter, sans-serif',
                    transition: 'all .15s',
                  }}
                >
                  {f.label}
                  <span style={{
                    fontSize: '.7rem', fontWeight: 800,
                    padding: '1px 6px', borderRadius: 6,
                    background: isActive ? `${c}30` : 'rgba(255,255,255,0.05)',
                    color: isActive ? c : 'rgba(255,255,255,0.42)',
                    minWidth: 18, textAlign: 'center',
                  }}>
                    {f.count}
                  </span>
                </button>
              )
            })}
          </div>
        </div>
      )}

      {/* ── Loading / Error ── */}
      {isLoading && (
        <div style={{ textAlign: 'center', padding: '4rem', color: 'rgba(255,255,255,0.4)', fontSize: '.9375rem' }}>
          Chargement…
        </div>
      )}

      {isError && (
        <div style={{ padding: '1.5rem', textAlign: 'center', color: '#EF4444', fontSize: '.9375rem', background: 'rgba(239,68,68,0.06)', border: '1px solid rgba(239,68,68,0.2)', borderRadius: 14 }}>
          Impossible de charger l'historique.
        </div>
      )}

      {/* ── Empty state ── */}
      {!isLoading && !isError && allJobs.length === 0 && (
        <div style={{ display:'flex', flexDirection:'column', alignItems:'center', justifyContent:'center', minHeight:420, textAlign:'center', gap:22 }}>
          <div style={{
            width:86, height:86, borderRadius:24,
            background: 'radial-gradient(circle, rgba(14,165,233,0.15) 0%, rgba(14,165,233,0.03) 70%)',
            border:'1px solid rgba(14,165,233,0.22)',
            display:'flex', alignItems:'center', justifyContent:'center', color:'#0EA5E9',
            boxShadow: '0 0 50px -10px rgba(14,165,233,0.25)',
          }}>
            <svg width="38" height="38" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/>
            </svg>
          </div>
          <div>
            <h2 style={{ margin:'0 0 9px', fontSize:'1.35rem', fontWeight:800, color:'#fff', letterSpacing:'-.02em' }}>Aucun historique</h2>
            <p style={{ margin:0, fontSize:'1rem', color:'rgba(255,255,255,0.45)', maxWidth:340 }}>
              Vos scans terminés apparaîtront ici. Lancez votre premier scan depuis le tableau de bord.
            </p>
          </div>
          <button
            onClick={() => navigate('/')}
            style={{
              padding:'.7rem 1.625rem', borderRadius: 11, border: 'none',
              background: 'linear-gradient(135deg, #FF6B2C, #FF3D00)',
              color: '#fff', fontSize: '.9375rem', fontWeight: 700, cursor: 'pointer', fontFamily: 'Inter, sans-serif',
              boxShadow: '0 6px 20px rgba(255,107,44,0.32)',
            }}
          >
            Aller au tableau de bord
          </button>
        </div>
      )}

      {/* ── Filtered empty ── */}
      {!isLoading && !isError && allJobs.length > 0 && filtered.length === 0 && (
        <div style={{
          padding: '3rem', textAlign: 'center',
          background: 'var(--surface)', border: '1px solid var(--border)',
          borderRadius: 14,
        }}>
          <p style={{ margin: '0 0 8px', color: '#fff', fontSize: '1rem', fontWeight: 700 }}>
            Aucun résultat
          </p>
          <p style={{ margin: 0, color: 'rgba(255,255,255,0.5)', fontSize: '.875rem' }}>
            Essayez d'autres filtres ou effacez votre recherche.
          </p>
        </div>
      )}

      {/* ── Job list ── */}
      {filtered.length > 0 && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {filtered.map(job => (
            <JobRow
              key={job.id}
              job={job}
              onOpen={handleOpen}
              onDelete={(j) => setConfirmDelete(j)}
              hidePaths={hidePaths}
            />
          ))}
        </div>
      )}

      {/* ── Confirm modals ── */}
      <ConfirmModal
        open={!!confirmDelete}
        title="Supprimer ce scan ?"
        message={
          confirmDelete
            ? `Le scan #${confirmDelete.id.slice(0, 8)} et tous ses résultats associés seront définitivement supprimés. Cette action est irréversible.`
            : ''
        }
        confirmLabel="Supprimer"
        loading={deleteOne.isPending}
        onCancel={() => !deleteOne.isPending && setConfirmDelete(null)}
        onConfirm={() => confirmDelete && deleteOne.mutate(confirmDelete.id)}
      />

      <ConfirmModal
        open={confirmDeleteAll}
        title={`Tout supprimer (${stats.total} scan${stats.total > 1 ? 's' : ''}) ?`}
        message="L'intégralité de votre historique de scans sera définitivement effacée. Les scans en cours ne seront pas affectés. Cette action est irréversible."
        confirmLabel="Tout supprimer"
        loading={deleteAll.isPending}
        onCancel={() => !deleteAll.isPending && setConfirmDeleteAll(false)}
        onConfirm={() => deleteAll.mutate()}
      />

      <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
    </div>
  )
}
