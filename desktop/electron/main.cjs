/**
 * Main process Ekynor Desktop.
 *
 * Cycle de vie :
 *   1. app.whenReady   → spawn sidecar Python sur port libre, attend /api/health
 *   2. createWindow    → BrowserWindow charge l'URL Vite (dev) ou le bundle (prod)
 *                        avec preload qui expose window.ekynorDesktop
 *   3. handlers IPC    → openFolder, showInExplorer, showNotification
 *   4. before-quit     → stop() sidecar gracieusement avant que l'app quitte
 */

const { app, BrowserWindow, dialog, shell, ipcMain, Notification } = require('electron')
const path = require('node:path')
const sidecar = require('./sidecar.cjs')

const isDev = process.env.NODE_ENV === 'development'
const DEV_URL = process.env.EKYNOR_DEV_URL || 'http://localhost:5173'

let mainWindow = null
let sidecarInfo = null  // { port, baseUrl }

/* ── Window ─────────────────────────────────────────────────────────────── */

function createWindow(apiBaseUrl) {
  mainWindow = new BrowserWindow({
    width: 1280,
    height: 820,
    minWidth: 980,
    minHeight: 640,
    backgroundColor: '#080A14',     // Cinema Dark — évite le flash blanc au boot
    title: 'Ekynor',
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,               // requis pour preload avec require()
      additionalArguments: [`--ekynor-api=${apiBaseUrl}`],
    },
    show: false,                    // affiché après ready-to-show pour éviter le flash
  })

  mainWindow.once('ready-to-show', () => mainWindow.show())

  if (isDev) {
    mainWindow.loadURL(DEV_URL)
    mainWindow.webContents.openDevTools({ mode: 'detach' })
  } else {
    // Prod : index.html du build Vite, qui est packagé via electron-builder.files
    const indexHtml = path.join(__dirname, '..', '..', 'frontend', 'dist', 'index.html')
    mainWindow.loadFile(indexHtml)
  }

  mainWindow.on('closed', () => { mainWindow = null })
}

/* ── IPC handlers ───────────────────────────────────────────────────────── */

function registerIpcHandlers() {
  // openFolder → string|null
  ipcMain.handle('ekynor:open-folder', async () => {
    const res = await dialog.showOpenDialog(mainWindow, {
      title: 'Sélectionner un dossier à scanner',
      properties: ['openDirectory'],
    })
    if (res.canceled || !res.filePaths.length) return null
    return res.filePaths[0]
  })

  // openMultipleFolders → string[]
  ipcMain.handle('ekynor:open-multiple-folders', async () => {
    const res = await dialog.showOpenDialog(mainWindow, {
      title: 'Sélectionner un ou plusieurs dossiers à scanner',
      properties: ['openDirectory', 'multiSelections'],
    })
    if (res.canceled) return []
    return res.filePaths
  })

  // showNotification (fire-and-forget)
  ipcMain.on('ekynor:notify', (_event, { title, body }) => {
    if (Notification.isSupported()) {
      new Notification({ title: String(title || 'Ekynor'), body: String(body || '') }).show()
    }
  })

  // showInExplorer (fire-and-forget)
  ipcMain.on('ekynor:show-in-explorer', (_event, targetPath) => {
    if (typeof targetPath === 'string' && targetPath.length > 0) {
      shell.showItemInFolder(targetPath)
    }
  })
}

/* ── App lifecycle ──────────────────────────────────────────────────────── */

// Garantit qu'une seule instance tourne (double-clic install par ex.)
const gotLock = app.requestSingleInstanceLock()
if (!gotLock) {
  app.quit()
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore()
      mainWindow.focus()
    }
  })

  app.whenReady().then(async () => {
    registerIpcHandlers()

    try {
      sidecarInfo = await sidecar.start()
    } catch (err) {
      console.error('[main] Échec démarrage sidecar :', err)
      dialog.showErrorBox(
        'Ekynor — démarrage impossible',
        `Le moteur de scan n'a pas pu démarrer.\n\n${err.message}\n\n` +
        `Si le problème persiste, contacte le support.`
      )
      app.quit()
      return
    }

    createWindow(sidecarInfo.baseUrl)

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) createWindow(sidecarInfo.baseUrl)
    })
  })
}

app.on('window-all-closed', () => {
  // Sur macOS l'app reste typiquement active sans fenêtre. On garde le comportement
  // mais on s'en fout pour l'instant : on cible Windows.
  if (process.platform !== 'darwin') app.quit()
})

app.on('before-quit', async (event) => {
  if (sidecarInfo) {
    event.preventDefault()
    console.info('[main] Arrêt du sidecar avant quit...')
    try { await sidecar.stop() } catch (e) { console.error('[main] sidecar.stop:', e) }
    sidecarInfo = null
    app.exit(0)
  }
})
