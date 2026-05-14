"""
Utilitaires partagés entre les modules du core.
"""

import cv2
import numpy as np


def imread_unicode(image_path: str, flags=cv2.IMREAD_COLOR):
    """Lire une image avec chemin Unicode (contourne les limitations de cv2.imread)"""
    try:
        with open(image_path, 'rb') as f:
            file_bytes = np.frombuffer(f.read(), dtype=np.uint8)
        return cv2.imdecode(file_bytes, flags)
    except Exception:
        return None
