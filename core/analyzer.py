"""
Analyse approfondie des images : 8 signatures distinctes + score qualité.
"""

import os
import cv2
import numpy as np
import imagehash
import warnings
from PIL import Image, ExifTags
from typing import Dict, List, Tuple, Optional
from datetime import datetime

from .models import ImageSignature
from .cache import SignatureCache
from .utils import imread_unicode

warnings.filterwarnings('ignore')


class AdvancedImageAnalyzer:
    """Analyse approfondie des images avec signatures multiples"""

    def __init__(self):
        self.cache = SignatureCache()

    def get_exif_orientation(self, img_path: str) -> int:
        """Récupérer l'orientation EXIF"""
        try:
            with Image.open(img_path) as img:
                exif = img._getexif()
                if exif:
                    for tag_id, value in exif.items():
                        tag = ExifTags.TAGS.get(tag_id, tag_id)
                        if tag == 'Orientation':
                            return value
        except Exception:
            pass
        return 1

    def compute_file_hash(self, path: str) -> str:
        """Calculer le hash MD5 du fichier"""
        import hashlib
        try:
            hasher = hashlib.md5()
            with open(path, 'rb') as f:
                for chunk in iter(lambda: f.read(65536), b''):
                    hasher.update(chunk)
            return hasher.hexdigest()
        except Exception:
            return ""

    def compute_block_hashes(self, img: Image.Image, grid_size: int = 3) -> List:
        """Calculer les hashs perceptuels par blocs (grille 3×3)"""
        try:
            w, h = img.size
            block_w = w // grid_size
            block_h = h // grid_size

            hashes = []
            for row in range(grid_size):
                for col in range(grid_size):
                    left = col * block_w
                    top = row * block_h
                    right = left + block_w
                    bottom = top + block_h

                    block = img.crop((left, top, right, bottom))
                    block_hash = imagehash.phash(block, hash_size=8)
                    hashes.append(block_hash)

            return hashes
        except Exception:
            return []

    def compute_edge_signature(self, img_path: str) -> Optional[np.ndarray]:
        """Calculer la signature des contours (Canny → resize → flatten)"""
        try:
            img = imread_unicode(img_path, cv2.IMREAD_GRAYSCALE)
            if img is None:
                return None

            img = cv2.resize(img, (256, 256))
            edges = cv2.Canny(img, 50, 150)
            signature = cv2.resize(edges, (32, 32))

            return signature.flatten().astype(np.float32) / 255.0
        except Exception:
            return None

    def compute_color_signature(self, img_path: str) -> Optional[np.ndarray]:
        """Calculer la signature couleur dominante (espace LAB)"""
        try:
            img = imread_unicode(img_path, cv2.IMREAD_COLOR)
            if img is None:
                return None

            img = cv2.resize(img, (64, 64))
            lab = cv2.cvtColor(img, cv2.COLOR_BGR2LAB)

            hist_l = cv2.calcHist([lab], [0], None, [8], [0, 256]).flatten()
            hist_a = cv2.calcHist([lab], [1], None, [8], [0, 256]).flatten()
            hist_b = cv2.calcHist([lab], [2], None, [8], [0, 256]).flatten()

            signature = np.concatenate([hist_l, hist_a, hist_b])
            signature = signature / (signature.sum() + 1e-7)

            return signature.astype(np.float32)
        except Exception:
            return None

    def compute_histogram_signature(self, img_path: str) -> Optional[np.ndarray]:
        """Calculer une signature d'histogramme simple pour comparaison rapide"""
        try:
            img = imread_unicode(img_path, cv2.IMREAD_COLOR)
            if img is None:
                return None

            img = cv2.resize(img, (128, 128))
            hsv = cv2.cvtColor(img, cv2.COLOR_BGR2HSV)
            hist = cv2.calcHist([hsv], [0, 1], None, [16, 16], [0, 180, 0, 256])
            hist = cv2.normalize(hist, hist).flatten()

            return hist.astype(np.float32)
        except Exception:
            return None

    def compute_text_signature(self, img_path: str) -> Optional[np.ndarray]:
        """Détecter les zones de texte avec OpenCV"""
        try:
            img = imread_unicode(img_path, cv2.IMREAD_GRAYSCALE)
            if img is None:
                return None

            h, w = img.shape
            max_dim = 800
            if max(h, w) > max_dim:
                scale = max_dim / max(h, w)
                img = cv2.resize(img, None, fx=scale, fy=scale)

            thresh = cv2.adaptiveThreshold(
                img, 255, cv2.ADAPTIVE_THRESH_GAUSSIAN_C,
                cv2.THRESH_BINARY_INV, 11, 2
            )

            kernel = cv2.getStructuringElement(cv2.MORPH_RECT, (3, 3))
            morph = cv2.morphologyEx(thresh, cv2.MORPH_CLOSE, kernel)

            contours, _ = cv2.findContours(
                morph, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE
            )

            text_mask = np.zeros_like(img)
            for cnt in contours:
                x, y, w, h = cv2.boundingRect(cnt)
                aspect_ratio = w / h if h > 0 else 0
                area = w * h

                if 0.1 < aspect_ratio < 10 and 50 < area < 10000:
                    cv2.rectangle(text_mask, (x, y), (x + w, y + h), 255, -1)

            signature = cv2.resize(text_mask, (16, 16))
            return signature.flatten().astype(np.float32) / 255.0
        except Exception:
            return None

    def compute_quality_score(self, img_path: str) -> Dict[str, float]:
        """Calculer un score de qualité détaillé"""
        try:
            img = imread_unicode(img_path, cv2.IMREAD_GRAYSCALE)
            if img is None:
                return {'overall': 0, 'sharpness': 0, 'contrast': 0, 'noise': 0}

            laplacian = cv2.Laplacian(img, cv2.CV_64F)
            sharpness = min(100, laplacian.var() / 10)

            contrast = min(100, img.std() / 0.5)

            blur = cv2.GaussianBlur(img, (5, 5), 0)
            noise = np.mean(np.abs(img.astype(float) - blur.astype(float)))
            noise_score = max(0, 100 - noise * 2)

            overall = sharpness * 0.5 + contrast * 0.3 + noise_score * 0.2

            return {
                'overall': round(overall, 1),
                'sharpness': round(sharpness, 1),
                'contrast': round(contrast, 1),
                'noise': round(noise_score, 1)
            }
        except Exception:
            return {'overall': 0, 'sharpness': 0, 'contrast': 0, 'noise': 0}

    def analyze_image(self, img_path: str, use_cache: bool = True) -> ImageSignature:
        """Analyser complètement une image"""
        start_time = datetime.now()

        if use_cache:
            cached = self.cache.get(img_path)
            if cached:
                return cached

        sig = ImageSignature(path=img_path)

        try:
            if not os.path.exists(img_path):
                sig.is_valid = False
                sig.error_message = "Fichier non trouvé"
                return sig

            sig.file_size = os.path.getsize(img_path)
            sig.file_hash = self.compute_file_hash(img_path)
            sig.exif_orientation = self.get_exif_orientation(img_path)

            with Image.open(img_path) as img:
                if img.mode != 'RGB':
                    img = img.convert('RGB')

                sig.dimensions = img.size
                w, h = img.size
                sig.aspect_ratio = round(w / h, 3) if h > 0 else 0

                sig.phash = imagehash.phash(img, hash_size=16)
                sig.dhash = imagehash.dhash(img, hash_size=16)
                sig.whash = imagehash.whash(img, hash_size=16)
                sig.ahash = imagehash.average_hash(img, hash_size=16)

                sig.block_hashes = self.compute_block_hashes(img, grid_size=3)

            sig.edge_signature = self.compute_edge_signature(img_path)
            sig.color_signature = self.compute_color_signature(img_path)
            sig.histogram_signature = self.compute_histogram_signature(img_path)
            sig.text_signature = self.compute_text_signature(img_path)

            quality = self.compute_quality_score(img_path)
            sig.quality_score = quality['overall']
            sig.sharpness = quality['sharpness']
            sig.contrast = quality['contrast']
            sig.noise_level = quality['noise']

        except Exception as e:
            sig.is_valid = False
            sig.error_message = str(e)[:100]

        sig.processing_time = (datetime.now() - start_time).total_seconds()

        if use_cache and sig.is_valid:
            self.cache.set(img_path, sig)

        return sig

    def save_cache(self):
        """Sauvegarder le cache"""
        self.cache.save_cache()
