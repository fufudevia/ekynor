<div align="center">

# 🟧 Ekynor

### Détection intelligente de doublons d'images — desktop premium

Multi-signatures perceptuelles · UI Cinema Dark · 100% local · Architecture hybride (Electron + Python sidecar / Cloud)

<br />

[![React](https://img.shields.io/badge/React-19-61DAFB?style=for-the-badge&logo=react&logoColor=black)](https://react.dev)
[![FastAPI](https://img.shields.io/badge/FastAPI-0.111-009688?style=for-the-badge&logo=fastapi&logoColor=white)](https://fastapi.tiangolo.com)
[![Electron](https://img.shields.io/badge/Electron-33-47848F?style=for-the-badge&logo=electron&logoColor=white)](https://www.electronjs.org)
[![Python](https://img.shields.io/badge/Python-3.11+-3776AB?style=for-the-badge&logo=python&logoColor=white)](https://python.org)
[![License](https://img.shields.io/badge/License-MIT-FF6B2C?style=for-the-badge)](./LICENSE)

<br />

<img src="./docs/screenshots/dashboard.png" alt="Ekynor — Dashboard" width="100%" />

</div>

---

## ✨ Pourquoi Ekynor ?

La plupart des outils de déduplication d'images utilisent **un seul** hash perceptuel (pHash en général) — précis sur les copies exactes, mais ils ratent les variantes recompressées, recadrées ou retouchées. Ekynor combine **7 signatures complémentaires** et un pré-filtrage en buckets pour atteindre une **précision élevée à complexité O(n log n)**, testée sur des bibliothèques de plusieurs dizaines de milliers d'images.

> **100% local.** Aucune image n'est envoyée sur le réseau. Le traitement se fait sur la machine de l'utilisateur, via un sidecar Python embarqué dans Electron.

<br />

<table>
  <tr>
    <td width="50%" valign="top">
      <h3>🎯 Détection multi-signatures</h3>
      <p>7 algorithmes pondérés : pHash, dHash, wHash, aHash, block hashes 3×3, edge signature (Canny), histogrammes LAB + HSV. Robuste aux recompressions, recadrages, ajustements colorimétriques.</p>
    </td>
    <td width="50%" valign="top">
      <h3>⚡ Optimisation en buckets</h3>
      <p>Pré-filtrage par ratio d'aspect (7 buckets) × taille (4 buckets) × préfixe de hash multi-niveau. Réduit drastiquement le nombre de comparaisons.</p>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <h3>🎨 UI Cinema Dark premium</h3>
      <p>React 19 + Tailwind v4 + design system custom. Lightbox HD plein écran, thumbnails à la volée, drag &amp; drop natif, animations fluides.</p>
    </td>
    <td width="50%" valign="top">
      <h3>🏗️ Architecture hybride</h3>
      <p>Backend FastAPI capable de tourner en mode <code>embedded</code> (desktop, thread daemon in-process) ou <code>distributed</code> (cloud, Celery + Redis). Frontend partagé à 95%.</p>
    </td>
  </tr>
</table>

<br />

## 📸 Aperçu

<table>
  <tr>
    <td align="center" width="50%">
      <img src="./docs/screenshots/new-scan.png" alt="Nouveau scan" width="100%" />
      <sub><b>Nouveau scan</b> — drag &amp; drop natif, slider de similarité 3–20</sub>
    </td>
    <td align="center" width="50%">
      <img src="./docs/screenshots/scan-progress.png" alt="Scan en cours" width="100%" />
      <sub><b>Scan en cours</b> — progression temps réel via WebSocket</sub>
    </td>
  </tr>
  <tr>
    <td align="center" width="50%">
      <img src="./docs/screenshots/results.png" alt="Résultats" width="100%" />
      <sub><b>Résultats</b> — groupes de doublons, filtres par confidence, tri</sub>
    </td>
    <td align="center" width="50%">
      <img src="./docs/screenshots/results-details.png" alt="Détails groupe" width="100%" />
      <sub><b>Détails d'un groupe</b> — original auto-sélectionné, badges HIGH/MEDIUM/LOW</sub>
    </td>
  </tr>
  <tr>
    <td align="center" width="50%">
      <img src="./docs/screenshots/results-lightbox.png" alt="Lightbox HD" width="100%" />
      <sub><b>Lightbox HD plein écran</b> — navigation clavier ←/→/Esc</sub>
    </td>
    <td align="center" width="50%">
      <img src="./docs/screenshots/history.png" alt="Historique" width="100%" />
      <sub><b>Historique</b> — recherche live, filtres statuts, suppression bulk</sub>
    </td>
  </tr>
  <tr>
    <td align="center" width="50%">
      <img src="./docs/screenshots/billing.png" alt="Abonnement" width="100%" />
      <sub><b>Abonnement</b> — quota animé, plan actuel, Stripe Customer Portal</sub>
    </td>
    <td align="center" width="50%">
      <img src="./docs/screenshots/pricing.png" alt="Tarification" width="100%" />
      <sub><b>Tarification</b> — 4 plans (Starter / Premium / Pro / Studio), toggle annuel -20%</sub>
    </td>
  </tr>
</table>

<br />

## 🧠 Algorithme de détection

Chaque image passe dans `AdvancedImageAnalyzer` (`core/analyzer.py`) qui calcule **7 signatures** complémentaires. Le `SmartDuplicateComparator` combine ensuite ces signatures via un **score pondéré** ; un seuil ≥ 4 marque un doublon avec niveau de confiance HIGH (≥ 7), MEDIUM (≥ 5) ou LOW.

| Signature | Description | Robuste à |
|-----------|-------------|-----------|
| **pHash** | Perceptual hash basé sur DCT 64-bit | Recompression JPEG |
| **dHash** | Difference hash sur gradient horizontal | Légères modifications |
| **wHash** | Wavelet hash (Haar) | Recadrage léger |
| **aHash** | Average hash | Filtre rapide, faible précision |
| **Block hashes** | Grille 3×3 de pHashes locaux | Modifications partielles |
| **Edge signature** | Histogramme directionnel Canny | Changements colorimétriques |
| **Histogrammes** | LAB (64 bins) + HSV (32 bins) | Changements géométriques |

Le `BucketOptimizer` réduit la complexité de **O(n²) à O(n log n)** via :
- **7 buckets de ratio d'aspect** (portrait/paysage/carré × tailles)
- **4 buckets de taille de fichier**
- **Préfixe multi-niveau du pHash** pour clustering rapide

<br />

## 🏗️ Architecture

```
┌─────────────────────────────────────────────────────────────────┐
│                      Electron Main Process                       │
│  ┌──────────────────────┐    ┌──────────────────────────────┐  │
│  │   BrowserWindow      │    │   Python Sidecar             │  │
│  │   React 19 + Vite    │◄──►│   FastAPI (uvicorn)          │  │
│  │   Cinema Dark UI     │HTTP│   - core/  (signatures)      │  │
│  │                      │ WS │   - workers/embedded.py      │  │
│  │   window.ekynorDesktop│   │   - SQLAlchemy + auto-mig    │  │
│  └──────────────────────┘    └──────────────────────────────┘  │
│             ▲                              ▲                    │
│             │     contextBridge / IPC      │                    │
│             └──────────────────────────────┘                    │
└─────────────────────────────────────────────────────────────────┘
                                ▲
                                │ Filesystem natif (chemins absolus)
                                ▼
                    📁  Bibliothèques d'images
```

Le sidecar est lancé sur **un port libre** trouvé dynamiquement (`net.createServer().listen(0)`), avec un health-check `/api/health` pour le ready-check. Au shutdown, `taskkill /F /T` garantit qu'aucun process Python orphelin ne reste.

### Structure du repo

```
ekynor/
├── core/           Logique métier (analyzer, comparator, optimizer, detector, cache)
├── api/            FastAPI + routers (jobs, results, auth, billing, thumb, health)
├── workers/        scan_runner partagé + embedded.py (desktop) + tasks.py (Celery)
├── db/             Modèles SQLAlchemy + auto-migrations idempotentes
├── desktop/        Wrapper Electron (main + preload + sidecar lifecycle)
├── frontend/       React 19 (pages, components, store, platform bridge)
└── docs/           Documentation + screenshots
```

<br />

## 🚀 Démarrage rapide

### Prérequis

- **Python 3.11+** — avec `py` launcher sur Windows
- **Node.js 20+**
- **Redis** — uniquement en mode `distributed` (cloud)

### Installation

```bash
# 1. Cloner
git clone https://github.com/fufudevia/ekynor.git
cd ekynor

# 2. Configurer l'environnement
cp .env.example .env
# Éditer .env — au minimum, remplacer SECRET_KEY :
#   python -c "import secrets; print(secrets.token_urlsafe(48))"

# 3. Dépendances Python
pip install -r requirements.txt

# 4. Frontend + Desktop
cd frontend && npm install && cd ..
cd desktop  && npm install && cd ..
```

### Mode desktop (recommandé)

```bash
cd desktop
npm run dev
```

Electron démarre le sidecar Python sur un port libre, puis ouvre l'app sur Vite avec HMR React activé.

### Mode cloud (dev backend distributed)

```bash
docker compose up --build
# API   : http://localhost:8001
# Vite  : cd frontend && npm run dev  →  http://localhost:5173
```

<br />

## 📡 API REST

<details>
<summary><b>Voir les endpoints principaux</b></summary>

```http
POST   /api/auth/register             # Création de compte
POST   /api/auth/login                # JWT login
POST   /api/auth/guest                # Auto-login invité (test rapide)
GET    /api/auth/me                   # Infos utilisateur courant

POST   /api/jobs                      # Créer un scan
GET    /api/jobs                      # Lister les jobs de l'utilisateur
GET    /api/jobs/{job_id}             # État d'un scan
POST   /api/jobs/{job_id}/cancel      # Annuler un scan en cours
DELETE /api/jobs/{job_id}             # Supprimer définitivement un job
DELETE /api/jobs                      # Purge bulk de l'historique
WS     /api/ws/{job_id}?token=<jwt>   # Streaming progression temps réel

GET    /api/results/{job_id}          # Groupes de doublons
GET    /api/results/{job_id}/stats    # Statistiques agrégées
DELETE /api/results/{job_id}/files    # Suppression de fichiers sélectionnés
GET    /api/thumb?path=…&size=…       # Thumbnail à la volée (auth + ownership)

GET    /api/billing/plan              # Plan courant + quota
POST   /api/billing/checkout          # Stripe Checkout Session
GET    /api/billing/portal            # Stripe Customer Portal
POST   /api/billing/webhook           # Stripe events
GET    /api/health                    # Health-check (mode-aware)
```

</details>

<br />

## 💎 Plans tarifaires

| Plan | Prix | Scans / mois | Images max | Historique |
|------|-----:|:------------:|:----------:|:----------:|
| **Starter** | Gratuit | 5 | 1 000 | 14 jours |
| **Premium** ⭐ | 9,99 € | 80 | 25 000 | 180 jours |
| **Pro** | 19,99 € | Illimité | 100 000 | Illimité |
| **Studio** | 49 € | Illimité | Illimité | Illimité + API + multi-postes |

Annuel : **-20%** sur tous les plans payants.

<br />

## 🛠️ Stack technique

<table>
  <tr>
    <td valign="top" width="33%">
      <h4>Frontend</h4>
      <ul>
        <li>React 19 + Vite 8</li>
        <li>Tailwind CSS v4</li>
        <li>TanStack Query</li>
        <li>Zustand (state)</li>
        <li>React Router v7</li>
        <li>Axios (HTTP)</li>
      </ul>
    </td>
    <td valign="top" width="33%">
      <h4>Backend</h4>
      <ul>
        <li>FastAPI + uvicorn</li>
        <li>SQLAlchemy 2 + Pydantic v2</li>
        <li>Pillow + OpenCV + NumPy</li>
        <li>imagehash</li>
        <li>Celery + Redis (cloud)</li>
        <li>JWT (python-jose) + bcrypt</li>
        <li>Stripe (Checkout + Portal)</li>
      </ul>
    </td>
    <td valign="top" width="33%">
      <h4>Desktop / DevOps</h4>
      <ul>
        <li>Electron 33</li>
        <li>contextBridge IPC</li>
        <li>electron-builder + NSIS</li>
        <li>Docker + Docker Compose</li>
        <li>PyInstaller (à venir)</li>
      </ul>
    </td>
  </tr>
</table>

<br />

## 📄 Licence

Distribué sous licence **MIT**. Voir [`LICENSE`](./LICENSE) pour le texte complet.

---

<div align="center">

**Construit avec ❤️ — vos images ne quittent jamais votre machine.**

<sub>Si ce projet te plaît, n'hésite pas à laisser une ⭐</sub>

</div>
