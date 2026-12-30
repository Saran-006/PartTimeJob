import { getAccessToken } from './authService';
import { apiBaseUrl } from './apiHost';

const BASE_URL = apiBaseUrl;

async function request(path, { method = 'GET', body, cache } = {}) {
  const token = getAccessToken();
  const headers = token ? { Authorization: `Bearer ${token}` } : {};
  if (body !== undefined) headers['Content-Type'] = 'application/json';

  const response = await fetch(`${BASE_URL}${path}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
    ...(cache ? { cache } : {}),
  });
  const payload = await response.json().catch(() => null);
  if (!response.ok) {
    const error = new Error(
      payload?.message ||
      payload?.error?.message ||
      `PaymentService returned HTTP ${response.status}`,
    );
    error.status = response.status;
    throw error;
  }
  return payload;
}

export function createPayment(selectionId) {
  return request('/api/payments', {
    method: 'POST',
    body: { selection_id: selectionId },
  });
}

export function getPayment(paymentId) {
  return request(`/api/payments/${encodeURIComponent(paymentId)}`);
}

export function getTransactionHistory(page = 0, limit = 50) {
  const params = new URLSearchParams({ page: String(page), limit: String(limit) });
  return request(`/api/payments/transactions?${params.toString()}`, { cache: 'no-store' });
}
