// Alamat API. Saat build APK nilainya datang dari eas.json (profile preview).
export const API_URL =
  process.env.EXPO_PUBLIC_API_URL || 'https://lingogo.stei.site/api';

// Layanan integrasi kami (Tugas 3). Dijalankan di luar STB, jadi belum tentu hidup.
// Kosong = app langsung memakai jalur langsung ke kelompok lain.
export const INTEGRATION_URL = process.env.EXPO_PUBLIC_INTEGRATION_URL || '';

// Jalur langsung: dipakai kalau layanan integrasi tidak terjangkau, supaya panduan
// destinasi tetap terisi. Satu endpoint per kelompok, sama seperti yang dipakai
// layanan integrasi.
export const PARTNERS = {
  history: {
    source: 'thehistoryofid',
    name: 'TheHistoryOfIndonesia',
    baseUrl: 'https://thehistoryofid.stei.site/api',
    path: '/public/events',
    apiKey: process.env.EXPO_PUBLIC_HISTORY_API_KEY || '',
  },
  edvanta: {
    source: 'edvanta',
    name: 'Edvanta',
    baseUrl: 'https://edvanta.stei.site/api',
    path: '/classes',
    apiKey: process.env.EXPO_PUBLIC_EDVANTA_API_KEY || '',
  },
};

export const TIMEOUT_MS = 15000;
// Layanan integrasi diberi waktu lebih pendek: kalau lambat, lebih baik cepat
// pindah ke jalur langsung daripada membuat pengguna menunggu dua kali.
export const INTEGRATION_TIMEOUT_MS = 6000;

// --- Terjemahan AI (Gemini) ---
// Model tidak berjalan di perangkat maupun di STB; aplikasi hanya memanggil API-nya.
// Kosongkan kuncinya untuk mematikan fitur: barnya tidak akan muncul.
export const GEMINI_API_KEY = process.env.EXPO_PUBLIC_GEMINI_API_KEY || '';
export const GEMINI_MODEL = process.env.EXPO_PUBLIC_GEMINI_MODEL || 'gemini-2.5-flash';
export const GEMINI_TIMEOUT_MS = 25000;
