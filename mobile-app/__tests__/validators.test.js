import {
  isValid, validateLogin, validateRegister, validateSearch,
} from '../src/utils/validators';

describe('validateLogin', () => {
  test('email dan kata sandi wajib', () => {
    const e = validateLogin({ email: '', password: '' });
    expect(e.email).toBe('Email wajib diisi');
    expect(e.password).toBe('Kata sandi wajib diisi');
    expect(isValid(e)).toBe(false);
  });

  test('format email diperiksa', () => {
    expect(validateLogin({ email: 'bukan-email', password: 'x' }).email)
      .toBe('Format email tidak valid');
  });

  test('email dengan spasi di tepi tetap diterima', () => {
    expect(isValid(validateLogin({ email: '  a@b.co  ', password: 'x' }))).toBe(true);
  });
});

describe('validateRegister', () => {
  test('kata sandi minimal 8 karakter, mengikuti batas backend', () => {
    expect(validateRegister({ name: 'Mart', email: 'a@b.co', password: 'pendek' }).password)
      .toBe('Kata sandi minimal 8 karakter');
  });

  test('kata sandi maksimal 72 karakter, mengikuti batas bcrypt', () => {
    expect(validateRegister({ name: 'Mart', email: 'a@b.co', password: 'x'.repeat(73) }).password)
      .toBe('Kata sandi maksimal 72 karakter');
  });

  test('nama maksimal 100 karakter', () => {
    expect(validateRegister({ name: 'x'.repeat(101), email: 'a@b.co', password: 'delapan8' }).name)
      .toBe('Nama maksimal 100 karakter');
  });

  test('form yang benar lolos', () => {
    expect(isValid(validateRegister({ name: 'Mart', email: 'a@b.co', password: 'delapan8' })))
      .toBe(true);
  });
});

describe('validateSearch', () => {
  test('kosong ditolak', () => expect(validateSearch('   ')).toBe('Masukkan nama kota'));
  test('lebih dari 60 karakter ditolak', () => expect(validateSearch('a'.repeat(61))).toBeTruthy());
  test('nama kota biasa diterima', () => expect(validateSearch('surabaya')).toBeNull());
});
