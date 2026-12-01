import {
  destinationOf, heritageKeywords, inDestination, mapCourse, mapEvent,
  rankCourses, sortHeritage, sourceFailed,
} from '../src/utils/guide';

const SURABAYA = {
  code: '3578',
  name: 'Surabaya',
  type: 'kota',
  province: { code: '35', name: 'Jawa Timur' },
  languages: [{ code: 'jv_ID', name: 'Jawa', native_name: 'Basa Jawa' }],
};

test('destinationOf meringkas kota dan bahasa utamanya', () => {
  expect(destinationOf(SURABAYA)).toEqual({
    city_code: '3578',
    city: 'Surabaya',
    type: 'kota',
    province_code: '35',
    province: 'Jawa Timur',
    primary_language: { code: 'jv_ID', name: 'Jawa', native_name: 'Basa Jawa' },
  });
});

test('kata kunci: nama kota lalu provinsi, utuh dan tanpa duplikat', () => {
  const dest = destinationOf(SURABAYA);
  expect(heritageKeywords(dest)).toEqual(['Surabaya', 'Jawa Timur']);
  // Kota yang namanya sama dengan provinsinya hanya menghasilkan satu kata kunci.
  expect(heritageKeywords({ city: 'Gorontalo', province: 'Gorontalo' })).toEqual(['Gorontalo']);
});

describe('inDestination', () => {
  const dest = destinationOf(SURABAYA);

  test('cocok lewat provinsi di kolom region', () => {
    expect(inDestination({ region: 'Jawa Timur', location: 'Trowulan' }, dest)).toBe(true);
  });

  test('cocok lewat nama kota di kolom location', () => {
    expect(inDestination({ region: '', location: 'Tugu Pahlawan, Surabaya' }, dest)).toBe(true);
  });

  test('deskripsi yang menyebut kota TIDAK membuatnya masuk', () => {
    const jakarta = {
      region: 'DKI Jakarta',
      location: 'Jalan Kramat Raya 106, Jakarta Pusat',
      name: 'Kongres Pemuda II',
      description: 'Dihadiri pemuda dari Surabaya dan kota lain.',
    };
    expect(inDestination(jakarta, dest)).toBe(false);
  });

  test('item tanpa kolom letak dibuang', () => {
    expect(inDestination({ name: 'Surabaya', description: 'Surabaya' }, dest)).toBe(false);
  });
});

test('mapEvent mengubah bentuk History jadi bentuk app', () => {
  const item = mapEvent({
    id: 7,
    kind: 'event',
    name: 'Sumpah Palapa',
    year: 1336,
    yearEnd: null,
    location: 'Trowulan, Mojokerto',
    region: 'Jawa Timur',
    coordinates: { lat: -7.56, lng: 112.38 },
    chapters: [{ id: 3, title: 'Majapahit' }],
  });
  expect(item.year_end).toBeNull();
  expect(item.coordinates).toEqual({ lat: -7.56, lng: 112.38 });
  expect(item.chapters).toEqual([{ id: 3, title: 'Majapahit' }]);
});

test('sortHeritage urut menurut tahun, tanpa tahun di akhir', () => {
  const urut = sortHeritage([
    { id: 1, name: 'B', year: 1336 },
    { id: 2, name: 'C', year: null },
    { id: 3, name: 'A', year: 1290 },
  ]);
  expect(urut.map((i) => i.id)).toEqual([3, 1, 2]);
});

describe('rankCourses', () => {
  const dest = destinationOf(SURABAYA);
  const kelas = [
    { id: 'a', title: 'Kalkulus Lanjut', category: 'Matematika', description: 'Integral.' },
    { id: 'b', title: 'Dasar Bahasa Jawa', category: 'Bahasa', description: 'Percakapan.' },
    { id: 'c', title: 'Budaya Nusantara', category: 'Budaya', description: 'Adat daerah.' },
  ].map(mapCourse);

  test('kelas bahasa daerah destinasi naik ke atas', () => {
    const r = rankCourses(kelas, dest, 3);
    expect(r[0].title).toBe('Dasar Bahasa Jawa');
    expect(r[0].matched).toBe(true);
    expect(r[0].matched_terms).toContain('jawa');
  });

  test('kelas tak relevan tetap ikut tapi ditandai', () => {
    const r = rankCourses(kelas, dest, 3);
    const kalkulus = r.find((c) => c.title === 'Kalkulus Lanjut');
    expect(kalkulus.matched).toBe(false);
    expect(kalkulus.relevance).toBe(0);
  });

  test('limit dipatuhi', () => {
    expect(rankCourses(kelas, dest, 2)).toHaveLength(2);
  });
});

test('sourceFailed memberi pesan siap tampil sesuai bahasa', () => {
  const partner = { source: 'thehistoryofid', name: 'TheHistoryOfIndonesia' };
  expect(sourceFailed(partner, 'timeout', 'id').message)
    .toBe('Layanan TheHistoryOfIndonesia tidak merespons tepat waktu.');
  expect(sourceFailed(partner, 'timeout', 'en').message)
    .toBe('The TheHistoryOfIndonesia service did not respond in time.');
  expect(sourceFailed(partner, 'timeout', 'id').available).toBe(false);
});

// --- Materi sejarah per daerah ------------------------------------------------
const fs = require('fs');
const path = require('path');
const {
  REGION_KEYS, flattenLearningPath, mapLesson, pickMaterials,
} = require('../src/utils/guide');

