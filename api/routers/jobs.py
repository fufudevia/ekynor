"""
Router jobs — gestion du cycle de vie des scans.

Dispatch selon `WORKER_MODE` (env var) :
  - `embedded` (default desktop) : exécution dans le process FastAPI via thread
    daemon, progression in-memory. Aucune dépendance Redis/Celery.
  - `distributed` (cloud SaaS web) : Celery + Redis classique.

POST   /api/scan           → Créer un job et le lancer en background (auth requise)
GET    /api/jobs/{job_id}  → État d'un job (auth + ownership)
GET    /api/jobs           → Lister ses propres jobs
DELETE /api/jobs/{job_id}  → Annuler (auth + ownership)
WS     /api/ws/{job_id}    → Progression temps réel (?token=<jwt>)
"""

import asyncio
import logging
import os
import time
import uuid
from datetime import datetime
from typing import Optional

from fastapi import APIRouter, HTTPException, WebSocket, WebSocketDisconnect, Depends, Query
from jose import JWTError, jwt
from sqlalchemy.orm import Session

from api.schemas import ScanRequest, JobCreatedResponse, JobStatusResponse, JobListResponse, ProgressInfo
from api.auth import get_current_user, SECRET_KEY, ALGORITHM
from api.billing import check_and_increment_quota
from core.path_resolver import resolve_directories
from db.database import get_db
from db.models import Job, JobStats, DuplicateGroup, User

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api", tags=["jobs"])


def _worker_mode() -> str:
    """Retourne 'embedded' ou 'distributed'. Lu à chaque appel pour permettre
    le test override en runtime (et sécuriser les imports lazy)."""
    return os.getenv("WORKER_MODE", "distributed").strip().lower()


def _is_embedded() -> bool:
    return _worker_mode() == "embedded"


def _require_own_job(job_id: str, user: User, db: Session) -> Job:
    job = db.query(Job).filter(Job.id == job_id).first()
    if not job:
        raise HTTPException(status_code=404, detail=f"Job {job_id} introuvable")
    if job.user_id and job.user_id != user.id:
        raise HTTPException(status_code=403, detail="Accès refusé")
    return job


def _get_progress_for_job(job_id: str) -> Optional[ProgressInfo]:
    """Lecture unifiée de la progression selon le mode worker actif."""
    if _is_embedded():
        from workers.embedded import get_state
        info = get_state(job_id)
        if info and info.get("state") == "PROGRESS":
            return ProgressInfo(
                current=info.get("current", 0),
                total=info.get("total", 1),
                message=info.get("message", ""),
                percent=info.get("percent", 0),
            )
        return None

    # Mode distributed (Celery)
    from celery.result import AsyncResult
    from workers.celery_app import celery_app
    task = AsyncResult(job_id, app=celery_app)
    if task.state == "PROGRESS" and isinstance(task.info, dict):
        return ProgressInfo(
            current=task.info.get("current", 0),
            total=task.info.get("total", 1),
            message=task.info.get("message", ""),
            percent=task.info.get("percent", 0),
        )
    return None


# ─── POST /api/scan ──────────────────────────────────────────────────────────

