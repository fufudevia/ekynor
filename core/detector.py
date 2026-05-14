"""
Orchestrateur principal : 3 phases (analyse → comparaison → fusion BFS des groupes).
"""

import logging
import os
from pathlib import Path
from typing import List, Dict, Callable, Optional
from collections import defaultdict, deque

from .models import ImageSignature, DuplicateMatch, MatchConfidence
from .analyzer import AdvancedImageAnalyzer
from .comparator import SmartDuplicateComparator
from .optimizer import BucketOptimizer
from .path_resolver import resolve_directories, ResolvedDirectory

logger = logging.getLogger(__name__)


class UltimateDuplicateDetector:
    """Détecteur de doublons avec fusion de groupes"""

    def __init__(self,
                 similarity_threshold: int = 10,
                 strict_mode: bool = False,
                 use_cache: bool = True):

        self.analyzer = AdvancedImageAnalyzer()
        self.comparator = SmartDuplicateComparator(similarity_threshold, strict_mode)
        self.bucket_optimizer = BucketOptimizer()
        self.use_cache = use_cache

        self.supported_formats = {
            '.jpg', '.jpeg', '.png', '.gif', '.bmp',
            '.tiff', '.tif', '.webp'
        }

        self.stats = {
            'total_scanned': 0,
            'processed_files': [],
            'corrupt_files': [],
            'skipped_files': [],
            'processing_times': [],
            'cache_hits': 0,
            'cache_misses': 0,
            'directories_resolved': [],
        }

    def scan_directories(self, directories: List[str], recursive: bool = True) -> List[str]:
        """Scanner les dossiers pour trouver les images.

        Effectue la traduction host→container (Windows→Linux) avant le glob,
        log chaque dossier (résolution + nb d'images trouvées), et expose le
        résultat dans `self.stats['directories_resolved']` pour debug.
        """
        logger.info("[detector] scan_directories — input=%s recursive=%s", directories, recursive)
        resolved = resolve_directories(directories)
        self.stats['directories_resolved'] = [
            {
                'original': r.original,
                'resolved': r.resolved,
                'translated': r.translated,
                'exists': r.exists,
                'error': r.error,
                'n_images': 0,
            }
            for r in resolved
        ]

        images: List[str] = []
        for idx, r in enumerate(resolved):
            if not r.exists:
                logger.warning(
                    "[detector] dir %s introuvable, skip (original=%r resolved=%r)",
                    idx, r.original, r.resolved,
                )
                continue

            path = Path(r.resolved)
            pattern = "**/*" if recursive else "*"
            before = len(images)

            for ext in self.supported_formats:
                images.extend([str(p) for p in path.glob(f"{pattern}{ext}")])
                images.extend([str(p) for p in path.glob(f"{pattern}{ext.upper()}")])

            n_found = len(images) - before
            self.stats['directories_resolved'][idx]['n_images'] = n_found
            logger.info(
                "[detector] dir %s scanné — resolved=%r n_images=%d",
                idx, r.resolved, n_found,
            )

        deduped = list(set(images))
        logger.info(
            "[detector] scan_directories DONE — total=%d unique=%d (dirs_ok=%d/%d)",
            len(images), len(deduped),
            sum(1 for r in resolved if r.exists), len(resolved),
        )
        return deduped

    def find_duplicates(self, image_paths: List[str],
                        progress_callback: Optional[Callable] = None) -> Dict[str, List[DuplicateMatch]]:
        """Trouver tous les doublons avec fusion de groupes"""
        duplicates: Dict[str, List[DuplicateMatch]] = defaultdict(list)
        signatures: Dict[str, ImageSignature] = {}

        self.stats['total_scanned'] = len(image_paths)
        self.bucket_optimizer.clear()

        # Phase 1: Analyser toutes les images
        total = len(image_paths)
        for idx, img_path in enumerate(image_paths):
            if progress_callback:
                progress_callback(idx, total, f"📸 Analyse: {os.path.basename(img_path)}")

            cached = self.analyzer.cache.get(img_path) if self.use_cache else None

            if cached:
                sig = cached
                self.stats['cache_hits'] += 1
            else:
                sig = self.analyzer.analyze_image(img_path, self.use_cache)
                self.stats['cache_misses'] += 1

            if sig.is_valid:
                signatures[img_path] = sig
                self.bucket_optimizer.add_signature(sig)
                self.stats['processed_files'].append(img_path)
            else:
                self.stats['corrupt_files'].append({
                    'path': img_path,
                    'filename': os.path.basename(img_path),
                    'error': sig.error_message
                })

            self.stats['processing_times'].append(sig.processing_time)

        # Phase 2: Comparer avec optimisation par buckets
        processed_pairs = set()
        valid_paths = list(signatures.keys())

        for i, img_path in enumerate(valid_paths):
            if progress_callback:
                progress_callback(i, len(valid_paths), f"🔍 Comparaison: {os.path.basename(img_path)}")

            sig1 = signatures[img_path]
            candidates = self.bucket_optimizer.get_comparison_candidates(sig1)

            for sig2 in candidates:
                pair_key = tuple(sorted([sig1.path, sig2.path]))
                if pair_key in processed_pairs:
                    continue
                processed_pairs.add(pair_key)

                match = self.comparator.compare_images(sig1, sig2)

                if match:
                    original = match.recommended_keep
                    duplicate = match.duplicate_path if original == match.original_path else match.original_path

                    match.original_path = original
                    match.duplicate_path = duplicate

                    duplicates[original].append(match)

        # Phase 3: Fusionner les groupes connectés
        duplicates = self._merge_connected_groups(duplicates)

        if self.use_cache:
            self.analyzer.save_cache()

        return dict(duplicates)

    def _merge_connected_groups(self, duplicates: Dict[str, List[DuplicateMatch]]) -> Dict[str, List[DuplicateMatch]]:
        """Fusionner les groupes qui partagent des images communes (BFS)"""
        all_images = set()
        connections = defaultdict(set)

        for original, matches in duplicates.items():
            all_images.add(original)
            for match in matches:
                all_images.add(match.duplicate_path)
                connections[original].add(match.duplicate_path)
                connections[match.duplicate_path].add(original)

        visited = set()
        groups = []

        for img in all_images:
            if img in visited:
                continue

            group = set()
            queue = deque([img])

            while queue:
                current = queue.popleft()
                if current in visited:
                    continue
                visited.add(current)
                group.add(current)

                for neighbor in connections.get(current, []):
                    if neighbor not in visited:
                        queue.append(neighbor)

            if len(group) > 1:
                groups.append(group)

        merged = defaultdict(list)

        for group in groups:
            best_original = None
            best_score = -1

            for img in group:
                if img in duplicates:
                    score = self.comparator._compute_keep_score(
                        self.bucket_optimizer.all_signatures.get(img, ImageSignature(path=img))
                    )
                    if score > best_score:
                        best_score = score
                        best_original = img

            if best_original is None:
                best_original = list(group)[0]

            for img in group:
                if img != best_original:
                    existing_match = None
                    if best_original in duplicates:
                        for m in duplicates[best_original]:
                            if m.duplicate_path == img:
                                existing_match = m
                                break

                    if existing_match:
                        merged[best_original].append(existing_match)
                    else:
                        merged[best_original].append(DuplicateMatch(
                            original_path=best_original,
                            duplicate_path=img,
                            confidence=MatchConfidence.MEDIUM,
                            similarity_score=85.0,
                            transformations=[],
                            match_reasons=["Groupe fusionné"],
                            block_matches=5,
                            recommended_keep=best_original
                        ))

        return merged

    def get_stats(self) -> Dict:
        """Obtenir les statistiques complètes"""
        return {
            **self.stats,
            **self.comparator.stats
        }
