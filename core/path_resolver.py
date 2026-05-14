"""
Résolveur de chemins — version simplifiée post-pivot architectural.

Contexte :
  • Mode **desktop** (Electron + Python sidecar) : les paths reçus sont
    absolus et natifs (`C:\\Users\\…`), accessibles directement par le worker
    qui tourne dans le même process. AUCUNE traduction nécessaire.
  • Mode **web SaaS cloud** : les paths absolus n'existent pas — l'utilisateur
    upload des fichiers via multipart. La résolution n'a pas lieu non plus
    (les fichiers sont stockés dans un dossier temporaire serveur).
  • Mode **dev Docker** (legacy) : le worker tourne dans un container Linux,
    les paths Windows ne sont pas résolus. Le translator log un warning et
    fail-fast — l'utilisateur doit basculer vers desktop ou web upload.

Ce module reste utile pour :
  - L'**orphan search** : si le frontend (browser) n'envoie que le nom du
    dossier, chercher dans des emplacements communs (côté SaaS web futur où
    on aurait un dossier de référence).
  - La **validation** explicite des paths existence + erreurs claires.
  - Les **logs structurés** du pipeline.
"""

from __future__ import annotations

import logging
import os
import re
from dataclasses import dataclass
from pathlib import Path
from typing import List, Optional, Tuple

logger = logging.getLogger(__name__)

# C:\..., D:/..., etc.
_WINDOWS_DRIVE_RE = re.compile(r"^([A-Za-z]):[\\/](.*)$")
# UNC : \\server\share\...
_UNC_RE = re.compile(r"^\\\\([^\\]+)\\(.+)$")


@dataclass
class ResolvedDirectory:
    """Résultat de la résolution d'un dossier demandé pour scan."""
    original: str            # Le path tel que reçu de l'API
    resolved: str            # Le path utilisable (identique à original en desktop)
    translated: bool         # True si une heuristique a été appliquée
    exists: bool             # True si Path(resolved).is_dir()
    error: Optional[str] = None


def _looks_like_orphan_name(path: str) -> bool:
    """Vrai si le path est juste un nom de dossier (pas de séparateurs ni drive).

    Le drag&drop des navigateurs renvoie uniquement
    `webkitRelativePath.split('/')[0]` — c'est-à-dire le nom du dossier choisi
    sans aucun préfixe absolu. Inutile en desktop (qui utilise le picker natif),
    utile en mode web.
    """
    if not path:
        return False
    if "/" in path or "\\" in path:
        return False
    if _WINDOWS_DRIVE_RE.match(path):
        return False
    return True


def resolve_directory(path: str) -> ResolvedDirectory:
    """Résoudre un dossier : valider l'existence + log structuré.

    En desktop, le path est natif et accessible directement (Electron a fourni
    un chemin absolu via `dialog.showOpenDialog`). On vérifie juste l'existence.
    """
    original = path
    resolved = path.strip().strip('"').strip("'")

    exists = False
    error: Optional[str] = None
    try:
        p = Path(resolved)
        exists = p.is_dir()
        if not exists and p.exists():
            error = f"Le chemin existe mais n'est pas un dossier : {resolved}"
        elif not exists:
            if _looks_like_orphan_name(resolved):
                error = (
                    f"Nom de dossier sans chemin absolu : {resolved!r}. "
                    "Le navigateur n'expose pas le chemin complet — utiliser la "
                    "saisie manuelle ou la version desktop."
                )
            else:
                error = f"Dossier introuvable : {resolved}"
    except (OSError, ValueError) as exc:
        error = f"Erreur d'accès au dossier {resolved} : {exc}"

    rd = ResolvedDirectory(
        original=original,
        resolved=resolved,
        translated=False,
        exists=exists,
        error=error,
    )
    logger.info(
        "[path_resolver] original=%r resolved=%r exists=%s",
        original, resolved, exists,
    )
    if error:
        logger.warning("[path_resolver] %s", error)
    return rd


def resolve_directories(paths: List[str]) -> List[ResolvedDirectory]:
    return [resolve_directory(p) for p in paths]


def explain_resolution_failure(resolved: List[ResolvedDirectory]) -> str:
    """Construire un message d'erreur user-friendly à partir des résolutions."""
    bad = [r for r in resolved if not r.exists]
    if not bad:
        return ""

    orphans = [r for r in bad if _looks_like_orphan_name(r.original)]
    if orphans and len(orphans) == len(bad):
        lines = [
            "Le navigateur n'a transmis que le NOM du dossier, pas son chemin complet.",
            "C'est une limitation de sécurité hard-codée dans Chrome/Edge/Firefox.",
            "",
            "Solutions :",
            "  1. Saisir le chemin complet manuellement (clic 'Saisir un chemin manuellement')",
            "  2. Télécharger la version desktop d'Ekynor (accès filesystem natif, pas de friction)",
            "",
            "Dossiers non résolus :",
        ]
        for r in orphans:
            lines.append(f"  - {r.original}")
        return "\n".join(lines)

    lines = [
        "Aucun dossier accessible. Détails :",
    ]
    for r in bad:
        lines.append(f"  - {r.original} → {r.error or 'introuvable'}")
    return "\n".join(lines)