@router.post("/scan", response_model=JobCreatedResponse, status_code=202)
async def create_scan(
    request: ScanRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    t0 = time.perf_counter()
    mode = _worker_mode()
    logger.info(
        "[SCAN] POST /scan — mode=%s user=%s dirs=%s config=%s",
        mode, current_user.email, request.directories, request.config.model_dump(),
    )

    # ── Pré-résolution informationnelle (ne bloque pas) ───────────────────────
    pre = resolve_directories(request.directories)
    logger.info(
        "[SCAN] résolution pré-dispatch : %s",
        [
            {"orig": r.original, "resolved": r.resolved, "ok": r.exists, "translated": r.translated}
            for r in pre
        ],
    )

    # ── Quota ─────────────────────────────────────────────────────────────────
    check_and_increment_quota(current_user, db)
    logger.info("[SCAN] Quota OK (%.1fms)", (time.perf_counter() - t0) * 1000)

    # ── Créer le job en DB ────────────────────────────────────────────────────
    job_id = str(uuid.uuid4())
    now = datetime.utcnow()
    job = Job(
        id=job_id,
        user_id=current_user.id,
        status="pending",
        directories=request.directories,
        config=request.config.model_dump(),
        created_at=now,
        updated_at=now,
    )
    db.add(job)
    db.commit()
    logger.info("[SCAN] Job %s créé en DB (%.1fms)", job_id, (time.perf_counter() - t0) * 1000)

    # ── Dispatcher selon le mode ─────────────────────────────────────────────
    config_dict = request.config.model_dump()
    directories = request.directories

    try:
        if _is_embedded():
            # Mode desktop : thread daemon in-process, pas de Redis/Celery
            from workers.embedded import dispatch as dispatch_embedded
            dispatch_embedded(job_id, directories, config_dict)
            logger.info(
                "[SCAN] Tâche embedded dispatchée pour job %s (%.1fms total)",
                job_id, (time.perf_counter() - t0) * 1000,
            )
        else:
            # Mode cloud : Celery (apply_async est sync → wrap en thread pool)
            from workers.tasks import run_scan

            def _dispatch_celery():
                return run_scan.apply_async(
                    args=[job_id, directories, config_dict],
                    task_id=job_id,
                )

            await asyncio.to_thread(_dispatch_celery)
            logger.info(
                "[SCAN] Tâche Celery dispatchée pour job %s (%.1fms total)",
                job_id, (time.perf_counter() - t0) * 1000,
            )
    except Exception as exc:
        logger.error("[SCAN] Echec dispatch (%s) pour job %s : %s", mode, job_id, exc)
        try:
            job.status = "failed"
            job.error_message = f"Service de scan indisponible ({mode}) : {type(exc).__name__}: {exc}"
            job.updated_at = datetime.utcnow()
            db.commit()
        except Exception:
            db.rollback()

        if _is_embedded():
            # Erreur embedded = bug Python, pas un problème d'infra → 500
            raise HTTPException(
                status_code=500,
                detail=f"Erreur lors du démarrage du scan : {type(exc).__name__}: {exc}",
            )
        raise HTTPException(
            status_code=503,
            detail=(
                "Le service de scan est indisponible. "
                "Vérifiez que Redis et le worker Celery sont démarrés "
                f"(docker compose up). Erreur : {type(exc).__name__}"
            ),
        )

    return JobCreatedResponse(job_id=job_id, status="pending", created_at=now)


# ─── GET /api/jobs/{job_id} ──────────────────────────────────────────────────

@router.get("/jobs/{job_id}", response_model=JobStatusResponse)
async def get_job_status(
    job_id: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    job = _require_own_job(job_id, current_user, db)

    progress = None
    if job.status == "running":
        progress = _get_progress_for_job(job_id)

    stats = db.query(JobStats).filter(JobStats.job_id == job_id).first()
    return JobStatusResponse(
        id=job_id,
        status=job.status,
        progress=progress,
        error=job.error_message,
        created_at=job.created_at,
        directories=job.directories,
        total_groups=stats.total_groups if stats else None,
    )


# ─── GET /api/jobs ────────────────────────────────────────────────────────────

@router.get("/jobs", response_model=JobListResponse)
async def list_jobs(
    limit: int = 20,
    offset: int = 0,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    jobs = (
        db.query(Job)
        .filter(Job.user_id == current_user.id)
        .order_by(Job.created_at.desc())
        .offset(offset)
        .limit(limit)
        .all()
    )
    job_ids = [j.id for j in jobs]
    stats_map = {}
    if job_ids:
        stats_rows = db.query(JobStats).filter(JobStats.job_id.in_(job_ids)).all()
        stats_map = {s.job_id: s for s in stats_rows}

    return JobListResponse(
        jobs=[
            JobStatusResponse(
                id=j.id,
                status=j.status,
                error=j.error_message,
                created_at=j.created_at,
                directories=j.directories,
                total_groups=stats_map[j.id].total_groups if j.id in stats_map else None,
            )
            for j in jobs
        ],
        total=len(jobs),
    )


# ─── POST /api/jobs/{job_id}/cancel ──────────────────────────────────────────

@router.post("/jobs/{job_id}/cancel", status_code=204)
async def cancel_job(
    job_id: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Annule un scan en cours (pending/running). Le job reste dans l'historique
    avec status='failed' et un message d'annulation. Pour purger l'entrée de
    l'historique, utiliser DELETE /api/jobs/{job_id}."""
    job = _require_own_job(job_id, current_user, db)

    if job.status not in ("pending", "running"):
        raise HTTPException(
            status_code=400,
            detail=f"Impossible d'annuler un job en état '{job.status}'",
        )

    if _is_embedded():
        # Mode embedded : on ne peut pas tuer un thread Python proprement.
        # On marque le job comme failed → le runner verra le statut au prochain
        # commit DB et arrêtera. (Cancel best-effort en mode desktop.)
        logger.warning(
            "[SCAN] Cancel best-effort en mode embedded pour job %s — "
            "le scan en cours continuera jusqu'au prochain checkpoint",
            job_id,
        )
    else:
        from workers.celery_app import celery_app
        celery_app.control.revoke(job_id, terminate=True, signal="SIGTERM")

    job.status = "failed"
    job.error_message = "Annulé par l'utilisateur"
    job.updated_at = datetime.utcnow()
    db.commit()


# ─── DELETE /api/jobs (bulk) ─────────────────────────────────────────────────
# IMPORTANT : doit être déclaré AVANT DELETE /api/jobs/{job_id}, sinon FastAPI
# matche le path-param et "all" passe pour un job_id.

@router.delete("/jobs", status_code=204)
async def delete_all_jobs(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Supprime DÉFINITIVEMENT tout l'historique de scans de l'utilisateur
    (jobs + groupes + stats associés). Les scans en cours sont ignorés."""
    # On ne touche pas aux scans actifs
    active_ids = {
        r[0] for r in db.query(Job.id).filter(
            Job.user_id == current_user.id,
            Job.status.in_(("pending", "running")),
        ).all()
    }

    purge_ids = [
        r[0] for r in db.query(Job.id).filter(
            Job.user_id == current_user.id,
            ~Job.status.in_(("pending", "running")),
        ).all()
    ]

    if not purge_ids:
        logger.info("[HISTORY] Purge demandée mais rien à purger (user=%s)", current_user.email)
        return

    db.query(DuplicateGroup).filter(DuplicateGroup.job_id.in_(purge_ids)).delete(synchronize_session=False)
    db.query(JobStats).filter(JobStats.job_id.in_(purge_ids)).delete(synchronize_session=False)
    db.query(Job).filter(Job.id.in_(purge_ids)).delete(synchronize_session=False)
    db.commit()

    logger.info(
        "[HISTORY] %d job(s) purgé(s) pour user=%s (%d actif(s) préservé(s))",
        len(purge_ids), current_user.email, len(active_ids),
    )


# ─── DELETE /api/jobs/{job_id} ───────────────────────────────────────────────

@router.delete("/jobs/{job_id}", status_code=204)
async def delete_job(
    job_id: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Supprime DÉFINITIVEMENT un job de l'historique (job + groupes + stats).
    Refuse les scans en cours — utiliser POST /api/jobs/{id}/cancel d'abord."""
    job = _require_own_job(job_id, current_user, db)

    if job.status in ("pending", "running"):
        raise HTTPException(
            status_code=409,
            detail=(
                "Impossible de supprimer un scan en cours. "
                "Annulez-le d'abord via POST /api/jobs/{job_id}/cancel."
            ),
        )

    db.query(DuplicateGroup).filter(DuplicateGroup.job_id == job_id).delete(synchronize_session=False)
    db.query(JobStats).filter(JobStats.job_id == job_id).delete(synchronize_session=False)
    db.delete(job)
    db.commit()

    logger.info("[HISTORY] Job %s supprimé (user=%s)", job_id, current_user.email)


# ─── WS /api/ws/{job_id} ─────────────────────────────────────────────────────

@router.websocket("/ws/{job_id}")
async def job_websocket(
    websocket: WebSocket,
    job_id: str,
    token: Optional[str] = Query(None),
):
    """Progression temps réel. Auth via ?token=<jwt>."""
    await websocket.accept()

    if token:
        try:
            payload = jwt.decode(token, SECRET_KEY, algorithms=[ALGORITHM])
            _ = payload.get("sub")
        except JWTError:
            await websocket.send_json({"status": "failed", "error": "Token invalide"})
            await websocket.close(code=4401)
            return

    embedded = _is_embedded()
    if not embedded:
        from celery.result import AsyncResult
        from workers.celery_app import celery_app

    try:
        while True:
            if embedded:
                from workers.embedded import get_state
                info = get_state(job_id)
                state = info.get("state") if info else None

                if state == "PROGRESS":
                    payload = {
                        "status": "running",
                        "percent": info.get("percent", 0),
                        "message": info.get("message", ""),
                        "current": info.get("current", 0),
                        "total": info.get("total", 1),
                    }
                elif state == "SUCCESS":
                    await websocket.send_json({"status": "done", "percent": 100, "message": "Scan terminé"})
                    break
                elif state == "FAILURE":
                    await websocket.send_json({"status": "failed", "error": info.get("error", "Erreur inconnue")})
                    break
                else:
                    payload = {"status": "pending", "percent": 0, "message": "En attente..."}
            else:
                task = AsyncResult(job_id, app=celery_app)
                if task.state == "PROGRESS" and isinstance(task.info, dict):
                    payload = {
                        "status": "running",
                        "percent": task.info.get("percent", 0),
                        "message": task.info.get("message", ""),
                        "current": task.info.get("current", 0),
                        "total": task.info.get("total", 1),
                    }
                elif task.state == "SUCCESS":
                    await websocket.send_json({"status": "done", "percent": 100, "message": "Scan terminé"})
                    break
                elif task.state == "FAILURE":
                    await websocket.send_json({"status": "failed", "error": str(task.info)})
                    break
                else:
                    payload = {"status": task.state.lower(), "percent": 0, "message": "En attente..."}

            await websocket.send_json(payload)
            await asyncio.sleep(0.5)

    except WebSocketDisconnect:
        pass
    except Exception:
        logger.exception("[WS] Erreur inattendue dans le stream job=%s", job_id)
