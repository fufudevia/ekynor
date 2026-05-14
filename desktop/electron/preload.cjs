/**
 * Preload script — expose une API native sécurisée au renderer (React).
 *
 * Le renderer accède à `window.ekynorDesktop.*` qui sont des wrappers IPC.
 * Aucun module Node n'est exposé directement au renderer (sécurité Electron) :
 * tout passe par contextBridge + ipcRenderer.invoke.
 *
 * Le contrat de cette API correspond exactement à celui attendu par
 * `frontend/src/platform/index.js`.
 */

const { contextBridge, ipcRenderer, webUtils } = require('electron')

// L'apiBaseUrl est injectée en variable d'env additional-arguments par le main.
// On la récupère via process.argv (chaque arg `--ekynor-api=<url>` est parsé ici).
function _readApiBaseUrl() {
  const arg = process.argv.find((a) => a.startsWith('--ekynor-api='))
  return arg ? arg.slice('--ekynor-api='.length) : ''
}

contextBridge.exposeInMainWorld('ekynorDesktop', {
  /** URL du sidecar Python — ex: "http://127.0.0.1:54213" */
  apiBaseUrl: _readApiBaseUrl(),

  /** Ouvrir un dialog de sélection de dossier. Retourne le path absolu ou null. */
  openFolder: () => ipcRenderer.invoke('ekynor:open-folder'),

  /** Sélection multiple de dossiers. Retourne un tableau (vide si annulé). */
  openMultipleFolders: () => ipcRenderer.invoke('ekynor:open-multiple-folders'),

  /** Notification système native. */
  showNotification: (title, body) => ipcRenderer.send('ekynor:notify', { title, body }),

  /** Ouvrir le dossier parent du fichier dans l'explorateur Windows. */
  showInExplorer: (path) => ipcRenderer.send('ekynor:show-in-explorer', path),

  /**
   * Résout le chemin absolu d'un File (depuis un drag&drop ou input file).
   * Remplace l'ancien `file.path` (deprecated en Electron 32+).
   * Retourne le path ou "" si non résolvable.
   */
  getPathForFile: (file) => {
    try { return webUtils.getPathForFile(file) || '' }
    catch { return '' }
  },

  /** Métadonnées (utiles pour debug / about screen). */
  versions: {
    electron: process.versions.electron,
    chrome: process.versions.chrome,
    node: process.versions.node,
  },
})
