# LingoGo — Dokumentasi Backend

**Tugas Besar II3160 Teknologi Sistem Terintegrasi × II3140 Pengembangan Aplikasi Web dan Mobile**
Sekolah Teknik Elektro dan Informatika, Institut Teknologi Bandung — Kelas K02

Disusun oleh Fathimah Nurhumaida Ramadhani (18223052) dan Azfar Arafi Shofyan (18224096).

| | |
|---|---|
| API publik | `https://lingogo.stei.site/api` |
| Dokumentasi interaktif | `https://lingogo.stei.site/api/docs` |
| Versi API | 2.0.0 |
| Versi aplikasi | 1.0.0 (versionCode 1) |
| Repositori | `https://github.com/fathynra/lingogo` |

---

## 1. Deskripsi sistem

LingoGo adalah phrasebook bahasa daerah untuk wisatawan di Indonesia. Pengguna mencari
kota tujuan, lalu aplikasi menampilkan bahasa daerah yang dipakai di kota itu beserta
frasa sehari-hari yang dikelompokkan per kategori. Setiap frasa memuat tiga hal: istilah
dalam bahasa daerah, panduan cara membacanya, dan artinya.

Masalah yang dijawab: wisatawan biasanya hanya singgah sebentar, sehingga belajar bahasa
daerah secara menyeluruh tidak realistis, padahal interaksi sederhana seperti menyapa,
memesan makanan, dan menanyakan arah tetap diperlukan.

### Lingkup data

| Entitas | Jumlah | Sumber |
|---|---|---|
| Provinsi | 38 | `database/provinces.csv` |
| Kota / kabupaten | 514 | `database/cities.csv` |
| Bahasa daerah | 28 | `database/languages.csv` |
| Kategori frasa | 7 | `database/categories.csv` |
| Frasa | 30 | `database/phrases.csv` |
| Panduan pelafalan | 30 × 2 gaya | `database/phrases_pronunciation_{en,id}.csv` |
| Nomor darurat | 5 | `database/emergency_numbers.csv` |

Seluruh data berasal dari berkas CSV yang disemai ke SQLite saat service dijalankan.
Karena itu basis data frasa dapat dibangun ulang kapan saja tanpa kehilangan apa pun.

---

## 2. Arsitektur

Tiga container di belakang satu gateway, dijalankan dengan Docker Compose di Set Top Box.

```
                    Internet
                       |
         Cloudflare  (lingogo.stei.site)
                       |
              cloudflared (systemd di host STB)
                       |
                 localhost:80
                       |
            +----------------------+
            |   gateway (Nginx)    |   routing, rate limit, CORS
            +----------+-----------+
                       |
          +------------+------------+
          |                         |
  +---------------+        +----------------+
  | phrase-service|        |  user-service  |
  |  FastAPI      |        |  FastAPI       |
  |  SQLite       |        |  SQLite        |
  |  data frasa   |        |  akun & sesi   |
  +---------------+        +----------------+
```

### Pembagian tanggung jawab

**phrase-service** menyimpan dan menyajikan seluruh data wilayah, bahasa, dan frasa.
Tidak menyimpan data pengguna sama sekali.

**user-service** menangani registrasi, autentikasi JWT, pencabutan token saat keluar, dan
preferensi pengguna. Tidak mengetahui apa pun tentang frasa.

**gateway** adalah Nginx yang meneruskan permintaan ke service yang tepat, menerapkan
pembatasan laju, dan menyeragamkan penanganan galat. Hanya gateway yang terbuka ke luar.

Pemisahan ini mengikuti batas domain: data frasa bersifat publik dan hanya-baca bagi
pengguna biasa, sedangkan data akun bersifat pribadi dan sering berubah. Keduanya punya
pola beban dan siklus hidup berbeda, sehingga layak berdiri sebagai service terpisah.

### Teknologi

| Komponen | Teknologi |
|---|---|
| Service | Python 3.12, FastAPI, Uvicorn |
| Basis data | SQLite (berkas, satu per service) |
| Gateway | Nginx 1.28 alpine |
| Autentikasi | JWT HS256 (PyJWT), bcrypt untuk kata sandi |
| Kontainerisasi | Docker Compose |
| Akses publik | Cloudflare Tunnel |

---

## 3. Autentikasi dan otorisasi

