# LingoGo (aplikasi mobile)

Aplikasi React Native (Expo) untuk LingoGo. Wisatawan mencari kota, melihat frasa bahasa
daerahnya per kategori, lalu melanjutkan belajar lewat sejarah tempat itu dan kelas yang
relevan.

Tampilan mengikuti berkas Figma LingoGo: gradien hijau dengan cap air peta Nusantara,
kepala layar bersudut membulat, dan dua tab di bawah.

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

URL API dan kunci kelompok mitra untuk APK diambil dari `eas.json` (profile `preview`).

## Struktur

```
assets/map-nusantara.png    peta Nusantara dari Figma, dipakai sebagai cap air
src/
  config.js                 URL API sendiri, URL layanan integrasi, data kelompok mitra
  i18n.js                   seluruh teks antarmuka dalam id dan en
  theme.js                  warna, gradien, radius — diambil dari Figma
  services/ApiService.js    semua pemanggilan jaringan
  utils/guide.js            penggabungan & penyaringan bahan belajar untuk jalur langsung
  utils/validators.js       validasi form, pesannya ikut bahasa
  context/AuthContext.js    sesi login, pemulihan sesi, preferensi
  navigation/AppNavigator.js  stack (sebelum login) + tab (sesudah login)
  components/ui.js          kepala hijau, tombol, input, kartu, keadaan kosong/gagal
  components/useAsync.js    pola memuat / gagal / berisi
  screens/                  7 layar
__tests__/                  52 tes Jest
```

## Layar dan navigasi

Sebelum login memakai stack. Sesudah login ada tiga tab — Cari, Belajar, Pengaturan —
dengan satu stack di dalam tab Cari.

| Layar | Isi | Form & validasi |
|---|---|---|
| Landing | Logo bercincin emas di atas peta Nusantara, tombol Masuk dan Daftar | – |
| Masuk | Email dan kata sandi | Email wajib & berformat benar, kata sandi wajib |
| Daftar | Nama, email, kata sandi | Nama maks. 100, email valid maks. 150, kata sandi 8–72 |
| Cari (tab) | Sapaan, kolom pencarian di dalam kepala hijau, hasil dengan provinsi | Pencarian maks. 60 karakter |
| Frasa | Chip bahasa daerah, kategori buka-tutup bertitik warna, kartu frasa | – |
| Belajar (tab) | Jejak sejarah dan kelas untuk destinasi terakhir, atau untuk kota yang dibuka dari layar Frasa | – |
| Pengaturan (tab) | Profil, pilihan bahasa, keluar dengan konfirmasi | – |

Kota yang dibuka disimpan sebagai `default_city` lewat `PATCH /users/me/preferences`,
jadi tab Belajar tahu destinasi terakhir tanpa harus memilih ulang.

## Bahasa

Satu pilihan di Pengaturan mengubah **seluruh** isi aplikasi: teks antarmuka dari
`src/i18n.js`, pesan validasi form, arti frasa, panduan pelafalan, dan nama provinsi —
karena pilihan itu disimpan sebagai `ui_language` dan `pron_style`, lalu ikut dikirim
sebagai parameter `ui` dan `pron` ke setiap permintaan API.

## Integrasi kelompok lain

Tab Belajar memakai satu endpoint per kelompok, tidak tumpang tindih:

| Kelompok | Endpoint | Dipakai untuk |
|---|---|---|
| TheHistoryOfIndonesia | `GET /api/public/events` | Peristiwa & tokoh sejarah di destinasi |
| Edvanta | `GET /api/classes` | Kelas untuk melanjutkan belajar |

Aplikasi punya **dua jalur** ke data itu dan memilih sendiri:

1. **Lewat layanan integrasi LingoGo** (`EXPO_PUBLIC_INTEGRATION_URL`), kalau diisi.
   Penggabungan, penyaringan, dan cache dikerjakan di server.
2. **Langsung ke kedua kelompok**, kalau layanan integrasi kosong, mati, atau lebih
   lambat dari 6 detik. `src/utils/guide.js` mengerjakan penggabungan yang sama di sisi
   aplikasi, sehingga bentuk datanya identik dan layar tidak perlu tahu jalur mana yang
   terpakai.

Penyaringan yang penting: hasil dari History disaring agar hanya menyisakan item yang
letaknya (`region`/`location`) di destinasi. Pencarian mereka juga mencocokkan deskripsi,
jadi tanpa ini "Kongres Pemuda II" di Jakarta ikut terbawa ke destinasi Surabaya karena
deskripsinya menyebut Surabaya.

## Penanganan kondisi

| Keadaan | Yang ditampilkan |
|---|---|
| Memuat | Indikator dengan keterangan |
| API LingoGo gagal | Layar gagal penuh dengan tombol Coba lagi |
| Kota tidak ada | Lingkaran mint berisi ikon cari dan pesan dari server |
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

52 tes Jest, tanpa jaringan.

| Berkas | Yang diuji | Jumlah |
|---|---|---|
| `validators.test.js` | Validasi login, daftar, pencarian; batas mengikuti backend; pesan dua bahasa; kelengkapan dan keterpakaian seluruh teks i18n | 15 |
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
| 9 | Lanjut belajar | Tekan tombol di bawah daftar kategori, atau buka tab Belajar | Seksi sejarah dan seksi kelas terisi | |
| 10 | Kelompok lain mati | Matikan jaringan ke mitra | Kartu pemberitahuan di seksi itu, seksi lain tetap terisi, aplikasi tidak berhenti | |
| 11 | Ganti bahasa antarmuka | Pengaturan → English | Seluruh teks, label tab, arti, dan pelafalan berganti ke Inggris | |
| 12 | Keluar | Pengaturan → Keluar → Keluar | Kembali ke Landing, sesi terhapus | |
