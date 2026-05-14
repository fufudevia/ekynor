import { useState, useRef } from 'react'
import useScanStore from '../store/scanStore'
import platform from '../platform'

/* ── Path helpers ───────────────────────────────────────────────────────── */
function parseFileUri(uri) {
  const u = uri.trim()
  if (u.startsWith('file:///')) return decodeURIComponent(u.slice(8)).replace(/\//g, '\\')
  if (u.startsWith('file://'))  return decodeURIComponent(u.slice(7))
  return u
}

/* ── Path helpers ───────────────────────────────────────────────────────── */
function baseName(path) {
  return path.replace(/[/\\]+$/, '').split(/[/\\]/).filter(Boolean).pop() || path
}

/* ── Directory item with inline edit ───────────────────────────────────── */
function DirItem({ dir, onRemove, onRename, hidePath }) {
  const [editing, setEditing] = useState(false)
  const [val, setVal] = useState(dir)

  function commit() {
    const v = val.trim()
    if (v && v !== dir) onRename(dir, v)
    else setVal(dir)
    setEditing(false)
  }

  return (
    <div style={{
      display: 'flex', alignItems: 'center', gap: 10,
      background: 'rgba(255,255,255,0.03)',
      border: '1px solid var(--border)',
      borderRadius: 10,
      padding: '.55rem .85rem',
      transition: 'border-color .15s, background .15s',
    }}
      onMouseEnter={e => {
        e.currentTarget.style.borderColor = 'rgba(255,107,44,0.3)'
        e.currentTarget.style.background = 'rgba(255,107,44,0.04)'
      }}
      onMouseLeave={e => {
        e.currentTarget.style.borderColor = 'var(--border)'
        e.currentTarget.style.background = 'rgba(255,255,255,0.03)'
      }}
    >
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="rgba(255,107,44,0.8)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0 }}>
        <path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"/>
      </svg>

      {editing ? (
        <input
          autoFocus
          value={val}
          onChange={e => setVal(e.target.value)}
          onBlur={commit}
          onKeyDown={e => { if (e.key === 'Enter') commit(); if (e.key === 'Escape') { setVal(dir); setEditing(false) } }}
          style={{
            flex: 1, background: 'rgba(255,255,255,0.06)',
            border: '1px solid rgba(255,107,44,0.45)', borderRadius: 6,
            color: '#fff', fontSize: '.875rem', padding: '2px 8px',
            outline: 'none', fontFamily: 'Inter, sans-serif',
          }}
        />
      ) : (
        <span
          title={dir}
          onClick={() => setEditing(true)}
          style={{ flex: 1, fontSize: '.875rem', color: 'var(--fg)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', cursor: 'text', fontFamily: 'monospace' }}
        >
          {hidePath ? baseName(dir) : dir}
        </span>
      )}

      <button
        onClick={() => setEditing(true)}
        title="Modifier le chemin"
        style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'rgba(255,255,255,0.25)', padding: '2px 3px', flexShrink: 0, display: 'flex', transition: 'color .15s' }}
        onMouseEnter={e => e.currentTarget.style.color = 'rgba(255,255,255,0.7)'}
        onMouseLeave={e => e.currentTarget.style.color = 'rgba(255,255,255,0.25)'}
      >
        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/>
          <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/>
        </svg>
      </button>
      <button
        onClick={() => onRemove(dir)}
        title="Retirer"
        style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'rgba(255,255,255,0.25)', padding: '2px 3px', flexShrink: 0, display: 'flex', transition: 'color .15s' }}
        onMouseEnter={e => e.currentTarget.style.color = '#EF4444'}
        onMouseLeave={e => e.currentTarget.style.color = 'rgba(255,255,255,0.25)'}
      >
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round">
          <line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>
        </svg>
      </button>
    </div>
  )
}