const LEARNING_PATH = {
  totalEras: 2,
  data: [
    {
      id: 1,
      title: 'Kerajaan Hindu-Buddha',
      chapters: [
        {
          id: 11, title: 'Kutai dan Tarumanegara', videoUrl: 'https://youtu.be/XniDSaQbsqo',
          summary: 'Kutai di tepi Sungai Mahakam, Kalimantan Timur. Tarumanegara di Jawa Barat.',
          topicTags: ['kutai', 'tarumanegara'], questionCount: 3,
        },
        {
          id: 12, title: 'Sriwijaya: Kerajaan Maritim', videoUrl: 'https://youtu.be/43CQrEaUmbM',
          summary: 'Sriwijaya berpusat di Palembang, Sumatera Selatan.',
          topicTags: ['sriwijaya', 'palembang'], questionCount: 2,
        },
        {
          id: 13, title: 'Ternate, Tidore, Gowa-Tallo', videoUrl: 'https://youtu.be/abc',
          summary: 'Kesultanan di Maluku dan Sulawesi Selatan, jalur rempah.',
          topicTags: ['ternate', 'tidore', 'gowa'], questionCount: 2,
        },
      ],
    },
    {
      id: 2,
      title: 'Indonesia Merdeka',
      chapters: [
        {
          id: 21, title: 'Proklamasi Kemerdekaan', videoUrl: 'https://youtu.be/def',
          summary: 'Proklamasi kemerdekaan Indonesia 17 Agustus 1945.',
          topicTags: ['proklamasi'], questionCount: 4,
        },
        {
          id: 22, title: 'Demokrasi Terpimpin', videoUrl: 'https://youtu.be/ghi',
          summary: 'Trikora dan pembebasan Irian Barat.',
          topicTags: ['trikora', 'irian'], questionCount: 3,
        },
        {
          id: 23, title: 'Politik Orde Baru', videoUrl: 'https://youtu.be/jkl',
          summary: 'Integrasi Timor Timur pada 1976.',
          topicTags: ['orde baru', 'timor'], questionCount: 2,
        },
      ],
    },
  ],
};

const CHAPTERS = flattenLearningPath(LEARNING_PATH);

test('flattenLearningPath meratakan era jadi daftar bab berisi video', () => {
  expect(CHAPTERS).toHaveLength(6);
  expect(CHAPTERS[0]).toMatchObject({
    id: 11, title: 'Kutai dan Tarumanegara', era: 'Kerajaan Hindu-Buddha',
    video_url: 'https://youtu.be/XniDSaQbsqo', question_count: 3,
  });
  expect(CHAPTERS.every((c) => c.video_url)).toBe(true);
});

describe('pickMaterials bertingkat', () => {
  test('provinsi: bab yang dirujuk peristiwa setempat', () => {
    const r = pickMaterials(CHAPTERS, { province: 'Jawa Timur' }, [21]);
    expect(r.scope).toBe('provinsi');
    expect(r.materials.map((m) => m.id)).toContain(21);
  });

  test('provinsi: bab yang menyebut nama provinsinya', () => {
    const r = pickMaterials(CHAPTERS, { province: 'Sumatera Selatan' }, []);
    expect(r.scope).toBe('provinsi');
    expect(r.materials[0].title).toMatch(/Sriwijaya/);
  });

  test('wilayah: Papua jatuh ke bab Irian Barat', () => {
    const r = pickMaterials(CHAPTERS, { province: 'Papua Tengah' }, []);
    expect(r.scope).toBe('wilayah');
    expect(r.materials[0].title).toBe('Demokrasi Terpimpin');
  });

  test('wilayah: NTT jatuh ke bab Timor', () => {
    const r = pickMaterials(CHAPTERS, { province: 'Nusa Tenggara Timur' }, []);
    expect(r.scope).toBe('wilayah');
    expect(r.materials[0].title).toBe('Politik Orde Baru');
  });

  test('nasional: NTB tidak punya kecocokan, dapat sejarah nasional', () => {
    const r = pickMaterials(CHAPTERS, { province: 'Nusa Tenggara Barat' }, []);
    expect(r.scope).toBe('nasional');
    expect(r.materials.length).toBeGreaterThan(0);
  });

  test('tanpa bab sama sekali, tidak melempar', () => {
    expect(pickMaterials([], { province: 'Bali' }, [])).toEqual({ scope: null, materials: [] });
  });
});

describe('cakupan seluruh provinsi', () => {
  const provinces = fs
    .readFileSync(path.join(__dirname, '../../database/provinces.csv'), 'utf8')
    .trim().split('\n').slice(1)
    .map((line) => line.split(',')[1]);

  test('provinces.csv berisi 38 provinsi', () => {
    expect(provinces).toHaveLength(38);
  });

  test('REGION_KEYS mencakup setiap provinsi di provinces.csv', () => {
    const missing = provinces.filter((p) => !REGION_KEYS[p]);
    expect(missing).toEqual([]);
  });

  test('setiap provinsi mendapat minimal satu materi', () => {
    const kosong = provinces.filter(
      (p) => pickMaterials(CHAPTERS, { province: p }, []).materials.length === 0
    );
    expect(kosong).toEqual([]);
  });
});

test('mapLesson mengambil judul, isi, dan tautan video', () => {
  expect(mapLesson({
    id: 'les1', order: 2, title: ' Dasar Aksara Jawa ',
    content: 'Materi pengantar.', video_url: 'https://youtu.be/xyz',
  })).toEqual({
    id: 'les1', order: 2, title: 'Dasar Aksara Jawa',
    content: 'Materi pengantar.', video_url: 'https://youtu.be/xyz',
  });
  expect(mapLesson({ id: 'les2' }).video_url).toBeNull();
});
