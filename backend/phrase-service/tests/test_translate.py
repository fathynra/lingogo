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
    """Menggantikan httpx.AsyncClient. Menyimpan permintaan terakhir untuk diperiksa."""

    result = None
    sent = None

    def __init__(self, *a, **kw):
        pass

    async def __aenter__(self):
        return self

    async def __aexit__(self, *a):
        return False

    async def post(self, url, json=None, headers=None):
        FakeClient.sent = {"url": url, "body": json, "headers": headers}
        if isinstance(FakeClient.result, Exception):
            raise FakeClient.result
        return FakeClient.result


@pytest.fixture
def gemini(monkeypatch):
    """Kunci terpasang dan Gemini dipalsukan. Pemanggil mengatur balasannya."""
    monkeypatch.setattr(config, "GEMINI_API_KEY", "kunci-tes")
    monkeypatch.setattr(config, "GEMINI_MODEL", "gemini-2.5-flash")
    monkeypatch.setattr(tr.httpx, "AsyncClient", FakeClient)
    FakeClient.result = FakeResponse(raw=json.dumps(ANSWER))
    FakeClient.sent = None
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
    assert j["generated_by"] == "gemini-2.5-flash"


def test_permintaan_ke_gemini_benar(client, user, gemini):
    client.post(URL, params={"ui": "id"}, json=BODY, headers=user)
    sent = gemini.sent
    assert "gemini-2.5-flash:generateContent" in sent["url"]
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


def test_kuota_habis(client, user, gemini):
    gemini.result = FakeResponse(status_code=429, payload={})
    r = client.post(URL, params={"ui": "id"}, json=BODY, headers=user)
    assert r.status_code == 429 and "Kuota" in r.json()["detail"]


def test_kunci_server_ditolak_bukan_401(client, user, gemini):
    """403 dari Google soal kunci server, bukan sesi pengguna: jangan sampai app logout."""
    gemini.result = FakeResponse(status_code=403, payload={"error": {"message": "API key not valid"}})
    assert client.post(URL, json=BODY, headers=user).status_code == 502


def test_timeout(client, user, gemini):
    gemini.result = httpx.TimeoutException("kelamaan")
    assert client.post(URL, json=BODY, headers=user).status_code == 504


def test_jaringan_server_putus(client, user, gemini):
    gemini.result = httpx.ConnectError("tidak bisa menghubungi")
    assert client.post(URL, json=BODY, headers=user).status_code == 502


def test_balasan_tanpa_kandidat(client, user, gemini):
    gemini.result = FakeResponse(payload={"candidates": []})
    assert client.post(URL, json=BODY, headers=user).status_code == 422


def test_balasan_bukan_json(client, user, gemini):
    gemini.result = FakeResponse(raw="maaf, saya tidak bisa")
    assert client.post(URL, json=BODY, headers=user).status_code == 502


def test_bahasa_tidak_ada(client, user, gemini):
    assert client.post("/languages/xx_XX/translate", json=BODY, headers=user).status_code == 404


def test_kalimat_kosong_dan_kepanjangan(client, user, gemini):
    assert client.post(URL, json={"sentence": ""}, headers=user).status_code == 422
    assert client.post(URL, json={"sentence": "a" * 201}, headers=user).status_code == 422
