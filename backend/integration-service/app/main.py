"""Layanan integrasi LingoGo (Tugas 3).

Menggabungkan frasa LingoGo dengan dua kelompok lain, satu endpoint dari masing-masing:
  TheHistoryOfIndonesia  GET /public/events  -> sejarah di destinasi
  Edvanta                GET /classes        -> kelas untuk belajar lanjut

Dijalankan di luar STB; LingoGo dipanggil lewat HTTPS seperti klien biasa.
"""
import hmac
import os
from urllib.parse import quote, urlsplit
import pathlib
import re
import time
import unicodedata
from typing import Any, Literal

import httpx
import jwt
from dotenv import load_dotenv
from fastapi import Depends, FastAPI, HTTPException, Path, Query
from fastapi.middleware.cors import CORSMiddleware
from fastapi.security import APIKeyHeader, HTTPAuthorizationCredentials, HTTPBearer
from pydantic import BaseModel, Field

# Di Docker, Compose yang menyuntikkan variabelnya. Dijalankan langsung dengan uvicorn
# (mode "program lokal") .env di folder ini yang dipakai. Variabel yang sudah ada di
# environment tidak ditimpa, jadi nilai dari Compose tetap menang.
load_dotenv(pathlib.Path(__file__).resolve().parent.parent / ".env")

# ---------------------------------------------------------------- environment

JWT_SECRET = os.getenv("JWT_SECRET", "")
JWT_ISSUER = "lingogo"
JWT_ALGORITHM = "HS256"
API_KEYS_RAW = os.getenv("API_KEYS", "")

LINGOGO_API_URL = os.getenv("LINGOGO_API_URL", "https://lingogo.stei.site/api").rstrip("/")
LINGOGO_API_KEY = os.getenv("LINGOGO_API_KEY", "")
HISTORY_API_URL = os.getenv("HISTORY_API_URL", "https://kiwi.stei.site/api").rstrip("/")
HISTORY_API_KEY = os.getenv("HISTORY_API_KEY", "")
EDVANTA_API_URL = os.getenv("EDVANTA_API_URL", "https://edvanta.stei.site/api").rstrip("/")
EDVANTA_API_KEY = os.getenv("EDVANTA_API_KEY", "")

UPSTREAM_TIMEOUT = float(os.getenv("UPSTREAM_TIMEOUT", "6"))
CACHE_TTL = int(os.getenv("CACHE_TTL", "600"))
CACHE_STALE_TTL = int(os.getenv("CACHE_STALE_TTL", "86400"))

HISTORY_NAME = "TheHistoryOfIndonesia"
EDVANTA_NAME = "Edvanta"
HISTORY_MAX_LIMIT = 50      # batas dari kontrak mereka
EDVANTA_PER_PAGE = 100


def api_keys() -> dict[str, str]:
    """{kunci: nama_kelompok} dari API_KEYS."""
    keys = {}
    for item in API_KEYS_RAW.split(","):
        name, _, key = item.strip().partition(":")
        if name.strip() and key.strip():
            keys[key.strip()] = name.strip()
    return keys


# ----------------------------------------------------------------------- auth

_api_key = APIKeyHeader(name="X-API-Key", auto_error=False, description="Untuk kelompok lain")
_bearer = HTTPBearer(auto_error=False, description="JWT dari POST /auth/login LingoGo")


class Principal(dict):
    """kind: user | group, role: user | admin | partner"""


def _unauthorized(msg: str) -> HTTPException:
    return HTTPException(401, msg, headers={"WWW-Authenticate": "Bearer"})


def get_principal(
    key: str | None = Depends(_api_key),
    cred: HTTPAuthorizationCredentials | None = Depends(_bearer),
) -> Principal:
    if key:
        for k, name in api_keys().items():
            if hmac.compare_digest(k, key):
                return Principal(kind="group", name=name, role="partner")
        raise _unauthorized("API key tidak valid")
    if cred:
        if not JWT_SECRET:
            raise HTTPException(500, "JWT_SECRET belum dikonfigurasi")
        try:
            data = jwt.decode(cred.credentials, JWT_SECRET, algorithms=[JWT_ALGORITHM],
                              issuer=JWT_ISSUER)
        except jwt.PyJWTError:
            raise _unauthorized("Token tidak valid atau kedaluwarsa")
        return Principal(kind="user", id=data.get("sub"), name=data.get("name"),
                         role=data.get("role", "user"))
    raise _unauthorized("Butuh header X-API-Key atau Authorization: Bearer <token>")


# -------------------------------------------------------------- cache & HTTP
# Cache punya dua umur: sebelum CACHE_TTL dianggap segar; sesudahnya masih disimpan
# sampai CACHE_STALE_TTL dan hanya dipakai kalau upstream gagal. Itu yang membuat
# layar destinasi tetap berisi ketika API kelompok lain mati.

_cache: dict[str, tuple[float, Any]] = {}

