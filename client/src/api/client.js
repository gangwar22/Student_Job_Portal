function resolveApiBase() {
  const raw = String(import.meta.env.VITE_API_BASE_URL || '')
    .trim()
    .replace(/^['"]|['"]$/g, '')
    .replace(/\/+$/, '');
  if (!raw) return '/api';
  if (raw.startsWith('/')) return raw;
  const withProtocol =
    raw.startsWith('http://') || raw.startsWith('https://')
      ? raw
      : `${raw.startsWith('localhost') || raw.startsWith('127.0.0.1') ? 'http' : 'https'}://${raw}`;
  return withProtocol.endsWith('/api') ? withProtocol : `${withProtocol}/api`;
}

export const API_BASE = resolveApiBase();

function canUseVercelProxyFallback() {
  return (
    typeof window !== 'undefined' &&
    window.location.hostname.endsWith('.vercel.app') &&
    API_BASE !== '/api'
  );
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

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

export async function apiFetch(path, options = {}) {
  const method = String(options.method || 'GET').toUpperCase();
  const targets = canUseVercelProxyFallback() ? [`${API_BASE}${path}`, `/api${path}`] : [`${API_BASE}${path}`];
  const maxAttempts = method === 'GET' ? 2 : 1;

  for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
    for (const url of targets) {
      try {
        const res = await fetch(url, options);
        if (method === 'GET' && (res.status === 502 || res.status === 503 || res.status === 504) && attempt < maxAttempts - 1) {
          continue;
        }
        return res;
      } catch {
        // Try fallback target or retry GET once if server is waking up.
      }
    }
    if (attempt < maxAttempts - 1) {
      await sleep(2000);
    }
  }

  throw new Error(
    `Cannot reach backend server (${API_BASE}). If deployed on Render free tier, wait 20–30s for wake-up or make sure Render has redeployed the latest backend code.`
  );
}

export async function apiRequest(path, { method = 'GET', body, token } = {}) {
  const authToken = token ?? getStoredToken();
  const isFormData = typeof FormData !== 'undefined' && body instanceof FormData;
  const headers = {};
  if (!isFormData) headers['Content-Type'] = 'application/json';
  if (authToken) {
    headers.Authorization = `Bearer ${authToken}`;
  }

  const res = await apiFetch(path, {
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
        `Backend server unreachable (${res.status}). Please verify the API server is running and redeployed.`
      );
    }
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data;
}
