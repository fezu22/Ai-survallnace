"""
Fernet symmetric encryption for RTSP URLs stored in the database.

Key setup:
  1. Generate a key:
       python -c "from cryptography.fernet import Fernet; print(Fernet.generate_key().decode())"
  2. Set CAMERA_KEY_SECRET=<that key> in .env

Usage:
  from core.encryption import encrypt_rtsp, decrypt_rtsp

  # When saving a camera (e.g. in Django admin):
  camera.rtsp_url_encrypted = encrypt_rtsp(raw_rtsp_url)
  camera.save()

  # When serving config to the AI service:
  plain_url = decrypt_rtsp(camera.rtsp_url_encrypted)
"""
import base64
import os


def _get_fernet():
    key = os.environ.get("CAMERA_KEY_SECRET", "")
    if not key:
        return None
    try:
        from cryptography.fernet import Fernet
        return Fernet(key.encode() if isinstance(key, str) else key)
    except Exception:
        return None


def encrypt_rtsp(plain_url: str) -> str:
    """Encrypt a plaintext RTSP URL. Returns ciphertext string.
    If CAMERA_KEY_SECRET is not set, stores plaintext (dev mode).
    """
    f = _get_fernet()
    if not f:
        return plain_url
    return f.encrypt(plain_url.encode()).decode()


def decrypt_rtsp(stored: str) -> str:
    """Decrypt an RTSP URL from the database.
    Falls back gracefully: if decryption fails, returns stored value as-is
    (handles plaintext stored during dev before the key was set).
    """
    f = _get_fernet()
    if not f:
        return stored
    try:
        return f.decrypt(stored.encode()).decode()
    except Exception:
        return stored
