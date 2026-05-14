"""
Logique métier d'exécution d'un scan, sans dépendance à Celery.

Réutilisée par :
  - `workers.tasks.run_scan` (Celery) → mode `distributed` (cloud SaaS web)
  - `workers.embedded.run_scan_embedded` (BackgroundTasks) → mode `embedded` (desktop)

Le `progress_callback(current, total, message)` est l'unique point de contact
avec le runner — Celery le branche sur `self.update_state`, le mode embedded
sur un dict in-memory thread-safe.
"""

from __future__ import annotations

import logging
import os
import time
import traceback
import uuid
from datetime import datetime
from typing import Callable, Optional

from sqlalchemy.orm import Session

from core.detector import UltimateDuplicateDetector
from core.path_resolver import resolve_directories, explain_resolution_failure
from db.models import Job, DuplicateGroup, JobStats

logger = logging.getLogger(__name__)

ProgressCallback = Callable[[int, int, str], None]


def execute_scan(
    db: Session,
    job_id: str,
    directories: list,
    config: dict,
    progress_callback: Optional[ProgressCallback] = None,
) -> dict:
    """Exécuter un scan complet de A à Z.

    Args:
        db : session SQLAlchemy ouverte (le caller la ferme).
        job_id : identifiant du job en DB.
        directories : liste de chemins à scanner.
        config : config du scan (similarity_threshold, strict_mode, …).
        progress_callback : invoqué pendant le scan avec (current, total, message).

    Returns:
        dict avec `total_groups`, `total_duplicates`, `raw_stats`.

    Raises:
        FileNotFoundError : si aucun dossier accessible ou 0 image trouvée.
        ValueError : si le job n'existe pas en DB.
        Exception : toute erreur de scan, propagée au caller.
    """
    t_start = time.perf_counter()
    logger.info(
        "[scan_runner] START job=%s dirs=%s config=%s",
        job_id, directories, config,
    )

    # ── Charger et marquer le job en running ──
    job = db.query(Job).filter(Job.id == job_id).first()
    if not job:
        raise ValueError(f"Job {job_id} introuvable")

    job.status = "running"
    job.updated_at = datetime.utcnow()
    db.commit()

    # ── Pré-validation des chemins ──
    pre_resolved = resolve_directories(directories)
    accessible = [r for r in pre_resolved if r.exists]
    if not accessible:
        msg = explain_resolution_failure(pre_resolved)
        logger.error("[scan_runner] AUCUN dossier accessible job=%s\n%s", job_id, msg)
        raise FileNotFoundError(msg)

    # ── Détecteur ──
    detector = UltimateDuplicateDetector(
        similarity_threshold=config.get("similarity_threshold", 10),
        strict_mode=config.get("strict_mode", False),
        use_cache=config.get("use_cache", True),
    )

    # ── Phase scan_directories ──
    if progress_callback:
        progress_callback(0, 100, "Scan des dossiers...")

    t_scan = time.perf_counter()
    all_images = detector.scan_directories(
        directories,
        recursive=config.get("recursive", True),
    )
    logger.info(
        "[scan_runner] scan_directories job=%s n_images=%d (%.2fs)",
        job_id, len(all_images), time.perf_counter() - t_scan,
    )

    total_images = len(all_images)
    if total_images == 0:
        msg = (
            "Aucune image trouvée dans les dossiers résolus. "
            "Vérifiez que (1) le chemin contient bien des images supportées "
            "(.jpg .jpeg .png .gif .bmp .tiff .tif .webp), "
            "(2) le dossier est accessible. Détails par dossier :\n"
            + "\n".join(
                f"  - {d['original']} → {d['resolved']} "
                f"(translated={d['translated']}, exists={d['exists']}, n_images={d['n_images']})"
                for d in detector.stats.get('directories_resolved', [])
            )
        )
        logger.error("[scan_runner] 0 image trouvée job=%s\n%s", job_id, msg)
        raise FileNotFoundError(msg)

    if progress_callback:
        progress_callback(0, total_images, f"{total_images} images trouvées")

    # ── Phase find_duplicates ──
    t_detect = time.perf_counter()
    duplicates = detector.find_duplicates(all_images, progress_callback)
    raw_stats = detector.get_stats()
    logger.info(
        "[scan_runner] find_duplicates job=%s groups=%d comparisons=%d (%.2fs)",
        job_id, len(duplicates),
        raw_stats.get("comparisons", 0),
        time.perf_counter() - t_detect,
    )

    # ── Persister les groupes ──
    # `_clamp_similarity` garantit que les scores stockés sont toujours dans [0, 100]
    # — défense en profondeur contre une éventuelle dérive d'une formule en amont.
    def _clamp_similarity(s: float) -> float:
        try:
            return round(max(0.0, min(100.0, float(s))), 2)
        except (TypeError, ValueError):
            return 0.0

    total_duplicates = 0
    for original_path, matches in duplicates.items():
        serialized = []
        for m in matches:
            try:
                file_size_kb = os.path.getsize(m.duplicate_path) / 1024
            except Exception:
                file_size_kb = None

            serialized.append({
                "path": m.duplicate_path,
                "similarity_score": _clamp_similarity(m.similarity_score),
                "confidence": m.confidence.value,
                "transformations": [t.value for t in m.transformations],
                "reasons": m.match_reasons,
                "file_size_kb": file_size_kb,
            })

        best_conf = max(
            (m.confidence.value for m in matches),
            key=lambda c: {"high": 3, "medium": 2, "low": 1}.get(c, 0),
            default="low",
        )
        best_sim = _clamp_similarity(max((m.similarity_score for m in matches), default=0.0))

        group = DuplicateGroup(
            id=str(uuid.uuid4()),
            job_id=job_id,
            original_path=original_path,
            duplicates=serialized,
            best_confidence=best_conf,
            best_similarity=round(best_sim, 2),
        )
        db.add(group)
        total_duplicates += len(matches)

    # ── Persister les stats ──
    stats_row = JobStats(
        job_id=job_id,
        total_scanned=raw_stats.get("total_scanned", 0),
        total_groups=len(duplicates),
        total_duplicates=total_duplicates,
        cache_hits=raw_stats.get("cache_hits", 0),
        cache_misses=raw_stats.get("cache_misses", 0),
        comparisons=raw_stats.get("comparisons", 0),
        rotation_detected=raw_stats.get("rotation_detected", 0),
        crop_detected=raw_stats.get("crop_detected", 0),
        color_shift_detected=raw_stats.get("color_shift_detected", 0),
        raw_stats=raw_stats,
    )
    db.add(stats_row)

    # ── Finaliser le job ──
    job.status = "done"
    job.updated_at = datetime.utcnow()
    db.commit()

    logger.info(
        "[scan_runner] DONE job=%s groups=%d duplicates=%d total_time=%.2fs",
        job_id, len(duplicates), total_duplicates, time.perf_counter() - t_start,
    )

    return {
        "job_id": job_id,
        "status": "done",
        "total_groups": len(duplicates),
        "total_duplicates": total_duplicates,
        "raw_stats": raw_stats,
    }


def mark_job_failed(db: Session, job_id: str, error_message: str) -> None:
    """Marquer un job en failed proprement (avec rollback de la transaction courante)."""
    db.rollback()
    try:
        job = db.query(Job).filter(Job.id == job_id).first()
        if job:
            job.status = "failed"
            job.error_message = (error_message or "")[:500]
            job.updated_at = datetime.utcnow()
            db.commit()
    except Exception:
        logger.exception("[scan_runner] Échec lors du mark_job_failed pour %s", job_id)