# Pesan untuk pengguna akhir, bukan jejak teknis.
MESSAGES = {
    "timeout": ("Layanan {name} tidak merespons tepat waktu.",
                "The {name} service did not respond in time."),
    "unreachable": ("Layanan {name} sedang tidak dapat dihubungi.",
                    "The {name} service is unreachable right now."),
    "auth": ("API key untuk layanan {name} ditolak.",
             "The API key for the {name} service was rejected."),
    "rate_limited": ("Permintaan ke layanan {name} terlalu sering, coba lagi sebentar.",
                     "Too many requests to the {name} service, please retry shortly."),
    "upstream_error": ("Layanan {name} mengembalikan kesalahan.",
                       "The {name} service returned an error."),
    "bad_payload": ("Balasan dari layanan {name} tidak dapat dibaca.",
                    "The response from the {name} service could not be parsed."),
    "not_configured": ("API key layanan {name} belum diisi di server.",
                       "The API key for the {name} service is not configured on the server."),
}


class UpstreamError(Exception):
    def __init__(self, code: str, detail: str | None = None):
        super().__init__(code)
        self.code = code
        self.detail = detail


def ok_status(source: str, *, cached: bool = False, stale_age: int | None = None) -> dict:
    s = {"source": source, "available": True, "degraded": stale_age is not None,
         "cached": cached or stale_age is not None, "error": None, "message": None, "detail": None}
    if stale_age is not None:
        s["stale_seconds"] = stale_age
    return s


def failed_status(source: str, name: str, code: str, ui: str, detail: str | None = None) -> dict:
    tmpl = MESSAGES.get(code, MESSAGES["upstream_error"])
    return {"source": source, "available": False, "degraded": True, "cached": False,
            "error": code, "message": tmpl[0 if ui == "id" else 1].format(name=name),
            "detail": detail}


def allowed_hosts() -> set[str]:
    """Host mitra yang boleh dihubungi, diturunkan dari konfigurasi yang sama."""
    return {urlsplit(u).netloc for u in (LINGOGO_API_URL, HISTORY_API_URL, EDVANTA_API_URL) if u}


def check_target(url: str) -> None:
    """Tolak URL yang keluar dari host mitra.

    Sebagian URL disusun dari nilai yang datang dari jalur permintaan, misalnya kode
    kota. Tanpa pemeriksaan ini, nilai seperti '..%2F..' bisa menggeser tujuan ke host
    lain, dan service ini membawa API key mitra di headernya.
    """
    parts = urlsplit(url)
    if parts.scheme != "https" or parts.netloc not in allowed_hosts():
        raise UpstreamError("unreachable", f"tujuan di luar daftar mitra: {parts.netloc or url}")


async def fetch_json(url: str, *, headers: dict[str, str], params: dict | None = None) -> Any:
    """GET JSON sekali jalan, tanpa retry. Semua kegagalan jadi UpstreamError."""
    check_target(url)
    try:
        # Redirect tidak diikuti: tujuan akhirnya tidak lagi terjamin ada di daftar
        # mitra, sedangkan header permintaan ini memuat API key mereka.
        async with httpx.AsyncClient(timeout=UPSTREAM_TIMEOUT, follow_redirects=False) as http:
            res = await http.get(url, headers=headers, params=params)
    except httpx.TimeoutException as e:
        raise UpstreamError("timeout", str(e)) from e
    except httpx.HTTPError as e:
        raise UpstreamError("unreachable", str(e)) from e
    if res.status_code >= 400:
        code = "auth" if res.status_code in (401, 403) else \
               "rate_limited" if res.status_code == 429 else "upstream_error"
        raise UpstreamError(code, f"HTTP {res.status_code}")
    try:
        return res.json()
    except ValueError as e:
        raise UpstreamError("bad_payload", str(e)) from e


async def cached_fetch(key: str, url: str, *, headers: dict[str, str],
                       params: dict | None = None) -> tuple[Any, bool, int | None]:
    """(data, dari_cache, umur_stale). Melempar UpstreamError hanya kalau cache kosong juga."""
    hit = _cache.get(key)
    if hit and time.time() - hit[0] <= CACHE_TTL:
        return hit[1], True, None
    try:
        data = await fetch_json(url, headers=headers, params=params)
    except UpstreamError:
        if hit:
            age = int(time.time() - hit[0])
            if age <= CACHE_STALE_TTL:
                return hit[1], True, age
            _cache.pop(key, None)
        raise
    _cache[key] = (time.time(), data)
    return data, False, None


# ------------------------------------------------------------------ relevansi

# Kata yang menandai kelas bertema bahasa/budaya; relevan untuk wisatawan.
TOPIC_WORDS = ("bahasa", "language", "budaya", "culture", "daerah", "lokal", "local",
               "sejarah", "history", "wisata", "tourism", "komunikasi", "percakapan",
               "conversation", "etika", "adat")

# Terlalu umum untuk dijadikan kata kunci.
STOPWORDS = {"kota", "kabupaten", "kab", "daerah", "istimewa", "di", "dan", "pulau"}


def fold(text: Any) -> str:
    """Huruf kecil tanpa aksen."""
    if not isinstance(text, str):
        return ""
    plain = unicodedata.normalize("NFKD", text)
    return "".join(c for c in plain if not unicodedata.combining(c)).lower()


def words(text: str) -> list[str]:
    return [w for w in re.split(r"[^a-z0-9']+", fold(text)) if len(w) > 2 and w not in STOPWORDS]


