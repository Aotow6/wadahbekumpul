const BASE_URL = import.meta.env.VITE_API_URL;
const TOKEN_KEY = 'wadah.token';
const USER_KEY = 'wadah.user';

export class ApiError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

export const getToken = () => sessionStorage.getItem(TOKEN_KEY);

export function getUser() {
  try {
    return JSON.parse(sessionStorage.getItem(USER_KEY));
  } catch {
    return null;
  }
}

export function setSession({ token, staff }) {
  sessionStorage.setItem(TOKEN_KEY, token);
  sessionStorage.setItem(USER_KEY, JSON.stringify(staff));
}

export function clearSession() {
  sessionStorage.removeItem(TOKEN_KEY);
  sessionStorage.removeItem(USER_KEY);
  sessionStorage.removeItem('wadah.staffName');
}

export async function api(path, { method = 'GET', body, auth = true } = {}) {
  if (!BASE_URL) {
    throw new ApiError(0, 'VITE_API_URL belum terbaca. Cek file .env lalu jalankan ulang npm run dev.');
  }
  const headers = {};
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  const token = getToken();
  if (auth && token) headers.Authorization = `Bearer ${token}`;

  let res;
  try {
    res = await fetch(`${BASE_URL}${path}`, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new ApiError(0, 'Tidak bisa terhubung ke server. Cek koneksi internet.');
  }

  let json = null;
  try {
    json = await res.json();
  } catch {
    /* respons bukan JSON */
  }

  if (!res.ok) {
    // 401 pada endpoint yang butuh login = token habis: kembali ke halaman login
    if (res.status === 401 && auth && token) {
      clearSession();
      window.location.assign('/');
    }
    throw new ApiError(res.status, json?.message || 'Terjadi kesalahan pada server');
  }
    if (json === null) {
    throw new ApiError(res.status, 'Respons server bukan JSON. Cek alamat API di VITE_API_URL.');
  }
  return 'data' in json ? json.data : json;
}

// Keluar = akhiri shift (khusus staff) lalu hapus sesi
export async function logout() {
  const user = getUser();
  try {
    if (user?.role === 'staff') await api('/shifts/end', { method: 'POST' });
  } catch {
    /* abaikan, mis. shift sudah tertutup */
  }
  clearSession();
}
