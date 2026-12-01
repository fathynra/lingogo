import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';

import {
  API_URL, INTEGRATION_URL, INTEGRATION_TIMEOUT_MS, PARTNERS, TIMEOUT_MS,
} from '../config';
import {
  destinationOf, flattenLearningPath, heritageKeywords, inDestination, mapCourse,
  mapEvent, mapLesson, pickMaterials, rankCourses, sortHeritage, sourceFailed, sourceOk,
} from '../utils/guide';

const TOKEN_KEY = 'lingogo_token';
const USER_KEY = 'lingogo_user';

export class ApiError extends Error {
  constructor(message, status, code) {
    super(message);
    this.status = status;
    this.code = code || null;
  }
}

async function request(url, { method = 'GET', body, headers = {}, timeout = TIMEOUT_MS } = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeout);
  try {
    const res = await fetch(url, {
      method,
      headers: { 'Content-Type': 'application/json', Accept: 'application/json', ...headers },
      body: body ? JSON.stringify(body) : undefined,
      signal: controller.signal,
    });
    const text = await res.text();
    let data = null;
    try {
      data = text ? JSON.parse(text) : null;
    } catch {
      data = null;
    }
    if (!res.ok) {
      // FastAPI memakai {"detail": "..."}; sebagian kelompok lain {"error": {...}}.
      const detail = data && (data.detail || data.message || (data.error && data.error.message));
      throw new ApiError(
        typeof detail === 'string' ? detail : `Permintaan gagal (${res.status})`,
        res.status,
        data && data.error && data.error.code
      );
    }
    return data;
  } catch (e) {
    if (e instanceof ApiError) throw e;
    if (e.name === 'AbortError') throw new ApiError('Koneksi terlalu lama, coba lagi', 0, 'timeout');
    throw new ApiError('Tidak dapat terhubung ke server', 0, 'unreachable');
  } finally {
    clearTimeout(timer);
  }
}

// ---------- Sesi ----------
// Token di SecureStore (terenkripsi perangkat), data pengguna di AsyncStorage.
export async function saveSession(token, user) {
  await SecureStore.setItemAsync(TOKEN_KEY, token);
  await AsyncStorage.setItem(USER_KEY, JSON.stringify(user));
}

export async function loadSession() {
  const token = await SecureStore.getItemAsync(TOKEN_KEY);
  const user = await AsyncStorage.getItem(USER_KEY);
  return token && user ? { token, user: JSON.parse(user) } : null;
}

export async function clearSession() {
  await SecureStore.deleteItemAsync(TOKEN_KEY);
  await AsyncStorage.removeItem(USER_KEY);
}

const auth = (token) => ({ Authorization: `Bearer ${token}` });

// ---------- Autentikasi ----------
export async function register({ name, email, password }) {
  await request(`${API_URL}/auth/register`, {
    method: 'POST',
    body: { name: name.trim(), email: email.trim().toLowerCase(), password },
  });
  return login(email, password);
}

export async function login(email, password) {
  const d = await request(`${API_URL}/auth/login`, {
    method: 'POST',
    body: { email: email.trim().toLowerCase(), password },
  });
  return { token: d.token, user: d.user };
}

export async function logout(token) {
  // Token dicabut di server. Kegagalan di sini tidak boleh menahan pengguna keluar.
  try {
    await request(`${API_URL}/auth/logout`, { method: 'POST', headers: auth(token) });
  } catch {
    /* diabaikan: sesi lokal tetap dihapus oleh AuthContext */
  }
}

export function getMe(token) {
  return request(`${API_URL}/auth/me`, { headers: auth(token) });
}

export function updatePreferences(token, prefs) {
  return request(`${API_URL}/users/me/preferences`, {
    method: 'PATCH',
    headers: auth(token),
    body: prefs,
  });
}