def heritage_keywords(dest: dict) -> list[str]:
    """Nama kota lalu nama provinsi, utuh. Maksimal dua panggilan per permintaan.

    Pencarian mereka LIKE ke name/description/location/region, dan kolom region berisi
    nama provinsi dengan ejaan sama seperti tabel provinces LingoGo.
    """
    out: list[str] = []
    for value in (dest.get("city"), dest.get("province")):
        text = value.strip() if isinstance(value, str) else ""
        if len(text) >= 2 and fold(text) not in {fold(o) for o in out}:
            out.append(text[:50])
    return out


def in_destination(item: dict, dest: dict) -> bool:
    """Hanya cocokkan kolom letak. Kalau name/description ikut dicocokkan, "Kongres
    Pemuda II" di Jakarta akan terbawa ke destinasi Surabaya karena deskripsinya
    menyebut Surabaya."""
    where = " ".join(fold(item.get(f)) for f in ("region", "location"))
    if not where.strip():
        return False
    province = fold(dest.get("province"))
    if province and province in where:
        return True
    return any(w in where for w in words(dest.get("city") or ""))


def rank_courses(courses: list[dict], dest: dict, limit: int) -> list[dict]:
    """Judul dan kategori berbobot lebih tinggi dari deskripsi. Kelas tanpa kecocokan
    tidak dibuang, hanya diturunkan, supaya daftar tidak pernah kosong."""
    language = dest.get("primary_language") or {}
    keywords = list(TOPIC_WORDS)
    for value in (language.get("name"), language.get("native_name"),
                  dest.get("city"), dest.get("province")):
        for word in words(value or ""):
            if word not in keywords:
                keywords.append(word)

    scored = []
    for course in courses:
        title, category = fold(course.get("title")), fold(course.get("category"))
        description = fold(course.get("description"))
        score, hits = 0, []
        for word in keywords:
            weight = 3 if word in title else 2 if word in category else 1 if word in description else 0
            if weight:
                score += weight
                hits.append(word)
        scored.append({**course, "matched": score > 0, "relevance": score,
                       "matched_terms": hits[:5]})
    scored.sort(key=lambda c: (-c["relevance"], c["title"]))
    return scored[:limit]


# ------------------------------------------------- materi sejarah per daerah
# Data TheHistoryOfIndonesia hanya mencakup 16 provinsi, LingoGo punya 38. Supaya tiap
# destinasi tetap dapat minimal satu materi, pencarian bertingkat: provinsi -> wilayah ->
# nasional. Tingkat yang terpakai dikembalikan sebagai `scope` agar aplikasi bisa jujur
# menyebut materinya bukan khusus provinsi itu.
#
# Kata kunci wilayah diambil dari isi seed-data mereka: "irian" ada di bab Demokrasi
# Terpimpin (Trikora), "timor" di bab Orde Baru dan Reformasi, "kutai" di bab Kutai dan
# Tarumanegara, dan seterusnya.
REGION_KEYS = {
    "Aceh": ["aceh", "sumatera"],
    "Sumatera Utara": ["sumatera"],
    "Sumatera Barat": ["sumatera", "minangkabau", "padri"],
    "Riau": ["sumatera", "melayu"],
    "Jambi": ["sumatera", "melayu"],
    "Sumatera Selatan": ["sumatera", "palembang", "sriwijaya"],
    "Bengkulu": ["sumatera"],
    "Lampung": ["sumatera"],
    "Kepulauan Bangka Belitung": ["sumatera"],
    "Kepulauan Riau": ["sumatera", "melayu"],
    "DKI Jakarta": ["jakarta", "batavia", "jawa"],
    "Jawa Barat": ["jawa", "sunda", "tarumanegara"],
    "Jawa Tengah": ["jawa", "mataram", "borobudur"],
    "DI Yogyakarta": ["yogyakarta", "jawa", "mataram"],
    "Jawa Timur": ["jawa", "majapahit", "surabaya"],
    "Banten": ["banten", "jawa"],
    "Bali": ["bali", "majapahit"],
    "Nusa Tenggara Barat": ["nusa tenggara"],
    "Nusa Tenggara Timur": ["timor", "nusa tenggara"],
    "Kalimantan Barat": ["kalimantan"],
    "Kalimantan Tengah": ["kalimantan"],
    "Kalimantan Selatan": ["kalimantan"],
    "Kalimantan Timur": ["kalimantan", "kutai"],
    "Kalimantan Utara": ["kalimantan"],
    "Sulawesi Utara": ["sulawesi"],
    "Sulawesi Tengah": ["sulawesi"],
    "Sulawesi Selatan": ["sulawesi", "gowa", "makassar"],
    "Sulawesi Tenggara": ["sulawesi"],
    "Gorontalo": ["sulawesi"],
    "Sulawesi Barat": ["sulawesi"],
    "Maluku": ["maluku", "banda"],
    "Maluku Utara": ["maluku", "ternate", "tidore"],
    "Papua": ["irian"],
    "Papua Barat": ["irian"],
    "Papua Selatan": ["irian"],
    "Papua Tengah": ["irian"],
    "Papua Pegunungan": ["irian"],
    "Papua Barat Daya": ["irian"],
}

NATIONAL_KEYS = ("proklamasi", "kemerdekaan", "indonesia")


