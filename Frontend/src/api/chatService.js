import SockJS from 'sockjs-client';
import { Client } from '@stomp/stompjs';
import { getAccessToken } from './authService';

const CHAT_URL =
  process.env.REACT_APP_CHAT_SERVICE_URL || 'http://127.0.0.1:8084';

async function request(path, { method = 'GET', body } = {}) {
  const token = getAccessToken();
  if (!token) throw new Error('Please log in to use chats.');

  const headers = {
    Authorization: `Bearer ${token}`,
  };
  if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }

  const response = await fetch(`${CHAT_URL}${path}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const payload = await response.json().catch(() => null);
  if (!response.ok) {
    throw new Error(payload?.error?.message || `ChatService returned HTTP ${response.status}`);
  }
  return payload;
}

export function listChats() {
  return request('/api/chats');
}

export function getChat(chatId) {
  return request(`/api/chats/${encodeURIComponent(chatId)}`);
}

export function getChatMessages(chatId, limit = 50) {
  return request(`/api/chats/${encodeURIComponent(chatId)}/messages?limit=${limit}`);
}

export function markChatRead(chatId, lastReadMessageId) {
  return request(`/api/chats/${encodeURIComponent(chatId)}/read`, {
    method: 'POST',
    body: { last_read_message_id: lastReadMessageId || null },
  });
}

export function listReports() {
  return request('/api/reports');
}

export function createReport(payload) {
  return request('/api/reports', {
    method: 'POST',
    body: payload,
  });
}

export function getReport(reportId) {
  return request(`/api/reports/${encodeURIComponent(reportId)}`);
}

export function sendReportMessage(reportId, text) {
  return request(`/api/reports/${encodeURIComponent(reportId)}/messages`, {
    method: 'POST',
    body: { message: text },
  });
}

export function updateReportReview(reportId, action, message) {
  return request(`/api/reports/${encodeURIComponent(reportId)}/review`, {
    method: 'POST',
    body: { action, message },
  });
}

export function decideReport(reportId, outcome, reason) {
  return request(`/api/reports/${encodeURIComponent(reportId)}/decision`, {
    method: 'POST',
    body: { outcome, reason },
  });
}

export function createChatSocket() {
  const token = getAccessToken();
  const client = new Client({
    webSocketFactory: () => new SockJS(`${CHAT_URL}/ws`),
    reconnectDelay: 3000,
    heartbeatIncoming: 10000,
    heartbeatOutgoing: 10000,
    connectHeaders: token ? { Authorization: `Bearer ${token}` } : {},
  });
  return client;
}
