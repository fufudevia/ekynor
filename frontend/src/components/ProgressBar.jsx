export default function ProgressBar({ percent = 0, message = '', status = 'running' }) {
  const isError = status === 'failed'
  const isDone  = status === 'done'

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <span style={{ color: 'var(--muted)', fontSize: '.9375rem', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: '80%' }}>
          {message || 'Initialisation…'}
        </span>
        <span style={{ color: isError ? 'var(--danger)' : isDone ? 'var(--success)' : 'var(--primary)', fontWeight: 700, fontSize: '.9375rem', fontVariantNumeric: 'tabular-nums', marginLeft: 8, flexShrink: 0 }}>
          {Math.round(percent)}%
        </span>
      </div>
      <div className="progress-track" style={{ height: 9 }}>
        <div
          className="progress-fill"
          style={{
            width: `${Math.min(100, Math.max(0, percent))}%`,
            background: isError
              ? 'var(--danger)'
              : isDone
              ? '#22c55e'
              : undefined,
            transition: 'width .4s ease, background .3s',
          }}
        />
      </div>
    </div>
  )
}
