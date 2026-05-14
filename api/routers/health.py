"""
Router santé — vérification de l'état de l'API et des services dépendants.

En mode `embedded` (desktop) : on skip la vérif Redis (pas utilisé) et on
expose `worker: ok` si le runner embedded est importable.
En mode `distributed` (cloud) : on ping Redis comme avant.
"""

import asyncio
import os
from fastapi import APIRouter
from api.schemas import HealthResponse

router = APIRouter(prefix="/api", tags=["health"])


def _worker_mode() -> str:
    return os.getenv("WORKER_MODE", "distributed").strip().lower()


def _check_redis() -> str:
    """Connexion directe Redis — rapide et sans Celery."""
    try:
        import redis as redis_lib
        url = os.getenv("REDIS_URL", "redis://localhost:6379/0")
        r = redis_lib.from_url(url, socket_connect_timeout=2, socket_timeout=2)
        r.ping()
        return "ok"
    except Exception as e:
        return f"unavailable ({type(e).__name__})"


def _check_db() -> str:
    try:
        import sqlalchemy
        from db.database import SessionLocal
        db = SessionLocal()
        db.execute(sqlalchemy.text("SELECT 1"))
        db.close()
        return "ok"
    except Exception as e:
        return f"unavailable ({type(e).__name__})"


def _check_embedded_worker() -> str:
    """Vérifie que le runner embedded est importable et chargé."""
    try:
        from workers.embedded import dispatch  # noqa: F401
        return "ok"
    except Exception as e:
        return f"unavailable ({type(e).__name__}: {e})"


@router.get("/health", response_model=HealthResponse)
async def health():
    """Vérification non-bloquante de l'API et ses dépendances."""
    mode = _worker_mode()

    if mode == "embedded":
        worker_status, db_status = await asyncio.gather(
            asyncio.to_thread(_check_embedded_worker),
            asyncio.to_thread(_check_db),
        )
        services = {"worker": worker_status, "database": db_status, "mode": "embedded"}
    else:
        redis_status, db_status = await asyncio.gather(
            asyncio.to_thread(_check_redis),
            asyncio.to_thread(_check_db),
        )
        services = {"redis": redis_status, "database": db_status, "mode": "distributed"}

    overall = "ok" if all(v == "ok" for k, v in services.items() if k != "mode") else "degraded"
    return HealthResponse(status=overall, version="1.0.0", services=services)


@router.get("/", include_in_schema=False)
async def root():
    return {
        "name": "Ekynor Duplicate Detector API",
        "version": "1.0.0",
        "docs": "/docs",
        "health": "/api/health",
    }