def map_chapter(raw: dict, era_title: str | None) -> dict:
    tags = raw.get("topicTags")
    return {
        "id": raw.get("id"),
        "title": raw.get("title"),
        "summary": raw.get("summary"),
        "video_url": raw.get("videoUrl"),
        "era": era_title,
        "topic_tags": list(tags)[:6] if isinstance(tags, list) else [],
        "question_count": raw.get("questionCount") or 0,
    }


def flatten_learning_path(data) -> list[dict]:
    eras = data.get("data") if isinstance(data, dict) else data
    out = []
    for era in eras or []:
        if not isinstance(era, dict):
            continue
        for ch in era.get("chapters") or []:
            if isinstance(ch, dict):
                out.append(map_chapter(ch, era.get("title")))
    return out


def _chapter_text(c: dict) -> str:
    return fold(" ".join([c.get("title") or "", c.get("summary") or "",
                          " ".join(c.get("topic_tags") or [])]))


def pick_materials(chapters: list[dict], dest: dict,
                   event_chapter_ids: set | None = None, limit: int = 4):
    """(scope, materials). scope: provinsi | wilayah | nasional, atau None bila kosong."""
    if not chapters:
        return None, []
    ids = event_chapter_ids or set()

    province = fold(dest.get("province"))
    by_province = [c for c in chapters
                   if c.get("id") in ids or (province and province in _chapter_text(c))]
    if by_province:
        return "provinsi", by_province[:limit]

    keys = REGION_KEYS.get(dest.get("province"), [])
    by_region = [c for c in chapters if any(k in _chapter_text(c) for k in keys)]
    if by_region:
        return "wilayah", by_region[:limit]

    national = [c for c in chapters if any(k in _chapter_text(c) for k in NATIONAL_KEYS)]
    return "nasional", (national or chapters)[:limit]


# -------------------------------------------------------------------- schemas

class LanguageRef(BaseModel):
    code: str = Field(examples=["jv_ID"])
    name: str
    native_name: str


class Destination(BaseModel):
    city_code: str = Field(examples=["3578"])
    city: str = Field(examples=["Surabaya"])
    type: str = Field(description="kota | kabupaten")
    province_code: str | None = Field(default=None, examples=["35"])
    province: str | None = Field(default=None, examples=["Jawa Timur"])
    primary_language: LanguageRef | None = None


class SourceStatus(BaseModel):
    source: str = Field(examples=["thehistoryofid"])
    available: bool = Field(description="False = data tidak didapat, daftar kosong")
    degraded: bool = Field(description="True = dari cache basi, atau sumber gagal")
    cached: bool
    error: str | None = Field(default=None, examples=["timeout"])
    message: str | None = Field(default=None, description="Siap tampil untuk pengguna")
    detail: str | None = Field(default=None, description="Keterangan teknis untuk log")
    stale_seconds: int | None = None


class Coordinates(BaseModel):
    lat: float
    lng: float


class ChapterRef(BaseModel):
    id: int
    title: str


class HeritageItem(BaseModel):
    id: int
    kind: str = Field(description="event | figure")
    name: str
    year: int | None = None
    year_end: int | None = None
    location: str | None = None
    region: str | None = None
    coordinates: Coordinates | None = None
    description: str | None = None
    chapters: list[ChapterRef] = []


class Material(BaseModel):
    """Bab dari /public/learning-path: ringkasan dan video yang bisa dibuka pengguna."""
    id: int
    title: str
    summary: str | None = None
    video_url: str | None = None
    era: str | None = None
    topic_tags: list[str] = []
    question_count: int = 0


class Heritage(BaseModel):
    destination: Destination
    source: SourceStatus
    keywords: list[str] = Field(description="Kata kunci yang dikirim ke /public/events")
    scope: Literal["provinsi", "wilayah", "nasional"] | None = Field(
        default=None,
        description="Tingkat kecocokan materi: provinsi, wilayah, atau nasional")
    count: int
    items: list[HeritageItem]
    material_count: int = 0
    materials: list[Material] = []


class Course(BaseModel):
    id: str
    title: str
    category: str | None = None
    description: str | None = None
    mentor_id: str | None = None
    matched: bool = Field(description="True = cocok dengan tema destinasi")
    relevance: int
    matched_terms: list[str] = []


class Courses(BaseModel):
    destination: Destination
    source: SourceStatus
    count: int
    matched_count: int
    items: list[Course]


class QuizQuestion(BaseModel):
    question: str
    options: list[str] = []


class Quiz(BaseModel):
    id: str
    lesson_id: str
    title: str | None = None
    passing_score: int | None = Field(None, description="Nilai minimum lulus menurut Edvanta")
    question_count: int
    questions: list[QuizQuestion] = Field(
        default=[], description="Soal dan pilihannya, tanpa kunci jawaban")


class Lesson(BaseModel):
    id: str
    order: int | None = None
    title: str
    content: str | None = None
    video_url: str | None = None
    quiz: Quiz | None = Field(None, description="Kuis pelajaran ini bila ada")


class ClassLessons(BaseModel):
    class_id: str
    source: SourceStatus
    count: int
    items: list[Lesson]


class PhraseTeaser(BaseModel):
    key: str
    text: str
    pronunciation: str | None = None
    meaning: str | None = None


