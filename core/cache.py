"""
Cache persistant sur disque pour les signatures d'images.
"""

import logging
import os
import pickle
from pathlib import Path
from typing import Dict, Optional

from .models import ImageSignature

logger = logging.getLogger(__name__)


class SignatureCache:
    """Cache disque pour les signatures d'images"""

    def __init__(self, cache_dir: str = None):
        if cache_dir is None:
            cache_dir = Path.home() / ".duplicate_cleaner_cache"
        self.cache_dir = Path(cache_dir)
        self.cache_dir.mkdir(exist_ok=True)

        self.cache_file = self.cache_dir / "signatures_v52.pkl"
        self.cache: Dict[str, ImageSignature] = {}
        self.load_cache()

    def _get_file_key(self, path: str) -> str:
        """Générer une clé unique basée sur chemin + mtime + taille.

        En cas d'échec de stat() (fichier inaccessible), on retombe sur le path
        seul ; on log un warning car ces clés peuvent provoquer des cache hits
        incorrects entre runs si un fichier a été modifié sans qu'on le voie.
        """
        try:
            stat = os.stat(path)
            return f"{path}|{stat.st_mtime}|{stat.st_size}"
        except OSError as exc:
            logger.warning(
                "[cache] stat() échec pour %r (%s) — fallback path-only key (cache potentiellement stale)",
                path, exc,
            )
            return path

    def get(self, path: str) -> Optional[ImageSignature]:
        """Récupérer une signature du cache"""
        key = self._get_file_key(path)
        return self.cache.get(key)

    def set(self, path: str, signature: ImageSignature):
        """Sauvegarder une signature dans le cache"""
        key = self._get_file_key(path)
        self.cache[key] = signature

    def load_cache(self):
        """Charger le cache depuis le disque"""
        try:
            if self.cache_file.exists():
                with open(self.cache_file, 'rb') as f:
                    self.cache = pickle.load(f)
        except Exception as e:
            print(f"Cache load error: {e}")
            self.cache = {}

    def save_cache(self):
        """Sauvegarder le cache sur disque"""
        try:
            if len(self.cache) > 50000:
                sorted_keys = sorted(self.cache.keys())[-40000:]
                self.cache = {k: self.cache[k] for k in sorted_keys}

            with open(self.cache_file, 'wb') as f:
                pickle.dump(self.cache, f)
        except Exception as e:
            print(f"Cache save error: {e}")

    def clear(self):
        """Vider le cache"""
        self.cache = {}
        if self.cache_file.exists():
            self.cache_file.unlink()
