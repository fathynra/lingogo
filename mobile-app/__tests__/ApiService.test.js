// Uji integrasi API: jalur layanan integrasi, jalur langsung, dan perilaku saat
// kelompok lain mati. Tidak ada jaringan nyata; fetch dipalsukan dan dirutekan per URL.

const CITY = {
  code: '3578',
  name: 'Surabaya',
  type: 'kota',
  province: { code: '35', name: 'Jawa Timur' },
  languages: [{ code: 'jv_ID', name: 'Jawa', native_name: 'Basa Jawa' }],
};

const EVENTS = {
  count: 2,
  data: [
    {
      id: 7, kind: 'event', name: 'Sumpah Palapa', year: 1336, yearEnd: null,
      location: 'Trowulan, Mojokerto', region: 'Jawa Timur',
      coordinates: { lat: -7.56, lng: 112.38 }, chapters: [],
    },
    {
      id: 9, kind: 'figure', name: 'Gajah Mada', year: 1290, yearEnd: 1364,
      location: 'Trowulan, Mojokerto', region: 'Jawa Timur', coordinates: null, chapters: [],
    },
  ],
};

// Ikut terbawa karena deskripsinya menyebut Surabaya, padahal letaknya di Jakarta.
const EVENTS_NOISE = {
  count: 1,
  data: [{
    id: 21, kind: 'event', name: 'Kongres Pemuda II', year: 1928,
    location: 'Jalan Kramat Raya 106, Jakarta Pusat', region: 'DKI Jakarta',
    description: 'Dihadiri pemuda dari Surabaya dan kota lain.', chapters: [],
  }],
};

const CLASSES = {
  items: [
    { id: 'a', title: 'Kalkulus Lanjut', category: 'Matematika', description: 'Integral.' },
    { id: 'b', title: 'Dasar Bahasa Jawa', category: 'Bahasa', description: 'Percakapan.' },
  ],
};

const GUIDE = {
  destination: {
    city_code: '3578', city: 'Surabaya', type: 'kota', province_code: '35', province: 'Jawa Timur',
    primary_language: { code: 'jv_ID', name: 'Jawa', native_name: 'Basa Jawa' },
  },
  phrases: [],
  heritage: { source: { source: 'thehistoryofid', available: true, degraded: false }, count: 2, items: EVENTS.data },
  courses: { source: { source: 'edvanta', available: true, degraded: false }, count: 1, items: [] },
  degraded: false,
};

const ok = (body) => Promise.resolve({
  ok: true, status: 200, text: () => Promise.resolve(JSON.stringify(body)),
});
const fail = (status, body) => Promise.resolve({
  ok: false, status, text: () => Promise.resolve(JSON.stringify(body)),
});

/** Rutekan fetch berdasarkan potongan URL, supaya urutan panggilan tidak mengikat tes. */
function routeFetch(routes) {
  global.fetch = jest.fn((url) => {
    const hit = routes.find(([pattern]) => url.includes(pattern));
    if (!hit) return Promise.reject(new Error(`URL tak terduga: ${url}`));
    return hit[1](url);
  });
}

/** Muat ApiService dengan config yang bisa diatur per tes. */
function loadApi({ integrationUrl = '', historyKey = 'HK', edvantaKey = 'EK' } = {}) {
  let Api;
  jest.isolateModules(() => {
    jest.doMock('../src/config', () => ({
      API_URL: 'https://lingogo.test/api',
      INTEGRATION_URL: integrationUrl,
      TIMEOUT_MS: 2000,
      INTEGRATION_TIMEOUT_MS: 2000,
      PARTNERS: {
        history: {
          source: 'thehistoryofid',
          name: 'TheHistoryOfIndonesia',
          baseUrl: 'https://hist.test/api',
          path: '/public/events',
          apiKey: historyKey,
        },
        edvanta: {
          source: 'edvanta',
          name: 'Edvanta',
          baseUrl: 'https://edv.test/api',
          path: '/classes',
          apiKey: edvantaKey,
        },
      },
    }));
    // eslint-disable-next-line global-require
    Api = require('../src/services/ApiService');
  });
  return Api;
}

beforeEach(() => { global.fetch = jest.fn(); });

