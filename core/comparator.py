"""
Comparaison intelligente entre signatures : score multi-critères,
détection de transformations, seuil dynamique.
"""

import cv2
import numpy as np
from typing import List, Tuple, Optional

from .models import (
    ImageSignature, DuplicateMatch,
    MatchConfidence, TransformationType
)


class SmartDuplicateComparator:
    """Comparaison intelligente avec détection de transformations"""

    def __init__(self,
                 similarity_threshold: int = 10,
                 strict_mode: bool = False):
        self.base_threshold = similarity_threshold
        self.strict_mode = strict_mode

        self.stats = {
            'comparisons': 0,
            'matches_found': 0,
            'rotation_detected': 0,
            'crop_detected': 0,
            'color_shift_detected': 0
        }

    def get_dynamic_threshold(self, sig1: ImageSignature, sig2: ImageSignature) -> float:
        """Ajuster le seuil dynamiquement selon les images"""
        threshold = float(self.base_threshold)

        min_dim = min(sig1.dimensions[0], sig1.dimensions[1],
                      sig2.dimensions[0], sig2.dimensions[1])

        if min_dim < 500:
            threshold -= 1
        elif min_dim > 2000:
            threshold += 3

        avg_quality = (sig1.quality_score + sig2.quality_score) / 2
        if avg_quality < 40:
            threshold += 3
        elif avg_quality > 80:
            threshold -= 1

        if self.strict_mode:
            threshold = max(5, threshold - 3)

        return max(3, min(25, threshold))

    def compare_global_hashes(self, sig1: ImageSignature, sig2: ImageSignature) -> Tuple[float, float]:
        """Comparer les hashs perceptuels globaux"""
        if not all([sig1.phash, sig2.phash]):
            return float('inf'), 0

        phash_diff = sig1.phash - sig2.phash
        dhash_diff = sig1.dhash - sig2.dhash
        whash_diff = sig1.whash - sig2.whash
        ahash_diff = sig1.ahash - sig2.ahash if sig1.ahash and sig2.ahash else phash_diff

        min_diff = min(phash_diff, dhash_diff, whash_diff, ahash_diff)
        avg_diff = (phash_diff + dhash_diff + whash_diff + ahash_diff) / 4

        weighted_diff = min_diff * 0.6 + avg_diff * 0.4
        similarity = max(0, 100 - (weighted_diff * 2.5))

        return weighted_diff, similarity

    def compare_block_hashes(self, sig1: ImageSignature, sig2: ImageSignature) -> Tuple[int, float]:
        """Comparer les hashs par blocs"""
        if not sig1.block_hashes or not sig2.block_hashes:
            return 0, float('inf')

        matches = 0
        total_diff = 0

        for h1, h2 in zip(sig1.block_hashes, sig2.block_hashes):
            diff = h1 - h2
            if diff <= 8:
                matches += 1
            total_diff += diff

        cross_matches = 0
        for h1 in sig1.block_hashes:
            for h2 in sig2.block_hashes:
                if h1 - h2 <= 5:
                    cross_matches += 1
                    break

        final_matches = max(matches, cross_matches)
        num_blocks = len(sig1.block_hashes)
        avg_diff = total_diff / num_blocks if num_blocks > 0 else float('inf')

        return final_matches, avg_diff

    def compare_edges(self, sig1: ImageSignature, sig2: ImageSignature) -> float:
        """Comparer les signatures de contours"""
        if sig1.edge_signature is None or sig2.edge_signature is None:
            return float('inf')

        diff = np.sum(np.abs(sig1.edge_signature - sig2.edge_signature))
        return diff / len(sig1.edge_signature)

    def compare_colors(self, sig1: ImageSignature, sig2: ImageSignature) -> float:
        """Comparer les signatures couleur"""
        if sig1.color_signature is None or sig2.color_signature is None:
            return float('inf')

        diff = np.sum((sig1.color_signature - sig2.color_signature) ** 2 /
                      (sig1.color_signature + sig2.color_signature + 1e-7))
        return diff

    def compare_histograms(self, sig1: ImageSignature, sig2: ImageSignature) -> float:
        """Comparer les histogrammes"""
        if sig1.histogram_signature is None or sig2.histogram_signature is None:
            return float('inf')

        correlation = cv2.compareHist(
            sig1.histogram_signature.reshape(-1, 1),
            sig2.histogram_signature.reshape(-1, 1),
            cv2.HISTCMP_CORREL
        )
        return 1.0 - correlation

    def compare_text(self, sig1: ImageSignature, sig2: ImageSignature) -> float:
        """Comparer les signatures de texte"""
        if sig1.text_signature is None or sig2.text_signature is None:
            return 0

        diff = np.sum(np.abs(sig1.text_signature - sig2.text_signature))
        return diff / len(sig1.text_signature)

    def check_rotation_match(self, sig1: ImageSignature, sig2: ImageSignature) -> Optional[TransformationType]:
        """Vérifier si une rotation permet une meilleure correspondance"""
        ratio1 = sig1.aspect_ratio
        ratio2 = sig2.aspect_ratio

        if abs(ratio1 - 1 / ratio2) < 0.15 and abs(ratio1 - ratio2) > 0.1:
            return TransformationType.ROTATION_90

        return None

    def detect_transformations(self, sig1: ImageSignature, sig2: ImageSignature,
                               hash_diff: float, block_matches: int) -> List[TransformationType]:
        """Détecter les transformations entre deux images"""
        transforms = []

        rotation = self.check_rotation_match(sig1, sig2)
        if rotation:
            transforms.append(rotation)

        if abs(sig1.aspect_ratio - sig2.aspect_ratio) > 0.1:
            if block_matches >= 3:
                transforms.append(TransformationType.CROP)

        area1 = sig1.dimensions[0] * sig1.dimensions[1]
        area2 = sig2.dimensions[0] * sig2.dimensions[1]
        if abs(area1 - area2) / max(area1, area2) > 0.2:
            transforms.append(TransformationType.RESIZE)

        color_diff = self.compare_colors(sig1, sig2)
        if color_diff > 0.08 and hash_diff < 15:
            transforms.append(TransformationType.COLOR_SHIFT)

        return transforms

    def compare_images(self, sig1: ImageSignature, sig2: ImageSignature) -> Optional[DuplicateMatch]:
        """Comparaison complète entre deux images"""
        self.stats['comparisons'] += 1

        if not sig1.is_valid or not sig2.is_valid:
            return None

        if sig1.file_hash and sig1.file_hash == sig2.file_hash:
            return DuplicateMatch(
                original_path=sig1.path,
                duplicate_path=sig2.path,
                confidence=MatchConfidence.HIGH,
                similarity_score=100.0,
                transformations=[],
                match_reasons=["Fichiers identiques (même hash MD5)"],
                block_matches=9,
                recommended_keep=self._recommend_keep(sig1, sig2)
            )

        threshold = self.get_dynamic_threshold(sig1, sig2)
        hash_diff, similarity = self.compare_global_hashes(sig1, sig2)

        if hash_diff > threshold * 2.5:
            return None

        block_matches, block_diff = self.compare_block_hashes(sig1, sig2)
        edge_diff = self.compare_edges(sig1, sig2)
        hist_diff = self.compare_histograms(sig1, sig2)
        text_diff = self.compare_text(sig1, sig2)

        reasons = []
        is_duplicate = False
        score_points = 0

        if hash_diff <= threshold:
            score_points += 3
            reasons.append(f"Hashs similaires (diff: {hash_diff:.1f})")
        elif hash_diff <= threshold * 1.5:
            score_points += 1

        if block_matches >= 5:
            score_points += 3
            reasons.append(f"{block_matches}/9 blocs correspondent")
        elif block_matches >= 4:
            score_points += 2
        elif block_matches >= 3:
            score_points += 1

        if edge_diff < 0.2:
            score_points += 2
            reasons.append("Contours similaires")
        elif edge_diff < 0.35:
            score_points += 1

        if hist_diff < 0.3:
            score_points += 2
            reasons.append("Distribution couleurs similaire")
        elif hist_diff < 0.5:
            score_points += 1

        if edge_diff < 0.12 and hash_diff <= threshold * 1.8:
            score_points += 2
            reasons.append("Structure très similaire")

        if score_points >= 4:
            is_duplicate = True

        if text_diff > 0.2:
            if score_points <= 3:
                is_duplicate = False

        if not is_duplicate:
            return None

        transformations = self.detect_transformations(sig1, sig2, hash_diff, block_matches)

        if score_points >= 7:
            confidence = MatchConfidence.HIGH
        elif score_points >= 5:
            confidence = MatchConfidence.MEDIUM
        else:
            confidence = MatchConfidence.LOW

        self.stats['matches_found'] += 1
        if TransformationType.ROTATION_90 in transformations:
            self.stats['rotation_detected'] += 1
        if TransformationType.CROP in transformations:
            self.stats['crop_detected'] += 1
        if TransformationType.COLOR_SHIFT in transformations:
            self.stats['color_shift_detected'] += 1

        return DuplicateMatch(
            original_path=sig1.path,
            duplicate_path=sig2.path,
            confidence=confidence,
            similarity_score=similarity,
            transformations=transformations,
            match_reasons=reasons,
            block_matches=block_matches,
            recommended_keep=self._recommend_keep(sig1, sig2)
        )

    def _recommend_keep(self, sig1: ImageSignature, sig2: ImageSignature) -> str:
        """Recommander quelle image garder basé sur un score composite"""
        score1 = self._compute_keep_score(sig1)
        score2 = self._compute_keep_score(sig2)
        return sig1.path if score1 >= score2 else sig2.path

    def _compute_keep_score(self, sig: ImageSignature) -> float:
        """Calculer le score pour déterminer quelle image garder"""
        score = 0.0

        pixels = sig.dimensions[0] * sig.dimensions[1]
        score += min(40, pixels / 250000)

        score += sig.quality_score * 0.3

        size_mb = sig.file_size / (1024 * 1024)
        score += min(20, size_mb * 4)

        if sig.text_signature is not None:
            text_amount = np.mean(sig.text_signature)
            score += 10 * (1 - text_amount)
        else:
            score += 5

        return score
