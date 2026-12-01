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

/** Satu pelajaran di dalam kelas Edvanta: judul, isi materi, dan tautan video. */
export function mapLesson(raw) {
  const text = (f) => (typeof raw?.[f] === 'string' ? raw[f].trim() : '');
  return {
    id: String(raw?.id || ''),
    order: Number.isFinite(raw?.order) ? raw.order : null,
    title: text('title') || String(raw?.id || ''),
    content: text('content') || null,
    video_url: text('video_url') || text('videoUrl') || null,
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

// --- Pencocokan daerah ke materi sejarah -------------------------------------
//
// Data TheHistoryOfIndonesia hanya mencakup 16 provinsi, sedangkan LingoGo punya 38.
// Supaya tiap destinasi tetap punya minimal satu materi, pencarian dilakukan bertingkat:
// provinsi -> wilayah -> nasional. Tingkat yang terpakai ikut dikembalikan sebagai
// `scope`, jadi aplikasi bisa jujur menyebut materinya bukan khusus provinsi itu.
//
// Kata kunci wilayah di bawah diambil dari isi seed-data mereka, bukan dikarang:
// "irian" muncul di bab Demokrasi Terpimpin (Trikora), "timor" di bab Orde Baru dan
// Reformasi, "kutai" di bab Kutai dan Tarumanegara, dan seterusnya.
export const REGION_KEYS = {
  Aceh: ['aceh', 'sumatera'],
  'Sumatera Utara': ['sumatera'],
  'Sumatera Barat': ['sumatera', 'minangkabau', 'padri'],
  Riau: ['sumatera', 'melayu'],
  Jambi: ['sumatera', 'melayu'],
  'Sumatera Selatan': ['sumatera', 'palembang', 'sriwijaya'],
  Bengkulu: ['sumatera'],
  Lampung: ['sumatera'],
  'Kepulauan Bangka Belitung': ['sumatera'],
  'Kepulauan Riau': ['sumatera', 'melayu'],
  'DKI Jakarta': ['jakarta', 'batavia', 'jawa'],
  'Jawa Barat': ['jawa', 'sunda', 'tarumanegara'],
  'Jawa Tengah': ['jawa', 'mataram', 'borobudur'],
  'DI Yogyakarta': ['yogyakarta', 'jawa', 'mataram'],
  'Jawa Timur': ['jawa', 'majapahit', 'surabaya'],
  Banten: ['banten', 'jawa'],
  Bali: ['bali', 'majapahit'],
  'Nusa Tenggara Barat': ['nusa tenggara'],
  'Nusa Tenggara Timur': ['timor', 'nusa tenggara'],
  'Kalimantan Barat': ['kalimantan'],
  'Kalimantan Tengah': ['kalimantan'],
  'Kalimantan Selatan': ['kalimantan'],
  'Kalimantan Timur': ['kalimantan', 'kutai'],
  'Kalimantan Utara': ['kalimantan'],
  'Sulawesi Utara': ['sulawesi'],
  'Sulawesi Tengah': ['sulawesi'],
  'Sulawesi Selatan': ['sulawesi', 'gowa', 'makassar'],
  'Sulawesi Tenggara': ['sulawesi'],
  Gorontalo: ['sulawesi'],
  'Sulawesi Barat': ['sulawesi'],
  Maluku: ['maluku', 'banda'],
  'Maluku Utara': ['maluku', 'ternate', 'tidore'],
  Papua: ['irian'],
  'Papua Barat': ['irian'],
  'Papua Selatan': ['irian'],
  'Papua Tengah': ['irian'],
  'Papua Pegunungan': ['irian'],
  'Papua Barat Daya': ['irian'],
};

// Jaring terakhir: sejarah yang berlaku untuk seluruh Indonesia. Dipakai bila provinsi
// dan wilayahnya sama sekali tidak punya kecocokan — saat ini hanya Nusa Tenggara Barat.
export const NATIONAL_KEYS = ['proklamasi', 'kemerdekaan', 'indonesia'];

export function regionKeys(dest) {
  return REGION_KEYS[dest?.province] || [];
}

/** Bab dari /public/learning-path -> bentuk kartu materi. */
export function mapChapter(raw, eraTitle) {
  return {
    id: raw?.id,
    title: raw?.title,
    summary: raw?.summary ?? null,
    video_url: raw?.videoUrl ?? null,
    era: eraTitle ?? null,
    topic_tags: Array.isArray(raw?.topicTags) ? raw.topicTags.slice(0, 6) : [],
    question_count: raw?.questionCount ?? 0,
  };
}

/** Ratakan balasan /public/learning-path jadi satu daftar bab. */
export function flattenLearningPath(data) {
  const eras = Array.isArray(data) ? data : data?.data || [];
  const out = [];
  eras.forEach((era) => {
    (era?.chapters || []).forEach((c) => out.push(mapChapter(c, era?.title)));
  });
  return out;
}

const chapterText = (c) =>
  fold([c.title, c.summary, (c.topic_tags || []).join(' ')].join(' '));

/**
 * Pilih materi untuk satu destinasi, bertingkat.
 * Mengembalikan { scope, materials }. `scope` bernilai provinsi, wilayah, atau nasional.
 */
export function pickMaterials(chapters, dest, eventChapterIds = [], limit = 4) {
  const list = Array.isArray(chapters) ? chapters : [];
  if (list.length === 0) return { scope: null, materials: [] };

  // 1. Bab yang memang dirujuk peristiwa di provinsi itu, atau menyebut nama provinsinya.
  const ids = new Set(eventChapterIds);
  const province = fold(dest?.province);
  const byProvince = list.filter(
    (c) => ids.has(c.id) || (province && chapterText(c).includes(province))
  );
  if (byProvince.length) return { scope: 'provinsi', materials: byProvince.slice(0, limit) };

  // 2. Kata kunci wilayah: pulau atau kaitan sejarah yang ada di data mereka.
  const keys = regionKeys(dest);
  const byRegion = list.filter((c) => keys.some((k) => chapterText(c).includes(k)));
  if (byRegion.length) return { scope: 'wilayah', materials: byRegion.slice(0, limit) };

  // 3. Sejarah nasional, selalu ada isinya.
  const national = list.filter((c) => NATIONAL_KEYS.some((k) => chapterText(c).includes(k)));
  return {
    scope: 'nasional',
    materials: (national.length ? national : list).slice(0, limit),
  };
}
