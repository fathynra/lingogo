"""Tes integration-service. Tidak butuh internet: fetch_json dipalsukan, sehingga cache,
klasifikasi error, dan logika relevansi tetap diuji apa adanya."""
import json
import time

import jwt
import pytest
from fastapi.testclient import TestClient

from app import main

SECRET = "test-secret-test-secret-test-secret"

CITY = {
    "code": "3578", "name": "Surabaya", "type": "kota",
    "province": {"code": "35", "name": "Jawa Timur"},
    "languages": [{"code": "jv_ID", "name": "Jawa", "native_name": "Basa Jawa",
                   "is_approximate": False, "closest_code": "jv_ID", "phrase_count": 30}],
}

PHRASEBOOK = {
    "language": CITY["languages"][0], "city": CITY, "available_languages": CITY["languages"],
    "categories": [{
        "code": "greeting", "name": "Salam", "phrase_count": 2,
        "phrases": [
            {"key": "greet_hello", "text": "Halo",
             "pronunciation": {"style": "id", "guide": "ha-lo"},
             "meaning": {"lang": "id", "text": "Halo"}},
            {"key": "greet_morning", "text": "Sugeng enjing",
             "pronunciation": {"style": "id", "guide": "su-geng en-jing"},
             "meaning": {"lang": "id", "text": "Selamat pagi"}},
        ],
    }],
}

EVENTS = {"keyword": "Jawa Timur", "count": 2, "data": [
    {"id": 7, "kind": "event", "name": "Sumpah Palapa", "year": 1336, "yearEnd": None,
     "location": "Trowulan, Mojokerto", "region": "Jawa Timur",
     "coordinates": {"lat": -7.56, "lng": 112.38},
     "description": "Sumpah Gajah Mada di Majapahit.",
     "chapters": [{"id": 3, "title": "Majapahit"}]},
    {"id": 9, "kind": "figure", "name": "Gajah Mada", "year": 1290, "yearEnd": 1364,
     "location": "Trowulan, Mojokerto", "region": "Jawa Timur", "coordinates": None,
     "description": "Mahapatih Majapahit.", "chapters": []},
]}

# Item di provinsi lain yang ikut terbawa karena deskripsinya menyebut Surabaya.
NOISE = {"keyword": "Surabaya", "count": 1, "data": [
    {"id": 21, "kind": "event", "name": "Kongres Pemuda II", "year": 1928, "yearEnd": None,
     "location": "Jalan Kramat Raya 106, Jakarta Pusat", "region": "DKI Jakarta",
     "coordinates": {"lat": -6.18, "lng": 106.84},
     "description": "Dihadiri pemuda dari Surabaya dan kota lain.", "chapters": []},
]}

LEARNING_PATH = {"totalEras": 1, "data": [{
    "id": 1, "title": "Kerajaan Hindu-Buddha", "chapters": [
        {"id": 11, "title": "Majapahit", "videoUrl": "https://youtu.be/maja",
         "summary": "Majapahit berpusat di Trowulan, Jawa Timur.",
         "topicTags": ["majapahit"], "questionCount": 3},
        {"id": 12, "title": "Proklamasi Kemerdekaan", "videoUrl": "https://youtu.be/prok",
         "summary": "Proklamasi kemerdekaan Indonesia.",
         "topicTags": ["proklamasi"], "questionCount": 2},
        {"id": 13, "title": "Demokrasi Terpimpin", "videoUrl": "https://youtu.be/irja",
         "summary": "Trikora dan pembebasan Irian Barat.",
         "topicTags": ["trikora", "irian"], "questionCount": 2},
    ]}]}

LESSONS = {"page": 1, "items": [
    {"id": "l1", "order": 1, "title": "Pengantar Basa Jawa",
     "content": "Materi pembuka.", "video_url": "https://youtu.be/satu"},
    {"id": "l2", "order": 2, "title": "Unggah-ungguh",
     "content": "Tingkat tutur.", "video_url": ""},
]}

CLASSES = {"page": 1, "perPage": 100, "totalItems": 3, "items": [
    {"id": "cls_jawa", "title": "Dasar Bahasa Jawa untuk Pemula", "category": "Bahasa",
     "description": "Belajar percakapan Basa Jawa.", "mentor": "m1"},
    {"id": "cls_budaya", "title": "Budaya Nusantara", "category": "Budaya",
     "description": "Adat dan tradisi daerah.", "mentor": "m1"},
    {"id": "cls_kalkulus", "title": "Kalkulus Lanjut", "category": "Matematika",
     "description": "Integral dan turunan.", "mentor": "m2"},
]}


