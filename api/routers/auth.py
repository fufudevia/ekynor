"""
Router auth — inscription et connexion.

POST /api/auth/register  → Créer un compte
POST /api/auth/login     → Obtenir un token JWT
GET  /api/auth/me        → Infos de l'utilisateur courant
"""

from fastapi import APIRouter, HTTPException, Depends, status
from sqlalchemy.orm import Session

from api.schemas import RegisterRequest, LoginRequest, TokenResponse, UserResponse
from api.auth import hash_password, verify_password, create_access_token, get_current_user
from db.database import get_db
from db.models import User

router = APIRouter(prefix="/api/auth", tags=["auth"])


@router.post("/register", response_model=TokenResponse, status_code=201)
async def register(body: RegisterRequest, db: Session = Depends(get_db)):
    """Créer un nouveau compte et retourner un token JWT."""
    existing = db.query(User).filter(User.email == body.email).first()
    if existing:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Un compte avec cet email existe déjà",
        )

    user = User(
        email=body.email,
        hashed_password=hash_password(body.password),
    )
    db.add(user)
    db.commit()
    db.refresh(user)

    token = create_access_token(user.id, user.email)
    return TokenResponse(access_token=token, user_id=user.id, email=user.email)


@router.post("/login", response_model=TokenResponse)
async def login(body: LoginRequest, db: Session = Depends(get_db)):
    """Connexion — retourne un token JWT si les identifiants sont valides."""
    user = db.query(User).filter(User.email == body.email).first()
    if not user or not verify_password(body.password, user.hashed_password):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Email ou mot de passe incorrect",
        )
    if not user.is_active:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Compte désactivé")

    token = create_access_token(user.id, user.email)
    return TokenResponse(access_token=token, user_id=user.id, email=user.email)


@router.post("/guest", response_model=TokenResponse)
async def guest_login(db: Session = Depends(get_db)):
    """Connexion automatique en tant qu'invité (aucun mot de passe requis)."""
    GUEST_EMAIL = "guest@ekynor.dev"
    user = db.query(User).filter(User.email == GUEST_EMAIL).first()
    if not user:
        user = User(
            email=GUEST_EMAIL,
            hashed_password="!guest-no-password-login",  # placeholder non-bcrypt, connexion par mot de passe impossible
            plan="free",
        )
        db.add(user)
        db.commit()
        db.refresh(user)

    token = create_access_token(user.id, user.email)
    return TokenResponse(access_token=token, user_id=user.id, email=user.email)


@router.get("/me", response_model=UserResponse)
async def me(current_user: User = Depends(get_current_user)):
    """Retourner les infos de l'utilisateur authentifié."""
    return UserResponse(**current_user.to_dict())