class DestinationGuide(BaseModel):
    destination: Destination
    phrases: list[PhraseTeaser]
    heritage: Heritage
    courses: Courses
    degraded: bool = Field(description="True = minimal satu sumber tidak segar")


# -------------------------------------------------------------------- upstream
# LingoGo sendiri

def _lingogo_headers() -> dict[str, str]:
    if not LINGOGO_API_KEY:
        raise UpstreamError("not_configured", "LINGOGO_API_KEY kosong")
    return {"X-API-Key": LINGOGO_API_KEY, "Accept": "application/json"}


async def get_city(code: str, ui: str) -> dict:
    try:
        data, _, _ = await cached_fetch(f"lingogo:city:{code}:{ui}",
                                        f"{LINGOGO_API_URL}/cities/{quote(code, safe='')}",
                                        headers=_lingogo_headers(), params={"ui": ui})
    except UpstreamError as e:
        if e.code == "upstream_error" and e.detail == "HTTP 404":
            raise HTTPException(404, "Maaf, kota yang Anda cari tidak ada di database."
                                if ui == "id" else
                                "Sorry, the city you are looking for is not in our database.") from e
        raise HTTPException(502, f"Layanan LingoGo tidak dapat dihubungi ({e.code}).") from e
    if not isinstance(data, dict) or "code" not in data:
        raise HTTPException(502, "Balasan layanan LingoGo tidak dapat dibaca.")
    return data


def destination_of(city: dict) -> dict:
    languages = city.get("languages") or []
    primary = languages[0] if languages else None
    return {
        "city_code": city.get("code"),
        "city": city.get("name"),
        "type": city.get("type"),
        "province_code": (city.get("province") or {}).get("code"),
        "province": (city.get("province") or {}).get("name"),
        "primary_language": None if primary is None else {
            "code": primary.get("code"), "name": primary.get("name"),
            "native_name": primary.get("native_name")},
    }


async def get_phrasebook(code: str, ui: str, pron: str) -> dict | None:
    """None kalau gagal: bagian frasa boleh kosong tanpa menjatuhkan panduan destinasi."""
    try:
        data, _, _ = await cached_fetch(f"lingogo:phrasebook:{code}:{ui}:{pron}",
                                        f"{LINGOGO_API_URL}/cities/{quote(code, safe='')}/phrasebook",
                                        headers=_lingogo_headers(),
                                        params={"ui": ui, "pron": pron})
    except UpstreamError:
        return None
    return data if isinstance(data, dict) else None


def phrase_teasers(phrasebook: dict | None, limit: int) -> list[dict]:
    """Frasa dari kategori paling awal, biasanya salam."""
    out = []
    for category in (phrasebook or {}).get("categories") or []:
        for phrase in category.get("phrases") or []:
            out.append({"key": phrase.get("key"), "text": phrase.get("text"),
                        "pronunciation": (phrase.get("pronunciation") or {}).get("guide"),
                        "meaning": (phrase.get("meaning") or {}).get("text")})
            if len(out) >= limit:
                return out
    return out


# TheHistoryOfIndonesia — GET /public/events

async def history_events(keyword: str, *, kind: str | None = None, limit: int = 20):
    if not HISTORY_API_KEY:
        raise UpstreamError("not_configured", "HISTORY_API_KEY kosong")
    limit = max(1, min(limit, HISTORY_MAX_LIMIT))
    params: dict[str, Any] = {"keyword": keyword, "limit": limit}
    if kind:
        params["kind"] = kind
    data, cached, stale = await cached_fetch(
        f"history:events:{keyword.lower()}:{kind or 'all'}:{limit}",
        f"{HISTORY_API_URL}/public/events",
        headers={"X-API-Key": HISTORY_API_KEY, "Accept": "application/json"}, params=params)

    rows = data.get("data") if isinstance(data, dict) else data
    if not isinstance(rows, list):
        raise UpstreamError("bad_payload", "field 'data' bukan list")

    items = []
    for raw in rows:
        if not isinstance(raw, dict):
            continue
        coords = raw.get("coordinates") or None
        items.append({
            "id": raw.get("id"), "kind": raw.get("kind"), "name": raw.get("name"),
            "year": raw.get("year"), "year_end": raw.get("yearEnd"),
            "location": raw.get("location"), "region": raw.get("region"),
            "coordinates": None if not coords else {"lat": coords.get("lat"),
                                                    "lng": coords.get("lng")},
            "description": raw.get("description"),
            "chapters": [{"id": c.get("id"), "title": c.get("title")}
                         for c in (raw.get("chapters") or []) if isinstance(c, dict)],
        })
    return items, cached, stale


async def history_learning_path(ui: str = "id"):
    """Seluruh bab beserta video dan ringkasannya. Sama untuk semua destinasi,
    jadi dilayani dari cache."""
    if not HISTORY_API_KEY:
        raise UpstreamError("not_configured", "HISTORY_API_KEY kosong")
    data, cached, stale = await cached_fetch(
        "history:learning-path", f"{HISTORY_API_URL}/public/learning-path",
        headers={"X-API-Key": HISTORY_API_KEY, "Accept": "application/json"})
    return flatten_learning_path(data), cached, stale


# Edvanta — GET /classes. Backend mereka PocketBase: daftar dibungkus {"items": [...]}.
# Bentuk lain tetap diterima supaya perubahan kecil di sisi mereka tidak mematikan fitur.

