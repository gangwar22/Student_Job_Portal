function resolveApiBase() {
  const raw = String(import.meta.env.VITE_API_BASE_URL || '')
    .trim()
    .replace(/\/+$/, '');
  if (!raw) return '/api';
  if (raw.startsWith('http://') || raw.startsWith('https://')) {
    return raw.endsWith('/api') ? raw : `${raw}/api`;
  }
  return raw;
}

export const API_BASE = resolveApiBase();

export function getStoredToken() {
  return localStorage.getItem('rozgar_token');
}

export function setStoredToken(token) {
  if (token) {
    localStorage.setItem('rozgar_token', token);
  } else {
    localStorage.removeItem('rozgar_token');
  }
}

export async function apiRequest(path, { method = 'GET', body, token } = {}) {
  const authToken = token ?? getStoredToken();
  const isFormData = typeof FormData !== 'undefined' && body instanceof FormData;
  const headers = {};
  if (!isFormData) headers['Content-Type'] = 'application/json';
  if (authToken) {
    headers.Authorization = `Bearer ${authToken}`;
  }

  const res = await fetch(`${API_BASE}${path}`, {
    method,
    headers,
    body: body !== undefined ? (isFormData ? body : JSON.stringify(body)) : undefined,
  });

  const text = await res.text();
  let data = {};
  try {
    data = text ? JSON.parse(text) : {};
  } catch {
    data = {};
  }
  if (!res.ok) {
    if (!data.error && res.status >= 500) {
      throw new Error(
        `Backend server unreachable (${res.status}). Please verify the API server is running and VITE_API_BASE_URL is configured.`
      );
    }
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data;
}
