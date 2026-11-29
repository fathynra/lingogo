// Logika panduan destinasi untuk jalur langsung ke kelompok lain.
//
// Kalau layanan integrasi hidup, server yang mengerjakan ini. Kalau tidak, app
// mengerjakannya sendiri di sini supaya panduan tetap terisi. Bentuk hasilnya sengaja
// dibuat sama dengan balasan layanan integrasi, jadi layar tidak perlu tahu data datang
// dari jalur mana.

const TOPIC_WORDS = ['bahasa', 'language', 'budaya', 'culture', 'daerah', 'lokal', 'local',
  'sejarah', 'history', 'wisata', 'tourism', 'komunikasi', 'percakapan', 'conversation',
  'etika', 'adat'];

const STOPWORDS = ['kota', 'kabupaten', 'kab', 'daerah', 'istimewa', 'di', 'dan', 'pulau'];

const MESSAGES = {
  timeout: {
    id: 'Layanan {name} tidak merespons tepat waktu.',
    en: 'The {name} service did not respond in time.',
  },
  unreachable: {
    id: 'Layanan {name} sedang tidak dapat dihubungi.',
    en: 'The {name} service is unreachable right now.',
  },
  auth: {
    id: 'API key untuk layanan {name} ditolak.',
    en: 'The API key for the {name} service was rejected.',
  },
  rate_limited: {
    id: 'Permintaan ke layanan {name} terlalu sering, coba lagi sebentar.',
    en: 'Too many requests to the {name} service, please retry shortly.',
  },
  not_configured: {
    id: 'API key layanan {name} belum diisi di aplikasi.',
    en: 'The API key for the {name} service is not set in the app.',
  },
  upstream_error: {
    id: 'Layanan {name} mengembalikan kesalahan.',
    en: 'The {name} service returned an error.',
  },
};

export function fold(text) {
  if (typeof text !== 'string') return '';
  return text.normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase();
}

function words(text) {
  return fold(text)
    .split(/[^a-z0-9']+/)
    .filter((w) => w.length > 2 && !STOPWORDS.includes(w));
}

export function sourceOk(source, extra = {}) {
  return { source, available: true, degraded: false, cached: false, error: null, message: null, ...extra };
}

export function sourceFailed(partner, code, ui) {
  const tmpl = MESSAGES[code] || MESSAGES.upstream_error;
  return {
    source: partner.source,
    available: false,
    degraded: true,
    cached: false,
    error: code,
    message: (tmpl[ui] || tmpl.en).replace('{name}', partner.name),
  };
}

export function destinationOf(city) {
  const languages = city?.languages || [];
  const primary = languages[0] || null;
  return {
    city_code: city?.code,
    city: city?.name,
    type: city?.type,
    province_code: city?.province?.code ?? null,
    province: city?.province?.name ?? null,
    primary_language: primary && {
      code: primary.code, name: primary.name, native_name: primary.native_name,
    },
  };
}

// Nama kota lalu nama provinsi, utuh. Kolom region di data History berisi nama provinsi
// dengan ejaan yang sama seperti tabel provinces LingoGo.
export function heritageKeywords(dest) {
  const out = [];
  [dest?.city, dest?.province].forEach((value) => {
    const text = typeof value === 'string' ? value.trim() : '';
    if (text.length >= 2 && !out.some((o) => fold(o) === fold(text))) out.push(text.slice(0, 50));
  });
  return out;
}

// Hanya kolom letak yang dicocokkan. Pencarian History juga mencocokkan deskripsi, jadi
// tanpa penyaringan ini "Kongres Pemuda II" di Jakarta ikut terbawa ke destinasi Surabaya
// karena deskripsinya menyebut Surabaya.
export function inDestination(item, dest) {
  const where = [item?.region, item?.location].map(fold).join(' ');
  if (!where.trim()) return false;
  const province = fold(dest?.province);
  if (province && where.includes(province)) return true;
  return words(dest?.city || '').some((w) => where.includes(w));
}

export function mapEvent(raw) {
  const c = raw?.coordinates || null;
  return {
    id: raw?.id,
    kind: raw?.kind,
    name: raw?.name,
    year: raw?.year ?? null,
    year_end: raw?.yearEnd ?? null,
    location: raw?.location ?? null,
    region: raw?.region ?? null,
    coordinates: c ? { lat: c.lat, lng: c.lng } : null,
    description: raw?.description ?? null,
    chapters: (raw?.chapters || []).filter(Boolean).map((ch) => ({ id: ch.id, title: ch.title })),
  };
}

export function sortHeritage(items) {
  return [...items].sort((a, b) => {
    const ay = a.year == null ? 1 : 0;
    const by = b.year == null ? 1 : 0;
    if (ay !== by) return ay - by;
    if ((a.year || 0) !== (b.year || 0)) return (a.year || 0) - (b.year || 0);
    return String(a.name || '').localeCompare(String(b.name || ''));
  });
}

export function mapCourse(raw) {
  const text = (f) => (typeof raw?.[f] === 'string' ? raw[f].trim() : '');
  return {
    id: String(raw?.id || ''),
    title: text('title') || String(raw?.id || ''),
    category: text('category') || null,
    description: text('description') || null,
    mentor_id: text('mentor') || null,
  };
}

// Judul dan kategori berbobot lebih tinggi dari deskripsi. Kelas tanpa kecocokan tetap
// ikut dengan matched: false supaya daftar tidak pernah kosong.
export function rankCourses(courses, dest, limit) {
  const language = dest?.primary_language || {};
  const keywords = [...TOPIC_WORDS];
  [language.name, language.native_name, dest?.city, dest?.province].forEach((value) => {
    words(value || '').forEach((w) => {
      if (!keywords.includes(w)) keywords.push(w);
    });
  });

  const scored = courses.map((course) => {
    const title = fold(course.title);
    const category = fold(course.category);
    const description = fold(course.description);
    let relevance = 0;
    const hits = [];
    keywords.forEach((w) => {
      const weight = title.includes(w) ? 3 : category.includes(w) ? 2 : description.includes(w) ? 1 : 0;
      if (weight) {
        relevance += weight;
        hits.push(w);
      }
    });
    return { ...course, matched: relevance > 0, relevance, matched_terms: hits.slice(0, 5) };
  });

  scored.sort((a, b) => b.relevance - a.relevance || String(a.title).localeCompare(String(b.title)));
  return scored.slice(0, limit);
}
