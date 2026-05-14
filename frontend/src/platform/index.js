/**
 * Couche d'abstraction Platform — pont vers le runtime Electron.
 *
 * Ekynor est une application Desktop. Cette couche centralise tous les appels
 * au runtime natif exposé par le preload script Electron (`window.ekynorDesktop`).
 *
 * En dev (Vite seul, sans Electron), le bridge n'est pas injecté : on retombe
 * sur des fallbacks minimalistes (input file pour `openFolder`, base URL vide
 * pour passer par le proxy Vite). L'UX reste cohérente "desktop" — pas de
 * branchements web/desktop ailleurs dans l'app.
 *
 * @module platform
 */

const bridge = () => (typeof window !== 'undefined' ? window.ekynorDesktop : null)

/** True si le runtime Electron est présent (build ou dev avec sidecar). */
export const isDesktop = () => !!bridge()

/* ── Folder picker ─────────────────────────────────────────────────────── */

/**
 * Ouvre le dialog natif Electron pour sélectionner un dossier.
 * Fallback dev (sans Electron) : input[webkitdirectory] → on récupère au moins
 * le nom du dossier pour permettre les tests UI sans sidecar.
 *
 * @returns {Promise<string|null>}
 */
export async function openFolder() {
  const b = bridge()
  if (b?.openFolder) {
    try { return await b.openFolder() }
    catch (e) { console.error('[platform] openFolder threw', e); return null }
  }
  return _openFolderFallback()
}

/**
 * Sélection multi-dossiers via dialog natif Electron.
 * @returns {Promise<string[]>}
 */
export async function openMultipleFolders() {
  const b = bridge()
  if (b?.openMultipleFolders) {
    try { return (await b.openMultipleFolders()) || [] }
    catch (e) { console.error('[platform] openMultipleFolders threw', e); return [] }
  }
  const f = await _openFolderFallback()
  return f ? [f] : []
}

function _openFolderFallback() {
  return new Promise((resolve) => {
    const input = document.createElement('input')
    input.type = 'file'
    input.multiple = true
    input.webkitdirectory = true
    input.style.display = 'none'

    input.addEventListener('change', () => {
      const files = [...(input.files || [])]
      document.body.removeChild(input)
      if (!files.length) return resolve(null)
      const rel = files[0].webkitRelativePath
      resolve(rel ? rel.split('/')[0] : (files[0].name ?? null))
    }, { once: true })

    input.addEventListener('cancel', () => {
      document.body.removeChild(input); resolve(null)
    }, { once: true })

    document.body.appendChild(input)
    input.click()
  })
}

/* ── System integration ────────────────────────────────────────────────── */

/** Notification système (native Electron). No-op si bridge absent. */
export function showNotification(title, body) {
  const b = bridge()
  if (!b?.showNotification) return
  try { b.showNotification(title, body) }
  catch (e) { console.error('[platform] showNotification threw', e) }
}

/** Révéler un fichier dans l'explorateur (Windows/macOS/Linux). */
export function showInExplorer(path) {
  const b = bridge()
  if (!b?.showInExplorer) return
  try { b.showInExplorer(path) }
  catch (e) { console.error('[platform] showInExplorer threw', e) }
}

/** Chemin absolu d'un File (drag&drop) via webUtils.getPathForFile. */
export function getPathForFile(file) {
  const b = bridge()
  if (!b?.getPathForFile) return null
  try { return b.getPathForFile(file) || null }
  catch (e) { console.error('[platform] getPathForFile threw', e); return null }
}

/**
 * Base URL du sidecar Python.
 *  - Bridge présent : port aléatoire spawné par Electron
 *  - Fallback dev   : "" → proxy Vite (/api/* → localhost:8001)
 */
export function getApiBaseUrl() {
  const b = bridge()
  return b?.apiBaseUrl ?? ''
}

export default {
  isDesktop,
  openFolder,
  openMultipleFolders,
  showNotification,
  showInExplorer,
  getPathForFile,
  getApiBaseUrl,
}
