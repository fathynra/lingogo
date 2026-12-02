"""Endpoint terjemahan AI. Gemini dipalsukan, jadi tes tidak butuh jaringan maupun kunci."""

import json

import httpx
import pytest

from app import config, translate as tr

URL = "/languages/jv_ID/translate"
BODY = {"sentence": "Berapa harga tiketnya?"}

ANSWER = {
    "translation": "Pinten regine tiket niki?",
    "pronunciation": "PIN-ten re-GI-ne TI-ket NI-ki",
    "back_translation": "Berapa harga tiket ini?",
    "note": "Bentuk ini sudah halus, cocok untuk orang yang belum dikenal.",
}


class FakeResponse:
    def __init__(self, status_code=200, payload=None, raw=None, text=None):
        self.status_code = status_code
        if raw is not None:
            payload = {"candidates": [{"content": {"parts": [{"text": raw}]}}]}
        self._payload = payload
        self.text = text if text is not None else json.dumps(payload or {})

    def json(self):
        if self._payload is None:
            raise ValueError("balasan bukan JSON")
        return self._payload


class FakeClient:
    """Menggantikan httpx.AsyncClient.

    `result` berlaku untuk semua model; `per_model` menimpanya untuk model tertentu,
    sehingga rantai model cadangan bisa diuji. `urls` merekam urutan pemanggilan.
    """

    result = None
    per_model = {}
    sent = None
    urls = []

    def __init__(self, *a, **kw):
        pass

    async def __aenter__(self):
        return self

    async def __aexit__(self, *a):
        return False

    async def post(self, url, json=None, headers=None, timeout=None):
        FakeClient.sent = {"url": url, "body": json, "headers": headers, "timeout": timeout}
        FakeClient.urls.append(url)
        model = url.rsplit("/", 1)[-1].split(":")[0]
        outcome = FakeClient.per_model.get(model, FakeClient.result)
        if isinstance(outcome, Exception):
            raise outcome
        return outcome


@pytest.fixture
def gemini(monkeypatch):
    """Kunci terpasang dan Gemini dipalsukan. Pemanggil mengatur balasannya."""
    monkeypatch.setattr(config, "GEMINI_API_KEY", "kunci-tes")
    monkeypatch.setattr(config, "GEMINI_MODEL", "gemini-3.8-flash")
    monkeypatch.setattr(config, "GEMINI_FALLBACK_RAW", "gemini-3.5-flash,gemini-flash-latest")
    monkeypatch.setattr(tr, "_BACKOFF_SECONDS", 0)      # tes tidak perlu menunggu
    monkeypatch.setattr(config, "GEMINI_TOTAL_TIMEOUT", 30)
    monkeypatch.setattr(tr.httpx, "AsyncClient", FakeClient)
    FakeClient.result = FakeResponse(raw=json.dumps(ANSWER))
    FakeClient.per_model = {}
    FakeClient.sent = None
    FakeClient.urls = []
    return FakeClient


def test_butuh_auth(client, gemini):
    assert client.post(URL, json=BODY).status_code == 401


def test_terjemahan_berhasil(client, user, gemini):
    r = client.post(URL, params={"ui": "id"}, json=BODY, headers=user)
    assert r.status_code == 200
    j = r.json()
    assert j["translation"] == ANSWER["translation"]
    assert j["pronunciation"] == ANSWER["pronunciation"]
    assert j["back_translation"] == ANSWER["back_translation"]
    assert j["note"] == ANSWER["note"]
    assert j["source"] == BODY["sentence"]
    assert j["language"]["code"] == "jv_ID"
    assert j["generated_by"] == "gemini-3.8-flash"


def test_permintaan_ke_gemini_benar(client, user, gemini):
    client.post(URL, params={"ui": "id"}, json=BODY, headers=user)
    sent = gemini.sent
    assert "gemini-3.8-flash:generateContent" in sent["url"]
    assert sent["headers"]["x-goog-api-key"] == "kunci-tes"
    cfg = sent["body"]["generationConfig"]
    assert cfg["responseMimeType"] == "application/json"
    assert cfg["responseSchema"]["required"] == ["translation", "pronunciation", "back_translation"]
    prompt = sent["body"]["contents"][0]["parts"][0]["text"]
    assert BODY["sentence"] in prompt and "Jawa" in prompt


def test_pagar_kode_dibersihkan(client, user, gemini):
    gemini.result = FakeResponse(raw="```json\n" + json.dumps(ANSWER) + "\n```")
    r = client.post(URL, json=BODY, headers=user)
    assert r.status_code == 200 and r.json()["translation"] == ANSWER["translation"]


def test_catatan_kosong_jadi_null(client, user, gemini):
    gemini.result = FakeResponse(raw=json.dumps({**ANSWER, "note": "  "}))
    assert client.post(URL, json=BODY, headers=user).json()["note"] is None


def test_fitur_mati_tanpa_kunci(client, user, monkeypatch):
    monkeypatch.setattr(config, "GEMINI_API_KEY", "")
    r = client.post(URL, params={"ui": "id"}, json=BODY, headers=user)
    assert r.status_code == 503 and "belum diaktifkan" in r.json()["detail"]


def test_kunci_server_ditolak_bukan_401(client, user, gemini):
    """403 dari Google soal kunci server, bukan sesi pengguna: jangan sampai app logout."""
    gemini.result = FakeResponse(status_code=403, payload={"error": {"message": "API key not valid"}})
    assert client.post(URL, json=BODY, headers=user).status_code == 502


