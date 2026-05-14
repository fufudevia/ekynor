"""
Optimisation par buckets : réduit la complexité O(n²) → O(n log n)
en groupant les images par ratio, taille et préfixe de hash.
"""

from typing import Dict, List
from collections import defaultdict

from .models import ImageSignature


class BucketOptimizer:
    """Optimisation par buckets — version étendue pour meilleure couverture"""

    def __init__(self):
        self.ratio_buckets: Dict[str, List[ImageSignature]] = defaultdict(list)
        self.size_buckets: Dict[str, List[ImageSignature]] = defaultdict(list)
        self.hash_buckets: Dict[str, List[ImageSignature]] = defaultdict(list)
        self.all_signatures: Dict[str, ImageSignature] = {}

    def _get_ratio_bucket(self, ratio: float) -> str:
        if ratio < 0.6:
            return "portrait_very_tall"
        elif ratio < 0.75:
            return "portrait_tall"
        elif ratio < 0.9:
            return "portrait"
        elif ratio < 1.1:
            return "square"
        elif ratio < 1.35:
            return "landscape"
        elif ratio < 1.7:
            return "landscape_wide"
        else:
            return "landscape_very_wide"

    def _get_size_bucket(self, width: int, height: int) -> str:
        pixels = width * height
        if pixels < 500000:
            return "small"
        elif pixels < 2000000:
            return "medium"
        elif pixels < 8000000:
            return "large"
        else:
            return "xlarge"

    def _get_hash_buckets(self, phash) -> List[str]:
        if phash is None:
            return ["unknown"]
        hash_str = str(phash)
        buckets = []
        if len(hash_str) >= 2:
            buckets.append(hash_str[:2])
        if len(hash_str) >= 4:
            buckets.append(hash_str[:4])
        if len(hash_str) >= 6:
            buckets.append(hash_str[:6])
        return buckets if buckets else ["unknown"]

    def add_signature(self, sig: ImageSignature):
        """Ajouter une signature aux buckets appropriés"""
        if not sig.is_valid:
            return

        self.all_signatures[sig.path] = sig

        ratio_key = self._get_ratio_bucket(sig.aspect_ratio)
        self.ratio_buckets[ratio_key].append(sig)

        size_key = self._get_size_bucket(*sig.dimensions)
        self.size_buckets[size_key].append(sig)

        for hash_key in self._get_hash_buckets(sig.phash):
            self.hash_buckets[hash_key].append(sig)

    def get_comparison_candidates(self, sig: ImageSignature) -> List[ImageSignature]:
        """Obtenir les candidats pertinents pour comparaison"""
        candidates = set()

        ratio_key = self._get_ratio_bucket(sig.aspect_ratio)
        for key in self._get_extended_ratio_buckets(ratio_key):
            for candidate in self.ratio_buckets.get(key, []):
                if candidate.path != sig.path:
                    candidates.add(candidate.path)

        for hash_key in self._get_hash_buckets(sig.phash):
            for candidate in self.hash_buckets.get(hash_key, []):
                if candidate.path != sig.path:
                    candidates.add(candidate.path)

        size_key = self._get_size_bucket(*sig.dimensions)
        for key in self._get_adjacent_size_buckets(size_key):
            for candidate in self.size_buckets.get(key, []):
                if candidate.path != sig.path:
                    candidates.add(candidate.path)

        return [self.all_signatures[path] for path in candidates if path in self.all_signatures]

    def _get_extended_ratio_buckets(self, bucket: str) -> List[str]:
        """Obtenir les buckets adjacents pour le ratio (±2 niveaux)"""
        order = ["portrait_very_tall", "portrait_tall", "portrait", "square",
                 "landscape", "landscape_wide", "landscape_very_wide"]
        try:
            idx = order.index(bucket)
            adjacent = [bucket]
            if idx > 0:
                adjacent.append(order[idx - 1])
            if idx > 1:
                adjacent.append(order[idx - 2])
            if idx < len(order) - 1:
                adjacent.append(order[idx + 1])
            if idx < len(order) - 2:
                adjacent.append(order[idx + 2])
            return adjacent
        except Exception:
            return [bucket]

    def _get_adjacent_size_buckets(self, bucket: str) -> List[str]:
        """Obtenir les buckets adjacents pour la taille"""
        order = ["small", "medium", "large", "xlarge"]
        try:
            idx = order.index(bucket)
            adjacent = [bucket]
            if idx > 0:
                adjacent.append(order[idx - 1])
            if idx < len(order) - 1:
                adjacent.append(order[idx + 1])
            return adjacent
        except Exception:
            return [bucket]

    def clear(self):
        """Vider les buckets"""
        self.ratio_buckets.clear()
        self.size_buckets.clear()
        self.hash_buckets.clear()
        self.all_signatures.clear()
