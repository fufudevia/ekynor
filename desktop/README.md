# Ekynor Desktop (Electron)

Wrapper Electron pour l'app Ekynor — Windows-first, Python sidecar embarqué.

## Architecture

```
┌──────────────────────────────────────┐
│ Electron Main Process (main.cjs)     │
│   ├─ spawn Python sidecar             │
│   │  (uvicorn embedded, port libre)   │
│   ├─ BrowserWindow (Cinema Dark)      │
│   └─ IPC handlers (dialog/shell/notif)│
└──────────────────────────────────────┘
              │
              ▼ contextBridge (preload.cjs)
┌──────────────────────────────────────┐
│ Renderer (React buildé via Vite)     │
│   window.ekynorDesktop.openFolder()   │
│   window.ekynorDesktop.apiBaseUrl     │
│   ↓ HTTP                              │
│   http://127.0.0.1:<port>/api/*       │
└──────────────────────────────────────┘
```

## Pré-requis

- Node.js ≥ 18 — pour Electron + npm
- Python ≥ 3.11 — sur Windows : `py` (Windows Python launcher) doit être dans le PATH
- Dépendances Python installées : `pip install -r ../requirements.txt`

## Dev (live reload)

```powershell
cd desktop
npm install                  # une seule fois
npm run dev                  # lance Vite + Electron + sidecar Python
```

`npm run dev` enchaîne :
1. **Vite** sur `localhost:5173` (HMR React activé)
2. **Electron** quand le port est ouvert : spawn le sidecar Python embedded sur un port libre, ouvre la BrowserWindow chargée sur Vite, expose `window.ekynorDesktop` via le preload
3. **DevTools** s'ouvrent en panneau detached (commenter dans `main.cjs` si non voulu)

## Production (Phase 4 — à compléter)

```powershell
cd desktop
npm run build                # build le frontend Vite + lance electron-builder
```

Génère un installeur NSIS dans `desktop/dist/Ekynor-Setup-<version>.exe`.

⚠️ **Phase 4 manquante** : le bundle Python sidecar via PyInstaller. Aujourd'hui le build prod cherche `sidecar-bundle/ekynor-backend.exe` à la racine du repo (cf `package.json::build.extraResources`) et lèvera une erreur si absent.

## Variables d'environnement

| Variable | Effet |
|---|---|
| `NODE_ENV=development` | Charge l'URL Vite + DevTools panel |
| `EKYNOR_DEV_URL` | URL frontend en dev (default `http://localhost:5173`) |
| `WORKER_MODE=embedded` | Forcé par le main process — sidecar tourne en mode in-process (pas de Celery/Redis) |

## Contrat `window.ekynorDesktop`

Voir [`frontend/src/platform/index.js`](../frontend/src/platform/index.js) — toute modification de l'API exposée par `preload.cjs` doit être mirrorée dans la couche platform.

## Pièges connus

- **Vite port 5173 occupé** : `npm run dev` plante avec `--strictPort`. Tuer le process : `netstat -ano | findstr :5173` puis `taskkill /PID <pid> /F`.
- **`py` non trouvé** : sur Windows installer Python depuis python.org (pas Microsoft Store qui ne fournit pas `py`). Alternative : modifier `sidecar.cjs::_resolveCommand` pour utiliser `python` ou un chemin absolu.
- **DevTools "Autofill.enable failed"** : noise normal de Chromium en mode detached, pas un bug de l'app.
- **App ne quitte pas proprement** : si `taskkill` foire, vérifier qu'aucun `python.exe` orphelin tourne (`taskkill /IM python.exe /F /T`).
