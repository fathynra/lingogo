import os
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent.parent

DB_PATH = Path(os.getenv("DB_PATH", "/data/phrases.db"))
# Folder CSV. Di Docker di-mount ke /database, saat dev lokal memakai ../../database
DATABASE_DIR = Path(os.getenv("DATABASE_DIR", str(BASE_DIR.parent.parent / "database")))

JWT_SECRET = os.getenv("JWT_SECRET", "")
JWT_ISSUER = "lingogo"
JWT_ALGORITHM = "HS256"

# Terjemahan AI. Kosong = endpoint translate mematikan diri (503), service tetap jalan.
GEMINI_API_KEY = os.getenv("GEMINI_API_KEY", "")
GEMINI_MODEL = os.getenv("GEMINI_MODEL", "gemini-3.8-flash")
# Dicoba berurutan bila model utama ditutup Google atau sedang kebanjiran permintaan.
GEMINI_FALLBACK_RAW = os.getenv("GEMINI_FALLBACK_MODELS", "gemini-3.5-flash,gemini-3.5-flash-lite,gemini-3.1-flash-lite,gemini-flash-latest")
# Per percobaan, bukan total. Harus lebih kecil dari proxy_read_timeout gateway.
GEMINI_TIMEOUT = float(os.getenv("GEMINI_TIMEOUT", "15"))


def gemini_models():
    """Model utama lalu cadangannya, tanpa duplikat."""
    names = [GEMINI_MODEL.strip()]
    for item in GEMINI_FALLBACK_RAW.split(","):
        name = item.strip()
        if name and name not in names:
            names.append(name)
    return [n for n in names if n]

# Format: "kelompok1:kunci1,kelompok2:kunci2"
API_KEYS_RAW = os.getenv("API_KEYS", "")


def api_keys():
    """{kunci: nama_kelompok}"""
    keys = {}
    for item in API_KEYS_RAW.split(","):
        name, _, key = item.strip().partition(":")
        if name.strip() and key.strip():
            keys[key.strip()] = name.strip()
    return keys
