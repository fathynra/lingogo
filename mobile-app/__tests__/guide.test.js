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