QUIZZES = {"items": [
    {"id": "q1", "lesson": "l2", "title": "Kuis Salam", "passing_score": 80,
     "questions": [
         {"question": "Arti sugeng enjing?", "options": ["Pagi", "Malam", ""], "answer": 0},
         {"question": "   ", "options": ["a"]},
     ]},
]}


class FakeUpstream:
    """Pengganti main.fetch_json yang bisa diatur gagal per mitra."""

    def __init__(self):
        self.calls: list[tuple[str, dict]] = []
        self.fail: dict[str, str] = {}

    @staticmethod
    def target(url: str) -> str:
        if "/public/events" in url:
            return "history"
        if "/public/learning-path" in url:
            return "learning"
        if "/quizzes" in url:
            return "quizzes"
        if "/lessons" in url:
            return "lessons"
        return "edvanta" if "/classes" in url else "lingogo"

    async def __call__(self, url, *, headers, params=None):
        target = self.target(url)
        self.calls.append((url, dict(params or {})))
        if target in self.fail:
            raise main.UpstreamError(self.fail[target], "dipalsukan")
        if target == "history":
            return NOISE if (params or {}).get("keyword") == "Surabaya" else EVENTS
        if target == "edvanta":
            return CLASSES
        if target == "learning":
            return LEARNING_PATH
        if target == "lessons":
            return LESSONS
        if target == "quizzes":
            return QUIZZES
        return PHRASEBOOK if "/phrasebook" in url else CITY


def token(role="user", exp=3600, secret=SECRET):
    return jwt.encode({"sub": "1", "name": "Tes", "role": role, "iss": "lingogo",
                       "exp": int(time.time()) + exp}, secret, algorithm="HS256")


@pytest.fixture
def fake(monkeypatch):
    main._cache.clear()
    monkeypatch.setattr(main, "JWT_SECRET", SECRET)
    monkeypatch.setattr(main, "API_KEYS_RAW", "kelompokx:key-x")
    monkeypatch.setattr(main, "LINGOGO_API_KEY", "key-lingogo")
    monkeypatch.setattr(main, "HISTORY_API_KEY", "key-history")
    monkeypatch.setattr(main, "EDVANTA_API_KEY", "key-edvanta")
    monkeypatch.setattr(main, "CACHE_TTL", 600)
    monkeypatch.setattr(main, "CACHE_STALE_TTL", 86400)
    f = FakeUpstream()
    monkeypatch.setattr(main, "fetch_json", f)
    return f


@pytest.fixture
def client(fake):
    with TestClient(main.app) as c:
        yield c


@pytest.fixture
def key():
    return {"X-API-Key": "key-x"}


@pytest.fixture
def user():
    return {"Authorization": f"Bearer {token()}"}


# ------------------------------------------------------------------------ auth
def test_health_tanpa_auth(client):
    body = client.get("/health").json()
    assert body["status"] == "ok"
    assert body["configured"] == {"lingogo": True, "thehistoryofid": True, "edvanta": True}


def test_tanpa_kredensial_ditolak(client):
    assert client.get("/destinations/3578/heritage").status_code == 401


def test_api_key_salah_ditolak(client):
    assert client.get("/destinations/3578/heritage",
                      headers={"X-API-Key": "bukan-kunci"}).status_code == 401


def test_jwt_kedaluwarsa_ditolak(client):
    assert client.get("/destinations/3578/heritage",
                      headers={"Authorization": f"Bearer {token(exp=-10)}"}).status_code == 401


# -------------------------------------------------- heritage: history /public/events
def test_heritage_memakai_public_events(client, user, fake):
    body = client.get("/destinations/3578/heritage?ui=id", headers=user).json()
    assert body["destination"]["city"] == "Surabaya"
    assert body["destination"]["province"] == "Jawa Timur"
    assert body["source"]["source"] == "thehistoryofid"
    assert body["source"]["available"] is True and body["source"]["degraded"] is False
    assert body["keywords"] == ["Surabaya", "Jawa Timur"]
    assert any("/public/events" in url for url, _ in fake.calls)


