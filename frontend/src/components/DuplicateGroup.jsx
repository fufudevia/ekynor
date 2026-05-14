import { useState, useMemo } from 'react'
import ImageCard from './ImageCard'
import ImagePreview from './ImagePreview'
import useScanStore from '../store/scanStore'

/* ── Confidence styling (lowercase backend, mais rendu maj) ─────────────── */
const CONF_STYLE = {
  high:   { label: 'HIGH',   bg: 'rgba(34,197,94,0.15)',  color: '#22C55E', border: 'rgba(34,197,94,0.4)' },
  medium: { label: 'MEDIUM', bg: 'rgba(245,158,11,0.15)', color: '#F59E0B', border: 'rgba(245,158,11,0.4)' },
  low:    { label: 'LOW',    bg: 'rgba(239,68,68,0.15)',  color: '#EF4444', border: 'rgba(239,68,68,0.4)' },
}

/* ── Icons ──────────────────────────────────────────────────────────────── */
const Chevron = ({ open }) => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round"
    style={{ transform: open ? 'rotate(0deg)' : 'rotate(-90deg)', transition: 'transform .18s' }}>
    <polyline points="6 9 12 15 18 9" />
  </svg>
)

/* ── Helpers ────────────────────────────────────────────────────────────── */
function formatBytes(kb) {
  if (kb == null) return '—'
  return kb < 1024 ? `${Math.round(kb)} KB` : `${(kb / 1024).toFixed(1)} MB`
}

function totalReclaimableKb(duplicates) {
  return (duplicates ?? []).reduce((sum, d) => sum + (d.file_size_kb ?? 0), 0)
}

