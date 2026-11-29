// Palet LingoGo: jade sebagai warna utama, emas sebagai aksen, latar krem hangat.
export const colors = {
  primary: '#0E6E62',
  primaryDark: '#0A524A',
  primarySoft: '#E3F0ED',
  accent: '#C9A227',
  bg: '#FBF8F3',
  card: '#FFFFFF',
  border: '#E6E0D6',
  text: '#1C2B2A',
  muted: '#6B7C79',
  error: '#B3261E',
  errorSoft: '#FBE9E7',
  warnSoft: '#FDF3DC',
};

export const radius = { sm: 8, md: 12, lg: 16, pill: 999 };
export const space = (n) => n * 4;

export const type = {
  display: { fontSize: 30, fontWeight: '800', color: colors.text },
  title: { fontSize: 22, fontWeight: '800', color: colors.text },
  section: { fontSize: 16, fontWeight: '700', color: colors.text },
  body: { fontSize: 15, color: colors.text },
  small: { fontSize: 13, color: colors.muted },
  // Kartu frasa: istilah daerah besar, pelafalan kecil, arti sedang.
  phrase: { fontSize: 20, fontWeight: '700', color: colors.text },
  pron: { fontSize: 13, color: colors.primary, letterSpacing: 0.4 },
  meaning: { fontSize: 15, color: colors.muted },
};
