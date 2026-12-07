const API_BASE = '/api';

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
  const headers = {
    'Content-Type': 'application/json',
  };
  if (authToken) {
    headers.Authorization = `Bearer ${authToken}`;
  }

  const res = await fetch(`${API_BASE}${path}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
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
      throw new Error(`Backend server unreachable (${res.status}). Make sure server is running on port 5001.`);
    }
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data;
}
