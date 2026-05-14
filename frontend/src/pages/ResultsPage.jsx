import { useState, useMemo } from 'react'
import { useNavigate } from 'react-router-dom'
import DuplicateGroup from '../components/DuplicateGroup'
import StatsPanel from '../components/StatsPanel'
import { useResults, useJobStats } from '../hooks/useResults'
import useScanStore from '../store/scanStore'

/* ── Confidence filter pills ────────────────────────────────────────────── */
const CONFIDENCE_OPTIONS = [
  { id: 'ALL',    label: 'Tous',    color: '#FF6B2C', dot: '#FF6B2C' },
  { id: 'HIGH',   label: 'High',    color: '#22C55E', dot: '#22C55E' },
  { id: 'MEDIUM', label: 'Medium',  color: '#F59E0B', dot: '#F59E0B' },
  { id: 'LOW',    label: 'Low',     color: '#EF4444', dot: '#EF4444' },
]

const SORT_OPTIONS = [
  { id: 'sim_desc',  label: 'Similarité ↓' },
  { id: 'sim_asc',   label: 'Similarité ↑' },
  { id: 'count_desc', label: 'Plus de doublons' },
  { id: 'size_desc', label: 'Plus gros groupe' },
]

/* ── Helpers ────────────────────────────────────────────────────────────── */
function formatBytes(kb) {
  if (!kb) return '—'
  const mb = kb / 1024
  if (mb < 1) return `${Math.round(kb)} KB`
  if (mb < 1024) return `${mb.toFixed(1)} MB`
  return `${(mb / 1024).toFixed(2)} GB`
}

function totalReclaimable(groups) {
  return groups.reduce((sum, g) => {
    return sum + (g.duplicates ?? []).reduce((s, d) => s + (d.file_size_kb ?? 0), 0)
  }, 0)
}

function totalDuplicates(groups) {
  return groups.reduce((sum, g) => sum + (g.duplicates?.length ?? 0), 0)
}

/* ── Inline mini-stat card ──────────────────────────────────────────────── */
function StatPill({ label, value, color = '#FF6B2C', icon }) {
  return (
    <div style={{
      display: 'flex', alignItems: 'center', gap: 10,
      padding: '.625rem .9rem', borderRadius: 11,
      background: 'var(--surface)', border: '1px solid var(--border)',
      minWidth: 130,
    }}>
      <div style={{
        width: 32, height: 32, borderRadius: 9, flexShrink: 0,
        background: `${color}1f`, color,
        display: 'flex', alignItems: 'center', justifyContent: 'center',
      }}>
        {icon}
      </div>
      <div>
        <div style={{ fontSize: '1.125rem', fontWeight: 800, color: '#fff', lineHeight: 1.1, letterSpacing: '-.02em' }}>{value}</div>
        <div style={{ fontSize: '.7rem', color: 'rgba(255,255,255,0.4)', textTransform: 'uppercase', letterSpacing: '.06em', fontWeight: 600 }}>{label}</div>
      </div>
    </div>
  )
}

