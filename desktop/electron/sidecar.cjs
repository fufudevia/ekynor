/**
 * Python sidecar manager — spawn, ready-check, graceful shutdown.
 *
 * En dev : on lance `python -m uvicorn api.main:app` depuis la racine du repo,
 * en mode WORKER_MODE=embedded (pas de Redis/Celery, scan in-process).
 *
 * En prod : on appelle le binaire bundlé `sidecar/ekynor-backend.exe` (généré par
 * PyInstaller en Phase 4). Le binaire embarque tout le code Python + deps.
 *
 * API publique :
 *   - start() → Promise<{ port, baseUrl }> résout quand /api/health répond 200
 *   - stop()  → Promise<void>             tue le process et attend la sortie
 */

const { spawn } = require('node:child_process')
const net = require('node:net')
const path = require('node:path')
const fs = require('node:fs')
const http = require('node:http')

const isDev = process.env.NODE_ENV === 'development'

let proc = null
let cachedPort = null

/* ── Port discovery ─────────────────────────────────────────────────────── */

/** Demande un port libre au système. Retourne un numéro entre 49152 et 65535. */
function findFreePort() {
  return new Promise((resolve, reject) => {
    const srv = net.createServer()
    srv.unref()
    srv.on('error', reject)
    srv.listen(0, '127.0.0.1', () => {
      const { port } = srv.address()
      srv.close(() => resolve(port))
    })
  })
}

/* ── Sidecar paths ──────────────────────────────────────────────────────── */

/** Racine du repo (en dev) ou de l'app installée (en prod). */
function _projectRoot() {
  // electron/main.cjs → desktop/ → repo root
  return path.resolve(__dirname, '..', '..')
}

/** Chemin vers le binaire/python à lancer + arguments. */
function _resolveCommand() {
  if (isDev) {
    // Dev : on utilise le Python du système. requirements.txt doit être installé.
    const cwd = _projectRoot()
    // Sur Windows, "py" est plus fiable que "python" (Windows Python launcher)
    const pyExe = process.platform === 'win32' ? 'py' : 'python'
    return {
      cmd: pyExe,
      args: ['-m', 'uvicorn', 'api.main:app', '--host', '127.0.0.1', '--log-level', 'info'],
      cwd,
    }
  }

  // Prod : binaire bundlé via electron-builder extraResources → resources/sidecar/
  // process.resourcesPath pointe vers <appDir>/resources en prod.
  const sidecarDir = path.join(process.resourcesPath, 'sidecar')
  const exeName = process.platform === 'win32' ? 'ekynor-backend.exe' : 'ekynor-backend'
  const exePath = path.join(sidecarDir, exeName)

  if (!fs.existsSync(exePath)) {
    throw new Error(
      `Sidecar binaire introuvable : ${exePath}. ` +
      `Lance "npm run build" depuis desktop/ pour le générer (Phase 4 : PyInstaller).`
    )
  }
  return { cmd: exePath, args: ['--host', '127.0.0.1'], cwd: sidecarDir }
}

/* ── Ready check ────────────────────────────────────────────────────────── */

function _ping(url, timeoutMs = 1500) {
  return new Promise((resolve) => {
    const req = http.get(url, { timeout: timeoutMs }, (res) => {
      // 200 = healthy, 503 = degraded (mais alive), tout 2xx/5xx = process up
      resolve(res.statusCode >= 200 && res.statusCode < 600)
      res.resume()
    })
    req.on('timeout', () => { req.destroy(); resolve(false) })
    req.on('error', () => resolve(false))
  })
}

async function _waitForReady(baseUrl, { timeoutMs = 30000, intervalMs = 250 } = {}) {
  const deadline = Date.now() + timeoutMs
  while (Date.now() < deadline) {
    if (await _ping(`${baseUrl}/api/health`)) return true
    await new Promise(r => setTimeout(r, intervalMs))
  }
  return false
}

/* ── Public API ─────────────────────────────────────────────────────────── */

async function start() {
  if (proc) {
    console.warn('[sidecar] start() appelé alors qu\'un process tourne déjà. No-op.')
    return { port: cachedPort, baseUrl: `http://127.0.0.1:${cachedPort}` }
  }

  const port = await findFreePort()
  cachedPort = port
  const baseUrl = `http://127.0.0.1:${port}`

  const { cmd, args, cwd } = _resolveCommand()
  const fullArgs = [...args, '--port', String(port)]

  console.info(`[sidecar] spawn ${cmd} ${fullArgs.join(' ')} (cwd=${cwd})`)

  proc = spawn(cmd, fullArgs, {
    cwd,
    env: {
      ...process.env,
      WORKER_MODE: 'embedded',
      // En desktop la DB SQLite vit dans le user data dir d'Electron — Phase 3.5.
      // Pour l'instant on laisse le défaut (./ekynor.db dans cwd).
      PYTHONIOENCODING: 'utf-8',
      PYTHONUNBUFFERED: '1',
      // Désactive les quotas en dev pour les tests locaux (retiré en prod)
      ...(isDev && { DEV_DISABLE_QUOTA: 'true' }),
    },
    stdio: ['ignore', 'pipe', 'pipe'],
    windowsHide: true,
  })

  proc.stdout.on('data', (d) => process.stdout.write(`[sidecar] ${d}`))
  proc.stderr.on('data', (d) => {
    const msg = d.toString()
    if (msg.includes('Invalid SOS parameters')) return
    process.stderr.write(`[sidecar] ${d}`)
  })
  proc.on('exit', (code, signal) => {
    console.info(`[sidecar] exited code=${code} signal=${signal}`)
    proc = null
  })
  proc.on('error', (err) => {
    console.error('[sidecar] spawn error:', err)
  })

  const ready = await _waitForReady(baseUrl)
  if (!ready) {
    await stop()
    throw new Error(
      `Sidecar non joignable sur ${baseUrl} après 30s. ` +
      `Vérifie que Python + requirements.txt sont installés (cf README desktop/).`
    )
  }

  console.info(`[sidecar] ready on ${baseUrl}`)
  return { port, baseUrl }
}

function stop() {
  return new Promise((resolve) => {
    if (!proc) return resolve()
    const pidToKill = proc.pid
    const onExit = () => resolve()
    proc.once('exit', onExit)

    try {
      // Sur Windows, SIGTERM n'arrête pas Python proprement → taskkill /F /T
      if (process.platform === 'win32') {
        spawn('taskkill', ['/PID', String(pidToKill), '/F', '/T'], { windowsHide: true })
      } else {
        proc.kill('SIGTERM')
        setTimeout(() => proc && proc.kill('SIGKILL'), 3000)
      }
    } catch (e) {
      console.error('[sidecar] stop error:', e)
      resolve()
    }

    // Garde-fou : si le process refuse de sortir en 5s, on résout quand même
    setTimeout(() => {
      proc?.removeListener('exit', onExit)
      proc = null
      resolve()
    }, 5000)
  })
}

module.exports = { start, stop }
