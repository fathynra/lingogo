# LingoGo (aplikasi mobile)

Aplikasi React Native (Expo) untuk LingoGo. Wisatawan mencari kota, melihat frasa bahasa
daerahnya per kategori, lalu membuka panduan destinasi berisi sejarah tempat itu dan kelas
untuk belajar lebih lanjut.

## Menjalankan

```
npm install
cp .env.example .env      # isi bila perlu
npx expo start
npm test
```

Akun uji: `demo@lingogo.stei.site` / `demo123`.

## Build APK

```
eas build -p android --profile preview
```

URL API untuk APK diambil dari `eas.json` (profile `preview`, https). Isi juga
`EXPO_PUBLIC_HISTORY_API_KEY` dan `EXPO_PUBLIC_EDVANTA_API_KEY` di sana sebelum build,
kalau tidak panduan destinasi akan melaporkan `not_configured`.

## Struktur

```
src/
  config.js                 URL API sendiri, URL layanan integrasi, data kelompok mitra
  services/ApiService.js    semua pemanggilan jaringan
  utils/guide.js            penggabungan & penyaringan panduan untuk jalur langsung
  utils/validators.js       validasi form
  context/AuthContext.js    sesi login, pemulihan sesi, preferensi
  navigation/AppNavigator.js  stack (sebelum login) + tab (sesudah login)
  components/ui.js          tombol, input, kartu, loading, error, kosong, notifikasi sumber
  components/useAsync.js    pola memuat / gagal / berisi
  screens/                  7 layar
__tests__/                  47 tes Jest
```

## Layar dan navigasi

Sebelum login memakai stack, sesudah login memakai tab bawah dengan satu stack di
dalamnya.

| Layar | Isi | Form & validasi |
|---|---|---|
| Landing | Logo, tombol Masuk dan Daftar | – |
| Masuk | Email dan kata sandi | Email wajib & berformat benar, kata sandi wajib |
| Daftar | Nama, email, kata sandi | Nama maks. 100, email valid maks. 150, kata sandi 8–72 |
| Cari (tab) | Sapaan, pencarian kota, hasil dengan provinsi | Pencarian maks. 60 karakter |
| Frasa | Bahasa daerah kota, kategori buka-tutup, kartu frasa | – |
| Panduan destinasi (tab) | Sejarah dari History, kelas dari Edvanta | – |
| Pengaturan (tab) | Profil, pilihan bahasa, keluar dengan konfirmasi | – |

Kota yang dibuka disimpan sebagai `default_city` lewat `PATCH /users/me/preferences`,
sehingga tab Panduan punya destinasi tanpa harus memilih ulang.

## Integrasi kelompok lain

Panduan destinasi memakai satu endpoint per kelompok, tidak tumpang tindih:

| Kelompok | Endpoint | Dipakai untuk |
|---|---|---|
| TheHistoryOfIndonesia | `GET /api/public/events` | Peristiwa & tokoh sejarah di destinasi |
| Edvanta | `GET /api/classes` | Kelas untuk melanjutkan belajar |

Aplikasi punya **dua jalur** ke data itu, dan memilih sendiri:

1. **Lewat layanan integrasi LingoGo** (`EXPO_PUBLIC_INTEGRATION_URL`), kalau diisi.
   Penggabungan, penyaringan, dan cache dikerjakan di server.
2. **Langsung ke kedua kelompok**, kalau layanan integrasi kosong, mati, atau lambat
   lebih dari 6 detik. `src/utils/guide.js` mengerjakan penggabungan yang sama di sisi
   aplikasi, sehingga bentuk datanya identik dan layar tidak perlu tahu jalur mana yang
   terpakai. Jalur yang terpakai ditampilkan di bawah layar Panduan.

Penyaringan yang penting: hasil dari History disaring agar hanya menyisakan item yang
letaknya (`region`/`location`) di destinasi. Pencarian mereka juga mencocokkan deskripsi,
jadi tanpa ini "Kongres Pemuda II" di Jakarta ikut terbawa ke destinasi Surabaya karena
deskripsinya menyebut Surabaya.

## Penanganan kondisi

| Keadaan | Yang ditampilkan |
|---|---|
| Memuat | Indikator dengan keterangan |
| API LingoGo gagal | Layar gagal penuh dengan tombol Coba lagi |
| Kota tidak ada | Pesan dari server, bukan layar error |
| Kelompok lain mati | Kartu pemberitahuan di seksi itu saja, dengan tombol Coba lagi; seksi lain tetap terisi |
| Data dari cache basi | Baris halus "Data mungkin belum terbaru" |
| Kelompok lain hidup tapi kosong | "Belum ada catatan sejarah" / "Belum ada kelas", bukan pesan error |
| Jaringan putus | "Tidak dapat terhubung ke server" |

Aplikasi tidak pernah berhenti karena kelompok lain mati: frasa berasal dari layanan
sendiri dan selalu tampil.

## Pengujian

```
npm test
```

47 tes Jest, tanpa jaringan.

| Berkas | Yang diuji | Jumlah |
|---|---|---|
| `validators.test.js` | Validasi login, daftar, pencarian; batas 8–72 dan 100/150 karakter mengikuti backend | 10 |
| `guide.test.js` | Kata kunci kota/provinsi, penyaringan letak, urutan tahun, skor relevansi kelas, pesan dua bahasa | 12 |
| `ApiService.test.js` | Login, phrasebook, kota tidak ada, jaringan putus, logout; jalur integrasi, fallback ke jalur langsung, History mati, Edvanta menolak key, key kosong, kedua mitra mati, kata kunci saat `ui=en` | 14 |
| `screens.test.js` | Semua layar, navigator, App, komponen UI, dan AuthContext dapat dimuat | 11 |

### Tabel uji fungsional

| No | Skenario | Langkah | Hasil diharapkan | Hasil |
|---|---|---|---|---|
| 1 | Daftar akun baru | Isi nama, email, kata sandi ≥ 8 | Masuk otomatis ke tab Cari | |
| 2 | Daftar dengan kata sandi pendek | Isi kata sandi 5 karakter | Pesan "Kata sandi minimal 8 karakter", tidak ada permintaan ke server | |
| 3 | Masuk dengan sandi salah | Isi sandi keliru | Pesan dari server, tetap di layar Masuk | |
| 4 | Pulih sesi | Tutup lalu buka aplikasi | Langsung ke tab Cari tanpa login ulang | |
| 5 | Cari kota ada | Ketik "sura" | Surabaya dan Surakarta muncul dengan provinsinya | |
| 6 | Cari kota tidak ada | Ketik "london" | "Maaf, kota yang Anda cari tidak ada di database." | |
| 7 | Lihat frasa | Pilih Surabaya, buka kategori Salam | Kartu frasa: istilah daerah, pelafalan, arti | |
| 8 | Ganti bahasa kota | Pilih chip bahasa kedua | Frasa dimuat ulang dalam bahasa itu | |
| 9 | Panduan destinasi | Tekan "Lihat panduan destinasi" | Seksi sejarah dan seksi kelas terisi | |
| 10 | Kelompok lain mati | Matikan jaringan ke mitra | Kartu pemberitahuan di seksi itu, seksi lain tetap terisi, aplikasi tidak berhenti | |
| 11 | Ganti bahasa antarmuka | Pengaturan → English | Arti dan pelafalan berganti ke en | |
| 12 | Keluar | Pengaturan → Keluar → Keluar | Kembali ke Landing, sesi terhapus | |