// ---------- Data LingoGo ----------
export async function searchCities(token, q, ui = 'id') {
  const url = `${API_URL}/cities?q=${encodeURIComponent(q.trim())}&ui=${ui}&limit=20`;
  try {
    const d = await request(url, { headers: auth(token) });
    return { items: d.items || [], total: d.total || 0, notFound: false, message: null };
  } catch (e) {
    // Backend menjawab 404 dengan pesan "Maaf, kota yang Anda cari tidak ada di database."
    // Itu keadaan kosong yang wajar, bukan kegagalan.
    if (e.status === 404) return { items: [], total: 0, notFound: true, message: e.message };
    throw e;
  }
}

export function getCity(token, code, ui = 'id') {
  return request(`${API_URL}/cities/${code}?ui=${ui}`, { headers: auth(token) });
}

export function getCityPhrasebook(token, code, { lang, ui = 'id', pron } = {}) {
  const params = new URLSearchParams({ ui, pron: pron || ui });
  if (lang) params.append('lang', lang);
  return request(`${API_URL}/cities/${code}/phrasebook?${params.toString()}`, {
    headers: auth(token),
  });
}

export function getEmergencyNumbers(token, ui = 'id') {
  return request(`${API_URL}/emergency-numbers?ui=${ui}`, { headers: auth(token) });
}

// ---------- Bahan belajar destinasi ----------
// Dua jalur. Layanan integrasi lebih disukai karena penggabungan, penyaringan, dan cache
// dikerjakan di server. Kalau tidak terjangkau, app memanggil kelompok lain langsung.

async function guideFromIntegration(cityCode, ui) {
  const url = `${INTEGRATION_URL}/destinations/${cityCode}/guide?ui=${ui}&phrases=0`
    + '&heritage_limit=8&courses_limit=5';
  const d = await request(url, { timeout: INTEGRATION_TIMEOUT_MS });
  if (!d || !d.destination) throw new ApiError('Balasan layanan integrasi tidak dikenali', 0);
  return { ...d, via: 'integration' };
}

async function partnerJson(partner, path, params, ui) {
  if (!partner.apiKey) throw sourceFailed(partner, 'not_configured', ui);
  const qs = params ? `?${new URLSearchParams(params).toString()}` : '';
  try {
    return await request(`${partner.baseUrl}${path}${qs}`, {
      headers: { 'X-API-Key': partner.apiKey },
      timeout: INTEGRATION_TIMEOUT_MS,
    });
  } catch (e) {
    const code = e.code === 'timeout' ? 'timeout'
      : e.status === 401 || e.status === 403 ? 'auth'
        : e.status === 429 ? 'rate_limited'
          : e.status === 0 ? 'unreachable' : 'upstream_error';
    throw sourceFailed(partner, code, ui);
  }
}

/** Seluruh bab dari /public/learning-path. Sama untuk semua destinasi, jadi di-cache. */
let learningPathCache = null;

async function historyChapters(ui) {
  if (learningPathCache) return learningPathCache;
  const d = await partnerJson(PARTNERS.history, '/public/learning-path', null, ui);
  learningPathCache = flattenLearningPath(d);
  return learningPathCache;
}

async function heritageDirect(dest, ui) {
  const keywords = heritageKeywords(dest);
  const found = new Map();
  let failure = null;

  for (const keyword of keywords) {
    try {
      const d = await partnerJson(PARTNERS.history, PARTNERS.history.path,
        { keyword, limit: 50 }, ui);
      const rows = Array.isArray(d) ? d : d?.data || [];
      rows.forEach((raw) => {
        const item = mapEvent(raw);
        if (item.id != null && inDestination(item, dest) && !found.has(item.id)) {
          found.set(item.id, item);
        }
      });
    } catch (status) {
      failure = status;
    }
    if (found.size >= 8) break;
  }

  const items = sortHeritage([...found.values()]).slice(0, 8);

  // Materi: bab beserta video dan ringkasannya. Dipilih bertingkat supaya tiap daerah
  // tetap dapat minimal satu, walau provinsinya tidak ada di data mereka.
  let materials = [];
  let scope = null;
  try {
    const chapters = await historyChapters(ui);
    const linked = items.flatMap((i) => (i.chapters || []).map((c) => c.id));
    const picked = pickMaterials(chapters, dest, linked);
    materials = picked.materials;
    scope = picked.scope;
  } catch (status) {
    failure = failure || status;
  }

  // Tiga keadaan: semuanya gagal, sebagian gagal, atau mulus. Sebagian gagal tetap
  // menyajikan apa yang ada, ditandai degraded beserta pesannya.
  let source;
  if (failure && items.length === 0 && materials.length === 0) {
    source = failure;
  } else if (failure) {
    source = { ...sourceOk(PARTNERS.history.source), degraded: true, error: failure.error, message: failure.message };
  } else {
    source = sourceOk(PARTNERS.history.source);
  }
  return {
    destination: dest, source, keywords, scope,
    count: items.length, items,
    material_count: materials.length, materials,
  };
}

