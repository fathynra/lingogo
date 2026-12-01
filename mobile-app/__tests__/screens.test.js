// Uji asap: setiap layar, navigator, dan App bisa dimuat tanpa galat impor.
// Menangkap salah ketik nama berkas, impor melingkar, dan ekspor yang hilang —
// kesalahan yang di Expo baru terlihat saat aplikasi dijalankan.

const modules = {
  App: () => require('../App'),
  AppNavigator: () => require('../src/navigation/AppNavigator'),
  LandingScreen: () => require('../src/screens/LandingScreen'),
  LoginScreen: () => require('../src/screens/LoginScreen'),
  RegisterScreen: () => require('../src/screens/RegisterScreen'),
  SearchCityScreen: () => require('../src/screens/SearchCityScreen'),
  PhrasebookScreen: () => require('../src/screens/PhrasebookScreen'),
  LearnScreen: () => require('../src/screens/LearnScreen'),
  ClassScreen: () => require('../src/screens/ClassScreen'),
  TranslateBar: () => require('../src/components/TranslateBar'),
  SettingsScreen: () => require('../src/screens/SettingsScreen'),
};

describe('semua layar dapat dimuat', () => {
  Object.entries(modules).forEach(([name, load]) => {
    test(name, () => {
      const mod = load();
      expect(typeof mod.default).toBe('function');
    });
  });
});

test('komponen UI bersama tersedia', () => {
  const ui = require('../src/components/ui');
  ['GradientButton', 'HeroButton', 'SoftButton', 'Input', 'Card', 'Loading', 'ErrorState', 'EmptyState', 'SourceNotice', 'HeaderChip', 'Segmented', 'Avatar', 'Screen', 'GreenHeader', 'RoundIcon']
    .forEach((name) => expect(typeof ui[name]).toBe('function'));
});

test('AuthContext mengekspor provider dan hook', () => {
  const auth = require('../src/context/AuthContext');
  expect(typeof auth.AuthProvider).toBe('function');
  expect(typeof auth.useAuth).toBe('function');
});
