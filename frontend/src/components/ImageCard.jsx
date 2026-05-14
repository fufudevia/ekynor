import { useState } from 'react'
import useScanStore from '../store/scanStore'
import useAuthStore from '../store/authStore'
import platform from '../platform'

function formatBytes(bytes) {
  if (bytes == null) return null
  const kb = bytes
  return kb < 1024 ? `${Math.round(kb)} KB` : `${(kb / 1024).toFixed(1)} MB`
}

function buildThumbUrl(path, token, size = 256) {
  if (!path || !token) return ''
  const base = platform.getApiBaseUrl()
  const params = new URLSearchParams({ path, size: String(size), mode: 'cover', token })
  return `${base}/api/thumb?${params.toString()}`
}

/**
 * Card image moderne pour la grille de résultats.
 *
 * Props :
 *   - path        : chemin absolu de l'image
 *   - similarity  : score 0-100 (déjà clampé backend)
 *   - fileSizeKb  : taille fichier en Ko
 *   - isOriginal  : true si c'est l'original du groupe
 *   - selectable  : afficher la checkbox de sélection
 *   - onPreview   : callback (path) → ouvre la lightbox
 */
export default function ImageCard({ path, similarity, fileSizeKb, isOriginal, selectable = false, onPreview }) {
  const toggleDuplicate = useScanStore((s) => s.toggleDuplicate)
  const selectedDuplicates = useScanStore((s) => s.selectedDuplicates)
  const token = useAuthStore((s) => s.token)
  const isSelected = selectedDuplicates.has(path)
  const [hover, setHover] = useState(false)
  const [imgError, setImgError] = useState(false)

  const filename = path.split(/[\\/]/).pop()
  const sizeStr = formatBytes(fileSizeKb)
  const thumbUrl = buildThumbUrl(path, token)

  const accentColor = isOriginal ? '#22C55E' : isSelected ? '#EF4444' : null
  const borderColor = accentColor
    ?? (hover ? 'rgba(255,107,44,0.45)' : 'rgba(255,255,255,0.06)')

  return (
    <div
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => setHover(false)}
      style={{
        position: 'relative',
        borderRadius: 14,
        overflow: 'hidden',
        background: 'var(--surface-raised)',
        border: `1.5px solid ${borderColor}`,
        boxShadow: hover
          ? '0 8px 24px rgba(0,0,0,0.35), 0 0 0 1px rgba(255,107,44,0.1)'
          : '0 2px 6px rgba(0,0,0,0.18)',
        transform: hover ? 'translateY(-2px)' : 'translateY(0)',
        transition: 'transform .18s, box-shadow .18s, border-color .18s',
        opacity: isSelected ? 0.78 : 1,
      }}
    >
      {/* Thumb */}
      <button
        type="button"
        onClick={() => onPreview?.(path)}
        aria-label={`Voir ${filename} en grand`}
        style={{
          display: 'block', width: '100%', aspectRatio: '1 / 1',
          padding: 0, border: 'none', cursor: 'zoom-in',
          background: 'rgba(255,255,255,0.02)',
          position: 'relative', overflow: 'hidden',
        }}
      >
        {thumbUrl && !imgError ? (
          <img
            src={thumbUrl}
            alt={filename}
            loading="lazy"
            onError={() => setImgError(true)}
            style={{
              width: '100%', height: '100%', objectFit: 'cover',
              display: 'block',
              transform: hover ? 'scale(1.04)' : 'scale(1)',
              transition: 'transform .35s ease-out',
            }}
          />
        ) : (
          <div style={{
            width: '100%', height: '100%',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            color: 'rgba(255,255,255,0.18)',
          }}>
            <svg width="42" height="42" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
              <rect x="3" y="3" width="18" height="18" rx="2" ry="2" />
              <circle cx="8.5" cy="8.5" r="1.5" />
              <polyline points="21 15 16 10 5 21" />
            </svg>
          </div>
        )}

        {/* Hover overlay : icône loupe */}
        <div style={{
          position: 'absolute', inset: 0,
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          background: 'rgba(0,0,0,0.35)',
          opacity: hover ? 1 : 0, transition: 'opacity .15s',
          pointerEvents: 'none',
        }}>
          <div style={{
            width: 44, height: 44, borderRadius: 999,
            background: 'rgba(255,107,44,0.95)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            color: '#fff', boxShadow: '0 6px 18px rgba(255,107,44,0.55)',
          }}>
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="11" cy="11" r="7" />
              <line x1="21" y1="21" x2="16.65" y2="16.65" />
              <line x1="11" y1="8" x2="11" y2="14" />
              <line x1="8" y1="11" x2="14" y2="11" />
            </svg>
          </div>
        </div>

        {/* Badge ORIGINAL (top-left) */}
        {isOriginal && (
          <span style={{
            position: 'absolute', top: 8, left: 8,
            display: 'inline-flex', alignItems: 'center', gap: 4,
            padding: '.22rem .5rem', borderRadius: 6,
            background: '#22C55E', color: '#fff',
            fontSize: '.62rem', fontWeight: 800, letterSpacing: '.06em',
            boxShadow: '0 2px 8px rgba(34,197,94,0.4)',
          }}>
            <svg width="9" height="9" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
              <polyline points="20 6 9 17 4 12" />
            </svg>
            ORIGINAL
          </span>
        )}

        {/* Badge similarité (top-right, sauf si original) */}
        {!isOriginal && similarity != null && (
          <span style={{
            position: 'absolute', top: 8, right: 8,
            padding: '.22rem .55rem', borderRadius: 6,
            background: 'rgba(8,10,20,0.78)', color: '#FF6B2C',
            border: '1px solid rgba(255,107,44,0.35)',
            backdropFilter: 'blur(6px)',
            fontSize: '.7rem', fontWeight: 800,
          }}>
            {Math.round(similarity)}%
          </span>
        )}

        {/* Checkbox de sélection (bottom-right) */}
        {selectable && !isOriginal && (
          <span
            onClick={(e) => { e.stopPropagation(); e.preventDefault(); toggleDuplicate(path) }}
            style={{
              position: 'absolute', bottom: 8, right: 8,
              width: 24, height: 24, borderRadius: 7, cursor: 'pointer',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              background: isSelected ? '#EF4444' : 'rgba(8,10,20,0.78)',
              border: `1.5px solid ${isSelected ? '#EF4444' : 'rgba(255,255,255,0.4)'}`,
              backdropFilter: 'blur(6px)',
              transition: 'background .15s, border-color .15s',
            }}
          >
            {isSelected && (
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
                <polyline points="20 6 9 17 4 12" />
              </svg>
            )}
          </span>
        )}
      </button>

      {/* Meta footer */}
      <div style={{ padding: '.625rem .75rem .75rem', display: 'flex', flexDirection: 'column', gap: 3 }}>
        <p
          title={path}
          style={{
            margin: 0, fontSize: '.8125rem', fontWeight: 600, color: 'var(--fg)',
            overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
          }}
        >
          {filename}
        </p>
        {sizeStr && (
          <p style={{ margin: 0, fontSize: '.72rem', color: 'rgba(255,255,255,0.4)' }}>
            {sizeStr}
          </p>
        )}
      </div>
    </div>
  )
}
