import { getAccessToken } from './authService';
import { apiBaseUrl } from './apiHost';

const BASE_URL = apiBaseUrl;

export const demoProfile = {
  id: 'user-asha',
  display_name: 'Asha Kumar',
  email: 'asha.kumar@example.com',
  phone: '+91 98765 43210',
  avatar_url: null,
  headline: 'ECE Student & Frontend Developer',
  bio: 'ECE student and curious maker building friendly, useful digital experiences. I enjoy turning small ideas into practical React interfaces and am looking for part-time work that supports learning and collaboration.',
  location: 'Bengaluru, Karnataka',
  education: 'B.E. Electronics and Communication Engineering',
  institution: 'Bangalore Institute of Technology',
  experience: '2 years of freelance and student projects',
  skills: ['React', 'TypeScript', 'Figma', 'CSS', 'JavaScript'],
  profile_complete: true,
};

function authHeaders(role = 'RECRUITER', profile = demoProfile) {
  const accessToken = getAccessToken();
  return {
    ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
  };
}

async function request(path, { method = 'GET', role, profile, body } = {}) {
  const headers = {
    ...(role || body ? authHeaders(role, profile) : {}),
  };
  if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }

  const response = await fetch(`${BASE_URL}${path}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const payload = await response.json().catch(() => null);
  if (!response.ok) {
    const message =
      payload?.error?.message || `MarketService returned HTTP ${response.status}`;
    throw new Error(message);
  }
  return payload;
}

export function listJobs(params = {}) {
  const query = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== '') {
      query.set(key, value);
    }
  });
  const suffix = query.toString() ? `?${query}` : '';
  return request(`/api/jobs${suffix}`);
}

export function getJob(jobId, role = 'WORKER', profile = demoProfile) {
  return request(`/api/jobs/${encodeURIComponent(jobId)}`, {
    role,
    profile,
  });
}

export function createJob(payload, profile = demoProfile) {
  return request('/api/jobs', {
    method: 'POST',
    role: 'RECRUITER',
    profile,
    body: payload,
  });
}

export function updateJob(jobId, payload, profile = demoProfile) {
  return request(`/api/jobs/${encodeURIComponent(jobId)}`, {
    method: 'PATCH',
    role: 'RECRUITER',
    profile,
    body: payload,
  });
}

export function createJobRequest(jobId, message, profile = demoProfile) {
  return request(`/api/jobs/${encodeURIComponent(jobId)}/requests`, {
    method: 'POST',
    role: 'WORKER',
    profile,
    body: { message },
  });
}

export function listJobRequests(jobId, profile = demoProfile) {
  return request(
    `/api/jobs/${encodeURIComponent(jobId)}/requests?status=PENDING&limit=50`,
    { role: 'RECRUITER', profile },
  );
}

export function selectWorker(jobId, requestId, profile = demoProfile) {
  return request(`/api/jobs/${encodeURIComponent(jobId)}/selections`, {
    method: 'POST',
    role: 'RECRUITER',
    profile,
    body: { request_id: requestId },
  });
}

export function getPendingSelection(jobId, profile = demoProfile) {
  return request(`/api/jobs/${encodeURIComponent(jobId)}/selections/pending`, {
    role: 'RECRUITER',
    profile,
  });
}

export function discardPendingSelection(jobId, profile = demoProfile) {
  return request(`/api/jobs/${encodeURIComponent(jobId)}/selections/pending`, {
    method: 'DELETE',
    role: 'RECRUITER',
    profile,
  });
}

export function getActiveJobs(role, profile = demoProfile) {
  return request(`/api/users/me/active-jobs?role=${role}`, {
    role,
    profile,
  });
}

export function getJobHistory(profile = demoProfile) {
  return request('/api/users/me/job-history?role=ALL', {
    role: 'WORKER',
    profile,
  });
}

export function getMyApplications(profile = demoProfile) {
  return request('/api/users/me/applications?limit=50', {
    role: 'WORKER',
    profile,
  });
}

export function listNotifications(limit = 50) {
  return request(`/api/notifications?limit=${encodeURIComponent(limit)}`, {
    role: 'WORKER',
  });
}

export function markNotificationRead(notificationId) {
  return request(`/api/notifications/${encodeURIComponent(notificationId)}/read`, {
    method: 'POST',
    role: 'WORKER',
  });
}

export function markAllNotificationsRead() {
  return request('/api/notifications/read-all', {
    method: 'POST',
    role: 'WORKER',
  });
}

export function getMyAssignments(profile = demoProfile) {
  return request('/api/users/me/assignments', {
    role: 'WORKER',
    profile,
  });
}

export function getMyWorkSubmissions(profile = demoProfile) {
  return request('/api/users/me/work-submissions', {
    role: 'RECRUITER',
    profile,
  });
}

export function submitWorkSubmission(assignmentId, payload, profile = demoProfile) {
  return request(`/api/assignments/${encodeURIComponent(assignmentId)}/submission`, {
    method: 'POST',
    role: 'WORKER',
    profile,
    body: payload,
  });
}

export function reviewWorkSubmission(assignmentId, decision, feedback, profile = demoProfile) {
  return request(`/api/assignments/${encodeURIComponent(assignmentId)}/review`, {
    method: 'POST',
    role: 'RECRUITER',
    profile,
    body: { decision, feedback },
  });
}

export function completeAssignment(assignmentId, profile = demoProfile) {
  return request(`/api/assignments/${encodeURIComponent(assignmentId)}/complete`, {
    method: 'POST',
    role: 'WORKER',
    profile,
  });
}

export function submitAssignmentRating(assignmentId, rating, profile = demoProfile) {
  return request(`/api/assignments/${encodeURIComponent(assignmentId)}/rating`, {
    method: 'POST',
    role: 'WORKER',
    profile,
    body: { rating },
  });
}

export function getPublicUserRating(userId) {
  return request(`/api/users/${encodeURIComponent(userId)}/rating`);
}

export function withdrawApplication(jobId, requestId, profile = demoProfile) {
  return request(
    `/api/jobs/${encodeURIComponent(jobId)}/requests/${encodeURIComponent(requestId)}`,
    {
      method: 'DELETE',
      role: 'WORKER',
      profile,
    },
  );
}