// ---------------------------------------------------------------- API sendiri
describe('API LingoGo', () => {
  test('login mengirim email huruf kecil dan mengembalikan token', async () => {
    const Api = loadApi();
    routeFetch([['/auth/login', () => ok({ token: 'T', user: { id: 1, name: 'Mart' } })]]);
    const r = await Api.login('  Mart@Email.CO  ', 'rahasia8');
    expect(r.token).toBe('T');
    const [, opts] = fetch.mock.calls[0];
    expect(JSON.parse(opts.body)).toEqual({ email: 'mart@email.co', password: 'rahasia8' });
  });

  test('phrasebook mengirim lang, ui, dan pron', async () => {
    const Api = loadApi();
    routeFetch([['/phrasebook', () => ok({ categories: [] })]]);
    await Api.getCityPhrasebook('T', '3578', { lang: 'jv_ID', ui: 'id', pron: 'en' });
    const url = fetch.mock.calls[0][0];
    expect(url).toContain('ui=id');
    expect(url).toContain('pron=en');
    expect(url).toContain('lang=jv_ID');
    expect(fetch.mock.calls[0][1].headers.Authorization).toBe('Bearer T');
  });

  test('kota tidak ada jadi keadaan kosong, bukan kegagalan', async () => {
    const Api = loadApi();
    routeFetch([['/cities?', () => fail(404, { detail: 'Maaf, kota yang Anda cari tidak ada di database.' })]]);
    const r = await Api.searchCities('T', 'london', 'id');
    expect(r.notFound).toBe(true);
    expect(r.items).toEqual([]);
    expect(r.message).toMatch(/tidak ada di database/);
  });

  test('jaringan putus jadi pesan yang ramah', async () => {
    const Api = loadApi();
    global.fetch = jest.fn(() => Promise.reject(new Error('network')));
    await expect(Api.searchCities('T', 'surabaya')).rejects.toThrow('Tidak dapat terhubung ke server');
  });

  test('logout yang gagal di server tidak melempar, sesi lokal tetap bisa dihapus', async () => {
    const Api = loadApi();
    global.fetch = jest.fn(() => Promise.reject(new Error('network')));
    await expect(Api.logout('T')).resolves.toBeUndefined();
  });
});

// ------------------------------------------------- panduan: jalur layanan integrasi
describe('panduan destinasi lewat layanan integrasi', () => {
  test('memakai layanan integrasi bila URL-nya diisi', async () => {
    const Api = loadApi({ integrationUrl: 'https://int.test' });
    routeFetch([['int.test', () => ok(GUIDE)]]);
    const g = await Api.getDestinationGuide('T', '3578', 'id');
    expect(g.via).toBe('integration');
    expect(g.heritage.count).toBe(2);
    expect(fetch.mock.calls[0][0]).toContain('/destinations/3578/guide');
  });

  test('layanan integrasi mati -> jatuh ke jalur langsung, bukan gagal', async () => {
    const Api = loadApi({ integrationUrl: 'https://int.test' });
    routeFetch([
      ['int.test', () => Promise.reject(new Error('down'))],
      ['/cities/3578', () => ok(CITY)],
      ['/public/events', () => ok(EVENTS)],
      ['/classes', () => ok(CLASSES)],
    ]);
    const g = await Api.getDestinationGuide('T', '3578', 'id');
    expect(g.via).toBe('direct');
    expect(g.heritage.count).toBe(2);
    expect(g.courses.items[0].title).toBe('Dasar Bahasa Jawa');
  });
});

