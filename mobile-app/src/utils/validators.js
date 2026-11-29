// Validasi form. Batasnya mengikuti skema backend supaya pengguna tidak kena 422.
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export function validateLogin({ email, password }) {
  const errors = {};
  const mail = (email || '').trim();
  if (!mail) errors.email = 'Email wajib diisi';
  else if (!EMAIL_RE.test(mail)) errors.email = 'Format email tidak valid';
  if (!password) errors.password = 'Kata sandi wajib diisi';
  return errors;
}

export function validateRegister({ name, email, password }) {
  const errors = validateLogin({ email, password });
  const nama = (name || '').trim();
  if (!nama) errors.name = 'Nama wajib diisi';
  else if (nama.length > 100) errors.name = 'Nama maksimal 100 karakter';
  if ((email || '').trim().length > 150) errors.email = 'Email maksimal 150 karakter';
  if (password) {
    if (password.length < 8) errors.password = 'Kata sandi minimal 8 karakter';
    else if (password.length > 72) errors.password = 'Kata sandi maksimal 72 karakter';
  }
  return errors;
}

export function validateSearch(q) {
  const text = (q || '').trim();
  if (!text) return 'Masukkan nama kota';
  if (text.length > 60) return 'Pencarian maksimal 60 karakter';
  return null;
}

export const isValid = (errors) => Object.keys(errors).length === 0;