/* ── Composant ──────────────────────────────────────────────────────────── */
export default function DuplicateGroup({ group, selectable = false }) {
  const [expanded, setExpanded] = useState(true)
  const [previewIdx, setPreviewIdx] = useState(null)
  const { original_path, original_file_size_kb, duplicates, best_confidence, best_similarity } = group

  const setSelectedDuplicates = useScanStore((s) => useScanStore.setState)
  const selectedDuplicates = useScanStore((s) => s.selectedDuplicates)

  const dupPaths = useMemo(() => (duplicates ?? []).map((d) => d.path), [duplicates])
  const allPaths = useMemo(() => [original_path, ...dupPaths], [original_path, dupPaths])
  const allSelected = dupPaths.length > 0 && dupPaths.every((p) => selectedDuplicates.has(p))

  const conf = CONF_STYLE[best_confidence] ?? { label: best_confidence ?? '—', bg: 'rgba(255,255,255,0.06)', color: '#fff', border: 'rgba(255,255,255,0.12)' }
  const reclaimable = totalReclaimableKb(duplicates)

  // Map similarity by path for the lightbox
  const similarityByPath = useMemo(() => {
    const m = {}
    ;(duplicates ?? []).forEach((d) => { m[d.path] = d.similarity_score })
    return m
  }, [duplicates])

  function toggleSelectAll() {
    const next = new Set(selectedDuplicates)
    if (allSelected) dupPaths.forEach((p) => next.delete(p))
    else dupPaths.forEach((p) => next.add(p))
    useScanStore.setState({ selectedDuplicates: next })
  }

  function openPreview(path) {
    const idx = allPaths.indexOf(path)
    setPreviewIdx(idx === -1 ? 0 : idx)
  }

  return (
    <div style={{
      background: 'var(--surface)',
      border: '1px solid var(--border)',
      borderRadius: 16,
      overflow: 'hidden',
      transition: 'border-color .15s',
    }}>
      {/* ── Header ── */}
      <div style={{
        padding: '1rem 1.25rem',
        display: 'flex', alignItems: 'center', justifyContent: 'space-between',
        gap: 12, flexWrap: 'wrap',
        borderBottom: expanded ? '1px solid var(--border)' : 'none',
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap', minWidth: 0 }}>
          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            aria-label={expanded ? 'Replier' : 'Déplier'}
            style={{
              width: 28, height: 28, borderRadius: 8, border: 'none',
              background: 'rgba(255,255,255,0.05)', color: 'rgba(255,255,255,0.55)',
              display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer',
              transition: 'background .15s, color .15s',
            }}
            onMouseEnter={(e) => { e.currentTarget.style.background = 'rgba(255,107,44,0.12)'; e.currentTarget.style.color = '#FF6B2C' }}
            onMouseLeave={(e) => { e.currentTarget.style.background = 'rgba(255,255,255,0.05)'; e.currentTarget.style.color = 'rgba(255,255,255,0.55)' }}
          >
            <Chevron open={expanded} />
          </button>

          {/* Confidence pill */}
          <span style={{
            display: 'inline-flex', alignItems: 'center', gap: 5,
            padding: '.32rem .7rem', borderRadius: 999,
            background: conf.bg, color: conf.color,
            border: `1px solid ${conf.border}`,
            fontSize: '.7rem', fontWeight: 800, letterSpacing: '.06em',
          }}>
            {conf.label}
          </span>

          {/* Compteur doublons */}
          <span style={{ fontSize: '.875rem', color: 'rgba(255,255,255,0.78)', fontWeight: 600 }}>
            {dupPaths.length} doublon{dupPaths.length > 1 ? 's' : ''}
          </span>

          {/* Séparateur · */}
          <span style={{ color: 'rgba(255,255,255,0.18)' }}>·</span>

          {/* Similarité */}
          {best_similarity != null && (
            <span style={{ fontSize: '.8125rem', color: '#FF6B2C', fontWeight: 700 }}>
              {Math.round(best_similarity)}% similarité
            </span>
          )}

          {/* Espace réclamable */}
          {reclaimable > 0 && (
            <>
              <span style={{ color: 'rgba(255,255,255,0.18)' }}>·</span>
              <span title="Espace libérable en supprimant les doublons" style={{
                fontSize: '.78rem', color: 'rgba(255,255,255,0.5)',
                display: 'inline-flex', alignItems: 'center', gap: 5,
              }}>
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <ellipse cx="12" cy="5" rx="9" ry="3" />
                  <path d="M21 12c0 1.66-4 3-9 3s-9-1.34-9-3" />
                  <path d="M3 5v14c0 1.66 4 3 9 3s9-1.34 9-3V5" />
                </svg>
                {formatBytes(reclaimable)} récupérables
              </span>
            </>
          )}
        </div>

        {selectable && dupPaths.length > 0 && (
          <button
            type="button"
            onClick={toggleSelectAll}
            style={{
              padding: '.4rem .85rem', borderRadius: 8, border: '1px solid var(--border)',
              background: allSelected ? 'rgba(239,68,68,0.1)' : 'rgba(255,255,255,0.025)',
              color: allSelected ? '#EF4444' : 'rgba(255,255,255,0.6)',
              fontSize: '.78rem', fontWeight: 700, cursor: 'pointer', fontFamily: 'Inter, sans-serif',
              transition: 'all .15s',
            }}
            onMouseEnter={(e) => {
              if (!allSelected) { e.currentTarget.style.borderColor = 'rgba(239,68,68,0.4)'; e.currentTarget.style.color = '#EF4444' }
            }}
            onMouseLeave={(e) => {
              if (!allSelected) { e.currentTarget.style.borderColor = 'var(--border)'; e.currentTarget.style.color = 'rgba(255,255,255,0.6)' }
            }}
          >
            {allSelected ? 'Tout désélectionner' : 'Tout sélectionner'}
          </button>
        )}
      </div>

      {/* ── Grid images ── */}
      {expanded && (
        <div style={{
          padding: '1.125rem 1.25rem 1.25rem',
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fill, minmax(180px, 1fr))',
          gap: 14,
        }}>
          <ImageCard
            path={original_path}
            fileSizeKb={original_file_size_kb}
            isOriginal
            onPreview={openPreview}
          />
          {(duplicates ?? []).map((dup) => (
            <ImageCard
              key={dup.path}
              path={dup.path}
              similarity={dup.similarity_score}
              fileSizeKb={dup.file_size_kb}
              isOriginal={false}
              selectable={selectable}
              onPreview={openPreview}
            />
          ))}
        </div>
      )}

      {/* Lightbox */}
      {previewIdx != null && (
        <ImagePreview
          paths={allPaths}
          index={previewIdx}
          onIndexChange={setPreviewIdx}
          onClose={() => setPreviewIdx(null)}
          originalPath={original_path}
          similarityByPath={similarityByPath}
        />
      )}
    </div>
  )
}