def test_heritage_menyaring_provinsi_lain_dan_urut_tahun(client, user):
    body = client.get("/destinations/3578/heritage", headers=user).json()
    ids = [i["id"] for i in body["items"]]
    assert 21 not in ids, "item di DKI Jakarta tidak boleh muncul untuk destinasi Jawa Timur"
    assert ids == [9, 7], "urut menurut tahun: 1290 lalu 1336"
    assert body["count"] == 2


def test_heritage_filter_kind(client, user, fake):
    client.get("/destinations/3578/heritage?kind=figure", headers=user)
    assert all(p.get("kind") == "figure"
               for url, p in fake.calls if "/public/events" in url)


def test_heritage_saat_mitra_mati(client, user, fake):
    fake.fail["history"] = "timeout"
    fake.fail["learning"] = "timeout"
    r = client.get("/destinations/3578/heritage?ui=id", headers=user)
    assert r.status_code == 200, "mitra mati tidak boleh menjatuhkan response"
    body = r.json()
    assert body["items"] == []
    assert body["source"]["available"] is False and body["source"]["error"] == "timeout"
    assert "tidak merespons" in body["source"]["message"]


def test_heritage_pesan_mengikuti_ui(client, user, fake):
    fake.fail["history"] = "unreachable"
    fake.fail["learning"] = "unreachable"
    body = client.get("/destinations/3578/heritage?ui=en", headers=user).json()
    assert body["source"]["message"] == "The TheHistoryOfIndonesia service is unreachable right now."


def test_heritage_cache_basi_dipakai_saat_mitra_mati(client, user, fake, monkeypatch):
    assert client.get("/destinations/3578/heritage", headers=user).json()["count"] == 2

    monkeypatch.setattr(main, "CACHE_TTL", 0)       # paksa cache jadi basi
    fake.fail["history"] = "unreachable"

    body = client.get("/destinations/3578/heritage", headers=user).json()
    assert body["count"] == 2, "data lama harus tetap tampil"
    assert body["source"]["available"] is True and body["source"]["degraded"] is True
    assert body["source"]["stale_seconds"] is not None


def test_kota_tidak_ada_jadi_404(client, user, monkeypatch):
    async def not_found(url, *, headers, params=None):
        raise main.UpstreamError("upstream_error", "HTTP 404")

    monkeypatch.setattr(main, "fetch_json", not_found)
    r = client.get("/destinations/9999/heritage?ui=id", headers=user)
    assert r.status_code == 404
    assert "tidak ada di database" in r.json()["detail"]


# ------------------------------------------------------- courses: edvanta /classes
def test_courses_memakai_classes_dan_mengurutkan_relevansi(client, key, fake):
    body = client.get("/destinations/3578/courses?limit=3", headers=key).json()
    assert any(url.endswith("/classes") for url, _ in fake.calls)
    assert body["items"][0]["title"] == "Dasar Bahasa Jawa untuk Pemula"
    assert body["items"][0]["matched"] is True
    assert "jawa" in body["items"][0]["matched_terms"]

    kalkulus = next(c for c in body["items"] if c["title"] == "Kalkulus Lanjut")
    assert kalkulus["matched"] is False and kalkulus["relevance"] == 0
    assert body["matched_count"] == 2


def test_courses_matched_only(client, key):
    body = client.get("/destinations/3578/courses?matched_only=true", headers=key).json()
    assert [c["title"] for c in body["items"]] == ["Dasar Bahasa Jawa untuk Pemula",
                                                   "Budaya Nusantara"]


def test_courses_saat_mitra_mati(client, key, fake):
    fake.fail["edvanta"] = "auth"
    body = client.get("/destinations/3578/courses?ui=id", headers=key).json()
    assert body["items"] == [] and body["count"] == 0
    assert body["source"]["available"] is False and body["source"]["error"] == "auth"


def test_courses_tanpa_api_key_terkonfigurasi(client, key, monkeypatch):
    monkeypatch.setattr(main, "EDVANTA_API_KEY", "")
    body = client.get("/destinations/3578/courses?ui=id", headers=key).json()
    assert body["source"]["error"] == "not_configured" and body["items"] == []


