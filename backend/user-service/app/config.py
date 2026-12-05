import os
from pathlib import Path

DB_PATH = Path(os.getenv("DB_PATH", "/data/users.db"))
JWT_SECRET = os.getenv("JWT_SECRET", "")
JWT_ISSUER = "lingogo"
JWT_ALGORITHM = "HS256"
JWT_EXPIRE_MINUTES = int(os.getenv("JWT_EXPIRE_MINUTES", str(60 * 24 * 7)))
# Admin awal (opsional): dibuat saat start jika belum ada
ADMIN_EMAIL = os.getenv("ADMIN_EMAIL", "")
ADMIN_PASSWORD = os.getenv("ADMIN_PASSWORD", "")
# Akun uji untuk kelompok lain & penilai (opsional)
DEMO_EMAIL = os.getenv("DEMO_EMAIL", "")
DEMO_PASSWORD = os.getenv("DEMO_PASSWORD", "")

# Biaya kerja bcrypt. 12 adalah anjuran OWASP saat ini. Hash lama tetap bisa diverifikasi
# karena bcrypt menyimpan biayanya di dalam hash, jadi nilai ini boleh diubah kapan saja.
# STB memakai CPU ARM yang lamban; turunkan bila login terasa berat.
BCRYPT_ROUNDS = int(os.getenv("BCRYPT_ROUNDS", "12"))
