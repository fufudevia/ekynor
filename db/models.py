"""
Modèles SQLAlchemy — Jobs, groupes de doublons, stats.
"""

import uuid
from datetime import datetime
from sqlalchemy import Column, String, Float, JSON, DateTime, Text, Integer, Boolean
from sqlalchemy.sql import func

from db.database import Base


def new_uuid() -> str:
    return str(uuid.uuid4())


class User(Base):
    """Compte utilisateur."""
    __tablename__ = "users"

    id = Column(String, primary_key=True, default=new_uuid)
    email = Column(String, unique=True, nullable=False, index=True)
    hashed_password = Column(String, nullable=False)
    is_active = Column(Boolean, default=True, nullable=False)
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)

    # ── Plan / quotas ──────────────────────────────────────────────────────────
    plan = Column(String, default="free", nullable=False)   # free | pro | enterprise
    scan_count_month = Column(Integer, default=0, nullable=False)
    scan_month = Column(String, nullable=True)              # "YYYY-MM" — reset mensuel

    # ── Stripe ─────────────────────────────────────────────────────────────────
    stripe_customer_id = Column(String, nullable=True, unique=True)
    stripe_subscription_id = Column(String, nullable=True)
    subscription_status = Column(String, nullable=True)     # active | canceled | past_due | …

    def to_dict(self) -> dict:
        return {
            "id": self.id,
            "email": self.email,
            "is_active": self.is_active,
            "plan": self.plan,
            "scan_count_month": self.scan_count_month,
            "subscription_status": self.subscription_status,
            "created_at": self.created_at.isoformat() if self.created_at else None,
        }


class Job(Base):
    """Représente un scan lancé par l'utilisateur."""
    __tablename__ = "jobs"

    id = Column(String, primary_key=True, default=new_uuid)
    user_id = Column(String, nullable=True, index=True)   # nullable pour rétro-compat
    status = Column(String, nullable=False, default="pending")
    # pending | running | done | failed
    directories = Column(JSON, nullable=False)
    config = Column(JSON, nullable=False, default=dict)
    error_message = Column(Text, nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)

    def to_dict(self) -> dict:
        return {
            "id": self.id,
            "status": self.status,
            "directories": self.directories,
            "config": self.config,
            "error_message": self.error_message,
            "created_at": self.created_at.isoformat() if self.created_at else None,
            "updated_at": self.updated_at.isoformat() if self.updated_at else None,
        }


class DuplicateGroup(Base):
    """Un groupe de doublons détectés pour un job donné."""
    __tablename__ = "duplicate_groups"

    id = Column(String, primary_key=True, default=new_uuid)
    job_id = Column(String, nullable=False, index=True)
    original_path = Column(String, nullable=False)
    # Liste des doublons : [{path, similarity, confidence, transformations, reasons}]
    duplicates = Column(JSON, nullable=False, default=list)
    best_confidence = Column(String, nullable=True)
    best_similarity = Column(Float, default=0.0)

    def to_dict(self) -> dict:
        return {
            "id": self.id,
            "job_id": self.job_id,
            "original_path": self.original_path,
            "duplicates": self.duplicates,
            "best_confidence": self.best_confidence,
            "best_similarity": self.best_similarity,
        }


class JobStats(Base):
    """Statistiques finales d'un scan."""
    __tablename__ = "job_stats"

    job_id = Column(String, primary_key=True)
    total_scanned = Column(Integer, default=0)
    total_groups = Column(Integer, default=0)
    total_duplicates = Column(Integer, default=0)
    cache_hits = Column(Integer, default=0)
    cache_misses = Column(Integer, default=0)
    comparisons = Column(Integer, default=0)
    rotation_detected = Column(Integer, default=0)
    crop_detected = Column(Integer, default=0)
    color_shift_detected = Column(Integer, default=0)
    raw_stats = Column(JSON, nullable=True)

    def to_dict(self) -> dict:
        return {
            "total_scanned": self.total_scanned,
            "total_groups": self.total_groups,
            "total_duplicates": self.total_duplicates,
            "cache_hits": self.cache_hits,
            "cache_misses": self.cache_misses,
            "comparisons": self.comparisons,
            "rotation_detected": self.rotation_detected,
            "crop_detected": self.crop_detected,
            "color_shift_detected": self.color_shift_detected,
        }