# --------------------------------------------------------------- layanan gabungan
def test_guide_menggabungkan_tiga_sumber(client, user):
    body = client.get("/destinations/3578/guide?ui=id&phrases=2", headers=user).json()
    assert body["destination"]["city"] == "Surabaya"
    assert [p["text"] for p in body["phrases"]] == ["Halo", "Sugeng enjing"]
    assert body["phrases"][1]["pronunciation"] == "su-geng en-jing"
    assert body["heritage"]["count"] == 2
    assert body["courses"]["count"] >= 1
    assert body["degraded"] is False


def test_guide_satu_mitra_mati_bagian_lain_tetap_isi(client, user, fake):
    fake.fail["history"] = "rate_limited"
    fake.fail["learning"] = "rate_limited"
    body = client.get("/destinations/3578/guide?ui=id", headers=user).json()
    assert body["heritage"]["items"] == []
    assert body["heritage"]["source"]["error"] == "rate_limited"
    assert body["courses"]["count"] >= 1, "Edvanta tidak boleh terpengaruh"
    assert body["phrases"], "frasa milik sendiri harus tetap ada"
    assert body["degraded"] is True


def test_guide_kedua_mitra_mati(client, user, fake):
    fake.fail["history"] = "timeout"
    fake.fail["learning"] = "timeout"
    fake.fail["edvanta"] = "timeout"
    r = client.get("/destinations/3578/guide", headers=user)
    assert r.status_code == 200
    body = r.json()
    assert body["phrases"] and body["degraded"] is True
    assert body["heritage"]["items"] == [] and body["courses"]["items"] == []


def test_partners_melaporkan_dua_mitra(client, user, fake):
    fake.fail["edvanta"] = "unreachable"
    status = {s["source"]: s for s in client.get("/partners?ui=id", headers=user).json()}
    assert status["thehistoryofid"]["available"] is True
    assert status["edvanta"]["available"] is False


def test_panggilan_kedua_memakai_cache(client, user, fake):
    client.get("/destinations/3578/heritage", headers=user)
    first = len(fake.calls)
    client.get("/destinations/3578/heritage", headers=user)
    assert len(fake.calls) == first, "panggilan kedua dilayani dari cache"


# ---------------------------------------------------- materi sejarah per daerah
def test_materi_ikut_di_heritage(client, user):
    body = client.get("/destinations/3578/heritage?ui=id", headers=user).json()
    assert body["scope"] == "provinsi"
    assert body["material_count"] == 1
    assert body["materials"][0] == {
        "id": 11, "title": "Majapahit",
        "summary": "Majapahit berpusat di Trowulan, Jawa Timur.",
        "video_url": "https://youtu.be/maja", "era": "Kerajaan Hindu-Buddha",
        "topic_tags": ["majapahit"], "question_count": 3,
    }


def test_learning_path_hanya_sekali_walau_dua_permintaan(client, user, fake):
    client.get("/destinations/3578/heritage", headers=user)
    client.get("/destinations/3578/guide", headers=user)
    panggilan = [u for u, _ in fake.calls if "/public/learning-path" in u]
    assert len(panggilan) == 1, "bab sama untuk semua destinasi, cukup diambil sekali"


def test_pick_materials_bertingkat():
    from app.main import flatten_learning_path, pick_materials
    bab = flatten_learning_path(LEARNING_PATH)

    scope, materi = pick_materials(bab, {"province": "Jawa Timur"}, set())
    assert scope == "provinsi" and materi[0]["title"] == "Majapahit"

    scope, materi = pick_materials(bab, {"province": "Papua Tengah"}, set())
    assert scope == "wilayah" and materi[0]["title"] == "Demokrasi Terpimpin"

    scope, materi = pick_materials(bab, {"province": "Nusa Tenggara Barat"}, set())
    assert scope == "nasional" and materi


def test_setiap_provinsi_dapat_minimal_satu_materi():
    import csv
    import pathlib

    from app.main import REGION_KEYS, flatten_learning_path, pick_materials

    csv_path = pathlib.Path(__file__).resolve().parents[3] / "database" / "provinces.csv"
    with csv_path.open(encoding="utf-8") as f:
        provinsi = [row["name_id"] for row in csv.DictReader(f)]

    assert len(provinsi) == 38
    assert [p for p in provinsi if p not in REGION_KEYS] == []

    bab = flatten_learning_path(LEARNING_PATH)
    kosong = [p for p in provinsi if not pick_materials(bab, {"province": p}, set())[1]]
    assert kosong == []