/* ── ScanForm ────────────────────────────────────────────────────────────── */
export default function ScanForm({ onLaunch, loading }) {
  const { directories, config, addDirectory, removeDirectory, clearDirectories, setConfig } =
    useScanStore()

  const [isDragging, setIsDragging] = useState(false)
  const [showManual, setShowManual] = useState(false)
  const [manualInput, setManualInput] = useState('')
  const [hidePaths, setHidePaths] = useState(false)
  const dragCounter = useRef(0)

  async function handleZoneClick(e) {
    if (e.target.closest('button')) return
    const path = await platform.openFolder()
    if (path) addDirectory(path)
  }

  function handleDragEnter(e) {
    e.preventDefault(); e.stopPropagation()
    dragCounter.current++
    setIsDragging(true)
  }

  function handleDragLeave(e) {
    e.preventDefault(); e.stopPropagation()
    dragCounter.current--
    if (dragCounter.current <= 0) { dragCounter.current = 0; setIsDragging(false) }
  }

  function handleDragOver(e) {
    e.preventDefault(); e.stopPropagation()
    e.dataTransfer.dropEffect = 'copy'
  }

  function handleDrop(e) {
    e.preventDefault(); e.stopPropagation()
    dragCounter.current = 0
    setIsDragging(false)
    const dt = e.dataTransfer

    // 1. text/uri-list — Windows Explorer drag on Chrome/Edge
    const uriList = dt.getData('text/uri-list')
    if (uriList?.trim()) {
      const paths = uriList.split(/\r?\n/)
        .map(s => s.trim())
        .filter(s => s && !s.startsWith('#'))
        .map(parseFileUri)
        .filter(Boolean)
      if (paths.length) { paths.forEach(addDirectory); return }
    }

    // 2. text / text/plain — shell drag or path pasted as text
    const text = dt.getData('text') || dt.getData('text/plain')
    if (text?.trim()) {
      text.split(/\r?\n/).forEach(l => { const t = l.trim(); if (t) addDirectory(t) })
      return
    }

    // 3. items — Electron : webUtils.getPathForFile (chemin absolu garanti)
    const items = [...(dt.items || [])]
    const found = []
    for (const item of items) {
      if (item.kind !== 'file') continue
      const file = item.getAsFile()
      if (!file) continue

      const absPath = platform.getPathForFile(file)
      if (absPath) { found.push(absPath); continue }

      // Legacy file.path (Electron < 32 patché) — fallback de transition
      if (file.path) { found.push(file.path); continue }

      if (file.name) found.push(file.name)
    }
    if (found.length) found.forEach(addDirectory)
  }

  function handleManualAdd(e) {
    e.preventDefault()
    const v = manualInput.trim()
    if (v) { addDirectory(v); setManualInput('') }
  }

  function handleRename(oldPath, newPath) {
    removeDirectory(oldPath)
    addDirectory(newPath)
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.125rem' }}>

      {/* ── Drop zone ── */}
      <div
        role="button"
        tabIndex={0}
        onClick={handleZoneClick}
        onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') handleZoneClick(e) }}
        onDrop={handleDrop}
        onDragOver={handleDragOver}
        onDragEnter={handleDragEnter}
        onDragLeave={handleDragLeave}
        className={`drop-zone${isDragging ? ' drag-over' : ''}`}
        style={{
          padding: '2.25rem 1.5rem',
          textAlign: 'center',
          cursor: 'pointer',
          userSelect: 'none',
          outline: 'none',
          transition: 'background .2s, border-color .2s, transform .12s',
          transform: isDragging ? 'scale(1.015)' : 'scale(1)',
        }}
        onMouseEnter={e => {
          if (!isDragging) {
            e.currentTarget.style.background = 'rgba(255,107,44,0.07)'
            e.currentTarget.style.borderColor = 'rgba(255,107,44,0.55)'
          }
        }}
        onMouseLeave={e => {
          if (!isDragging) {
            e.currentTarget.style.background = ''
            e.currentTarget.style.borderColor = ''
          }
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'center', marginBottom: 14 }}>
          <div style={{
            width: 64, height: 64, borderRadius: 18,
            background: isDragging ? 'rgba(255,107,44,0.22)' : 'rgba(255,107,44,0.1)',
            border: `1.5px solid ${isDragging ? '#FF6B2C' : 'rgba(255,107,44,0.3)'}`,
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            color: '#FF6B2C',
            transition: 'all .2s',
            boxShadow: isDragging ? '0 0 20px rgba(255,107,44,0.2)' : 'none',
          }}>
            {isDragging ? (
              <svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/>
                <polyline points="17 8 12 3 7 8"/>
                <line x1="12" y1="3" x2="12" y2="15"/>
              </svg>
            ) : (
              <svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                <path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"/>
                <line x1="12" y1="11" x2="12" y2="17"/>
                <polyline points="9 14 12 17 15 14"/>
              </svg>
            )}
          </div>
        </div>

        <p style={{ margin: '0 0 5px', color: isDragging ? '#FF6B2C' : 'var(--fg)', fontSize: '1rem', fontWeight: 700, transition: 'color .2s' }}>
          {isDragging ? 'Relâchez pour ajouter' : 'Cliquez ou glissez un dossier ici'}
        </p>
        <p style={{ margin: 0, color: 'var(--muted)', fontSize: '.875rem' }}>
          {isDragging ? 'Dossier détecté' : 'Sélection via l\'explorateur ou glisser-déposer'}
        </p>
      </div>

      {/* ── Directory list ── */}
      {directories.length > 0 && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: '.78rem', fontWeight: 700, color: 'rgba(255,255,255,0.55)', letterSpacing: '.06em', textTransform: 'uppercase' }}>
              {directories.length} dossier{directories.length > 1 ? 's' : ''} à scanner
            </span>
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
                onClick={clearDirectories}
                style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'rgba(255,255,255,0.3)', fontSize: '.8125rem', fontFamily: 'Inter, sans-serif', padding: '2px 0', transition: 'color .15s' }}
                onMouseEnter={e => e.currentTarget.style.color = '#EF4444'}
                onMouseLeave={e => e.currentTarget.style.color = 'rgba(255,255,255,0.3)'}
              >
                Tout effacer
              </button>
            </div>
          </div>
          {directories.map(dir => (
            <DirItem
              key={dir}
              dir={dir}
              onRemove={removeDirectory}
              onRename={handleRename}
              hidePath={hidePaths}
            />
          ))}
        </div>
      )}

      {/* ── Manual path input ── */}
      <div>
        <button
          onClick={() => setShowManual(v => !v)}
          style={{
            background: 'none', border: 'none', cursor: 'pointer', padding: 0,
            color: 'rgba(255,255,255,0.4)', fontSize: '.8125rem', fontFamily: 'Inter, sans-serif',
            display: 'flex', alignItems: 'center', gap: 5,
            transition: 'color .15s',
          }}
          onMouseEnter={e => e.currentTarget.style.color = 'rgba(255,255,255,0.7)'}
          onMouseLeave={e => e.currentTarget.style.color = 'rgba(255,255,255,0.4)'}
        >
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" style={{ transform: showManual ? 'rotate(90deg)' : 'none', transition: 'transform .2s' }}>
            <polyline points="9 18 15 12 9 6"/>
          </svg>
          Saisir un chemin manuellement
        </button>

        {showManual && (
          <form onSubmit={handleManualAdd} style={{ display: 'flex', gap: 8, marginTop: 8 }}>
            <input
              autoFocus
              type="text"
              value={manualInput}
              onChange={e => setManualInput(e.target.value)}
              placeholder="C:\Users\…\Photos"
              style={{
                flex: 1, padding: '.575rem .875rem', borderRadius: 8,
                border: '1px solid rgba(255,107,44,0.4)',
                background: 'rgba(255,107,44,0.04)',
                color: 'var(--fg)', fontSize: '.9rem', outline: 'none', fontFamily: 'Inter, sans-serif',
              }}
            />
            <button type="submit" className="btn btn-primary" style={{ padding: '.575rem 1rem', flexShrink: 0 }}>
              +
            </button>
          </form>
        )}
      </div>

      {/* ── Configuration ── */}
      <div style={{ background: 'var(--surface-raised)', border: '1px solid var(--border)', borderRadius: 13, padding: '1.125rem 1.25rem', display: 'flex', flexDirection: 'column', gap: '1.125rem' }}>
        <p style={{ margin: 0, fontWeight: 700, fontSize: '.9375rem', color: 'var(--fg)' }}>
          Configuration
        </p>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <label style={{ fontSize: '.875rem', color: 'rgba(255,255,255,0.6)' }}>Seuil de similarité</label>
            <span style={{
              fontSize: '.9375rem', fontWeight: 800,
              background: 'linear-gradient(135deg, #FF6B2C, #FF3D00)',
              WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent',
            }}>
              {config.similarity_threshold}
            </span>
          </div>
          <input
            type="range" min={3} max={20} value={config.similarity_threshold}
            onChange={e => setConfig({ similarity_threshold: Number(e.target.value) })}
            style={{ width: '100%', accentColor: 'var(--primary)', cursor: 'pointer' }}
          />
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '.72rem', color: 'rgba(255,255,255,0.3)' }}>
            <span>Strict (3)</span><span>Tolérant (20)</span>
          </div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.625rem' }}>
          {[
            { key: 'strict_mode', label: 'Mode strict',      hint: 'Réduit les faux positifs' },
            { key: 'use_cache',   label: 'Utiliser le cache', hint: 'Accélère les re-scans' },
            { key: 'recursive',   label: 'Récursif',          hint: 'Inclure les sous-dossiers' },
          ].map(({ key, label, hint }) => (
            <label key={key} style={{ display: 'flex', alignItems: 'center', gap: 12, cursor: 'pointer' }}>
              <input
                type="checkbox" checked={config[key]}
                onChange={e => setConfig({ [key]: e.target.checked })}
                style={{ width: 17, height: 17, accentColor: 'var(--primary)', cursor: 'pointer', flexShrink: 0 }}
              />
              <div>
                <p style={{ margin: 0, fontSize: '.9375rem', fontWeight: 500, color: 'var(--fg)' }}>{label}</p>
                <p style={{ margin: 0, fontSize: '.78rem', color: 'rgba(255,255,255,0.4)' }}>{hint}</p>
              </div>
            </label>
          ))}
        </div>
      </div>

      {/* ── Launch button ── */}
      <button
        style={{
          width: '100%', padding: '.875rem', fontSize: '1rem', fontWeight: 700, borderRadius: 12,
          border: 'none', cursor: directories.length === 0 || loading ? 'not-allowed' : 'pointer',
          background: directories.length === 0 || loading
            ? 'rgba(255,255,255,0.06)'
            : 'linear-gradient(135deg, #FF6B2C, #FF3D00)',
          color: directories.length === 0 || loading ? 'rgba(255,255,255,0.3)' : '#fff',
          boxShadow: directories.length === 0 || loading ? 'none' : '0 8px 24px rgba(255,107,44,0.32)',
          fontFamily: 'Inter, sans-serif',
          transition: 'all .2s',
        }}
        disabled={directories.length === 0 || loading}
        onClick={onLaunch}
      >
        {loading ? (
          <span style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 9 }}>
            <span style={{ width: 16, height: 16, border: '2px solid rgba(255,255,255,0.3)', borderTopColor: '#fff', borderRadius: '50%', display: 'inline-block', animation: 'spin .7s linear infinite' }} />
            Lancement en cours…
          </span>
        ) : (
          <span style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><polygon points="5 3 19 12 5 21 5 3"/></svg>
            Lancer le scan
          </span>
        )}
      </button>

    </div>
  )
}
