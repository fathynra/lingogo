// Warna diambil langsung dari berkas Figma LingoGo.
export const colors = {
  green900: '#064E3B',   // hijau tua, ujung atas gradien
  green700: '#0C7C58',
  green600: '#0E8E62',
  green500: '#15A66F',   // zamrud, ujung bawah gradien
  gold: '#E8B84A',       // cincin logo

  bg: '#F4F8F4',
  card: '#FFFFFF',
  border: '#E7EEEA',

  text: '#064E3B',       // judul
  ink: '#1F2A26',        // teks biasa
  muted: '#6B7F76',

  mint: '#E3F5EC',       // kategori terbuka, lingkaran keadaan kosong
  mintBorder: '#9AD9C0',
  segment: '#DDE8E1',    // wadah pilihan bahasa, ikon tab nonaktif

  dangerBg: '#FDECEC',
  danger: '#D64545',

  onGreen: '#FFFFFF',
  onGreenSoft: 'rgba(255,255,255,0.82)',
  chipIdle: 'rgba(255,255,255,0.22)',
};

export const gradient = {
  header: [colors.green900, colors.green500],
  button: [colors.green700, colors.green500],
  start: { x: 0, y: 0 },
  end: { x: 1, y: 1 },
};

export const radius = {
  sm: 10, md: 14, lg: 16, header: 28, pill: 999,
};

// Warna titik kategori, berputar sesuai urutan kategori.
export const dotColors = ['#15A66F', '#0E9BA6', '#E8B84A', '#8DC63F', '#0C7C58', '#3BA7D6', '#C9752A'];

export const type = {
  hero: { fontSize: 34, fontWeight: '800', color: colors.onGreen },
  headerTitle: { fontSize: 28, fontWeight: '800', color: colors.onGreen },
  headerSub: { fontSize: 14, color: colors.onGreenSoft },
  title: { fontSize: 22, fontWeight: '800', color: colors.text },
  section: { fontSize: 16, fontWeight: '700', color: colors.ink },
  body: { fontSize: 15, color: colors.ink },
  label: { fontSize: 13, color: colors.muted },
  small: { fontSize: 13, color: colors.muted },

  // Kartu frasa
  phrase: { fontSize: 20, fontWeight: '800', color: colors.text },
  pron: { fontSize: 12.5, color: colors.muted },
  meaning: { fontSize: 15, color: colors.green600, fontWeight: '600' },
};
