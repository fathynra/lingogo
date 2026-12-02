LingoGo Integration Service

Layanan integrasi LingoGo (Tugas 3). Wisatawan memilih kota, lalu mendapat
frasa bahasa daerahnya, sejarah tempat itu, dan kelas untuk belajar lebih
lanjut — satu layanan baru dari tiga sumber.

Dijalankan di luar STB (laptop/VPS) sesuai aturan tugas, dan memanggil
https://lingogo.stei.site/api sebagai klien biasa.

  Service ini memakai API LingoGo versi 2 (/cities,
  /cities/{code}/phrasebook). Pastikan STB sudah menjalankan versi itu, bukan
  versi lama yang memakai /destinations.

1. Kesepakatan integrasi

Satu endpoint per kelompok, tidak tumpang tindih: History memasok tempat dan
tokoh masa lalu di destinasi, Edvanta memasok kelas untuk belajar setelahnya.

TheHistoryOfIndonesia

  ------------------ -------------------------------------------------
  Base URL           https://kiwi.stei.site/api
  Endpoint dipakai   GET /public/events
  Parameter          keyword, kind, limit (1-50)
  Auth               X-API-Key
  Bentuk balasan     { keyword, count, data[] }
  Dipakai di         GET /destinations/{code}/heritage
  Batas mereka       Nginx 10 req/detik per IP, burst 20
  Pemanggilan kita   maks. 2 per permintaan, lalu cache 10 menit
  Dokumentasi        https://kiwi.stei.site/api/docs
  Kontak             kelompok TheHistoryOfIndonesia, anggota Backend
  ------------------ -------------------------------------------------

Edvanta

  ------------------ ---------------------------------------------------
  Base URL           https://edvanta.stei.site/api
  Endpoint dipakai   GET /classes
  Parameter          page, perPage (maks. 100), sort
  Auth               X-API-Key
  Bentuk balasan     { items[] }, bergaya PocketBase
  Dipakai di         GET /destinations/{code}/courses
  Batas mereka       belum didokumentasikan
  Pemanggilan kita   maks. 1 per permintaan, lalu cache 10 menit
  Dokumentasi        README.pdf pada repo Edvanta
  Kontak             Johanes Sebastian Siddhadeza, Claudia Melati Krid
  ------------------ ---------------------------------------------------

Yang kita sediakan untuk mereka: API publik LingoGo (/provinces, /cities,
/cities/{code}/phrasebook, /languages, /categories, /phrases,
/emergency-numbers) dengan header X-API-Key, satu kunci per kelompok, plus
akun uji. Dokumentasi: https://lingogo.stei.site/api/docs.

Cara data mereka dipakai

Materi tiap daerah. Data TheHistoryOfIndonesia hanya mencakup 16 provinsi,
sedangkan LingoGo punya 38. Supaya tiap destinasi tetap punya bahan belajar,
pemilihan materi dari /public/learning-path dilakukan bertingkat, dan tingkat
yang terpakai dikembalikan sebagai scope:

  -----------------------------------------------------------------------------
  scope                     Dasar pemilihan           Cakupan
  ------------------------- ------------------------- -------------------------
  provinsi                  Bab yang dirujuk          14 provinsi
                            peristiwa setempat, atau  
                            menyebut nama provinsinya 

  wilayah                   Kata kunci pulau atau     23 provinsi
                            kaitan sejarah, mis.      
                            irian untuk Papua         

  nasional                  Bab bertema proklamasi    1 provinsi, Nusa Tenggara
                            dan kemerdekaan           Barat
  -----------------------------------------------------------------------------

Kata kunci wilayahnya diambil dari isi seed-data mereka, bukan dikarang: irian
muncul di bab Demokrasi Terpimpin lewat Trikora, timor di bab Orde Baru dan
Reformasi, kutai di bab Kutai dan Tarumanegara. Aplikasi menampilkan
keterangan berbeda untuk tiap scope, jadi pengguna tahu kapan materinya bukan
khusus daerah itu.

Heritage. Kode kota diubah dulu jadi nama kota dan nama provinsi lewat layanan
sendiri, karena kolom region di data mereka berisi nama provinsi dengan ejaan
sama seperti tabel provinces LingoGo (Jawa Timur, DKI Jakarta, …). Nama kota
dicoba dulu, nama provinsi jadi jaring aman. Hasilnya disaring supaya hanya
menyisakan item yang letaknya di destinasi — pencarian mereka juga mencocokkan
deskripsi, jadi tanpa penyaringan ini “Kongres Pemuda II” di Jakarta ikut
terbawa ke destinasi Surabaya karena deskripsinya menyebut Surabaya. Sisanya
diurutkan menurut tahun.

Courses. Katalog kelas diberi skor terhadap bahasa daerah destinasi, nama
kota/provinsi, dan kata tema bahasa/budaya; judul dan kategori berbobot lebih
tinggi dari deskripsi. Kelas yang tidak cocok tetap dikembalikan dengan
matched: false, kecuali diminta matched_only=true.

Ketahanan gangguan

-   Timeout tiap panggilan keluar: UPSTREAM_TIMEOUT, bawaan 6 detik, tanpa
    retry.
-   Cache segar: CACHE_TTL, bawaan 10 menit.
-   Cache basi, dipakai hanya saat upstream gagal: CACHE_STALE_TTL, bawaan 24
    jam.
