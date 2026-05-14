function Stat({ label, value, sub }) {
  return (
    <div className="card p-4 text-center">
      <p className="text-2xl font-bold gradient-text">{value ?? '—'}</p>
      <p className="text-sm font-medium mt-1" style={{ color: 'var(--fg)' }}>{label}</p>
      {sub && <p className="text-xs mt-0.5" style={{ color: 'var(--muted)' }}>{sub}</p>}
    </div>
  )
}

export default function StatsPanel({ stats }) {
  if (!stats) return null

  const {
    total_scanned,
    total_groups,
    total_duplicates,
    cache_hits,
    cache_misses,
    comparisons,
    rotation_detected,
    crop_detected,
    color_shift_detected,
  } = stats

  const cacheTotal = (cache_hits ?? 0) + (cache_misses ?? 0)
  const cacheRate = cacheTotal > 0 ? Math.round((cache_hits / cacheTotal) * 100) : null

  return (
    <div className="space-y-4">
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(140px, 1fr))', gap: 12 }}>
        <Stat label="Images analysées" value={total_scanned?.toLocaleString()} />
        <Stat label="Groupes détectés" value={total_groups?.toLocaleString()} />
        <Stat label="Doublons trouvés" value={total_duplicates?.toLocaleString()} />
        <Stat label="Comparaisons" value={comparisons?.toLocaleString()} />
        {cacheRate != null && (
          <Stat label="Cache hit rate" value={`${cacheRate}%`} sub={`${cache_hits}/${cacheTotal}`} />
        )}
      </div>

      {(rotation_detected || crop_detected || color_shift_detected) ? (
        <div className="card p-4">
          <p className="text-sm font-semibold mb-2" style={{ color: 'var(--fg)' }}>
            Transformations détectées
          </p>
          <div className="flex gap-4 flex-wrap text-sm" style={{ color: 'var(--muted)' }}>
            {rotation_detected > 0 && <span>Rotation : <strong>{rotation_detected}</strong></span>}
            {crop_detected > 0 && <span>Recadrage : <strong>{crop_detected}</strong></span>}
            {color_shift_detected > 0 && <span>Couleur shift : <strong>{color_shift_detected}</strong></span>}
          </div>
        </div>
      ) : null}
    </div>
  )
}