Dua cara masuk, keduanya diterima di endpoint yang sama.

**JWT** untuk pengguna aplikasi. Didapat dari `POST /api/auth/login`, dikirim sebagai
`Authorization: Bearer <token>`. Masa berlaku 7 hari. Token yang sudah di-logout dicabut
dan ditolak walaupun belum kedaluwarsa.

**X-API-Key** untuk kelompok lain yang memanggil antar-server. Satu kunci per kelompok,
didaftarkan di variabel `API_KEYS` dengan format `nama:kunci` dipisah koma.

Peran `admin` hanya diperlukan untuk satu endpoint, yaitu mengubah teks terjemahan.

Endpoint yang terbuka tanpa autentikasi: `/api/health` dan `/api/docs`.

---

## 4. Referensi API

Base URL `https://lingogo.stei.site/api`. Semua balasan JSON UTF-8.

### Parameter yang sering dipakai

| Parameter | Nilai | Arti |
|---|---|---|
| `ui` | `id` \| `en` | Bahasa untuk nama wilayah dan arti frasa |
| `pron` | `id` \| `en` | Gaya panduan pelafalan; pembaca Indonesia memakai `id` |
| `lang` | mis. `jv_ID` | Memaksa bahasa daerah tertentu |
| `q` | teks | Kata kunci pencarian kota |
| `limit`, `offset` | angka | Penomoran halaman |

### Akun — user-service

| Method | Path | Keterangan |
|---|---|---|
| POST | `/auth/register` | Daftar akun baru, mengembalikan 201 |
| POST | `/auth/login` | Masuk, mengembalikan JWT |
| POST | `/auth/logout` | Keluar, token dicabut, mengembalikan 204 |
| GET | `/auth/me` | Data akun beserta preferensi |
| GET | `/users/me/preferences` | Lihat preferensi |
| PATCH | `/users/me/preferences` | Ubah bahasa UI, gaya pelafalan, bahasa daerah, kota |

Batas masukan: nama ≤ 100 karakter, email ≤ 150 karakter, kata sandi 8–72 karakter,
`default_city` empat angka.

### Wilayah dan bahasa — phrase-service

| Method | Path | Keterangan |
|---|---|---|
| GET | `/provinces` | Daftar provinsi beserta bahasa daerahnya |
| GET | `/provinces/{code}` | Detail satu provinsi |
| GET | `/provinces/{code}/cities` | Kota di satu provinsi |
| GET | `/cities?q=` | Cari kota, atau daftar semua bila `q` kosong |
| GET | `/cities/{code}` | Detail kota: provinsi dan bahasa daerahnya |
| GET | `/languages` | Daftar bahasa daerah |
| GET | `/languages/{code}` | Detail satu bahasa |
| GET | `/emergency-numbers` | Nomor darurat nasional |

### Frasa — phrase-service

| Method | Path | Keterangan |
|---|---|---|
| GET | `/cities/{code}/phrasebook` | **Alur utama.** Kota → frasa per kategori dalam bahasa daerahnya |
| GET | `/languages/{code}/phrasebook` | Seluruh frasa satu bahasa per kategori |
| GET | `/categories` | Daftar kategori |
| GET | `/phrases` | Daftar frasa datar, berhalaman |
| GET | `/phrases/{key}` | Satu frasa |
| PUT | `/phrases/{key}/translations/{lang}` | Ubah terjemahan — hanya admin |

### Terjemahan AI — phrase-service

| Method | Path | Keterangan |
|---|---|---|
| POST | `/languages/{code}/translate` | Terjemahkan kalimat bebas ke bahasa daerah `code` |

Frasa bawaan hanya mencakup kalimat yang sudah disiapkan. Endpoint ini melengkapinya:
pengguna menulis kalimatnya sendiri, lalu Gemini menerjemahkannya ke bahasa daerah kota
yang sedang dibuka. Balasannya berisi terjemahan, panduan pelafalan, arti harfiah untuk
memeriksa maknanya, dan catatan kesopanan bila perlu.

Yang memanggil Google adalah service ini, bukan aplikasi. Dua alasannya:

- Jaringan tempat aplikasi dipakai belum tentu dapat menjangkau `googleapis.com`. Saat
  pengujian, panggilan langsung dari perangkat gagal sementara panggilan dari STB pada
  jaringan yang sama berhasil; penyebab di sisi perangkat tidak pernah dipastikan. Dengan
  panggilan dipindah ke server, hal itu tidak lagi menentukan apakah fitur ini jalan.