// -------------------------------------------------------- panduan: jalur langsung
describe('panduan destinasi lewat jalur langsung', () => {
  test('mengirim X-API-Key ke kedua kelompok', async () => {
    const Api = loadApi();
    routeFetch([
      ['/cities/3578', () => ok(CITY)],
      ['/public/events', () => ok(EVENTS)],
      ['/classes', () => ok(CLASSES)],
    ]);
    await Api.getDestinationGuide('T', '3578', 'id');
    const call = (p) => fetch.mock.calls.find(([url]) => url.includes(p));
    expect(call('/public/events')[1].headers['X-API-Key']).toBe('HK');
    expect(call('/classes')[1].headers['X-API-Key']).toBe('EK');
  });

  test('kata kunci kota lalu provinsi, dan hasil provinsi lain disaring', async () => {
    const Api = loadApi();
    routeFetch([
      ['/cities/3578', () => ok(CITY)],
      ['/public/events', (url) => ok(url.includes('keyword=Surabaya') ? EVENTS_NOISE : EVENTS)],
      ['/classes', () => ok(CLASSES)],
    ]);
    const g = await Api.getDestinationGuide('T', '3578', 'id');
    expect(g.heritage.keywords).toEqual(['Surabaya', 'Jawa Timur']);
    const ids = g.heritage.items.map((i) => i.id);
    expect(ids).not.toContain(21);
    expect(ids).toEqual([9, 7]);          // urut menurut tahun
  });

  test('History mati: seksi sejarah kosong, kelas tetap terisi', async () => {
    const Api = loadApi();
    routeFetch([
      ['/cities/3578', () => ok(CITY)],
      ['/public/learning-path', () => Promise.reject(new Error('network'))],
      ['/public/events', () => Promise.reject(new Error('network'))],
      ['/classes', () => ok(CLASSES)],
    ]);
    const g = await Api.getDestinationGuide('T', '3578', 'id');
    expect(g.heritage.items).toEqual([]);
    expect(g.heritage.source.available).toBe(false);
    expect(g.heritage.source.message).toMatch(/tidak dapat dihubungi/);
    expect(g.courses.items.length).toBeGreaterThan(0);
    expect(g.degraded).toBe(true);
  });

  test('Edvanta menolak API key: pesan auth, sejarah tetap terisi', async () => {
    const Api = loadApi();
    routeFetch([
      ['/cities/3578', () => ok(CITY)],
      ['/public/events', () => ok(EVENTS)],
      ['/classes', () => fail(403, { message: 'forbidden' })],
    ]);
    const g = await Api.getDestinationGuide('T', '3578', 'id');
    expect(g.courses.source.error).toBe('auth');
    expect(g.courses.items).toEqual([]);
    expect(g.heritage.count).toBe(2);
  });

  test('API key belum diisi: pesan not_configured, tanpa memanggil mitra', async () => {
    const Api = loadApi({ historyKey: '', edvantaKey: '' });
    routeFetch([['/cities/3578', () => ok(CITY)]]);
    const g = await Api.getDestinationGuide('T', '3578', 'id');
    expect(g.heritage.source.error).toBe('not_configured');
    expect(g.courses.source.error).toBe('not_configured');
    expect(fetch.mock.calls.every(([url]) => url.includes('/cities/3578'))).toBe(true);
  });

  test('kedua mitra mati: tetap mengembalikan destinasi, tidak melempar', async () => {
    const Api = loadApi();
    routeFetch([
      ['/cities/3578', () => ok(CITY)],
      ['/public/learning-path', () => Promise.reject(new Error('network'))],
      ['/public/events', () => Promise.reject(new Error('network'))],
      ['/classes', () => Promise.reject(new Error('network'))],
    ]);
    const g = await Api.getDestinationGuide('T', '3578', 'id');
    expect(g.destination.city).toBe('Surabaya');
    expect(g.heritage.items).toEqual([]);
    expect(g.courses.items).toEqual([]);
    expect(g.degraded).toBe(true);
  });

  test('ui en: nama Indonesia tetap dipakai sebagai kata kunci', async () => {
    const Api = loadApi();
    const byUi = {};
    routeFetch([
      ['/cities/3578', (url) => {
        const ui = url.includes('ui=en') ? 'en' : 'id';
        byUi[ui] = (byUi[ui] || 0) + 1;
        return ok(ui === 'en'
          ? { ...CITY, province: { code: '35', name: 'East Java' } }
          : CITY);
      }],
      ['/public/events', () => ok(EVENTS)],
      ['/classes', () => ok(CLASSES)],
    ]);
    const g = await Api.getDestinationGuide('T', '3578', 'en');
    expect(byUi).toEqual({ en: 1, id: 1 });
    expect(g.heritage.keywords).toEqual(['Surabaya', 'Jawa Timur']);
    expect(g.destination.province).toBe('East Java');   // yang ditampilkan tetap versi en
  });
});

// ------------------------------------------------ materi sejarah & isi kelas
const LEARNING_PATH = {
  totalEras: 1,
  data: [{
    id: 1,
    title: 'Kerajaan Hindu-Buddha',
    chapters: [
      {
        id: 11, title: 'Majapahit', videoUrl: 'https://youtu.be/maja',
        summary: 'Majapahit berpusat di Trowulan, Jawa Timur.',
        topicTags: ['majapahit'], questionCount: 3,
      },
      {
        id: 12, title: 'Proklamasi Kemerdekaan', videoUrl: 'https://youtu.be/prok',
        summary: 'Proklamasi kemerdekaan Indonesia.',
        topicTags: ['proklamasi'], questionCount: 2,
      },
    ],
  }],
};

const LESSONS = {
  page: 1,
  items: [
    {
      id: 'l1', order: 1, title: 'Pengantar Basa Jawa',
      content: 'Materi pembuka.', video_url: 'https://youtu.be/satu',
    },
    { id: 'l2', order: 2, title: 'Unggah-ungguh', content: 'Tingkat tutur.', video_url: '' },
  ],
};

