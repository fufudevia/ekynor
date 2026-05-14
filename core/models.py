"""
Modèles de données partagés : enums, dataclasses, helper de lecture d'image.
"""

import numpy as np
from typing import List, Tuple, Any, Optional
from dataclasses import dataclass, field
from enum import Enum


class MatchConfidence(Enum):
    """Niveau de confiance de la correspondance"""
    HIGH = "high"
    MEDIUM = "medium"
    LOW = "low"


class TransformationType(Enum):
    """Type de transformation détectée"""
    NONE = "none"
    ROTATION_90 = "rot90"
    ROTATION_180 = "rot180"
    ROTATION_270 = "rot270"
    FLIP_H = "flip_h"
    FLIP_V = "flip_v"
    CROP = "crop"
    COLOR_SHIFT = "color"
    WATERMARK = "watermark"
    RESIZE = "resize"


@dataclass
class ImageSignature:
    """Signature complète d'une image pour comparaison"""
    path: str
    file_hash: str = ""

    phash: Any = None
    dhash: Any = None
    whash: Any = None
    ahash: Any = None

    block_hashes: List[Any] = field(default_factory=list)
    edge_signature: np.ndarray = None
    color_signature: np.ndarray = None
    text_signature: np.ndarray = None
    histogram_signature: np.ndarray = None

    dimensions: Tuple[int, int] = (0, 0)
    aspect_ratio: float = 0.0
    file_size: int = 0
    exif_orientation: int = 1

    quality_score: float = 0.0
    sharpness: float = 0.0
    contrast: float = 0.0
    noise_level: float = 0.0

    is_valid: bool = True
    error_message: str = ""
    processing_time: float = 0.0


@dataclass
class DuplicateMatch:
    """Résultat de comparaison entre deux images"""
    original_path: str
    duplicate_path: str
    confidence: MatchConfidence
    similarity_score: float
    transformations: List[TransformationType] = field(default_factory=list)
    match_reasons: List[str] = field(default_factory=list)
    block_matches: int = 0
    recommended_keep: str = ""