/* ── Page ──────────────────────────────────────────────────────────────── */
export default function ResultsPage() {
  const navigate = useNavigate()
  const { currentJobId, selectedDuplicates, clearSelection } = useScanStore()
  const [confidence, setConfidence] = useState('ALL')
  const [sortBy, setSortBy] = useState('sim_desc')
  const [tab, setTab] = useState('groups')

  const filters = confidence !== 'ALL' ? { confidence: confidence.toLowerCase() } : {}
  const { data: results, isLoading, isError } = useResults(currentJobId, filters)
  const { data: stats } = useJobStats(currentJobId)

  const rawGroups = results?.groups ?? []
  const groups = useMemo(() => {
    const sorted = [...rawGroups]
    switch (sortBy) {
      case 'sim_asc':    sorted.sort((a, b) => (a.best_similarity ?? 0) - (b.best_similarity ?? 0)); break
      case 'count_desc': sorted.sort((a, b) => (b.duplicates?.length ?? 0) - (a.duplicates?.length ?? 0)); break
      case 'size_desc':  sorted.sort((a, b) => {
        const sa = (a.duplicates ?? []).reduce((s, d) => s + (d.file_size_kb ?? 0), 0)
        const sb = (b.duplicates ?? []).reduce((s, d) => s + (d.file_size_kb ?? 0), 0)
        return sb - sa
      }); break
      default: sorted.sort((a, b) => (b.best_similarity ?? 0) - (a.best_similarity ?? 0))
    }
    return sorted
  }, [rawGroups, sortBy])

  const selectionCount = selectedDuplicates.size
  const totalDups = totalDuplicates(groups)
  const reclaimable = totalReclaimable(groups)

  /* ── Empty state : no job selected ── */
  if (!currentJobId) {
    return (
      <div style={{ display:'flex', flexDirection:'column', alignItems:'center', justifyContent:'center', minHeight:440, textAlign:'center', gap:22 }}>
        <div style={{ width:76,height:76,borderRadius:22,background:'rgba(124,77,255,0.1)',border:'1px solid rgba(124,77,255,0.22)',display:'flex',alignItems:'center',justifyContent:'center',color:'#7C4DFF' }}>
          <svg width="34" height="34" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
            <polygon points="12 2 2 7 12 12 22 7 12 2"/><polyline points="2 17 12 22 22 17"/><polyline points="2 12 12 17 22 12"/>
          </svg>
        </div>
        <div>
          <h2 style={{ margin:'0 0 9px', fontSize:'1.35rem', fontWeight:800, color:'#fff', letterSpacing:'-.02em' }}>Aucun résultat disponible</h2>
          <p style={{ margin:0, fontSize:'1rem', color:'rgba(255,255,255,0.42)', maxWidth:360 }}>
            Sélectionnez un scan terminé depuis l'historique pour visualiser les doublons détectés.
          </p>
        </div>
        <button
          className="btn btn-primary"
          style={{ padding:'.7rem 1.625rem', fontSize:'1rem' }}
          onClick={() => navigate('/history')}
        >
          Voir l'historique
        </button>
      </div>
    )
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 22 }}>

      {/* ── Hero header ── */}
      <div style={{
        background: 'linear-gradient(135deg, rgba(255,107,44,0.08), rgba(124,77,255,0.04))',
        border: '1px solid rgba(255,107,44,0.18)',
        borderRadius: 18, padding: '1.5rem 1.75rem',
        display: 'flex', flexWrap: 'wrap', gap: 18, alignItems: 'center', justifyContent: 'space-between',
      }}>
        <div style={{ minWidth: 260 }}>
          <h1 style={{
            margin: 0, fontSize: '1.625rem', fontWeight: 900, letterSpacing: '-.025em',
            background: 'linear-gradient(135deg,#FF6B2C,#FF3D00)',
            WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent',
          }}>
            Résultats
          </h1>
          <p style={{ margin: '5px 0 0', fontSize: '.875rem', color: 'rgba(255,255,255,0.45)', fontFamily: 'monospace' }}>
            Job #{currentJobId?.slice(0, 8)}
          </p>
        </div>

        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
          <StatPill
            label="Groupes" value={groups.length} color="#FF6B2C"
            icon={<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polygon points="12 2 2 7 12 12 22 7 12 2"/><polyline points="2 17 12 22 22 17"/><polyline points="2 12 12 17 22 12"/></svg>}
          />
          <StatPill
            label="Doublons" value={totalDups} color="#7C4DFF"
            icon={<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>}
          />
          <StatPill
            label="Récupérables" value={formatBytes(reclaimable)} color="#22C55E"
            icon={<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><ellipse cx="12" cy="5" rx="9" ry="3"/><path d="M21 12c0 1.66-4 3-9 3s-9-1.34-9-3"/><path d="M3 5v14c0 1.66 4 3 9 3s9-1.34 9-3V5"/></svg>}
          />
        </div>
      </div>

      {/* ── Action bar (selection + new scan) ── */}
      <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between' }}>
        <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
          {selectionCount > 0 && (
            <>
              <span style={{
                padding: '.32rem .8rem', borderRadius: 999,
                fontSize: '.8125rem', fontWeight: 700,
                background: 'rgba(239,68,68,0.12)', color: '#EF4444',
                border: '1px solid rgba(239,68,68,0.3)',
              }}>
                {selectionCount} sélectionné{selectionCount > 1 ? 's' : ''}
              </span>
              <button
                onClick={() => { alert(`Suppression de ${selectionCount} fichier(s) — bientôt disponible`); clearSelection() }}
                style={{
                  display: 'inline-flex', alignItems: 'center', gap: 7,
                  padding: '.5rem 1.125rem', borderRadius: 9,
                  background: '#EF4444', color: '#fff', border: 'none',
                  fontSize: '.875rem', fontWeight: 700, cursor: 'pointer', fontFamily: 'Inter, sans-serif',
                  boxShadow: '0 4px 14px rgba(239,68,68,0.3)',
                }}
              >
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
                  <polyline points="3 6 5 6 21 6" />
                  <path d="M19 6l-2 14a2 2 0 0 1-2 2H9a2 2 0 0 1-2-2L5 6" />
                </svg>
                Supprimer
              </button>
              <button
                onClick={clearSelection}
                style={{
                  padding: '.5rem 1rem', borderRadius: 9,
                  background: 'rgba(255,255,255,0.04)', color: 'rgba(255,255,255,0.55)', border: '1px solid var(--border)',
                  fontSize: '.875rem', fontWeight: 600, cursor: 'pointer', fontFamily: 'Inter, sans-serif',
                }}
              >
                Désélectionner
              </button>
            </>
          )}
        </div>
        <button
          onClick={() => navigate('/')}
          style={{
            display: 'inline-flex', alignItems: 'center', gap: 6,
            padding: '.5rem 1.125rem', borderRadius: 9,
            background: 'rgba(255,255,255,0.04)', color: 'rgba(255,255,255,0.75)', border: '1px solid var(--border)',
            fontSize: '.875rem', fontWeight: 600, cursor: 'pointer', fontFamily: 'Inter, sans-serif',
            transition: 'all .15s',
          }}
          onMouseEnter={e => { e.currentTarget.style.borderColor = 'rgba(255,107,44,0.45)'; e.currentTarget.style.color = '#FF6B2C' }}
          onMouseLeave={e => { e.currentTarget.style.borderColor = 'var(--border)'; e.currentTarget.style.color = 'rgba(255,255,255,0.75)' }}
        >
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>
          Nouveau scan
        </button>
      </div>

      {/* ── Tabs ── */}
      <div style={{ display: 'flex', gap: 4, borderBottom: '1px solid var(--border)' }}>
        {[
          { id: 'groups', label: `Groupes (${rawGroups.length})` },
          { id: 'stats',  label: 'Statistiques' },
        ].map(({ id, label }) => (
          <button
            key={id}
            onClick={() => setTab(id)}
            style={{
              padding: '.625rem 1.375rem', fontSize: '.9375rem',
              fontWeight: tab === id ? 700 : 500,
              color: tab === id ? '#FF6B2C' : 'rgba(255,255,255,0.45)',
              background: 'transparent', border: 'none',
              borderBottom: tab === id ? '2px solid #FF6B2C' : '2px solid transparent',
              cursor: 'pointer', transition: 'color .15s', fontFamily: 'Inter, sans-serif',
              marginBottom: '-1px',
            }}
          >
            {label}
          </button>
        ))}
      </div>

      {tab === 'groups' && (
        <>
          {/* Filters bar */}
          <div style={{
            display: 'flex', alignItems: 'center', justifyContent: 'space-between',
            gap: 14, flexWrap: 'wrap',
          }}>
            {/* Confidence pills */}
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
              <span style={{ fontSize: '.75rem', color: 'rgba(255,255,255,0.4)', fontWeight: 700, letterSpacing: '.07em', textTransform: 'uppercase', marginRight: 6 }}>
                Confiance
              </span>
              {CONFIDENCE_OPTIONS.map((opt) => {
                const isActive = opt.id === confidence
                return (
                  <button
                    key={opt.id}
                    onClick={() => setConfidence(opt.id)}
                    style={{
                      display: 'inline-flex', alignItems: 'center', gap: 6,
                      padding: '.36rem .9rem', borderRadius: 999,
                      fontSize: '.78rem', fontWeight: 700, cursor: 'pointer',
                      letterSpacing: '.04em', transition: 'all .15s',
                      fontFamily: 'Inter, sans-serif',
                      background: isActive ? `${opt.color}20` : 'rgba(255,255,255,0.025)',
                      color: isActive ? opt.color : 'rgba(255,255,255,0.55)',
                      border: `1px solid ${isActive ? `${opt.color}55` : 'var(--border)'}`,
                    }}
                  >
                    <span style={{
                      width: 7, height: 7, borderRadius: '50%',
                      background: opt.dot,
                      boxShadow: isActive ? `0 0 6px ${opt.dot}` : 'none',
                    }} />
                    {opt.label}
                  </button>
                )
              })}
            </div>

            {/* Sort */}
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <span style={{ fontSize: '.75rem', color: 'rgba(255,255,255,0.4)', fontWeight: 700, letterSpacing: '.07em', textTransform: 'uppercase' }}>
                Trier
              </span>
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value)}
                style={{
                  padding: '.4rem .75rem', borderRadius: 8,
                  background: 'rgba(255,255,255,0.025)', color: 'rgba(255,255,255,0.85)',
                  border: '1px solid var(--border)', fontSize: '.8125rem', fontWeight: 600,
                  cursor: 'pointer', fontFamily: 'Inter, sans-serif',
                  outline: 'none',
                }}
              >
                {SORT_OPTIONS.map((s) => (
                  <option key={s.id} value={s.id} style={{ background: '#0D0F1E' }}>{s.label}</option>
                ))}
              </select>
            </div>
          </div>

          {/* Loading */}
          {isLoading && (
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 14, padding: '4rem' }}>
              <div style={{
                width: 36, height: 36, borderRadius: 999,
                border: '3px solid rgba(255,107,44,0.2)', borderTopColor: '#FF6B2C',
                animation: 'rp-spin .7s linear infinite',
              }} />
              <span style={{ color: 'rgba(255,255,255,0.4)', fontSize: '.9375rem' }}>Chargement des résultats…</span>
              <style>{`@keyframes rp-spin { to { transform: rotate(360deg); } }`}</style>
            </div>
          )}

          {/* Error */}
          {isError && (
            <div style={{
              padding: '1.5rem', borderRadius: 14,
              background: 'rgba(239,68,68,0.07)', border: '1px solid rgba(239,68,68,0.25)',
              textAlign: 'center', color: '#EF4444', fontSize: '.9375rem',
            }}>
              Erreur lors du chargement des résultats.
            </div>
          )}

          {/* Empty (no groups for current filter) */}
          {!isLoading && !isError && groups.length === 0 && (
            <div style={{
              display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
              minHeight: 320, textAlign: 'center', gap: 18,
              background: 'var(--surface)', border: '1px solid var(--border)',
              borderRadius: 16, padding: '3rem 1.5rem',
            }}>
              <div style={{
                width: 76, height: 76, borderRadius: 22,
                background: 'rgba(34,197,94,0.1)', border: '1px solid rgba(34,197,94,0.22)',
                display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#22C55E',
              }}>
                <svg width="34" height="34" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14" />
                  <polyline points="22 4 12 14.01 9 11.01" />
                </svg>
              </div>
              <div>
                <h2 style={{ margin: '0 0 8px', fontSize: '1.25rem', fontWeight: 800, color: '#fff' }}>
                  {confidence !== 'ALL' ? 'Aucun groupe avec ce filtre' : 'Aucun doublon trouvé !'}
                </h2>
                <p style={{ margin: 0, fontSize: '.9375rem', color: 'rgba(255,255,255,0.42)' }}>
                  {confidence !== 'ALL'
                    ? 'Essaie un autre niveau de confiance ou désactive le filtre.'
                    : 'Tes photos sont toutes uniques.'}
                </p>
              </div>
              {confidence !== 'ALL' && (
                <button
                  onClick={() => setConfidence('ALL')}
                  style={{
                    padding: '.5rem 1.25rem', borderRadius: 9,
                    background: 'rgba(255,107,44,0.12)', color: '#FF6B2C',
                    border: '1px solid rgba(255,107,44,0.3)',
                    fontSize: '.875rem', fontWeight: 700, cursor: 'pointer', fontFamily: 'Inter, sans-serif',
                  }}
                >
                  Voir tous les groupes
                </button>
              )}
            </div>
          )}

          {/* Groups list */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            {groups.map((group) => (
              <DuplicateGroup key={group.id} group={group} selectable />
            ))}
          </div>
        </>
      )}

      {tab === 'stats' && <StatsPanel stats={stats} />}
    </div>
  )
}
