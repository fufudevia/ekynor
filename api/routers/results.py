"""
Router résultats — récupération des groupes de doublons détectés.

GET /api/results/{job_id}           → Tous les groupes (auth + ownership)
GET /api/results/{job_id}/groups    → Groupes paginés
GET /api/results/{job_id}/stats     → Stats uniquement
GET /api/thumb                      → Thumbnail JPEG d'une image scannée
"""

import hashlib
import logging
import os
import warnings
from io import BytesIO
from pathlib import Path
from typing import List, Optional

from fastapi import APIRouter, HTTPException, Depends, Query, Response
from jose import JWTError, jwt
from PIL import Image, ImageOps
from sqlalchemy.orm import Session

from api.schemas import (
    ScanResultsResponse, DuplicateGroupResponse,
    DuplicateItemResponse, ScanStatsResponse
)
from api.auth import get_current_user, SECRET_KEY, ALGORITHM
from db.database import get_db
from db.models import Job, DuplicateGroup, JobStats, User

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api", tags=["results"])

# Cache disque pour les thumbnails — clé = MD5(path|mtime|size|out_size)
_THUMB_CACHE_DIR = Path.home() / ".ekynor_cache" / "thumbs"
_THUMB_CACHE_DIR.mkdir(parents=True, exist_ok=True)

# Limites — 32px (mini) / 2048px (preview HD lightbox) / 128px (default thumb grid)
_THUMB_MIN, _THUMB_MAX, _THUMB_DEFAULT = 32, 2048, 128
_THUMB_QUALITY = 82


def _build_group_response(group: DuplicateGroup) -> DuplicateGroupResponse:
    duplicates = [
        DuplicateItemResponse(
            path=d["path"],
            similarity_score=d["similarity_score"],
            confidence=d["confidence"],
            transformations=d.get("transformations", []),
            reasons=d.get("reasons", []),
            file_size_kb=d.get("file_size_kb"),
        )
        for d in (group.duplicates or [])
    ]
    try:
        original_file_size_kb = os.path.getsize(group.original_path) / 1024
    except OSError:
        original_file_size_kb = None
    return DuplicateGroupResponse(
        id=group.id,
        original_path=group.original_path,
        original_file_size_kb=original_file_size_kb,
        duplicates=duplicates,
        best_confidence=group.best_confidence,
        best_similarity=group.best_similarity or 0.0,
        duplicate_count=len(duplicates),
    )


def _require_done_job(job_id: str, user: User, db: Session) -> Job:
    job = db.query(Job).filter(Job.id == job_id).first()
    if not job:
        raise HTTPException(status_code=404, detail=f"Job {job_id} introuvable")
    if job.user_id and job.user_id != user.id:
        raise HTTPException(status_code=403, detail="Accès refusé")
    if job.status in ("running", "pending"):
        raise HTTPException(status_code=202, detail=f"Job {job_id} toujours en cours")
    if job.status == "failed":
        raise HTTPException(status_code=422, detail=f"Job {job_id} a échoué : {job.error_message}")
    return job


# ─── GET /api/results/{job_id} ───────────────────────────────────────────────

