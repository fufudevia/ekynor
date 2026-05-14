"""
Package core — moteur de détection de doublons d'images.
Indépendant de toute interface graphique.
"""

from .models import ImageSignature, DuplicateMatch, MatchConfidence, TransformationType
from .cache import SignatureCache
from .analyzer import AdvancedImageAnalyzer
from .comparator import SmartDuplicateComparator
from .optimizer import BucketOptimizer
from .detector import UltimateDuplicateDetector

__all__ = [
    'ImageSignature',
    'DuplicateMatch',
    'MatchConfidence',
    'TransformationType',
    'SignatureCache',
    'AdvancedImageAnalyzer',
    'SmartDuplicateComparator',
    'BucketOptimizer',
    'UltimateDuplicateDetector',
]
