"""
Connexion base de données — SQLite par défaut, PostgreSQL en production.
Changer DATABASE_URL dans l'env pour basculer sans toucher au code.
"""

import os
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker, DeclarativeBase

DATABASE_URL = os.getenv(
    "DATABASE_URL",
    "sqlite:///./ekynor.db"
)

# SQLite a besoin de check_same_thread=False pour les requêtes multi-threads
connect_args = {"check_same_thread": False} if DATABASE_URL.startswith("sqlite") else {}

engine = create_engine(DATABASE_URL, connect_args=connect_args)

SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)


class Base(DeclarativeBase):
    pass


def get_db():
    """Dependency FastAPI — injecte une session DB par requête."""
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def init_db():
    """Créer les tables et appliquer les migrations de colonnes manquantes."""
    from db import models  # import local pour éviter les imports circulaires
    Base.metadata.create_all(bind=engine)
    _apply_migrations()


def _apply_migrations():
    """Ajoute les colonnes manquantes sans supprimer les données existantes.
    Nécessaire car SQLAlchemy create_all() ne modifie pas les tables existantes."""
    if not DATABASE_URL.startswith("sqlite"):
        return  # PostgreSQL gère ses migrations séparément
    import sqlite3
    db_path = DATABASE_URL.replace("sqlite:///", "").replace("sqlite://", "")
    try:
        conn = sqlite3.connect(db_path)
        _ensure_column(conn, "jobs", "user_id", "TEXT")
        _ensure_column(conn, "users", "scan_count_month", "INTEGER DEFAULT 0 NOT NULL")
        _ensure_column(conn, "users", "scan_month", "TEXT")
        _ensure_column(conn, "users", "stripe_customer_id", "TEXT UNIQUE")
        _ensure_column(conn, "users", "stripe_subscription_id", "TEXT")
        _ensure_column(conn, "users", "subscription_status", "TEXT")
        conn.commit()
        conn.close()
    except Exception as e:
        import logging
        logging.getLogger(__name__).warning("Migration partielle : %s", e)


def _ensure_column(conn, table: str, column: str, col_def: str):
    existing = {r[1] for r in conn.execute(f"PRAGMA table_info({table})")}
    if column not in existing:
        conn.execute(f"ALTER TABLE {table} ADD COLUMN {column} {col_def}")
        import logging
        logging.getLogger(__name__).info("Migration : %s.%s ajouté", table, column)
