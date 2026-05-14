"""
Tasks Celery — exécution asynchrone du scan en mode `distributed` (cloud SaaS web).

La logique métier est dans `workers.scan_runner.execute_scan` (partagée avec le
mode `embedded` du desktop). Cette task n'est qu'un wrapper Celery qui :
  - traduit `progress_callback` en `self.update_state(state="PROGRESS", meta=...)`
  - propage les exceptions au mécanisme de retry/failure de Celery
"""

import logging
import os
import sys

# S'assurer que le répertoire racine est dans le path
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from workers.celery_app import celery_app
from workers.scan_runner import execute_scan, mark_job_failed
from db.database import SessionLocal

logger = logging.getLogger(__name__)


@celery_app.task(
    bind=True,
    name="workers.tasks.run_scan",
    max_retries=0,
    soft_time_limit=3600,   # 1h max par scan
)
def run_scan(self, job_id: str, directories: list, config: dict):
    """Wrapper Celery autour de `execute_scan`. Émet la progression via Celery state."""
    db = SessionLocal()

    def progress_callback(current: int, total: int, message: str) -> None:
        percent = int((current / total) * 100) if total > 0 else 0
        self.update_state(
            state="PROGRESS",
            meta={
                "current": current,
                "total": total,
                "message": message,
                "percent": percent,
            },
        )

    try:
        result = execute_scan(db, job_id, directories, config, progress_callback)
        return result
    except Exception as exc:
        mark_job_failed(db, job_id, str(exc))
        raise
    finally:
        db.close()


@celery_app.task(name="workers.tasks.health_check")
def health_check() -> dict:
    """Task simple pour vérifier que les workers répondent."""
    return {"status": "ok", "worker": "alive"}
