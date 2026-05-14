"""
Quotas par plan + dépendance FastAPI check_scan_quota.

Plans Ekynor Desktop — vision SaaS premium grand public :

  starter  → 5 scans/mois,  1 000 images/scan   (gratuit pour découvrir)
  premium  → 80 scans/mois, 25 000 images/scan  (9,99€/mois) — particuliers
  pro      → illimité, batch + auto-clean       (19,99€/mois) — power users
  studio   → tout illimité + API + multi-postes (49€/mois)   — pros/studios

  -1 sur un champ "_per_month" / "max_images" = illimité.
"""

import os
from datetime import datetime
from fastapi import HTTPException, status
from sqlalchemy.orm import Session

from db.models import User

# ─── Config des plans ────────────────────────────────────────────────────────

PLAN_LIMITS: dict[str, dict] = {
    # ── Starter (ex-free) ────────────────────────────────────────────────────
    "starter": {
        "label": "Starter",
        "tagline": "Pour découvrir Ekynor",
        "scans_per_month": 5,
        "max_images": 1_000,
        "history_days": 14,
        "price_monthly": 0,
        "stripe_price_id": None,
        "features": [
            "5 scans / mois",
            "Jusqu'à 1 000 images par scan",
            "Détection multi-signatures",
            "Historique 14 jours",
            "Support communauté",
        ],
    },
    # ── Premium ─────────────────────────────────────────────────────────────
    "premium": {
        "label": "Premium",
        "tagline": "Pour les particuliers exigeants",
        "scans_per_month": 80,
        "max_images": 25_000,
        "history_days": 180,
        "price_monthly": 9.99,
        "stripe_price_id": os.getenv("STRIPE_PRICE_PREMIUM"),
        "features": [
            "80 scans / mois",
            "Jusqu'à 25 000 images par scan",
            "Suppression intelligente (sélection auto)",
            "Export CSV des résultats",
            "Historique 6 mois",
            "Support email sous 24h",
        ],
    },
    # ── Pro ─────────────────────────────────────────────────────────────────
    "pro": {
        "label": "Pro",
        "tagline": "Pour photographes & créateurs",
        "scans_per_month": -1,
        "max_images": 100_000,
        "history_days": -1,
        "price_monthly": 19.99,
        "stripe_price_id": os.getenv("STRIPE_PRICE_PRO"),
        "features": [
            "Scans illimités",
            "Jusqu'à 100 000 images par scan",
            "Scan en batch (file d'attente)",
            "Auto-clean planifié (hebdo / mensuel)",
            "Sauvegarde cloud des résultats",
            "Historique illimité",
            "Support email prioritaire sous 4h",
        ],
    },
    # ── Studio (Enterprise) ─────────────────────────────────────────────────
    "studio": {
        "label": "Studio",
        "tagline": "Pour studios & équipes",
        "scans_per_month": -1,
        "max_images": -1,
        "history_days": -1,
        "price_monthly": 49,
        "stripe_price_id": os.getenv("STRIPE_PRICE_STUDIO"),
        "features": [
            "Tout du plan Pro",
            "Images illimitées par scan",
            "Licence multi-postes (jusqu'à 5)",
            "API & accès en ligne de commande",
            "Tableau de bord équipe",
            "SLA 99,9% & onboarding dédié",
            "Support téléphone 7j/7",
        ],
    },
    # ── Aliases (rétro-compat utilisateurs DB existants) ────────────────────
    # Les utilisateurs créés avant ce refacto ont plan='free' ou plan='enterprise'.
    # On garde un mapping pour éviter de planter sur leur record.
    "free": None,        # → starter
    "enterprise": None,  # → studio
}

# Résolution des aliases vers les vraies entrées (impossible de faire un self-ref
# en littéral dict, donc on patche après définition).
PLAN_LIMITS["free"] = PLAN_LIMITS["starter"]
PLAN_LIMITS["enterprise"] = PLAN_LIMITS["studio"]

# ── Ordre canonique pour l'affichage / l'upgrade path ──────────────────────
PLAN_ORDER = ["starter", "premium", "pro", "studio"]


def get_plan_limits(plan: str) -> dict:
    return PLAN_LIMITS.get(plan) or PLAN_LIMITS["starter"]


# ─── Reset mensuel + vérification quota ──────────────────────────────────────

def _current_month() -> str:
    return datetime.utcnow().strftime("%Y-%m")


def check_and_increment_quota(user: User, db: Session) -> None:
    """
    Vérifie le quota mensuel de scans de l'utilisateur.
    Incrémente le compteur si OK, lève HTTPException 429 si dépassé.
    Réinitialise le compteur si on change de mois.
    """
    # Bypass complet en dev — DEV_DISABLE_QUOTA=true dans .env
    if os.getenv("DEV_DISABLE_QUOTA", "").lower() in ("1", "true", "yes"):
        return

    limits = get_plan_limits(user.plan)
    current_month = _current_month()

    # Reset si nouveau mois
    if user.scan_month != current_month:
        user.scan_count_month = 0
        user.scan_month = current_month

    max_scans = limits["scans_per_month"]
    if max_scans != -1 and user.scan_count_month >= max_scans:
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail=(
                f"Quota mensuel atteint ({max_scans} scans/mois sur le plan {user.plan.capitalize()}). "
                "Passez à un plan supérieur pour continuer."
            ),
        )

    user.scan_count_month += 1
    db.commit()


def remaining_scans(user: User) -> int | str:
    """Retourne le nombre de scans restants ce mois, ou 'illimité'."""
    limits = get_plan_limits(user.plan)
    max_scans = limits["scans_per_month"]
    if max_scans == -1:
        return "illimité"
    current_month = _current_month()
    used = user.scan_count_month if user.scan_month == current_month else 0
    return max(0, max_scans - used)
