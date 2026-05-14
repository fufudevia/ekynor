"""
Schémas Pydantic — validation des requêtes et sérialisation des réponses.
"""

from __future__ import annotations
from typing import List, Optional, Dict, Any
from datetime import datetime
from pydantic import BaseModel, Field


# ─────────────────────────────────────────────
# REQUÊTES
# ─────────────────────────────────────────────

class ScanConfig(BaseModel):
    """Paramètres de détection."""
    similarity_threshold: int = Field(default=10, ge=3, le=20)
    strict_mode: bool = False
    use_cache: bool = True
    recursive: bool = True


class ScanRequest(BaseModel):
    """Corps de la requête POST /scan."""
    directories: List[str] = Field(..., min_length=1)
    config: ScanConfig = Field(default_factory=ScanConfig)


# ─────────────────────────────────────────────
# RÉPONSES — JOBS
# ─────────────────────────────────────────────

class JobCreatedResponse(BaseModel):
    """Réponse immédiate après POST /scan."""
    job_id: str
    status: str
    message: str = "Scan démarré en arrière-plan"
    created_at: datetime


class ProgressInfo(BaseModel):
    current: int
    total: int
    message: str
    percent: int


class JobStatusResponse(BaseModel):
    """État d'un job : GET /jobs/{job_id}."""
    id: str
    status: str          # pending | running | done | failed
    progress: Optional[ProgressInfo] = None
    error: Optional[str] = None
    created_at: Optional[datetime] = None
    directories: Optional[List[str]] = None
    total_groups: Optional[int] = None


class JobListResponse(BaseModel):
    """Réponse paginée de GET /jobs."""
    jobs: List[JobStatusResponse]
    total: int = 0


# ─────────────────────────────────────────────
# RÉPONSES — RÉSULTATS
# ─────────────────────────────────────────────

class DuplicateItemResponse(BaseModel):
    """Un doublon dans un groupe."""
    path: str
    similarity_score: float
    confidence: str              # high | medium | low
    transformations: List[str]
    reasons: List[str]
    file_size_kb: Optional[float] = None


class DuplicateGroupResponse(BaseModel):
    """Un groupe de doublons."""
    id: str
    original_path: str
    original_file_size_kb: Optional[float] = None
    duplicates: List[DuplicateItemResponse]
    best_confidence: Optional[str] = None
    best_similarity: float = 0.0
    duplicate_count: int = 0


class ScanStatsResponse(BaseModel):
    """Statistiques d'un scan terminé."""
    total_scanned: int = 0
    total_groups: int = 0
    total_duplicates: int = 0
    cache_hits: int = 0
    cache_misses: int = 0
    comparisons: int = 0
    rotation_detected: int = 0
    crop_detected: int = 0
    color_shift_detected: int = 0


class ScanResultsResponse(BaseModel):
    """Résultats complets : GET /results/{job_id}."""
    job_id: str
    status: str
    groups: List[DuplicateGroupResponse]
    stats: ScanStatsResponse
    total_groups: int
    total_duplicates: int


# ─────────────────────────────────────────────
# RÉPONSES — SANTÉ
# ─────────────────────────────────────────────

class HealthResponse(BaseModel):
    status: str = "ok"
    version: str = "1.0.0"
    services: Dict[str, str] = Field(default_factory=dict)


# ─────────────────────────────────────────────
# AUTH
# ─────────────────────────────────────────────

class RegisterRequest(BaseModel):
    email: str = Field(..., min_length=3, max_length=254)
    password: str = Field(..., min_length=8, max_length=128)


class LoginRequest(BaseModel):
    email: str
    password: str


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user_id: str
    email: str


class UserResponse(BaseModel):
    id: str
    email: str
    is_active: bool
    created_at: Optional[datetime] = None


# ─────────────────────────────────────────────
# BILLING / PLANS
# ─────────────────────────────────────────────

class PlanInfoResponse(BaseModel):
    plan: str                 # starter | premium | pro | studio
    label: str
    tagline: Optional[str] = None
    scans_used: int
    scans_limit: int          # -1 = illimité
    max_images: int           # -1 = illimité
    history_days: int = -1    # -1 = illimité
    price_monthly: float
    features: List[str] = Field(default_factory=list)
    subscription_status: Optional[str] = None
    stripe_configured: bool = False


class CheckoutRequest(BaseModel):
    plan: str                 # "premium" | "pro" | "studio"


class CheckoutResponse(BaseModel):
    url: str                  # URL Stripe Checkout ou Portal