async function coursesDirect(dest, ui) {
  try {
    const d = await partnerJson(PARTNERS.edvanta, PARTNERS.edvanta.path,
      { page: 1, perPage: 100, sort: '-created' }, ui);
    const rows = Array.isArray(d) ? d : d?.items || d?.data || [];
    const ranked = rankCourses(rows.filter(Boolean).map(mapCourse), dest, 5);
    return {
      destination: dest,
      source: sourceOk(PARTNERS.edvanta.source),
      count: ranked.length,
      matched_count: ranked.filter((c) => c.matched).length,
      items: ranked,
    };
  } catch (status) {
    return { destination: dest, source: status, count: 0, matched_count: 0, items: [] };
  }
}

async function guideDirect(token, cityCode, ui) {
  // Kata kunci selalu dari nama versi Indonesia, karena kolom region di data
  // TheHistoryOfIndonesia berejaan Indonesia.
  const shown = destinationOf(await getCity(token, cityCode, ui));
  const keyed = ui === 'id' ? shown : destinationOf(await getCity(token, cityCode, 'id'));

  const [heritage, courses] = await Promise.all([
    heritageDirect(keyed, ui),
    coursesDirect(keyed, ui),
  ]);
  heritage.destination = shown;
  courses.destination = shown;

  return {
    destination: shown,
    phrases: [],
    heritage,
    courses,
    degraded: Boolean(heritage.source.degraded || courses.source.degraded),
    via: 'direct',
  };
}

/**
 * Isi satu kelas Edvanta: daftar pelajaran beserta video dan materinya.
 * Lewat layanan integrasi bila ada, kalau tidak langsung ke Edvanta.
 */
export async function getClassLessons(classId, ui = 'id') {
  if (INTEGRATION_URL) {
    try {
      const d = await request(`${INTEGRATION_URL}/courses/${encodeURIComponent(classId)}/lessons?ui=${ui}`,
        { timeout: INTEGRATION_TIMEOUT_MS });
      if (d && Array.isArray(d.items)) return { ...d, via: 'integration' };
    } catch {
      // lanjut ke jalur langsung
    }
  }
  try {
    const d = await partnerJson(PARTNERS.edvanta, '/lessons', {
      filter: `class="${classId}"`, sort: 'order', perPage: 100,
    }, ui);
    const rows = Array.isArray(d) ? d : d?.items || d?.data || [];
    return {
      source: sourceOk(PARTNERS.edvanta.source),
      count: rows.length,
      items: rows.filter(Boolean).map(mapLesson),
      via: 'direct',
    };
  } catch (status) {
    return { source: status, count: 0, items: [], via: 'direct' };
  }
}

/**
 * Bahan belajar destinasi: sejarah + kelas. Bentuknya sama apa pun jalurnya.
 * `via` menyebut jalur yang terpakai: 'integration' atau 'direct'.
 */
export async function getDestinationGuide(token, cityCode, ui = 'id') {
  if (INTEGRATION_URL) {
    try {
      return await guideFromIntegration(cityCode, ui);
    } catch {
      // Layanan integrasi mati atau lambat: lanjut ke jalur langsung, jangan menyerah.
    }
  }
  return guideDirect(token, cityCode, ui);
}
