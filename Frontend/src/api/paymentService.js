import { getAccessToken } from './authService';

const BASE_URL =
  process.env.REACT_APP_PAYMENT_SERVICE_URL || 'http://127.0.0.1:8083';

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
