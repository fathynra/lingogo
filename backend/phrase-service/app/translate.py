"""Terjemahan kalimat bebas ke bahasa daerah, memakai Gemini API.

Panggilan ke Google dilakukan dari service ini, bukan dari aplikasi. Dua alasannya:
jaringan tempat aplikasi dipakai belum tentu bisa menjangkau googleapis.com, dan API key
tidak perlu ikut tertanam di dalam APK yang dibagikan.
"""

import asyncio
import json
import time

import httpx
from fastapi import HTTPException

from . import config

BASE = "https://generativelanguage.googleapis.com/v1beta/models"

# Bentuk balasan dipaksa lewat responseSchema, jadi tidak perlu menebak teks bebas.
SCHEMA = {
    "type": "OBJECT",
    "properties": {
        "translation": {"type": "STRING"},
        "pronunciation": {"type": "STRING"},
        "back_translation": {"type": "STRING"},
        "note": {"type": "STRING"},
    },
    "required": ["translation", "pronunciation", "back_translation"],
}

MESSAGES = {
    "disabled": {
        "id": "Fitur terjemahan AI belum diaktifkan di server.",
        "en": "AI translation is not enabled on the server.",
    },
    "timeout": {
        "id": "Terjemahan terlalu lama, coba lagi.",
        "en": "The translation took too long, please try again.",
    },
    "upstream": {
        "id": "Layanan terjemahan sedang tidak dapat dihubungi.",
        "en": "The translation service cannot be reached right now.",
    },
    "quota": {
        "id": "Kuota terjemahan habis, coba lagi nanti.",
        "en": "Translation quota exhausted, please try again later.",
    },
    "empty": {
        "id": "Terjemahan tidak dapat dibuat untuk kalimat itu.",
        "en": "A translation could not be produced for that sentence.",
    },
    "busy": {
        "id": "Layanan terjemahan sedang sibuk, coba lagi sebentar.",
        "en": "The translation service is busy, please try again shortly.",
    },
    "model": {
        "id": "Model terjemahan tidak tersedia untuk kunci ini.",
        "en": "The translation model is not available for this API key.",
    },
}

# Tiga kegagalan yang bisa dipulihkan dengan mencoba model berikutnya:
#   404 - Google menutup model itu bagi proyek baru
#   503 - model terbaru sedang kebanjiran permintaan
#   429 - jatah harian model itu habis. Kuota tier gratis dihitung per model, bukan per
#         kunci, jadi model lain -- terutama varian lite -- biasanya masih punya jatah.
_RETRYABLE = (500, 503)
_RETIRED = (404,)
_EXHAUSTED = (429,)
_BACKOFF_SECONDS = 0.8

# Status upstream yang tidak boleh diteruskan apa adanya. 401/403 dari Google berarti
# API key server yang bermasalah, bukan sesi pengguna; meneruskannya akan membuat
# aplikasi mengira token pengguna kedaluwarsa lalu memaksa logout.
_UPSTREAM_FAILURE = 502


def _fail(code: str, ui: str, status: int = _UPSTREAM_FAILURE) -> HTTPException:
    msg = MESSAGES.get(code, MESSAGES["upstream"])
    return HTTPException(status, msg.get(ui) or msg["en"])


def _prompt(sentence: str, language, ui: str) -> str:
    target = f"{language.name} ({language.native_name})" if language.native_name else language.name
    source = "English" if ui == "en" else "Indonesian"
    speaker = "English" if ui == "en" else "Indonesian"
    return "\n".join([
        f"You translate short traveller phrases into {target}, a regional language of Indonesia.",
        f'The user writes in {source}. Translate this sentence: "{sentence}"',
        "",
        "Rules:",
        f'- "translation": the sentence in {target}, written in Latin script, polite register',
        "  suitable for a visitor speaking to a stranger.",
        f'- "pronunciation": a syllable-by-syllable guide for an {speaker} speaker, lowercase',
        '  with hyphens between syllables and the stressed syllable in capitals,',
        '  e.g. "su-GENG en-jing".',
        f'- "back_translation": what the translation literally means, in {source}.',
        '- "note": at most one short sentence, only if the phrase needs care about politeness',
        "  level or local custom. Leave it empty otherwise.",
        f'- Answer in {source} for "back_translation" and "note".',
        f"- If you are not confident the sentence can be rendered in {target}, still give the",
        '  closest natural phrasing and say so in "note".',
    ])


