# Ekynor — Frontend

React 19 + Vite 8 app. UI Cinema Dark, Tailwind v4, TanStack Query, Zustand.

Voir le [README racine](../README.md) pour la doc complète du projet.

## Dev

```bash
npm install
npm run dev    # → http://localhost:5173
```

Le proxy Vite (`vite.config.js`) redirige `/api/*` vers `http://localhost:8001` (backend Docker).
En mode desktop, le bridge `platform/index.js` détecte `window.ekynorDesktop` et utilise
la base URL dynamique fournie par le sidecar Electron.

## Structure

```
src/
├── api/         Clients HTTP (axios) : jobs, results, auth, billing
├── platform/    Bridge runtime (web fallback / Electron)
├── store/       Zustand stores (authStore, scanStore)
├── components/  Composants UI réutilisables
└── pages/       Pages routées (Home, Scan, Results, History, Billing, Pricing)
```