- API key tidak perlu ikut tertanam di dalam APK. Variabel `EXPO_PUBLIC_*` pada Expo
  disalin ke dalam bundle JavaScript, sehingga kunci yang dipakai aplikasi dapat dibaca
  siapa pun yang memegang APK-nya.

Nama model diambil dari `GEMINI_MODEL`, bukan ditulis di kode, karena Google menutup
model lamanya bagi proyek baru. Dua kegagalan nyata yang kami temui saat pengujian
keduanya bersifat sementara atau bisa dialihkan:

| Jawaban Google | Arti | Penanganan |
|---|---|---|
| `404` + "no longer available to new users" | Model ditutup untuk proyek baru | Model cadangan berikutnya dicoba |
| `503` UNAVAILABLE + "experiencing high demand" | Model terbaru kebanjiran permintaan | Model cadangan berikutnya dicoba |
| Tidak menjawab dalam `GEMINI_TIMEOUT` | Model menggantung | Model cadangan berikutnya dicoba, selama anggaran total masih ada |
| `429` | Jatah harian model itu habis | Model cadangan berikutnya dicoba |

Daftar model yang dicoba adalah `GEMINI_MODEL` lalu `GEMINI_FALLBACK_MODELS` secara
berurutan, dengan jeda singkat di antaranya. Rantai bawaannya menaruh model `-lite` di depan
dan model unggulan di belakang. Itu keputusan berdasarkan pengukuran, bukan selera: saat
pengujian di STB, `gemini-3.8-flash` dan `gemini-3.5-flash` masing-masing menggantung
sampai batas 12 detik, sementara `gemini-3.5-flash-lite` menjawab dalam sekitar 2 detik
dengan hasil yang memadai untuk frasa pendek — lengkap dengan ragam Krama yang benar dan
panduan pelafalannya. Dengan urutan lama, satu terjemahan memakan 26 detik; dengan lite
di depan, sekitar 2 detik. Model unggulan tetap dicoba bila lite gagal.
Kuota tier gratis Gemini dihitung **per model**, bukan per kunci, jadi `429` pada satu
model tidak berarti model lain ikut habis — varian `-lite` umumnya berjatah lebih besar.
Karena itu `429` pun dilanjutkan ke model berikutnya, dan baru dilaporkan sebagai kuota
habis bila seluruh rantai menolak. Bila seluruh rantai menjawab `503`, yang jenuh adalah
kapasitas tier itu sendiri dan tidak ada konfigurasi yang bisa mengakalinya. Yang dilaporkan di `generated_by` adalah
model yang benar-benar menjawab, bukan yang diminta, sehingga terlihat bila yang terpakai
adalah cadangan. Daftar model yang melayani `generateContent` untuk sebuah kunci bisa
dilihat lewat `GET /v1beta/models`; perlu dicatat bahwa daftar itu dapat memuat model yang
sudah ditutup, jadi keberadaannya di daftar bukan jaminan.

Waktunya dibatasi di tiga tingkat, dan ketiganya harus berurutan dari kecil ke besar:
`GEMINI_TIMEOUT` (12 detik) membatasi satu percobaan ke satu model, `GEMINI_TOTAL_TIMEOUT`
(30 detik) membatasi seluruh rantai, dan `proxy_read_timeout` endpoint ini di gateway
(50 detik) menjadi jaring terakhir — endpoint lain memakai 15 detik. Tanpa batas total,
lima model dikali batas per percobaan bisa melewati batas tunggu gateway dan Cloudflare,
sehingga pengguna hanya melihat galat timeout yang tidak menjelaskan apa pun.

Bila `GEMINI_API_KEY` kosong, endpoint ini menjawab `503` dan seluruh endpoint lain tetap
berjalan normal. Galat dari Google tidak diteruskan apa adanya: `401`/`403` dari Google
berarti kunci server yang bermasalah, bukan sesi pengguna, jadi keduanya dipetakan ke
`502` agar aplikasi tidak salah menyimpulkan tokennya kedaluwarsa lalu memaksa logout.

### Contoh