async def edvanta_classes(*, per_page: int = 50):
    if not EDVANTA_API_KEY:
        raise UpstreamError("not_configured", "EDVANTA_API_KEY kosong")
    per_page = max(1, min(per_page, EDVANTA_PER_PAGE))
    data, cached, stale = await cached_fetch(
        f"edvanta:classes:{per_page}", f"{EDVANTA_API_URL}/classes",
        headers={"X-API-Key": EDVANTA_API_KEY, "Accept": "application/json"},
        params={"page": 1, "perPage": per_page, "sort": "-created"})

    rows = (data.get("items") or data.get("data") or []) if isinstance(data, dict) else data
    if not isinstance(rows, list):
        raise UpstreamError("bad_payload", "daftar kelas tidak ditemukan di balasan")

    out = []
    for raw in rows:
        if not isinstance(raw, dict):
            continue
        text = lambda f: (raw.get(f).strip() if isinstance(raw.get(f), str) else "")  # noqa: E731
        out.append({"id": str(raw.get("id") or ""),
                    "title": text("title") or str(raw.get("id") or ""),
                    "category": text("category") or None,
                    "description": text("description") or None,
                    "mentor_id": text("mentor") or None})
    return out, cached, stale


def map_lesson(raw: dict) -> dict:
    def text(f):
        v = raw.get(f)
        return v.strip() if isinstance(v, str) else ""
    return {
        "id": str(raw.get("id") or ""),
        "order": raw.get("order") if isinstance(raw.get("order"), int) else None,
        "title": text("title") or str(raw.get("id") or ""),
        "content": text("content") or None,
        "video_url": text("video_url") or text("videoUrl") or None,
        "quiz": None,
    }


def map_quiz(raw: dict) -> dict:
    """Kuis Edvanta, hanya untuk dibaca. Kunci jawaban sengaja tidak diteruskan."""
    rows = raw.get("questions") if isinstance(raw.get("questions"), list) else []
    questions = []
    for q in rows:
        if not isinstance(q, dict):
            continue
        text = q.get("question")
        if not isinstance(text, str) or not text.strip():
            continue
        options = [str(o).strip() for o in (q.get("options") or []) if str(o).strip()]
        questions.append({"question": text.strip(), "options": options})
    score = raw.get("passing_score")
    title = raw.get("title")
    return {
        "id": str(raw.get("id") or ""),
        "lesson_id": str(raw.get("lesson") or raw.get("lesson_id") or ""),
        "title": title.strip() if isinstance(title, str) and title.strip() else None,
        "passing_score": score if isinstance(score, int) else None,
        "question_count": len(questions),
        "questions": questions,
    }


def attach_quizzes(lessons: list[dict], quizzes: list[dict]) -> list[dict]:
    by_lesson: dict[str, dict] = {}
    for q in quizzes:
        if q.get("lesson_id") and q["lesson_id"] not in by_lesson:
            by_lesson[q["lesson_id"]] = q
    return [{**l, "quiz": by_lesson.get(l["id"])} for l in lessons]


async def edvanta_lessons(class_id: str):
    """Isi satu kelas: pelajaran, materi teks, dan tautan videonya."""
    if not EDVANTA_API_KEY:
        raise UpstreamError("not_configured", "EDVANTA_API_KEY kosong")
    params = {"filter": f'class="{class_id}"', "sort": "order", "perPage": 100}
    data, cached, stale = await cached_fetch(
        f"edvanta:lessons:{class_id}", f"{EDVANTA_API_URL}/lessons",
        headers={"X-API-Key": EDVANTA_API_KEY, "Accept": "application/json"}, params=params)

    rows = (data.get("items") or data.get("data") or []) if isinstance(data, dict) else data
    if not isinstance(rows, list):
        raise UpstreamError("bad_payload", "daftar pelajaran tidak ditemukan di balasan")
    return [map_lesson(r) for r in rows if isinstance(r, dict)], cached, stale


async def edvanta_quizzes(class_id: str) -> list[dict]:
    """Kuis seluruh pelajaran satu kelas. Gagal = daftar kosong, bukan galat: pelajaran
    tetap harus tampil walau koleksi kuis tidak terbaca oleh API key kita."""
    if not EDVANTA_API_KEY:
        return []
    params = {"filter": f'lesson.class="{class_id}"', "perPage": 100}
    try:
        data, _, _ = await cached_fetch(
            f"edvanta:quizzes:{class_id}", f"{EDVANTA_API_URL}/quizzes",
            headers={"X-API-Key": EDVANTA_API_KEY, "Accept": "application/json"}, params=params)
    except UpstreamError:
        return []
    rows = (data.get("items") or data.get("data") or []) if isinstance(data, dict) else data
    if not isinstance(rows, list):
        return []
    return [map_quiz(r) for r in rows if isinstance(r, dict)]


# ---------------------------------------------------------------------- fitur

async def resolve_destination(code: str, ui: str) -> tuple[dict, dict]:
    """(untuk ditampilkan, untuk kata kunci). Kata kunci selalu versi Indonesia karena
    kolom region di TheHistoryOfIndonesia berejaan Indonesia."""
    shown = destination_of(await get_city(code, ui))
    if ui == "id":
        return shown, shown
    return shown, destination_of(await get_city(code, "id"))


