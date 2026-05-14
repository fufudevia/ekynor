"""
Mode embedded : exécution du scan dans le process FastAPI, sans Celery ni Redis.

Utilisé en mode `WORKER_MODE=embedded` (desktop app, Python sidecar autonome).
La progression est stockée dans un dict in-memory thread-safe, accessible par
les endpoints HTTP (`GET /api/jobs/{id}`) et le WebSocket (`WS /api/ws/{id}`).

API publique :
  - `dispatch(job_id, directories, config)` : lance un scan en arrière-plan
  - `get_state(job_id)` : retourne l'état courant (PROGRESS|SUCCESS|FAILURE|None)
  - `clear_state(job_id)` : libère la mémoire d'un job terminé
"""

from __future__ import annotations

import logging
import threading
import traceback
from typing import Any, Dict, Optional

from db.database import SessionLocal
from workers.scan_runner import execute_scan, mark_job_failed

logger = logging.getLogger(__name__)

# In-memory progress store. Shape par job :
#   { state: "PROGRESS"|"SUCCESS"|"FAILURE",
#     current, total, message, percent, error?, result? }
_states: Dict[str, Dict[str, Any]] = {}
_lock = threading.RLock()


def _set(job_id: str, **fields) -> None:
    with _lock:
        if job_id not in _states:
            _states[job_id] = {}
        _states[job_id].update(fields)


def get_state(job_id: str) -> Optional[Dict[str, Any]]:
    """Retourne une copie de l'état courant ou None si inconnu."""
    with _lock:
        s = _states.get(job_id)
        return dict(s) if s else None


def clear_state(job_id: str) -> None:
    with _lock:
        _states.pop(job_id, None)


def _run(job_id: str, directories: list, config: dict) -> None:
    """Worker thread body — appelé par FastAPI BackgroundTasks."""
    db = SessionLocal()
    _set(job_id, state="PROGRESS", current=0, total=100, message="Initialisation...", percent=0)

    def progress_callback(current: int, total: int, message: str) -> None:
        percent = int((current / total) * 100) if total > 0 else 0
        _set(
            job_id,
            state="PROGRESS",
            current=current,
            total=total,
            message=message,
            percent=percent,
        )

    try:
        result = execute_scan(db, job_id, directories, config, progress_callback)
        _set(
            job_id,
            state="SUCCESS",
            current=100,
            total=100,
            percent=100,
            message="Scan terminé",
            result=result,
        )
    except Exception as exc:
        logger.error(
            "[embedded] scan FAILED job=%s error=%s\n%s",
            job_id, exc, traceback.format_exc(),
        )
        mark_job_failed(db, job_id, str(exc))
        _set(
            job_id,
            state="FAILURE",
            error=str(exc),
            message=f"Échec : {type(exc).__name__}",
        )
    finally:
        db.close()


def dispatch(job_id: str, directories: list, config: dict) -> None:
    """Lancer le scan dans un thread daemon. Non bloquant.

    On utilise un thread Python natif plutôt que `BackgroundTasks` pour que la
    requête HTTP `POST /api/scan` retourne IMMÉDIATEMENT (le 202) — sinon
    BackgroundTasks de FastAPI exécute la tâche AVANT de fermer la réponse,
    ce qui ferait timeout côté frontend pour un scan long.
    """
    _set(job_id, state="PROGRESS", current=0, total=100, message="En attente...", percent=0)
    t = threading.Thread(
        target=_run,
        args=(job_id, directories, config),
        name=f"ekynor-scan-{job_id[:8]}",
        daemon=True,
    )
    t.start()
    logger.info("[embedded] dispatched job=%s thread=%s", job_id, t.name)
