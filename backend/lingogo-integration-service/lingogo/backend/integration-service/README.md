# LingoGo Integration Service

Layanan integrasi LingoGo (Tugas 3). Wisatawan memilih kota, lalu mendapat frasa bahasa
daerahnya, sejarah tempat itu, dan kelas untuk belajar lebih lanjut — satu layanan baru
dari tiga sumber.

Dijalankan **di luar STB** (laptop/VPS) sesuai aturan tugas, dan memanggil
`https://lingogo.stei.site/api` sebagai klien biasa.

> Service ini memakai API LingoGo versi 2 (`/cities`, `/cities/{code}/phrasebook`).
> Pastikan STB sudah menjalankan versi itu, bukan versi lama yang memakai `/destinations`.

## 1. Kesepakatan integrasi

Satu endpoint per kelompok, tidak tumpang tindih: History memasok tempat dan tokoh masa
lalu di destinasi, Edvanta memasok kelas untuk belajar setelahnya.

| | TheHistoryOfIndonesia | Edvanta |
|---|---|---|
| Base URL | `https://thehistoryofid.stei.site/api` | `https://edvanta.stei.site/api` |
| Endpoint dipakai | `GET /public/events` | `GET /classes` |
| Parameter | `keyword`, `kind`, `limit` (1–50) | `page`, `perPage` (≤100), `sort` |
| Auth | `X-API-Key` | `X-API-Key` |
| Bentuk balasan | `{ keyword, count, data[] }` | `{ items[] }` (PocketBase) |
| Dipakai di | `GET /destinations/{code}/heritage` | `GET /destinations/{code}/courses` |
| Batas mereka | Nginx 10 req/detik per IP, burst 20 | belum didokumentasikan |
| Pemanggilan kita | maks. 2 per permintaan, lalu cache 10 menit | maks. 1 per permintaan, lalu cache 10 menit |
| Dokumentasi | `https://thehistoryofid.stei.site/api/docs` | `README.pdf` repo Edvanta |
| Kontak | kelompok TheHistoryOfIndonesia (anggota Backend) | Johanes Sebastian Siddhadeza / Claudia Melati Krid |

Yang kita sediakan untuk mereka: API publik LingoGo (`/provinces`, `/cities`,
`/cities/{code}/phrasebook`, `/languages`, `/categories`, `/phrases`,
`/emergency-numbers`) dengan header `X-API-Key`, satu kunci per kelompok, plus akun uji.
Dokumentasi: `https://lingogo.stei.site/api/docs`.

### Cara data mereka dipakai

**Heritage.** Kode kota diubah dulu jadi nama kota dan nama provinsi lewat layanan
sendiri, karena kolom `region` di data mereka berisi nama provinsi dengan ejaan sama
seperti tabel `provinces` LingoGo (`Jawa Timur`, `DKI Jakarta`, …). Nama kota dicoba
dulu, nama provinsi jadi jaring aman. Hasilnya disaring supaya hanya menyisakan item yang
letaknya di destinasi — pencarian mereka juga mencocokkan deskripsi, jadi tanpa
penyaringan ini "Kongres Pemuda II" di Jakarta ikut terbawa ke destinasi Surabaya karena
deskripsinya menyebut Surabaya. Sisanya diurutkan menurut tahun.

**Courses.** Katalog kelas diberi skor terhadap bahasa daerah destinasi, nama
kota/provinsi, dan kata tema bahasa/budaya; judul dan kategori berbobot lebih tinggi dari
deskripsi. Kelas yang tidak cocok tetap dikembalikan dengan `matched: false`, kecuali
diminta `matched_only=true`.

### Ketahanan gangguan

| | |
|---|---|
| Timeout tiap panggilan | `UPSTREAM_TIMEOUT`, default 6 detik, tanpa retry |
| Cache segar | `CACHE_TTL`, default 10 menit |
| Cache basi, dipakai hanya saat upstream gagal | `CACHE_STALE_TTL`, default 24 jam |
| Saat mitra mati | HTTP tetap 200; bagian itu kosong, `source.available` false, `source.message` berisi pesan siap tampil sesuai `ui` |
| Isolasi | tiap bagian punya `source` sendiri, dan frasa milik sendiri selalu tampil |

