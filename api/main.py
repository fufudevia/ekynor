"""
Application FastAPI principale — point d'entrée de l'API REST.

Lancement :
    uvicorn api.main:app --reload --host 0.0.0.0 --port 8000
"""

import time
import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware

from api.routers import jobs, results, health, auth, billing
from db.database import init_db

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(name)s — %(message)s",
)
logger = logging.getLogger("ekynor.api")


@asynccontextmanager
async def lifespan(app: FastAPI):
    """Initialiser la DB au démarrage."""
    logger.info("Ekynor API — démarrage")
    init_db()
    logger.info("Base de données initialisée")
    yield
    logger.info("Ekynor API — arrêt")


app = FastAPI(
    title="Ekynor — Duplicate Image Detector API",
    description="""
## API de détection de doublons d'images

### Workflow typique

1. **POST** `/api/scan` — Lancer un scan sur un ou plusieurs dossiers
2. **WS** `/api/ws/{job_id}` — Suivre la progression en temps réel (WebSocket)
3. **GET** `/api/jobs/{job_id}` — Interroger l'état du job (HTTP polling)
4. **GET** `/api/results/{job_id}` — Récupérer les groupes de doublons détectés
5. **GET** `/api/results/{job_id}/stats` — Statistiques du scan
    """,
    version="1.0.0",
    lifespan=lifespan,
)

# ─── CORS ───────────────────────────────────────────────────────────────────
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],        # Restreindre en production
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# ─── REQUEST LOGGING MIDDLEWARE ──────────────────────────────────────────────
@app.middleware("http")
async def log_requests(request: Request, call_next):
    t0 = time.perf_counter()
    logger.info("→ %s %s", request.method, request.url.path)
    try:
        response = await call_next(request)
    except Exception as exc:
        logger.exception("✗ %s %s — exception non gérée: %s", request.method, request.url.path, exc)
        raise
    elapsed_ms = (time.perf_counter() - t0) * 1000
    logger.info(
        "← %s %s [%dms]",
        response.status_code, request.url.path, int(elapsed_ms)
    )
    return response

# ─── ROUTERS ────────────────────────────────────────────────────────────────
app.include_router(health.router)
app.include_router(auth.router)
app.include_router(billing.router)
app.include_router(jobs.router)
app.include_router(results.router)