async def build_heritage(shown: dict, keyed: dict, ui: str, kind: str | None, limit: int) -> dict:
    keywords = heritage_keywords(keyed)
    found: dict[int, dict] = {}
    cached_any, stale_age, error = False, None, None

    for keyword in keywords:
        try:
            items, cached, stale = await history_events(keyword, kind=kind, limit=HISTORY_MAX_LIMIT)
        except UpstreamError as e:
            error = e
            continue
        cached_any = cached_any or cached
        if stale is not None:
            stale_age = stale if stale_age is None else max(stale_age, stale)
        for item in items:
            if item.get("id") is not None and in_destination(item, keyed):
                found.setdefault(item["id"], item)
        if len(found) >= limit:
            break

    items = sorted(found.values(),
                   key=lambda i: (i.get("year") is None, i.get("year") or 0, i.get("name") or ""))
    items = items[:limit]

    # Materi: bab beserta video dan ringkasan. Dipilih bertingkat supaya tiap daerah
    # tetap dapat minimal satu, walau provinsinya tidak ada di data mereka.
    scope, materials = None, []
    try:
        chapters, cached, stale = await history_learning_path(ui)
        cached_any = cached_any or cached
        if stale is not None:
            stale_age = stale if stale_age is None else max(stale_age, stale)
        linked = {c.get("id") for i in items for c in (i.get("chapters") or [])}
        scope, materials = pick_materials(chapters, keyed, linked)
    except UpstreamError as e:
        error = error or e

    # Tiga keadaan: semuanya gagal, sebagian gagal, atau mulus. Sebagian gagal tetap
    # mengembalikan apa yang ada, tapi ditandai degraded beserta pesannya — misalnya
    # pencarian peristiwa mati sementara daftar bab masih terambil.
    if error is not None and not items and not materials:
        status = failed_status("thehistoryofid", HISTORY_NAME, error.code, ui, error.detail)
    elif error is not None:
        status = ok_status("thehistoryofid", cached=cached_any, stale_age=stale_age)
        status.update(degraded=True, error=error.code, detail=error.detail,
                      message=failed_status("thehistoryofid", HISTORY_NAME,
                                            error.code, ui)["message"])
    else:
        status = ok_status("thehistoryofid", cached=cached_any, stale_age=stale_age)

    return {"destination": shown, "source": status, "keywords": keywords, "scope": scope,
            "count": len(items), "items": items,
            "material_count": len(materials), "materials": materials}


async def build_courses(shown: dict, keyed: dict, ui: str, limit: int, matched_only: bool) -> dict:
    try:
        courses, cached, stale = await edvanta_classes(per_page=EDVANTA_PER_PAGE)
    except UpstreamError as e:
        return {"destination": shown,
                "source": failed_status("edvanta", EDVANTA_NAME, e.code, ui, e.detail),
                "count": 0, "matched_count": 0, "items": []}

    ranked = rank_courses(courses, keyed, len(courses) or 1 if matched_only else limit)
    if matched_only:
        ranked = [c for c in ranked if c["matched"]][:limit]
    return {"destination": shown, "source": ok_status("edvanta", cached=cached, stale_age=stale),
            "count": len(ranked), "matched_count": sum(1 for c in ranked if c["matched"]),
            "items": ranked}


# ------------------------------------------------------------------- endpoint

Ui = Literal["en", "id"]
CityCode = Path(description="Kode kota/kabupaten LingoGo, mis. 3578", min_length=2, max_length=10)

app = FastAPI(
    title="LingoGo Integration Service",
    version="1.0.0",
    description=("Panduan destinasi: frasa LingoGo + sejarah dari TheHistoryOfIndonesia "
                 "(`GET /public/events`) + kelas dari Edvanta (`GET /classes`).\n\n"
                 "Auth: `X-API-Key` (kelompok lain) atau `Authorization: Bearer <JWT>` "
                 "(pengguna aplikasi). Hanya `/health` yang terbuka."),
    openapi_tags=[
        {"name": "system", "description": "Kesehatan service & status mitra"},
        {"name": "heritage", "description": "Sejarah destinasi — TheHistoryOfIndonesia"},
        {"name": "courses", "description": "Rekomendasi kelas dan isinya — Edvanta"},
        {"name": "guide", "description": "Gabungan LingoGo + dua kelompok lain"},
    ],
)
app.add_middleware(CORSMiddleware, allow_origins=["*"], allow_methods=["GET"], allow_headers=["*"])


@app.get("/health", tags=["system"], summary="Cek service hidup")
def health():
    return {"service": "integration-service", "status": "ok",
            "partners": ["thehistoryofid", "edvanta"],
            "configured": {"lingogo": bool(LINGOGO_API_KEY),
                           "thehistoryofid": bool(HISTORY_API_KEY),
                           "edvanta": bool(EDVANTA_API_KEY)},
            "cache_entries": len(_cache)}


@app.get("/partners", response_model=list[SourceStatus], tags=["system"],
         summary="Status hidup/mati tiap kelompok mitra",
         description="Memanggil satu endpoint ringan di tiap mitra. Dipakai untuk bukti "
                     "integrasi dan banner di aplikasi.")