describe('materi sejarah ikut di panduan', () => {
  test('materi diambil dari learning-path dan ditandai cakupannya', async () => {
    const Api = loadApi();
    routeFetch([
      ['/cities/3578', () => ok(CITY)],
      ['/public/learning-path', () => ok(LEARNING_PATH)],
      ['/public/events', () => ok(EVENTS)],
      ['/classes', () => ok(CLASSES)],
    ]);
    const g = await Api.getDestinationGuide('T', '3578', 'id');
    expect(g.heritage.scope).toBe('provinsi');
    expect(g.heritage.materials[0]).toMatchObject({
      title: 'Majapahit', video_url: 'https://youtu.be/maja', era: 'Kerajaan Hindu-Buddha',
    });
    expect(g.heritage.material_count).toBe(1);
  });

  test('learning-path hanya dipanggil sekali walau dua destinasi', async () => {
    const Api = loadApi();
    routeFetch([
      ['/cities/', () => ok(CITY)],
      ['/public/learning-path', () => ok(LEARNING_PATH)],
      ['/public/events', () => ok(EVENTS)],
      ['/classes', () => ok(CLASSES)],
    ]);
    await Api.getDestinationGuide('T', '3578', 'id');
    await Api.getDestinationGuide('T', '3471', 'id');
    const calls = fetch.mock.calls.filter(([url]) => url.includes('/public/learning-path'));
    expect(calls).toHaveLength(1);
  });

  test('learning-path mati: peristiwa tetap tampil, materi kosong', async () => {
    const Api = loadApi();
    routeFetch([
      ['/cities/3578', () => ok(CITY)],
      ['/public/learning-path', () => Promise.reject(new Error('down'))],
      ['/public/events', () => ok(EVENTS)],
      ['/classes', () => ok(CLASSES)],
    ]);
    const g = await Api.getDestinationGuide('T', '3578', 'id');
    expect(g.heritage.count).toBe(2);
    expect(g.heritage.materials).toEqual([]);
    expect(g.heritage.source.available).toBe(true);
  });
});

describe('isi kelas Edvanta', () => {
  test('mengambil pelajaran satu kelas lengkap dengan video', async () => {
    const Api = loadApi();
    routeFetch([['/lessons', () => ok(LESSONS)]]);
    const r = await Api.getClassLessons('cls_jawa', 'id');
    expect(r.via).toBe('direct');
    expect(r.count).toBe(2);
    expect(r.items[0]).toEqual({
      id: 'l1', order: 1, title: 'Pengantar Basa Jawa',
      content: 'Materi pembuka.', video_url: 'https://youtu.be/satu',
    });
    expect(r.items[1].video_url).toBeNull();

    const [url, opts] = fetch.mock.calls[0];
    expect(url).toContain('class%3D%22cls_jawa%22');
    expect(url).toContain('sort=order');
    expect(opts.headers['X-API-Key']).toBe('EK');
  });

  test('Edvanta menolak: kembalikan status, bukan melempar', async () => {
    const Api = loadApi();
    routeFetch([['/lessons', () => fail(403, { message: 'forbidden' })]]);
    const r = await Api.getClassLessons('cls_jawa', 'id');
    expect(r.items).toEqual([]);
    expect(r.source.available).toBe(false);
    expect(r.source.error).toBe('auth');
  });

  test('layanan integrasi dipakai lebih dulu bila ada', async () => {
    const Api = loadApi({ integrationUrl: 'https://int.test' });
    routeFetch([['int.test', () => ok({ source: { available: true }, count: 1, items: [] })]]);
    const r = await Api.getClassLessons('cls_jawa', 'id');
    expect(r.via).toBe('integration');
    expect(fetch.mock.calls[0][0]).toContain('/courses/cls_jawa/lessons');
  });
});

test('peristiwa gagal tapi materi hidup: tetap tampil, ditandai degraded', async () => {
  const Api = loadApi();
  routeFetch([
    ['/cities/3578', () => ok(CITY)],
    ['/public/learning-path', () => ok(LEARNING_PATH)],
    ['/public/events', () => Promise.reject(new Error('network'))],
    ['/classes', () => ok(CLASSES)],
  ]);
  const g = await Api.getDestinationGuide('T', '3578', 'id');
  expect(g.heritage.items).toEqual([]);
  expect(g.heritage.material_count).toBeGreaterThan(0);
  expect(g.heritage.source.available).toBe(true);
  expect(g.heritage.source.degraded).toBe(true);
  expect(g.heritage.source.message).toMatch(/tidak dapat dihubungi/);
});