```bash
API=https://lingogo.stei.site/api
KEY=<kunci kelompok Anda>

curl -s "$API/health"
curl -s "$API/cities?q=surabaya&ui=id" -H "X-API-Key: $KEY"
curl -s "$API/cities/3578/phrasebook?ui=id&pron=id" -H "X-API-Key: $KEY"
```

Potongan balasan `phrasebook`:

```json
{
  "language": { "code": "jv_ID", "name": "Jawa", "native_name": "Basa Jawa" },
  "city": { "code": "3578", "name": "Surabaya", "type": "kota" },
  "categories": [
    {
      "code": "greeting", "name": "Salam", "phrase_count": 3,
      "phrases": [
        {
          "key": "greet_hello",
          "text": "Sugeng enjing",
          "pronunciation": { "style": "id", "guide": "su-geng en-jing" },
          "meaning": { "lang": "id", "text": "Selamat pagi" }
        }
      ]
    }
  ]
}
```

### Penanganan galat

Seluruh galat memakai bentuk `{"detail": "..."}` dengan pesan yang siap ditampilkan ke
pengguna akhir, mengikuti bahasa pada parameter `ui`.

| Kode | Arti |
|---|---|
| 401 | Tidak ada kredensial, API key salah, atau token kedaluwarsa |
| 403 | Butuh peran admin |
| 404 | Data tidak ada — mis. "Maaf, kota yang Anda cari tidak ada di database." |
| 422 | Masukan tidak sesuai batas |
| 429 | Melewati batas laju |
| 502 | Service di belakang gateway tidak terjangkau |

### Pembatasan laju

Diterapkan di Nginx per alamat IP:

| Jalur | Laju | Burst |
|---|---|---|
| `/api/auth/` | 1 permintaan/detik | 10 |
| Jalur lain | 20 permintaan/detik | 40 |

Ukuran badan permintaan dibatasi 16 KB.

---

## 5. Integrasi lintas kelompok

LingoGo memakai **satu endpoint dari masing-masing dua kelompok**, dipilih agar tidak
tumpang tindih: TheHistoryOfIndonesia memasok tempat dan tokoh masa lalu di destinasi,
Edvanta memasok kelas untuk belajar setelahnya.

| | TheHistoryOfIndonesia | Edvanta |
|---|---|---|
| Base URL | `https://kiwi.stei.site/api` | `https://edvanta.stei.site/api` |
| Endpoint | `GET /public/events`, `GET /public/learning-path` | `GET /classes`, `GET /lessons`, `GET /quizzes` |
| Parameter | `keyword`, `kind`, `limit` (1–50) | `page`, `perPage` (≤100), `sort` |
| Autentikasi | `X-API-Key` | `X-API-Key` |
| Bentuk balasan | `{ keyword, count, data[] }` | `{ items[] }` |
| Dipakai untuk | Jejak sejarah dan materi belajar destinasi | Rekomendasi kelas dan isinya |
| Batas mereka | 10 permintaan/detik per IP | belum didokumentasikan |
| Pemanggilan kami | maks. 3 per permintaan, cache 10 menit | maks. 2 per permintaan, cache 10 menit |

Sebaliknya, LingoGo menyediakan seluruh API publiknya untuk kedua kelompok dengan header
`X-API-Key`, satu kunci per kelompok, beserta akun uji.

### Cara data mereka dipakai

Kode kota LingoGo diterjemahkan lebih dulu menjadi nama kota dan nama provinsi versi
Indonesia, karena kolom `region` pada data TheHistoryOfIndonesia berisi nama provinsi
dengan ejaan yang sama seperti tabel `provinces` LingoGo. Nama kota dicoba terlebih
dahulu, nama provinsi menjadi jaring pengaman.

Hasil dari mereka kemudian **disaring menurut letak**, hanya kolom `region` dan
`location`. Penyaringan ini perlu karena pencarian mereka juga mencocokkan deskripsi:
tanpa penyaringan, "Kongres Pemuda II" yang berlokasi di Jakarta ikut terbawa ke
destinasi Surabaya hanya karena deskripsinya menyebut Surabaya. Sisanya diurutkan
menurut tahun.