def test_model_menggantung_jatuh_ke_cadangan(client, user, gemini):
    """Satu model yang tidak menjawab tidak boleh menghabisi permintaan."""
    gemini.per_model = {
        "gemini-3.8-flash": httpx.TimeoutException("kelamaan"),
        "gemini-3.5-flash": FakeResponse(raw=json.dumps(ANSWER)),
    }
    r = client.post(URL, json=BODY, headers=user)
    assert r.status_code == 200
    assert r.json()["generated_by"] == "gemini-3.5-flash"


def test_semua_model_menggantung(client, user, gemini):
    gemini.result = httpx.TimeoutException("kelamaan")
    r = client.post(URL, params={"ui": "id"}, json=BODY, headers=user)
    assert r.status_code == 504 and "terlalu lama" in r.json()["detail"]
    assert len(gemini.urls) == len(config.gemini_models())


def test_jaringan_server_putus(client, user, gemini):
    gemini.result = httpx.ConnectError("tidak bisa menghubungi")
    assert client.post(URL, json=BODY, headers=user).status_code == 502


def test_balasan_tanpa_kandidat(client, user, gemini):
    gemini.result = FakeResponse(payload={"candidates": []})
    assert client.post(URL, json=BODY, headers=user).status_code == 422


def test_balasan_bukan_json(client, user, gemini):
    gemini.result = FakeResponse(raw="maaf, saya tidak bisa")
    assert client.post(URL, json=BODY, headers=user).status_code == 502


def test_model_utama_sibuk_jatuh_ke_cadangan(client, user, gemini):
    """503 UNAVAILABLE dari Google bisa dipulihkan: model berikutnya dicoba."""
    gemini.per_model = {
        "gemini-3.8-flash": FakeResponse(status_code=503, payload={
            "error": {"message": "This model is currently experiencing high demand."}}),
        "gemini-3.5-flash": FakeResponse(raw=json.dumps(ANSWER)),
    }
    r = client.post(URL, params={"ui": "id"}, json=BODY, headers=user)
    assert r.status_code == 200
    assert r.json()["generated_by"] == "gemini-3.5-flash"
    assert len(gemini.urls) == 2


def test_model_utama_ditutup_jatuh_ke_cadangan(client, user, gemini):
    """404 'no longer available to new users' juga dilanjutkan ke model berikutnya."""
    gemini.per_model = {
        "gemini-3.8-flash": FakeResponse(status_code=404, payload={
            "error": {"message": "This model is no longer available to new users."}}),
        "gemini-3.5-flash": FakeResponse(raw=json.dumps(ANSWER)),
    }
    r = client.post(URL, json=BODY, headers=user)
    assert r.status_code == 200 and r.json()["generated_by"] == "gemini-3.5-flash"


def test_semua_model_sibuk(client, user, gemini):
    gemini.result = FakeResponse(status_code=503, payload={
        "error": {"message": "This model is currently experiencing high demand."}})
    r = client.post(URL, params={"ui": "id"}, json=BODY, headers=user)
    assert r.status_code == 503 and "sibuk" in r.json()["detail"]
    assert len(gemini.urls) == len(config.gemini_models())   # seluruh rantai dicoba


def test_semua_model_ditutup(client, user, gemini):
    gemini.result = FakeResponse(status_code=404, payload={
        "error": {"message": "This model is no longer available to new users."}})
    r = client.post(URL, params={"ui": "id"}, json=BODY, headers=user)
    assert r.status_code == 502 and "tidak tersedia" in r.json()["detail"]


def test_kuota_model_habis_jatuh_ke_cadangan(client, user, gemini):
    """Kuota tier gratis per model: jatah model lain masih bisa dipakai."""
    gemini.per_model = {
        "gemini-3.8-flash": FakeResponse(status_code=429, payload={
            "error": {"message": "You exceeded your current quota"}}),
        "gemini-3.5-flash": FakeResponse(raw=json.dumps(ANSWER)),
    }
    r = client.post(URL, json=BODY, headers=user)
    assert r.status_code == 200
    assert r.json()["generated_by"] == "gemini-3.5-flash"


def test_semua_kuota_habis(client, user, gemini):
    gemini.result = FakeResponse(status_code=429, payload={
        "error": {"message": "You exceeded your current quota"}})
    r = client.post(URL, params={"ui": "id"}, json=BODY, headers=user)
    assert r.status_code == 429 and "Kuota" in r.json()["detail"]
    assert len(gemini.urls) == len(config.gemini_models())   # seluruh rantai dicoba


def test_bahasa_tidak_ada(client, user, gemini):
    assert client.post("/languages/xx_XX/translate", json=BODY, headers=user).status_code == 404


def test_kalimat_kosong_dan_kepanjangan(client, user, gemini):
    assert client.post(URL, json={"sentence": ""}, headers=user).status_code == 422
    assert client.post(URL, json={"sentence": "a" * 201}, headers=user).status_code == 422


def test_anggaran_waktu_menghentikan_rantai(client, user, gemini, monkeypatch):
    """Tanpa batas total, lima model x batas per percobaan melewati batas tunggu gateway."""
    monkeypatch.setattr(config, "GEMINI_TOTAL_TIMEOUT", 0)
    gemini.result = FakeResponse(status_code=503, payload={
        "error": {"message": "This model is currently experiencing high demand."}})
    r = client.post(URL, params={"ui": "id"}, json=BODY, headers=user)
    assert r.status_code == 503
    assert len(gemini.urls) == 1        # berhenti setelah model pertama


def test_batas_tiap_percobaan_tidak_melewati_anggaran(client, user, gemini, monkeypatch):
    monkeypatch.setattr(config, "GEMINI_TIMEOUT", 12)
    monkeypatch.setattr(config, "GEMINI_TOTAL_TIMEOUT", 30)
    client.post(URL, json=BODY, headers=user)
    assert gemini.sent["timeout"] <= 12
