import { apiBaseUrl } from './apiHost';

const AUTH_URL = apiBaseUrl;

const SESSION_KEY = 'parttimejobs_session';

export function getSession() {
  try {
    return JSON.parse(localStorage.getItem(SESSION_KEY));
  } catch {
    return null;
  }
}

export function getAccessToken() {
  return getSession()?.access_token || null;
}

export function isSessionValid() {
  const session = getSession();
  if (!session?.access_token || !session?.expires_at) return false;
  return Date.now() < session.expires_at;
}

export function saveSession(payload) {
  const data = payload.data;
  const expiresAt =
    Date.now() + Number(data.auth.expires_in || 900) * 1000;
  const session = {
    access_token: data.auth.access_token,
    token_type: data.auth.token_type,
    expires_at: expiresAt,
    user: data.user,
  };
  localStorage.setItem(SESSION_KEY, JSON.stringify(session));
  return session;
}

export function clearSession() {
  localStorage.removeItem(SESSION_KEY);
}

async function authRequest(path, body, method = 'POST', authenticated = false) {
  const headers = { 'Content-Type': 'application/json' };
  if (authenticated) {
    const token = getAccessToken();
    if (token) headers.Authorization = `Bearer ${token}`;
  }
  const response = await fetch(`${AUTH_URL}${path}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const payload = await response.json().catch(() => null);
  if (!response.ok) {
    const message =
      payload?.error?.message ||
      payload?.error ||
      (typeof payload === 'string' ? payload : 'Authentication failed.');
    throw new Error(message);
  }
  return payload;
}

export function registerUser(user) {
  return authRequest('/api/auth/register', user);
}

export function loginUser(credentials) {
  return authRequest('/api/auth/login', credentials);
}

export function getCurrentUser() {
  return authRequest('/api/users/me', undefined, 'GET', true);
}

export function updateUserProfile(profile) {
  return authRequest('/api/users/me', profile, 'PATCH', true);
}

export function getUsersByIds(ids) {
  return authRequest('/api/users/by-ids', { ids }, 'POST', true);
}

export function getPublicUser(userId) {
  return authRequest(`/api/users/${encodeURIComponent(userId)}`, undefined, 'GET');
}

export function searchPublicUsers(name, limit = 20) {
  const query = new URLSearchParams({ name, limit: String(limit) });
  return authRequest(`/api/users/search?${query}`, undefined, 'GET');
}
