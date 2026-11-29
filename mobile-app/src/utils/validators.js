// Validasi form. Batasnya mengikuti skema backend supaya pengguna tidak kena 422.
// Pesan ikut bahasa antarmuka, sama seperti teks lain di aplikasi.
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

const MSG = {
  id: {
    emailWajib: 'Email wajib diisi',
    emailSalah: 'Format email tidak valid',
    emailPanjang: 'Email maksimal 150 karakter',
    sandiWajib: 'Kata sandi wajib diisi',
    sandiPendek: 'Kata sandi minimal 8 karakter',
    sandiPanjang: 'Kata sandi maksimal 72 karakter',
    namaWajib: 'Nama wajib diisi',
    namaPanjang: 'Nama maksimal 100 karakter',
    cariKosong: 'Masukkan nama kota',
    cariPanjang: 'Pencarian maksimal 60 karakter',
  },
  en: {
    emailWajib: 'Email is required',
    emailSalah: 'Invalid email format',
    emailPanjang: 'Email must be at most 150 characters',
    sandiWajib: 'Password is required',
    sandiPendek: 'Password must be at least 8 characters',
    sandiPanjang: 'Password must be at most 72 characters',
    namaWajib: 'Name is required',
    namaPanjang: 'Name must be at most 100 characters',
    cariKosong: 'Enter a city name',
    cariPanjang: 'Search must be at most 60 characters',
  },
};

const m = (ui, key) => (MSG[ui] || MSG.id)[key];

export function validateLogin({ email, password }, ui = 'id') {
  const errors = {};
  const mail = (email || '').trim();
  if (!mail) errors.email = m(ui, 'emailWajib');
  else if (!EMAIL_RE.test(mail)) errors.email = m(ui, 'emailSalah');
  if (!password) errors.password = m(ui, 'sandiWajib');
  return errors;
}

export function validateRegister({ name, email, password }, ui = 'id') {
  const errors = validateLogin({ email, password }, ui);
  const nama = (name || '').trim();
  if (!nama) errors.name = m(ui, 'namaWajib');
  else if (nama.length > 100) errors.name = m(ui, 'namaPanjang');
  if ((email || '').trim().length > 150) errors.email = m(ui, 'emailPanjang');
  if (password) {
    if (password.length < 8) errors.password = m(ui, 'sandiPendek');
    else if (password.length > 72) errors.password = m(ui, 'sandiPanjang');
  }
  return errors;
}

export function validateSearch(q, ui = 'id') {
  const text = (q || '').trim();
  if (!text) return m(ui, 'cariKosong');
  if (text.length > 60) return m(ui, 'cariPanjang');
  return null;
}

export const isValid = (errors) => Object.keys(errors).length === 0;
