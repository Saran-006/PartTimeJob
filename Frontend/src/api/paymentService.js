import { getAccessToken } from './authService';
import { apiBaseUrl } from './apiHost';

const BASE_URL = apiBaseUrl;

async function request(path, { method = 'GET', body } = {}) {
  const token = getAccessToken();
  const headers = token ? { Authorization: `Bearer ${token}` } : {};
  if (body !== undefined) headers['Content-Type'] = 'application/json';

  const response = await fetch(`${BASE_URL}${path}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const payload = await response.json().catch(() => null);
  if (!response.ok) {
    throw new Error(
      payload?.message ||
      payload?.error?.message ||
      `PaymentService returned HTTP ${response.status}`,
    );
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