-   Saat mitra mati, HTTP tetap 200. Bagian itu kosong, source.available
    bernilai false, dan source.message berisi pesan siap tampil sesuai ui.
-   Tiap bagian membawa source sendiri, jadi satu mitra mati tidak
    mengosongkan bagian yang lain.

2. Endpoint

Base URL lokal http://localhost:8090, Swagger UI di /docs.

Auth masuk sama dengan LingoGo: X-API-Key: <kunci kelompok> atau
Authorization: Bearer <JWT dari POST /auth/login>. Hanya /health yang terbuka.

  ---------------------------------------------------------------------------------------
  Path                                Sumber                    Keterangan
  ----------------------------------- ------------------------- -------------------------
  GET /health                         –                         Status service dan
                                                                kesiapan tiap kunci

  GET /partners                       kedua mitra               Status hidup/mati tiap
                                                                mitra

  GET /destinations/{code}/heritage   History                   Peristiwa dan tokoh di
                                                                destinasi

  GET /destinations/{code}/courses    Edvanta                   Kelas yang relevan

  GET /destinations/{code}/guide      ketiganya                 Gabungan frasa, sejarah,
                                                                kelas
  ---------------------------------------------------------------------------------------

Parameter: heritage menerima ui, kind (event atau figure), dan limit 1-50.
courses menerima ui, limit 1-50, dan matched_only. guide menerima ui, pron,
phrases 0-20, heritage_limit, dan courses_limit.

city_code adalah kode kota LingoGo (3578 Surabaya, 3471 Yogyakarta, 5171
Denpasar). Kota yang tidak ada menghasilkan 404 dengan pesan sama seperti
layanan utama.

    API=http://localhost:8090
    KEY=<kunci kelompok>

    curl -s $API/health
    curl -s $API/partners?ui=id -H "X-API-Key: $KEY"
    curl -s "$API/destinations/3578/heritage?ui=id&limit=5" -H "X-API-Key: $KEY"
    curl -s "$API/destinations/3578/courses?matched_only=true" -H "X-API-Key: $KEY"
    curl -s "$API/destinations/3578/guide?ui=id&phrases=5" -H "X-API-Key: $KEY"

Potongan heritage:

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

Saat mitra mati, status tetap 200:

    {
      "source": { "source": "thehistoryofid", "available": false, "degraded": true,
                  "error": "timeout",
                  "message": "Layanan TheHistoryOfIndonesia tidak merespons tepat waktu." },
      "count": 0, "items": []
    }

3. Menjalankan

    cp .env.example .env     # isi semua nilai GANTI_...
    docker compose up -d --build
    curl http://localhost:8090/health

Dokumen tugas mengizinkan layanan ini dijalankan sebagai program lokal, jadi
Docker tidak wajib. Berkas .env di folder ini dimuat sendiri oleh aplikasinya,
sehingga tidak perlu mengekspor variabelnya lebih dulu. Nilai yang sudah ada
di environment tidak ditimpa, jadi di Docker nilai dari Compose tetap menang.

Tanpa Docker, di Linux atau macOS:

    python -m venv .venv && source .venv/bin/activate
    pip install -r requirements-dev.txt
    uvicorn app.main:app --reload --port 8090
    pytest                   # 28 tes, tidak butuh internet

Tanpa Docker, di Windows (PowerShell):

    python -m venv .venv
    .\.venv\Scripts\Activate.ps1
    pip install -r requirements.txt
    python -m uvicorn app.main:app --host 0.0.0.0 --port 8090

--host 0.0.0.0 wajib bila aplikasi mobile di HP perlu memanggilnya: tanpa itu
uvicorn hanya menerima koneksi dari komputer itu sendiri. Windows Firewall
juga memblokir koneksi masuk ke port itu, jadi izinkan sekali dari PowerShell
sebagai Administrator:

    New-NetFirewallRule -DisplayName "LingoGo integrasi 8090" -Direction Inbound `
      -Protocol TCP -LocalPort 8090 -Action Allow -Profile Private

Lalu isi EXPO_PUBLIC_INTEGRATION_URL di mobile-app/.env dengan IP laptop di
jaringan itu, bukan localhost, karena HP perlu menjangkau laptop.

Jendela PowerShell itu harus tetap terbuka selama layanan dipakai. Untuk
memastikan .env benar-benar terbaca: $env:HISTORY_API_KEY harus menampilkan
kuncinya.

Kunci di LINGOGO_API_KEY harus terdaftar di API_KEYS pada .env STB, mengikuti
ejaan nama yang sudah dipakai di sana:

    API_KEYS=kelompokedvanta:<kunci>,kelompokhistory:<kunci>,kelompokintegration:<kunci>

Setelah menambahkannya di STB: docker compose up -d (phrase-service membaca
API_KEYS saat start).

Kalau ingin URL publik sendiri, buat Cloudflare Tunnel kedua dengan hostname
lingogo-int.stei.site → http://integration-service:8000, isi TUNNEL_TOKEN,
lalu docker compose --profile tunnel up -d --build.

4. Struktur

    integration-service/
    ├─ app/main.py               seluruh service: env, auth, cache, upstream, relevansi, endpoint
    ├─ tests/test_integration.py 28 tes, upstream dipalsukan
    └─ Dockerfile  docker-compose.yml  requirements.txt  requirements-dev.txt  .env.example
