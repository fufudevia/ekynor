import { useEffect, useState, useCallback } from 'react'
import useAuthStore from '../store/authStore'
import platform from '../platform'

/**
 * Lightbox plein écran pour preview HD d'une image.
 *
 * Props :
 *   - paths            : array de chemins absolus à parcourir (le groupe de doublons)
 *   - index            : index courant dans `paths`
 *   - onClose          : callback de fermeture
 *   - onIndexChange    : callback quand l'user navigue ←/→
 *   - originalPath     : path de l'image marquée "originale" (badge vert)
 *   - similarityByPath : map { path: similarity } pour afficher la similarité
 */
export default function ImagePreview({ paths, index, onClose, onIndexChange, originalPath, similarityByPath = {} }) {
  const token = useAuthStore((s) => s.token)
  const [loaded, setLoaded] = useState(false)
  const [hidePath, setHidePath] = useState(false)
  const path = paths?.[index]
  const total = paths?.length ?? 0

  const goPrev = useCallback(() => {
    if (total <= 1) return
    onIndexChange?.((index - 1 + total) % total)
  }, [index, total, onIndexChange])

  const goNext = useCallback(() => {
    if (total <= 1) return
    onIndexChange?.((index + 1) % total)
  }, [index, total, onIndexChange])

  // Reset loaded state on path change for clean fade-in
  useEffect(() => { setLoaded(false) }, [path])

  // Keyboard nav: Esc / ←→
  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') onClose?.()
      else if (e.key === 'ArrowLeft') goPrev()
      else if (e.key === 'ArrowRight') goNext()
    }
    window.addEventListener('keydown', onKey)
    // Lock scroll while open
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      window.removeEventListener('keydown', onKey)
      document.body.style.overflow = prevOverflow
    }
  }, [goPrev, goNext, onClose])

  if (!path) return null

  const url = `${platform.getApiBaseUrl()}/api/thumb?path=${encodeURIComponent(path)}&size=2048&mode=fit&token=${encodeURIComponent(token || '')}`
  const filename = path.split(/[\\/]/).pop()
  const isOriginal = path === originalPath
  const similarity = similarityByPath[path]

  return (
    <div
      role="dialog"
      aria-modal="true"
      onClick={onClose}
      style={{
        position: 'fixed', inset: 0, zIndex: 9999,
        background: 'rgba(8,10,20,0.92)', backdropFilter: 'blur(20px)',
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        animation: 'ek-fade-in .15s ease-out',
      }}
    >
      {/* Top bar : filename + actions */}
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          position: 'absolute', top: 0, left: 0, right: 0,
          padding: '1.125rem 1.5rem',
          display: 'flex', alignItems: 'center', gap: 14,
          background: 'linear-gradient(to bottom, rgba(0,0,0,0.6), transparent)',
        }}
      >
        {isOriginal && (
          <span style={{
            display: 'inline-flex', alignItems: 'center', gap: 5,
            padding: '.32rem .65rem', borderRadius: 7,
            background: '#22C55E', color: '#fff',
            fontSize: '.7rem', fontWeight: 800, letterSpacing: '.06em',
          }}>
            <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
              <polyline points="20 6 9 17 4 12" />
            </svg>
            ORIGINAL
          </span>
        )}
        <div style={{ flex: 1, minWidth: 0 }}>
          <p style={{
            margin: 0, fontSize: '.9375rem', fontWeight: 700, color: '#fff',
            overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
          }} title={path}>
            {filename}
          </p>
          {!hidePath && (
            <p style={{
              margin: '2px 0 0', fontSize: '.75rem',
              color: 'rgba(255,255,255,0.5)', fontFamily: 'monospace',
              overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
            }} title={path}>
              {path}
            </p>
          )}
        </div>
        {similarity != null && (
          <span style={{
            padding: '.32rem .75rem', borderRadius: 999,
            background: 'rgba(255,107,44,0.15)', color: '#FF6B2C',
            border: '1px solid rgba(255,107,44,0.35)',
            fontSize: '.78rem', fontWeight: 800,
          }}>
            {Math.round(similarity)}% similarité
          </span>
        )}
        {total > 1 && (
          <span style={{
            padding: '.32rem .75rem', borderRadius: 999,
            background: 'rgba(255,255,255,0.08)', color: 'rgba(255,255,255,0.7)',
            fontSize: '.78rem', fontWeight: 700,
          }}>
            {index + 1} / {total}
          </span>
        )}
        <button
          onClick={() => setHidePath(v => !v)}
          title={hidePath ? 'Afficher le chemin' : 'Masquer le chemin'}
          style={{
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            width: 36, height: 36, borderRadius: 10, border: 'none',
            background: hidePath ? 'rgba(255,107,44,0.2)' : 'rgba(255,255,255,0.08)',
            color: hidePath ? '#FF6B2C' : 'rgba(255,255,255,0.6)',
            cursor: 'pointer', transition: 'background .15s, color .15s',
          }}
          onMouseEnter={e => { e.currentTarget.style.background = hidePath ? 'rgba(255,107,44,0.3)' : 'rgba(255,255,255,0.14)' }}
          onMouseLeave={e => { e.currentTarget.style.background = hidePath ? 'rgba(255,107,44,0.2)' : 'rgba(255,255,255,0.08)' }}
        >
          {hidePath ? (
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
          onClick={onClose}
          aria-label="Fermer"
          style={{
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            width: 36, height: 36, borderRadius: 10, border: 'none',
            background: 'rgba(255,255,255,0.08)', color: '#fff',
            cursor: 'pointer', transition: 'background .15s',
          }}
          onMouseEnter={(e) => e.currentTarget.style.background = 'rgba(239,68,68,0.4)'}
          onMouseLeave={(e) => e.currentTarget.style.background = 'rgba(255,255,255,0.08)'}
        >
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round">
            <line x1="18" y1="6" x2="6" y2="18" />
            <line x1="6" y1="6" x2="18" y2="18" />
          </svg>
        </button>
      </div>

      {/* Image — taille auto + fade-in */}
      <img
        key={path}
        src={url}
        alt={filename}
        onClick={(e) => e.stopPropagation()}
        onLoad={() => setLoaded(true)}
        style={{
          maxWidth: '90vw', maxHeight: '85vh', objectFit: 'contain',
          borderRadius: 8,
          boxShadow: '0 24px 60px rgba(0,0,0,0.5)',
          opacity: loaded ? 1 : 0, transition: 'opacity .25s ease-out',
          background: 'rgba(255,255,255,0.02)',
        }}
      />
      {!loaded && (
        <div style={{
          position: 'absolute', display: 'flex', alignItems: 'center', justifyContent: 'center',
          width: 48, height: 48, borderRadius: 999,
          border: '3px solid rgba(255,107,44,0.2)', borderTopColor: '#FF6B2C',
          animation: 'ek-spin .7s linear infinite',
        }} />
      )}

      {/* Nav arrows (visible only if multi-image) */}
      {total > 1 && (
        <>
          <button
            onClick={(e) => { e.stopPropagation(); goPrev() }}
            aria-label="Précédent"
            style={{
              position: 'absolute', left: 24, top: '50%', transform: 'translateY(-50%)',
              width: 48, height: 48, borderRadius: 999, border: 'none',
              background: 'rgba(255,255,255,0.08)', color: '#fff',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              cursor: 'pointer', transition: 'background .15s',
            }}
            onMouseEnter={(e) => e.currentTarget.style.background = 'rgba(255,107,44,0.5)'}
            onMouseLeave={(e) => e.currentTarget.style.background = 'rgba(255,255,255,0.08)'}
          >
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
              <polyline points="15 18 9 12 15 6" />
            </svg>
          </button>
          <button
            onClick={(e) => { e.stopPropagation(); goNext() }}
            aria-label="Suivant"
            style={{
              position: 'absolute', right: 24, top: '50%', transform: 'translateY(-50%)',
              width: 48, height: 48, borderRadius: 999, border: 'none',
              background: 'rgba(255,255,255,0.08)', color: '#fff',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              cursor: 'pointer', transition: 'background .15s',
            }}
            onMouseEnter={(e) => e.currentTarget.style.background = 'rgba(255,107,44,0.5)'}
            onMouseLeave={(e) => e.currentTarget.style.background = 'rgba(255,255,255,0.08)'}
          >
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
              <polyline points="9 18 15 12 9 6" />
            </svg>
          </button>
        </>
      )}

      {/* Bottom hint */}
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          position: 'absolute', bottom: 18, left: 0, right: 0,
          textAlign: 'center', fontSize: '.78rem', color: 'rgba(255,255,255,0.32)',
          letterSpacing: '.04em', userSelect: 'none', pointerEvents: 'none',
        }}
      >
        {total > 1
          ? '← → pour naviguer · Échap pour fermer'
          : 'Échap ou clic pour fermer'}
      </div>

      <style>{`
        @keyframes ek-spin { to { transform: rotate(360deg); } }
        @keyframes ek-fade-in { from { opacity: 0; } to { opacity: 1; } }
      `}</style>
    </div>
  )
}