Data sejarah mereka hanya mencakup 16 provinsi, sedangkan LingoGo punya 38. Agar tiap
destinasi tetap punya bahan belajar, materi dari `/public/learning-path` dipilih
bertingkat: bab yang terkait provinsi itu, lalu bab sewilayah menurut kata kunci yang
memang ada di data mereka, lalu sejarah nasional. Tingkat yang terpakai dikembalikan
sebagai `scope` sehingga aplikasi dapat menyatakan dengan jujur ketika materinya bukan
khusus daerah tersebut. Dengan cara ini 14 provinsi mendapat materi tingkat provinsi, 23
tingkat wilayah, dan satu provinsi tingkat nasional.

Katalog kelas Edvanta diberi skor terhadap bahasa daerah destinasi, nama kota dan
provinsi, serta kata bertema bahasa dan budaya. Judul dan kategori berbobot lebih tinggi
daripada deskripsi. Kelas yang tidak cocok tetap dikembalikan dengan penanda
`matched: false` agar daftar tidak pernah kosong.

### Layanan integrasi

Penggabungan dikerjakan oleh `integration-service`, sebuah service FastAPI terpisah yang
**tidak dijalankan di STB** sesuai aturan tugas. Dokumentasinya ada pada
`backend/integration-service/README.txt`.

### Ketahanan terhadap gangguan

| Mekanisme | Nilai |
|---|---|
| Batas waktu tiap panggilan keluar | 6 detik, tanpa percobaan ulang beruntun |
| Cache segar | 10 menit |
| Cache basi, dipakai hanya saat upstream gagal | 24 jam |
| Saat mitra mati | HTTP tetap 200; bagian itu kosong disertai pesan siap tampil |
| Isolasi | tiap sumber membawa status sendiri, satu mati tidak mengosongkan yang lain |

Aplikasi mobile menambah satu lapis lagi: bila layanan integrasi tidak terjangkau, ia
memanggil kedua kelompok secara langsung dengan logika penggabungan yang sama. Frasa
berasal dari layanan sendiri sehingga selalu tampil apa pun keadaan mitra.

---

## 6. Deployment di Set Top Box

### Menjalankan

```bash
git clone https://github.com/fathynra/lingogo.git
cd lingogo/backend
cp .env.example .env        # isi seluruh nilai
docker compose up -d --build
sh scripts/smoke-test.sh
```

Folder `database/` harus berada sejajar dengan `backend/`, karena phrase-service
membacanya saat penyemaian dan akan berhenti bila tidak ditemukan.

### Variabel lingkungan

