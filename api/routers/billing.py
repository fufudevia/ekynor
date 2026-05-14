"""
Router billing — gestion des plans et paiements Stripe.

GET  /api/billing/plan      → Plan courant + usage
POST /api/billing/checkout  → Créer une session Stripe Checkout
GET  /api/billing/portal    → Accès au portail client Stripe
POST /api/billing/webhook   → Webhook Stripe (non authentifié)
"""

import os
import stripe
from fastapi import APIRouter, HTTPException, Depends, Request, status
from sqlalchemy.orm import Session

from api.auth import get_current_user
from api.billing import PLAN_LIMITS, get_plan_limits, remaining_scans, _current_month
from api.schemas import PlanInfoResponse, CheckoutRequest, CheckoutResponse
from db.database import get_db
from db.models import User

router = APIRouter(prefix="/api/billing", tags=["billing"])

STRIPE_SECRET_KEY = os.getenv("STRIPE_SECRET_KEY")
STRIPE_WEBHOOK_SECRET = os.getenv("STRIPE_WEBHOOK_SECRET")
FRONTEND_URL = os.getenv("FRONTEND_URL", "http://localhost:5173")


def _get_stripe():
    if not STRIPE_SECRET_KEY:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Stripe n'est pas configuré sur ce serveur",
        )
    stripe.api_key = STRIPE_SECRET_KEY
    return stripe


# ─── GET /api/billing/plan ────────────────────────────────────────────────────

@router.get("/plan", response_model=PlanInfoResponse)
async def get_plan(
    current_user: User = Depends(get_current_user),
):
    limits = get_plan_limits(current_user.plan)
    current_month = _current_month()
    used = current_user.scan_count_month if current_user.scan_month == current_month else 0
    max_scans = limits["scans_per_month"]

    # Normaliser les anciens noms de plans (free → starter, enterprise → studio)
    plan_normalized = {"free": "starter", "enterprise": "studio"}.get(
        current_user.plan, current_user.plan
    )

    return PlanInfoResponse(
        plan=plan_normalized,
        label=limits["label"],
        tagline=limits.get("tagline"),
        scans_used=used,
        scans_limit=max_scans,
        max_images=limits["max_images"],
        history_days=limits.get("history_days", -1),
        price_monthly=limits["price_monthly"],
        features=limits.get("features", []),
        subscription_status=current_user.subscription_status,
        stripe_configured=bool(STRIPE_SECRET_KEY),
    )


# ─── POST /api/billing/checkout ───────────────────────────────────────────────

@router.post("/checkout", response_model=CheckoutResponse)
async def create_checkout(
    body: CheckoutRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Crée une session Stripe Checkout pour upgrader vers le plan demandé."""
    _stripe = _get_stripe()

    plan_info = PLAN_LIMITS.get(body.plan)
    if not plan_info or not plan_info.get("stripe_price_id"):
        raise HTTPException(
            status_code=400,
            detail=f"Plan '{body.plan}' invalide ou non configurable via Stripe",
        )

    # Créer ou récupérer le customer Stripe
    if not current_user.stripe_customer_id:
        customer = _stripe.Customer.create(email=current_user.email, metadata={"user_id": current_user.id})
        current_user.stripe_customer_id = customer.id
        db.commit()

    session = _stripe.checkout.Session.create(
        customer=current_user.stripe_customer_id,
        mode="subscription",
        line_items=[{"price": plan_info["stripe_price_id"], "quantity": 1}],
        success_url=f"{FRONTEND_URL}/billing?success=1",
        cancel_url=f"{FRONTEND_URL}/billing?canceled=1",
        metadata={"user_id": current_user.id, "plan": body.plan},
    )

    return CheckoutResponse(url=session.url)


# ─── GET /api/billing/portal ──────────────────────────────────────────────────

@router.get("/portal", response_model=CheckoutResponse)
async def create_portal(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Redirige vers le portail Stripe pour gérer l'abonnement existant."""
    _stripe = _get_stripe()

    if not current_user.stripe_customer_id:
        raise HTTPException(status_code=400, detail="Aucun abonnement Stripe actif")

    session = _stripe.billing_portal.Session.create(
        customer=current_user.stripe_customer_id,
        return_url=f"{FRONTEND_URL}/billing",
    )
    return CheckoutResponse(url=session.url)


# ─── POST /api/billing/webhook ────────────────────────────────────────────────

@router.post("/webhook", include_in_schema=False)
async def stripe_webhook(request: Request, db: Session = Depends(get_db)):
    """
    Endpoint webhook Stripe — non authentifié.
    Gère : checkout.session.completed, customer.subscription.updated/deleted
    """
    _get_stripe()
    payload = await request.body()
    sig_header = request.headers.get("stripe-signature", "")

    try:
        event = stripe.Webhook.construct_event(payload, sig_header, STRIPE_WEBHOOK_SECRET)
    except stripe.error.SignatureVerificationError:
        raise HTTPException(status_code=400, detail="Signature webhook invalide")
    except Exception as e:
        raise HTTPException(status_code=400, detail=str(e))

    event_type = event["type"]
    data = event["data"]["object"]

    # ── Checkout complété → activer l'abonnement ──────────────────────────────
    if event_type == "checkout.session.completed":
        user_id = data.get("metadata", {}).get("user_id")
        new_plan = data.get("metadata", {}).get("plan")
        sub_id = data.get("subscription")
        if user_id and new_plan:
            user = db.query(User).filter(User.id == user_id).first()
            if user:
                user.plan = new_plan
                user.stripe_subscription_id = sub_id
                user.subscription_status = "active"
                db.commit()

    # ── Abonnement mis à jour ─────────────────────────────────────────────────
    elif event_type == "customer.subscription.updated":
        _sync_subscription(data, db)

    # ── Abonnement résilié ────────────────────────────────────────────────────
    elif event_type == "customer.subscription.deleted":
        stripe_customer_id = data.get("customer")
        user = db.query(User).filter(User.stripe_customer_id == stripe_customer_id).first()
        if user:
            user.plan = "free"
            user.subscription_status = "canceled"
            user.stripe_subscription_id = None
            db.commit()

    return {"received": True}


def _sync_subscription(sub: dict, db: Session):
    """Met à jour le statut d'abonnement en DB depuis un objet Stripe Subscription."""
    stripe_customer_id = sub.get("customer")
    user = db.query(User).filter(User.stripe_customer_id == stripe_customer_id).first()
    if not user:
        return
    user.subscription_status = sub.get("status")
    # Si l'abonnement passe en past_due ou incomplete → garder le plan mais signaler
    if sub.get("status") == "active":
        # Retrouver le plan depuis les items Stripe
        items = sub.get("items", {}).get("data", [])
        if items:
            price_id = items[0].get("price", {}).get("id")
            for plan_key, info in PLAN_LIMITS.items():
                if info.get("stripe_price_id") == price_id:
                    user.plan = plan_key
                    break
    db.commit()