@router.get("/results/{job_id}", response_model=ScanResultsResponse)
async def get_results(
    job_id: str,
    confidence: Optional[str] = Query(None),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    _require_done_job(job_id, current_user, db)

    query = db.query(DuplicateGroup).filter(DuplicateGroup.job_id == job_id)
    if confidence:
        # Normalisation case-insensitive : frontend peut envoyer 'HIGH'/'High'/'high',
        # le backend stocke en lowercase via MatchConfidence.value
        query = query.filter(DuplicateGroup.best_confidence == confidence.strip().lower())

    groups = query.order_by(DuplicateGroup.best_similarity.desc()).all()
    stats_row = db.query(JobStats).filter(JobStats.job_id == job_id).first()

    group_responses = [_build_group_response(g) for g in groups]
    total_duplicates = sum(g.duplicate_count for g in group_responses)
    stats = ScanStatsResponse(**(stats_row.to_dict() if stats_row else {}))

    return ScanResultsResponse(
        job_id=job_id,
        status="done",
        groups=group_responses,
        stats=stats,
        total_groups=len(group_responses),
        total_duplicates=total_duplicates,
    )


# ─── GET /api/results/{job_id}/groups ────────────────────────────────────────

@router.get("/results/{job_id}/groups", response_model=List[DuplicateGroupResponse])
async def get_groups_paginated(
    job_id: str,
    limit: int = Query(default=20, le=100),
    offset: int = Query(default=0, ge=0),
    confidence: Optional[str] = Query(None),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    _require_done_job(job_id, current_user, db)

    query = db.query(DuplicateGroup).filter(DuplicateGroup.job_id == job_id)
    if confidence:
        query = query.filter(DuplicateGroup.best_confidence == confidence.strip().lower())

    groups = (
        query
        .order_by(DuplicateGroup.best_similarity.desc())
        .offset(offset)
        .limit(limit)
        .all()
    )
    return [_build_group_response(g) for g in groups]


# ─── GET /api/results/{job_id}/stats ─────────────────────────────────────────

@router.get("/results/{job_id}/stats", response_model=ScanStatsResponse)
async def get_stats(
    job_id: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    _require_done_job(job_id, current_user, db)

    stats_row = db.query(JobStats).filter(JobStats.job_id == job_id).first()
    if not stats_row:
        raise HTTPException(status_code=404, detail="Stats introuvables pour ce job")
    return ScanStatsResponse(**stats_row.to_dict())


# ─── GET /api/thumb ──────────────────────────────────────────────────────────
#
# Sert un thumbnail JPEG d'une image scannée. Auth :
#   - Header Authorization: Bearer <jwt>  (axios via interceptor)
#   - OU query param `?token=<jwt>`        (utilisable depuis <img src=...>)
#
# Sécurité : le path demandé doit appartenir à un DuplicateGroup d'un job de
# l'utilisateur courant. Sinon 403. Évite la fuite filesystem arbitraire.

def _resolve_thumb_user(token: Optional[str], db: Session) -> User:
    """Auth flexible : accepte Bearer header (déjà géré par get_current_user)
    OU query param token. Retourne l'User ou lève HTTPException."""
    if not token:
        raise HTTPException(status_code=401, detail="Token manquant")
    try:
        payload = jwt.decode(token, SECRET_KEY, algorithms=[ALGORITHM])
        user_id = payload.get("sub")
        if not user_id:
            raise HTTPException(status_code=401, detail="Token invalide")
    except JWTError:
        raise HTTPException(status_code=401, detail="Token invalide ou expiré")

    user = db.query(User).filter(User.id == user_id).first()
    if not user:
        raise HTTPException(status_code=401, detail="Utilisateur introuvable")
    return user


def _user_owns_path(db: Session, user: User, path: str) -> bool:
    """True si le path apparaît dans un DuplicateGroup d'un job de cet user."""
    own_jobs = db.query(Job.id).filter(Job.user_id == user.id).subquery()
    groups = db.query(DuplicateGroup).filter(DuplicateGroup.job_id.in_(own_jobs)).all()
    for g in groups:
        if g.original_path == path:
            return True
        for d in (g.duplicates or []):
            if d.get("path") == path:
                return True
    return False


def _thumb_cache_key(path: str, size: int, mode: str) -> Path:
    try:
        st = os.stat(path)
        sig = f"{path}|{st.st_mtime}|{st.st_size}|{size}|{mode}"
    except OSError:
        sig = f"{path}|0|0|{size}|{mode}"
    h = hashlib.md5(sig.encode("utf-8")).hexdigest()
    return _THUMB_CACHE_DIR / f"{h}.jpg"


def _generate_thumb(path: str, size: int, mode: str) -> bytes:
    """Génère un JPEG.
    - mode='cover' : crop square `size`×`size` centered (idéal pour grid thumb)
    - mode='fit'   : ratio préservé, plus grand côté = `size` (idéal pour lightbox)
    """
    with warnings.catch_warnings():
        warnings.simplefilter("ignore")
        with Image.open(path) as img:
            img = ImageOps.exif_transpose(img)
            if img.mode not in ("RGB", "L"):
                img = img.convert("RGB")
            if mode == "fit":
                img.thumbnail((size, size), Image.LANCZOS)
            else:
                img = ImageOps.fit(img, (size, size), Image.LANCZOS)
            buf = BytesIO()
            img.save(buf, format="JPEG", quality=_THUMB_QUALITY, optimize=True)
            return buf.getvalue()


@router.get("/thumb")
async def get_thumb(
    path: str = Query(..., description="Chemin absolu de l'image"),
    size: int = Query(_THUMB_DEFAULT, ge=_THUMB_MIN, le=_THUMB_MAX),
    mode: str = Query("cover", pattern="^(cover|fit)$"),
    token: Optional[str] = Query(None, description="JWT alternatif au header (pour <img>)"),
    db: Session = Depends(get_db),
):
    user = _resolve_thumb_user(token, db)

    if not _user_owns_path(db, user, path):
        logger.warning("[thumb] 403 user=%s path=%r", user.email, path)
        raise HTTPException(status_code=403, detail="Accès refusé à ce fichier")

    # Cache hit
    cache_path = _thumb_cache_key(path, size, mode)
    if cache_path.exists():
        return Response(content=cache_path.read_bytes(), media_type="image/jpeg",
                        headers={"Cache-Control": "private, max-age=86400"})

    # Cache miss : générer
    if not os.path.isfile(path):
        raise HTTPException(status_code=404, detail="Fichier introuvable sur disque")
    try:
        data = _generate_thumb(path, size, mode)
    except Exception as exc:
        logger.error("[thumb] génération échouée path=%r : %s", path, exc)
        raise HTTPException(status_code=500, detail=f"Erreur génération thumbnail : {exc}")

    try:
        cache_path.write_bytes(data)
    except OSError:
        pass  # cache best-effort

    return Response(content=data, media_type="image/jpeg",
                    headers={"Cache-Control": "private, max-age=86400"})
