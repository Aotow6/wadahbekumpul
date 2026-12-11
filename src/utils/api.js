import axios from 'axios';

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

const http = axios.create({ baseURL: BASE_URL, timeout: 20000 });

export async function api(path, { method = 'GET', body, auth = true } = {}) {
  if (!BASE_URL) {
    throw new ApiError(0, 'VITE_API_URL belum terbaca. Cek file .env lalu jalankan ulang npm run dev.');
  }
  const token = getToken();
  try {
    const res = await http.request({
      url: path,
      method,
      data: body,
      headers: auth && token ? { Authorization: `Bearer ${token}` } : {},
    });
    const json = res.data;
    if (json === null || typeof json !== 'object') {
      throw new ApiError(res.status, 'Respons server bukan JSON. Cek alamat API di VITE_API_URL.');
    }
    return 'data' in json ? json.data : json;
  } catch (err) {
    if (err instanceof ApiError) throw err;
    if (axios.isAxiosError(err)) {
      if (!err.response) {
        throw new ApiError(
          0,
          err.code === 'ECONNABORTED'
            ? 'Server terlalu lama merespons. Coba lagi.'
            : 'Tidak bisa terhubung ke server. Cek koneksi internet.'
        );
      }
      const { status, data } = err.response;
      // 401 pada endpoint yang butuh login = token habis: kembali ke halaman login
      if (status === 401 && auth && token) {
        clearSession();
        window.location.assign('/');
      }
      throw new ApiError(status, data?.message || 'Terjadi kesalahan pada server');
    }
    throw err;
  }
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