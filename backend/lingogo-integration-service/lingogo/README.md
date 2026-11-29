# LingoGo

Phrasebook bahasa daerah untuk wisatawan di Indonesia. Pengguna mencari kota, lalu aplikasi menampilkan bahasa daerah kota itu beserta frasa sehari-hari per kategori. Setiap frasa berisi istilah daerah, cara baca, dan artinya.

Tugas TST × PWAM, kelas K02. API publik: **https://lingogo.stei.site/api**

## Isi repo

| Folder | Isi | Tempat jalan |
|---|---|---|
| `database/` | CSV: provinsi, kota, bahasa daerah, frasa, pelafalan, nomor darurat | – |
| `backend/phrase-service`, `backend/user-service`, `backend/gateway` | Microservice inti + gateway Nginx | STB, Docker Compose |
| `backend/integration-service` | Layanan integrasi (Tugas 3) | di luar STB, laptop/VPS |

## Integrasi lintas kelompok

Satu endpoint per kelompok mitra, keduanya tidak tumpang tindih:

| Kelompok | Endpoint yang dipakai | Untuk |
|---|---|---|
| TheHistoryOfIndonesia | `GET /public/events` (`X-API-Key`) | Peristiwa & tokoh sejarah di destinasi yang dipilih |
| Edvanta | `GET /classes` (`X-API-Key`) | Kelas untuk melanjutkan belajar bahasa/budaya destinasi |

Keduanya digabung dengan frasa milik sendiri jadi satu layanan baru, Panduan Destinasi
(`GET /destinations/{city_code}/guide`). Kesepakatan tertulis, batas pemanggilan, kontak,
dan cara menjalankan ada di
[`backend/integration-service/README.md`](backend/integration-service/README.md).

Untuk kelompok lain, LingoGo menyediakan seluruh API publiknya dengan header `X-API-Key`,
satu kunci per kelompok, plus akun uji. Dokumentasi: `https://lingogo.stei.site/api/docs`.
