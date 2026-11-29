// Teks antarmuka. Bahasa mengikuti preferensi akun (ui_language), sama dengan bahasa
// yang dipakai untuk arti frasa, sehingga mengganti pilihan di Pengaturan mengubah
// seluruh isi aplikasi.
const STRINGS = {
  id: {
    tagline: 'Bahasa daerah Nusantara',
    masuk: 'Masuk',
    daftar: 'Daftar',
    nama: 'Nama',
    namaHint: 'Nama lengkap',
    email: 'Email',
    emailHint: 'nama@email.com',
    sandi: 'Kata sandi',
    sandiHint: '••••••••',
    sandiHintDaftar: 'Minimal 8 karakter',
    belumPunya: 'Belum punya akun?',
    sudahPunya: 'Sudah punya akun?',

    halo: 'Halo',
    mauKeMana: 'Mau ke kota mana?',
    cariHint: 'Cari kota atau kabupaten',
    kota: 'Kota',
    kabupaten: 'Kabupaten',
    mulaiCari: 'Ketik nama kota untuk melihat frasa bahasa daerahnya.',

    memuat: 'Memuat...',
    memuatFrasa: 'Memuat frasa...',
    menyusunPanduan: 'Menyiapkan bahan belajar...',
    gagalJudul: 'Tidak dapat memuat data',
    cobaLagi: 'Coba lagi',
    perkiraanBahasa: 'Frasa ditampilkan dalam bahasa terdekat yang tersedia.',
    belumAdaFrasa: 'Belum ada frasa',
    belumAdaFrasaPesan: 'Bahasa ini belum punya frasa di database.',

    lanjutBelajar: 'Lanjut belajar',
    sejarah: 'Jejak sejarah',
    kelas: 'Kelas',
    belumAdaSejarah: 'Belum ada catatan sejarah',
    belumAdaSejarahPesan: 'Destinasi ini belum punya peristiwa atau tokoh tercatat.',
    belumAdaKelas: 'Belum ada kelas',
    belumAdaKelasPesan: 'Belum ada kelas yang cocok untuk destinasi ini.',
    belumAdaDestinasi: 'Belum ada destinasi',
    belumAdaDestinasiPesan: 'Pilih kota dulu, lalu bahan belajarnya muncul di sini.',
    tokoh: 'Tokoh',
    peristiwa: 'Peristiwa',
    sesuaiDestinasi: 'sesuai destinasi',
    umum: 'Umum',
    belumTerbaru: 'Data mungkin belum terbaru.',
    sumberMati: 'Layanan sedang tidak tersedia.',

    pengaturan: 'Pengaturan',
    bahasa: 'Bahasa',
    keluar: 'Keluar',
    keluarTanya: 'Keluar dari akun?',
    batal: 'Batal',
    menyimpan: 'Menyimpan...',

    tabCari: 'Cari',
    tabBelajar: 'Belajar',
    tabPengaturan: 'Pengaturan',
  },

  en: {
    tagline: 'Regional languages of Nusantara',
    masuk: 'Sign in',
    daftar: 'Sign up',
    nama: 'Name',
    namaHint: 'Full name',
    email: 'Email',
    emailHint: 'name@email.com',
    sandi: 'Password',
    sandiHint: '••••••••',
    sandiHintDaftar: 'At least 8 characters',
    belumPunya: "Don't have an account?",
    sudahPunya: 'Already have an account?',

    halo: 'Hi',
    mauKeMana: 'Which city are you visiting?',
    cariHint: 'Search for a city or regency',
    kota: 'City',
    kabupaten: 'Regency',
    mulaiCari: 'Type a city name to see its regional phrases.',

    memuat: 'Loading...',
    memuatFrasa: 'Loading phrases...',
    menyusunPanduan: 'Preparing learning material...',
    gagalJudul: 'Could not load data',
    cobaLagi: 'Try again',
    perkiraanBahasa: 'Phrases are shown in the closest available language.',
    belumAdaFrasa: 'No phrases yet',
    belumAdaFrasaPesan: 'This language has no phrases in the database yet.',

    lanjutBelajar: 'Keep learning',
    sejarah: 'History around you',
    kelas: 'Classes',
    belumAdaSejarah: 'No historical records yet',
    belumAdaSejarahPesan: 'No events or figures are recorded for this destination.',
    belumAdaKelas: 'No classes yet',
    belumAdaKelasPesan: 'No classes match this destination yet.',
    belumAdaDestinasi: 'No destination yet',
    belumAdaDestinasiPesan: 'Pick a city first, then the material appears here.',
    tokoh: 'Figure',
    peristiwa: 'Event',
    sesuaiDestinasi: 'matches destination',
    umum: 'General',
    belumTerbaru: 'This data may be out of date.',
    sumberMati: 'The service is unavailable right now.',

    pengaturan: 'Settings',
    bahasa: 'Language',
    keluar: 'Sign out',
    keluarTanya: 'Sign out of your account?',
    batal: 'Cancel',
    menyimpan: 'Saving...',

    tabCari: 'Search',
    tabBelajar: 'Learn',
    tabPengaturan: 'Settings',
  },
};

export function t(ui, key) {
  const table = STRINGS[ui] || STRINGS.id;
  return table[key] ?? STRINGS.id[key] ?? key;
}

export const strings = STRINGS;