## 2. Endpoint

Base URL lokal `http://localhost:8090`, Swagger UI di `/docs`.

Auth masuk sama dengan LingoGo: `X-API-Key: <kunci kelompok>` atau
`Authorization: Bearer <JWT dari POST /auth/login>`. Hanya `/health` yang terbuka.

| Method | Path | Keterangan |
|---|---|---|
| GET | `/health` | Status service + apakah tiap kunci sudah terisi |
| GET | `/partners` | Status hidup/mati kedua mitra. Untuk bukti integrasi dan banner di aplikasi |
| GET | `/destinations/{city_code}/heritage` | Query: `ui`, `kind=event\|figure`, `limit` (1–50) |
| GET | `/destinations/{city_code}/courses` | Query: `ui`, `limit` (1–50), `matched_only` |
| GET | `/destinations/{city_code}/guide` | Query: `ui`, `pron`, `phrases` (0–20), `heritage_limit`, `courses_limit` |

`city_code` adalah kode kota LingoGo (`3578` Surabaya, `3471` Yogyakarta, `5171`
Denpasar). Kota yang tidak ada menghasilkan 404 dengan pesan sama seperti layanan utama.

```bash
API=http://localhost:8090
KEY=<kunci kelompok>

curl -s $API/health
curl -s $API/partners?ui=id -H "X-API-Key: $KEY"
curl -s "$API/destinations/3578/heritage?ui=id&limit=5" -H "X-API-Key: $KEY"
curl -s "$API/destinations/3578/courses?matched_only=true" -H "X-API-Key: $KEY"
curl -s "$API/destinations/3578/guide?ui=id&phrases=5" -H "X-API-Key: $KEY"
```

Potongan `heritage`:

```json
{
  "destination": { "city_code": "3578", "city": "Surabaya", "type": "kota",
                   "province_code": "35", "province": "Jawa Timur",
                   "primary_language": { "code": "jv_ID", "name": "Jawa", "native_name": "Basa Jawa" } },
  "source": { "source": "thehistoryofid", "available": true, "degraded": false, "cached": false },
  "keywords": ["Surabaya", "Jawa Timur"],
  "count": 2,
  "items": [
    { "id": 9, "kind": "figure", "name": "Gajah Mada", "year": 1290, "year_end": 1364,
      "location": "Trowulan, Mojokerto", "region": "Jawa Timur", "coordinates": null,
      "chapters": [] }
  ]
}
```

Saat mitra mati, status tetap 200:

```json
{
  "source": { "source": "thehistoryofid", "available": false, "degraded": true,
              "error": "timeout",
              "message": "Layanan TheHistoryOfIndonesia tidak merespons tepat waktu." },
  "count": 0, "items": []
}
```

## 3. Menjalankan

```bash
cp .env.example .env     # isi semua nilai GANTI_...
docker compose up -d --build
curl http://localhost:8090/health
```

Tanpa Docker:

```bash
python -m venv .venv && source .venv/bin/activate
pip install -r requirements-dev.txt
set -a && source .env && set +a
uvicorn app.main:app --reload --port 8090
pytest                   # 20 tes, tidak butuh internet
```

Kunci di `LINGOGO_API_KEY` harus terdaftar di `API_KEYS` pada `.env` STB, mengikuti ejaan
nama yang sudah dipakai di sana:

```
API_KEYS=kelompokedvanta:<kunci>,kelompokhistory:<kunci>,kelompokintegration:<kunci>
```

Setelah menambahkannya di STB: `docker compose up -d` (phrase-service membaca `API_KEYS`
saat start).

Kalau ingin URL publik sendiri, buat Cloudflare Tunnel kedua dengan hostname
`lingogo-int.stei.site` → `http://integration-service:8000`, isi `TUNNEL_TOKEN`, lalu
`docker compose --profile tunnel up -d --build`.

## 4. Struktur

```
integration-service/
├─ app/main.py               seluruh service: env, auth, cache, upstream, relevansi, endpoint
├─ tests/test_integration.py 20 tes, upstream dipalsukan
└─ Dockerfile  docker-compose.yml  requirements.txt  requirements-dev.txt  .env.example
```