def test_heritage_tetap_jalan_bila_learning_path_mati(client, user, fake):
    fake.fail["learning"] = "timeout"
    body = client.get("/destinations/3578/heritage", headers=user).json()
    assert body["count"] == 2
    assert body["materials"] == []
    assert body["source"]["available"] is True


# ------------------------------------------------------------- isi kelas Edvanta
def test_isi_kelas(client, key, fake):
    body = client.get("/courses/cls_jawa/lessons?ui=id", headers=key).json()
    assert body["class_id"] == "cls_jawa"
    assert body["count"] == 2
    assert body["items"][0] == {
        "id": "l1", "order": 1, "title": "Pengantar Basa Jawa",
        "content": "Materi pembuka.", "video_url": "https://youtu.be/satu", "quiz": None,
    }
    assert body["items"][1]["video_url"] is None

    url, params = next((u, p) for u, p in fake.calls if "/lessons" in u)
    assert params["filter"] == 'class="cls_jawa"'
    assert params["sort"] == "order"


def test_kuis_menempel_ke_pelajarannya_tanpa_kunci_jawaban(client, key, fake):
    body = client.get("/courses/cls_jawa/lessons?ui=id", headers=key).json()
    assert body["items"][0]["quiz"] is None
    kuis = body["items"][1]["quiz"]
    assert kuis["title"] == "Kuis Salam"
    assert kuis["passing_score"] == 80
    assert kuis["question_count"] == 1          # soal kosong disaring
    assert kuis["questions"][0]["options"] == ["Pagi", "Malam"]
    assert "answer" not in json.dumps(body)     # kunci jawaban tidak diteruskan

    url, params = next((u, p) for u, p in fake.calls if "/quizzes" in u)
    assert params["filter"] == 'lesson.class="cls_jawa"'


def test_kuis_tidak_terbaca_pelajaran_tetap_tampil(client, key, fake):
    fake.fail["quizzes"] = "auth"
    body = client.get("/courses/cls_jawa/lessons?ui=id", headers=key).json()
    assert body["count"] == 2
    assert all(l["quiz"] is None for l in body["items"])
    assert body["source"]["available"] is True


def test_isi_kelas_saat_edvanta_menolak(client, key, fake):
    fake.fail["lessons"] = "auth"
    body = client.get("/courses/cls_jawa/lessons?ui=id", headers=key).json()
    assert body["items"] == [] and body["count"] == 0
    assert body["source"]["available"] is False
    assert body["source"]["error"] == "auth"


def test_sebagian_gagal_tetap_menyajikan_materi(client, user, fake):
    """Pencarian peristiwa mati tapi daftar bab hidup: materi tetap tampil, ditandai."""
    fake.fail["history"] = "timeout"
    body = client.get("/destinations/3578/heritage?ui=id", headers=user).json()
    assert body["items"] == []
    assert body["material_count"] >= 1
    assert body["source"]["available"] is True
    assert body["source"]["degraded"] is True
    assert body["source"]["error"] == "timeout"
    assert "tidak merespons" in body["source"]["message"]


# ------------------------------------------------- batas tujuan permintaan keluar
def test_tujuan_di_luar_host_mitra_ditolak():
    """Sebagian URL disusun dari nilai di jalur permintaan, jadi tujuannya diperiksa."""
    for url in ("https://contoh-jahat.example/api/cities/3578",
                "http://kiwi.stei.site/api/public/events",        # bukan https
                "https://kiwi.stei.site.jahat.example/api/public/events"):
        with pytest.raises(main.UpstreamError) as e:
            main.check_target(url)
        assert e.value.code == "unreachable"


def test_tujuan_ke_host_mitra_diterima():
    for url in (f"{main.LINGOGO_API_URL}/cities/3578",
                f"{main.HISTORY_API_URL}/public/events",
                f"{main.EDVANTA_API_URL}/classes"):
        main.check_target(url)      # tidak melempar


def test_kode_kota_aneh_tidak_menggeser_tujuan(client, user, fake):
    """'..%2F..' pada kode kota tidak boleh keluar dari host LingoGo."""
    client.get("/destinations/..%2F..%2Fevil/heritage?ui=id", headers=user)
    for url, _ in fake.calls:
        main.check_target(url)      # setiap tujuan yang dipanggil tetap sah