def _text_of(payload) -> str:
    parts = (payload or {}).get("candidates") or []
    if not parts:
        return ""
    content = (parts[0] or {}).get("content") or {}
    return "".join(p.get("text") or "" for p in content.get("parts") or []).strip()


async def translate(sentence: str, language, ui: str = "id") -> dict:
    """Satu kalimat -> terjemahan, pelafalan, arti balik, dan catatan opsional."""
    text = (sentence or "").strip()
    if not text:
        raise _fail("empty", ui, 422)
    if not config.GEMINI_API_KEY:
        raise _fail("disabled", ui, 503)

    body = {
        "contents": [{"role": "user", "parts": [{"text": _prompt(text, language, ui)}]}],
        "generationConfig": {
            "responseMimeType": "application/json",
            "responseSchema": SCHEMA,
            "temperature": 0.3,
        },
    }
    headers = {"x-goog-api-key": config.GEMINI_API_KEY, "Content-Type": "application/json"}
    models = config.gemini_models()

    res = None
    model_used = None
    last = "upstream"
    deadline = time.monotonic() + config.GEMINI_TOTAL_TIMEOUT
    async with httpx.AsyncClient(timeout=config.GEMINI_TIMEOUT) as client:
        for position, model in enumerate(models):
            remaining = deadline - time.monotonic()
            # Model pertama selalu dicoba; sisanya hanya bila anggaran waktu masih ada.
            if position and remaining <= 1:
                print(f"[translate] anggaran waktu habis setelah {position} model", flush=True)
                break
            try:
                res = await client.post(f"{BASE}/{model}:generateContent", json=body,
                                        headers=headers,
                                        timeout=min(config.GEMINI_TIMEOUT, max(remaining, 1.0)))
            except httpx.TimeoutException:
                # Model yang menggantung tidak boleh menghabisi permintaan: selama
                # anggaran total masih ada, model berikutnya masih layak dicoba.
                print(f"[translate] {model} tidak menjawab dalam batas waktu", flush=True)
                last = "timeout"
                continue
            except httpx.HTTPError:
                raise _fail("upstream", ui)

            if res.status_code < 400:
                model_used = model
                break

            print(f"[translate] {model} HTTP {res.status_code}: {res.text[:300]}", flush=True)
            if res.status_code in _EXHAUSTED:
                last = "quota"
            elif res.status_code in _RETRYABLE:
                last = "busy"
            elif res.status_code in _RETIRED:
                last = "model"
            else:
                raise _fail("upstream", ui)
            if position + 1 < len(models) and deadline - time.monotonic() > _BACKOFF_SECONDS:
                await asyncio.sleep(_BACKOFF_SECONDS)

    if model_used is None:
        status = {"busy": 503, "quota": 429, "timeout": 504}.get(last, _UPSTREAM_FAILURE)
        raise _fail(last, ui, status)

    try:
        raw = _text_of(res.json())
    except ValueError:
        raise _fail("upstream", ui)
    if not raw:
        raise _fail("empty", ui, 422)

    stripped = raw.removeprefix("```json").removeprefix("```").removesuffix("```").strip()
    try:
        parsed = json.loads(stripped)
    except ValueError:
        raise _fail("upstream", ui)
    if not isinstance(parsed, dict) or not str(parsed.get("translation") or "").strip():
        raise _fail("empty", ui, 422)

    def clean(key):
        value = str(parsed.get(key) or "").strip()
        return value or None

    return {
        "source": text,
        "model": model_used,
        "translation": str(parsed["translation"]).strip(),
        "pronunciation": clean("pronunciation"),
        "back_translation": clean("back_translation"),
        "note": clean("note"),
    }