async def partners(ui: Ui = "id", _: Principal = Depends(get_principal)):
    out = []
    try:
        _, cached, stale = await history_events("Jakarta", limit=1)
        out.append(ok_status("thehistoryofid", cached=cached, stale_age=stale))
    except UpstreamError as e:
        out.append(failed_status("thehistoryofid", HISTORY_NAME, e.code, ui, e.detail))
    try:
        _, cached, stale = await edvanta_classes(per_page=1)
        out.append(ok_status("edvanta", cached=cached, stale_age=stale))
    except UpstreamError as e:
        out.append(failed_status("edvanta", EDVANTA_NAME, e.code, ui, e.detail))
    return out


@app.get("/destinations/{city_code}/heritage", response_model=Heritage, tags=["heritage"],
         summary="Peristiwa & tokoh sejarah di destinasi",
         description="Sumber: `GET /public/events` TheHistoryOfIndonesia. Hasil mereka "
                     "disaring agar hanya menyisakan item yang letaknya di provinsi "
                     "destinasi, lalu diurutkan menurut tahun. Kalau layanan mereka mati, "
                     "`source.available` false dan `items` kosong — status tetap 200.")
async def destination_heritage(
    city_code: str = CityCode,
    ui: Ui = "id",
    kind: Literal["event", "figure"] | None = Query(None, description="Batasi ke peristiwa atau tokoh"),
    limit: int = Query(20, ge=1, le=50),
    _: Principal = Depends(get_principal),
):
    shown, keyed = await resolve_destination(city_code, ui)
    return await build_heritage(shown, keyed, ui, kind, limit)


@app.get("/destinations/{city_code}/courses", response_model=Courses, tags=["courses"],
         summary="Kelas belajar yang relevan dengan destinasi",
         description="Sumber: `GET /classes` Edvanta. Katalog mereka diberi skor terhadap "
                     "bahasa daerah, nama kota/provinsi, dan kata tema bahasa/budaya. Kelas "
                     "tanpa kecocokan tetap ikut dengan `matched: false` kecuali "
                     "`matched_only=true`.")
async def destination_courses(
    city_code: str = CityCode,
    ui: Ui = "id",
    limit: int = Query(100, ge=1, le=100, description="Bawaan menampilkan seluruh katalog"),
    matched_only: bool = Query(False, description="Hanya kelas yang cocok dengan tema destinasi"),
    _: Principal = Depends(get_principal),
):
    shown, keyed = await resolve_destination(city_code, ui)
    return await build_courses(shown, keyed, ui, limit, matched_only)


@app.get("/courses/{class_id}/lessons", response_model=ClassLessons, tags=["courses"],
         summary="Isi satu kelas Edvanta",
         description="Sumber: `GET /lessons` dan `GET /quizzes` Edvanta. Daftar pelajaran "
                     "beserta materi teks, tautan video, dan kuisnya, diurutkan sesuai "
                     "urutan kelas. Soal kuis diteruskan tanpa kunci jawaban. Kalau "
                     "koleksi kuis tidak terbaca, pelajaran tetap tampil dengan "
                     "`quiz: null`. Kalau Edvanta menolak atau mati, status tetap 200 "
                     "dengan daftar kosong.")
async def course_lessons(
    class_id: str = Path(description="ID kelas Edvanta", min_length=1, max_length=64),
    ui: Ui = "id",
    _: Principal = Depends(get_principal),
):
    try:
        items, cached, stale = await edvanta_lessons(class_id)
    except UpstreamError as e:
        return {"class_id": class_id,
                "source": failed_status("edvanta", EDVANTA_NAME, e.code, ui, e.detail),
                "count": 0, "items": []}
    items = attach_quizzes(items, await edvanta_quizzes(class_id))
    return {"class_id": class_id,
            "source": ok_status("edvanta", cached=cached, stale_age=stale),
            "count": len(items), "items": items}


@app.get("/destinations/{city_code}/guide", response_model=DestinationGuide, tags=["guide"],
         summary="Panduan destinasi: frasa + sejarah + kelas dalam satu panggilan",
         description="Tiap bagian membawa `source` sendiri, jadi satu mitra mati hanya "
                     "mengosongkan bagiannya. `degraded: true` berarti minimal satu sumber "
                     "tidak segar — pakai untuk banner di aplikasi.")
async def destination_guide(
    city_code: str = CityCode,
    ui: Ui = "id",
    pron: Ui | None = Query(None, description="Gaya pelafalan; default = ui"),
    phrases: int = Query(5, ge=0, le=20, description="Jumlah frasa pratinjau"),
    heritage_limit: int = Query(8, ge=1, le=50),
    courses_limit: int = Query(5, ge=1, le=50),
    _: Principal = Depends(get_principal),
):
    shown, keyed = await resolve_destination(city_code, ui)
    book = await get_phrasebook(city_code, ui, pron or ui) if phrases else None
    heritage = await build_heritage(shown, keyed, ui, None, heritage_limit)
    courses = await build_courses(shown, keyed, ui, courses_limit, False)
    return {"destination": shown, "phrases": phrase_teasers(book, phrases),
            "heritage": heritage, "courses": courses,
            "degraded": bool(heritage["source"].get("degraded") or courses["source"].get("degraded"))}