| Variabel | Keterangan |
|---|---|
| `JWT_SECRET` | Harus sama untuk kedua service |
| `JWT_EXPIRE_MINUTES` | Masa berlaku token, bawaan 10080 (7 hari) |
| `API_KEYS` | `nama:kunci` dipisah koma, satu per kelompok |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD` | Akun admin, dibuat saat start bila belum ada |
| `DEMO_EMAIL`, `DEMO_PASSWORD` | Akun uji untuk penilai dan kelompok lain |
| `GATEWAY_PORT` | Port gateway di host. **Harus 80 di STB**; 8080 hanya untuk uji di laptop |
| `TUNNEL_TOKEN` | Hanya dipakai bila tunnel dijalankan sebagai container |
| `BCRYPT_ROUNDS` | Biaya kerja bcrypt, bawaan 12 (anjuran OWASP) |
| `GEMINI_API_KEY` | Kunci Gemini untuk endpoint terjemahan; kosong = fitur itu mati |
| `GEMINI_MODEL` | Model utama, bawaan `gemini-3.8-flash` |
| `GEMINI_FALLBACK_MODELS` | Model cadangan dipisah koma, dicoba berurutan |
| `GEMINI_TIMEOUT` | Batas satu percobaan ke satu model dalam detik, bawaan 12 |
| `GEMINI_TOTAL_TIMEOUT` | Batas seluruh rantai model dalam detik, bawaan 30 |

Berkas `.env` tidak pernah dimasukkan ke repositori.

### Akses publik

Cloudflared dipasang sebagai service systemd di host STB, bukan sebagai container.
Konfigurasi ingress dari dashboard mengarahkan `lingogo.stei.site/api/*` ke
`http://localhost:80`, sehingga `GATEWAY_PORT` harus bernilai 80.

Nilai lain menghasilkan gejala yang menyesatkan: seluruh container sehat, `docker compose
ps` bersih, `curl` ke port lokal berhasil, tetapi domain publik membalas 502 karena
cloudflared tidak menemukan apa pun di port 80. Gejala itu baru muncul saat container
gateway dibuat ulang, bukan saat `.env` diubah, sehingga penyebabnya mudah tertukar
dengan perubahan lain yang dikerjakan bersamaan. Karena itu `scripts/deploy.sh` berhenti
lebih awal bila `GATEWAY_PORT` bukan 80.

Hanya boleh ada satu cloudflared aktif untuk satu token. Bila dua connector hidup
bersamaan, Cloudflare membagi lalu lintas ke keduanya, dan karena tiap host memiliki
berkas `users.db` sendiri, sesi pengguna menjadi tidak konsisten.

Tersedia juga profil `tunnel` di `docker-compose.yml` untuk menjalankan cloudflared
sebagai container, dipakai di mesin yang tidak memasangnya di host. Container itu memakai
`network_mode: "service:gateway"` agar ikut namespace jaringan gateway, sehingga ingress
yang menunjuk ke `http://localhost:80` sampai ke nginx. Tanpa itu, `localhost` adalah
milik container cloudflared sendiri, tidak ada apa pun di port 80, dan Cloudflare
menjawab error 1033.

### Ketahanan setelah mati listrik

```bash
systemctl is-enabled cloudflared     # harus enabled
systemctl is-enabled docker          # harus enabled
```

Seluruh container memakai `restart: unless-stopped`, sehingga hidup kembali dengan
sendirinya setelah daemon Docker berjalan.

### Pencadangan

`scripts/backup.sh` menyalin kedua berkas SQLite. Hanya `users.db` yang benar-benar
berharga; `phrases.db` dibangun ulang dari CSV setiap kali versi skema berubah.

---

## 7. Kelayakan menjalankan di Set Top Box

Keputusan menjalankan sistem ini di STB diambil atas dasar berikut.

### Batas sumber daya yang ditetapkan sendiri

Setiap container diberi pagu memori dan CPU di `docker-compose.yml`, sehingga satu
service yang bermasalah tidak dapat menghabiskan sumber daya STB.

| Service | Memori | CPU |
|---|---|---|
| phrase-service | 160 MB | 0,50 |
| user-service | 128 MB | 0,50 |
| gateway | 64 MB | 0,25 |
| **Total** | **352 MB** | **1,25** |

### Karakteristik beban

Tidak ada server basis data terpisah; SQLite berjalan di dalam proses dan membaca berkas
lokal. Data yang disemai kecil: 514 kota dan 30 frasa. Tidak ada berkas media di sisi
server — ikon, splash, dan seluruh aset gambar dibundel di dalam APK, sehingga lalu
lintas ke STB hanya berupa JSON berukuran kecil.

### Pembatasan di sisi masuk

Nginx membatasi 20 permintaan per detik per IP untuk jalur umum dan 1 per detik untuk
jalur autentikasi yang memakai bcrypt. Pembatasan ini melindungi STB dari lonjakan yang
melampaui kapasitasnya, termasuk dari percobaan masuk beruntun.

### Pemeriksaan kesehatan

Tiap service memiliki `HEALTHCHECK`, dan gateway menyediakan `/api/health/*` sehingga
kondisi tiap service dapat diperiksa dari luar tanpa akses SSH.

---

## 8. Keamanan dan kualitas kode

Analisis statis dijalankan dengan SonarQube Cloud pada repositori ini. Dua belas temuan
yang muncul pada pemindaian 5 Desember 2026 ditangani seperti berikut.

| Berkas | Temuan | Penanganan |
|---|---|---|
| `user-service/app/main.py` | Parameter bcrypt lemah (`rounds=10`) | Naik ke 12, dapat diatur lewat `BCRYPT_ROUNDS` |
| `user-service/app/schemas.py` | Regex email berpotensi backtracking super-linear | Titik dikeluarkan dari kelas karakter tiap label domain |
| `integration-service/app/main.py` | API traversal lewat permintaan HTTP di `fetch_json()` | Tujuan diperiksa terhadap daftar host mitra; redirect tidak diikuti; segmen dari pengguna di-`quote` |
| `tools/export_docs.py` | Menulis ke direktori yang dapat ditulis siapa saja (`/tmp`) | Direktori sementara milik proses, dihapus setelah selesai |
| `gateway/docs/index.html` (2 temuan) | Aset CDN tanpa atribut `integrity` | Aset Swagger UI 5.36.0 disajikan sendiri, bukan dari CDN |
| 3 × `Dockerfile` (6 temuan) | Dependensi tanpa penguncian versi, dan tanpa `--only-binary :all:` | `requirements.lock` dengan versi dan hash terkunci, dipasang memakai `--require-hashes --only-binary :all:` |

Dua peringatan analisis — versi Python tidak ditetapkan dan `sonar.tests` belum
dikonfigurasi — ditangani lewat `sonar-project.properties` di akar repositori.

### Penguncian dependensi

`requirements.txt` tetap menjadi sumber yang dibaca manusia; `requirements.lock`
diturunkan darinya dan memuat seluruh dependensi termasuk turunannya, lengkap dengan
hash tiap roda. Hash untuk aarch64 dan x86_64 dicantumkan berdampingan, sehingga satu
berkas yang sama sah dipakai baik di STB maupun di laptop. Cara membuatnya ulang
tercantum sebagai komentar di dalam berkas lock itu sendiri.

Pemasangan memakai `--require-hashes`, yang menolak berkas yang hashnya tidak cocok,
dan `--only-binary :all:`, yang mencegah pip menjalankan `setup.py` dari paket sumber.

### Catatan biaya bcrypt

Menaikkan biaya kerja dari 10 ke 12 membuat satu hash kira-kira empat kali lebih lambat
— sekitar 65 ms menjadi 267 ms pada prosesor x86. STB memakai CPU ARM yang jauh lebih
lamban, jadi dampaknya pada waktu login perlu diukur setelah penerapan. Bila terasa
berat, `BCRYPT_ROUNDS` dapat diturunkan tanpa mengubah kode dan tanpa membuat hash lama
menjadi tidak sah, karena bcrypt menyimpan biayanya di dalam hash.

### Dokumentasi tanpa CDN

Aset Swagger UI kini berada di `gateway/docs/` dan disajikan nginx di bawah
`/api/docs/`. Selain menghapus temuan integritas, ini membuat halaman `/api/docs`
tetap terbuka di jaringan yang memblokir unpkg.

## 9. Pengujian

| Lingkup | Jumlah | Perkakas |
|---|---|---|
| phrase-service | 51 | pytest |
| user-service | 8 | pytest |
| integration-service | 33 | pytest |
| Aplikasi mobile | 83 | Jest |
| **Total** | **167** | |

Seluruh pengujian berjalan tanpa jaringan: pemanggilan ke kelompok lain dipalsukan,
sehingga perilaku saat mitra mati dapat diuji secara pasti, bukan secara kebetulan.

Menjalankan:

```bash
cd backend/phrase-service && pytest
cd backend/user-service && pytest
cd backend/integration-service && pytest
cd mobile-app && npm test
```

Uji asap terhadap sistem yang sedang berjalan:

```bash
BASE=https://lingogo.stei.site API_KEY=<kunci> \
DEMO_EMAIL=demo@lingogo.stei.site DEMO_PASSWORD=<sandi> \
sh backend/scripts/smoke-test.sh
```

---

## 10. Struktur repositori

```
lingogo/
├─ database/                   CSV sumber data
├─ backend/
│  ├─ phrase-service/          FastAPI: wilayah, bahasa, frasa
│  ├─ user-service/            FastAPI: akun, JWT, preferensi
│  ├─ gateway/                 Nginx: routing, rate limit, CORS
│  ├─ integration-service/     Layanan integrasi (dijalankan di luar STB)
│  ├─ scripts/                 deploy, backup, smoke-test, gen-secrets
│  ├─ tools/export_docs.py     Membuat openapi.yaml dan koleksi Postman
│  ├─ docker-compose.yml
│  └─ api.http                 Kumpulan permintaan untuk REST Client
├─ sonar-project.properties    Konfigurasi analisis statis
└─ mobile-app/                 Aplikasi React Native (Expo)
```

Tiap service memuat `requirements.txt` sebagai daftar yang dibaca manusia dan
`requirements.lock` sebagai kunci versi beserta hashnya. `gateway/docs/` memuat
`openapi.yaml` dan aset Swagger UI yang disajikan sendiri.

Folder `mobile-app/` tidak diikutsertakan ke repositori, sehingga kunci API di
`mobile-app/.env` dan `eas.json` tidak pernah ter-commit.
