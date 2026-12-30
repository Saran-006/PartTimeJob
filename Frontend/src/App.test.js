import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import * as authService from './api/authService';
import * as chatService from './api/chatService';
import * as marketService from './api/marketService';
import * as paymentService from './api/paymentService';
import {
  activeJobsByRole,
  currentUserResponse,
  initialJobDetailResponses,
  initialJobSearchResponse,
  jobRequestsByJob,
} from './data/mockData';
import App from './App';

beforeEach(() => {
  localStorage.removeItem('parttimejobs_session');
  window.history.replaceState({}, '', '/');

  jest.spyOn(authService, 'getCurrentUser').mockResolvedValue({
    data: currentUserResponse,
  });
  jest.spyOn(authService, 'getUsersByIds').mockResolvedValue({ data: { users: [] } });
  jest.spyOn(chatService, 'listChats').mockResolvedValue({ items: [] });
  jest.spyOn(marketService, 'listJobs').mockResolvedValue(initialJobSearchResponse);
  jest.spyOn(marketService, 'getJob').mockImplementation(async (jobId) => (
    initialJobDetailResponses.find((response) => response.job.id === jobId)
  ));
  jest.spyOn(marketService, 'getActiveJobs').mockImplementation(async (role) => (
    activeJobsByRole[role]
  ));
  jest.spyOn(marketService, 'getJobHistory').mockResolvedValue({ items: [], next_cursor: null });
  jest.spyOn(marketService, 'getMyApplications').mockResolvedValue({ items: [] });
  jest.spyOn(marketService, 'listNotifications').mockResolvedValue({ items: [], unread_count: 0 });
  jest.spyOn(marketService, 'markNotificationRead').mockImplementation(async (notificationId) => ({
    id: notificationId,
    read_at: new Date().toISOString(),
  }));
  jest.spyOn(marketService, 'markAllNotificationsRead').mockResolvedValue({ updated_count: 0 });
  jest.spyOn(marketService, 'getMyAssignments').mockResolvedValue({ items: [] });
  jest.spyOn(marketService, 'getMyWorkSubmissions').mockResolvedValue({ items: [] });
  jest.spyOn(marketService, 'getPublicUserRating').mockResolvedValue({ average: 0, count: 0 });
  jest.spyOn(marketService, 'listJobRequests').mockImplementation(async (jobId) => (
    jobRequestsByJob[jobId] || { items: [] }
  ));
  jest.spyOn(marketService, 'getPendingSelection').mockResolvedValue({ selection: null });
  jest.spyOn(marketService, 'selectWorker').mockResolvedValue({
    selection: {
      id: 'selection-demo',
      job_id: 'job-505',
      request_id: 'req-901',
      amount: 100000,
      currency: 'INR',
      status: 'PENDING_PAYMENT',
    },
  });
  jest.spyOn(paymentService, 'createPayment').mockResolvedValue({
    id: 'pay_demo',
    selection_id: 'selection-demo',
    status: 'PENDING',
    amount: 100000,
    currency: 'INR',
  });
});

afterEach(() => {
  jest.restoreAllMocks();
});

function authenticate() {
  localStorage.setItem('parttimejobs_session', JSON.stringify({
    access_token: 'test-access-token',
    expires_at: Date.now() + 60 * 60 * 1000,
    user: currentUserResponse.user,
  }));
}

test('does not show sample jobs while MarketService is unavailable', async () => {
  let rejectListJobs;
  jest.spyOn(marketService, 'listJobs').mockImplementation(() => new Promise((_, reject) => {
    rejectListJobs = reject;
  }));

  render(<App />);

  expect(screen.queryByText('Help us refresh our café menu')).not.toBeInTheDocument();
  expect(screen.getByText('Loading open opportunities…')).toBeInTheDocument();

  await act(async () => {
    rejectListJobs(new Error('Network unavailable'));
  });

  expect(await screen.findByText(/Could not load MarketService: Network unavailable/))
    .toBeInTheDocument();
  expect(screen.queryByText('Nothing here right now')).not.toBeInTheDocument();
});

test('shows an empty state after the jobs request succeeds with no results', async () => {
  marketService.listJobs.mockResolvedValue({ items: [], next_cursor: null, has_more: false });

  render(<App />);

  expect(screen.getByText('Loading open opportunities…')).toBeInTheDocument();
  expect(await screen.findByText('Nothing here right now')).toBeInTheDocument();
});

test('shows open jobs and filters them by search text', async () => {
  render(<App />);

  expect(screen.getByRole('heading', { name: /find work that fits your life/i })).toBeInTheDocument();
  expect(await screen.findByText('Help us refresh our café menu')).toBeInTheDocument();

  userEvent.type(screen.getByLabelText('Search jobs, skills or keywords'), 'photography');

  await waitFor(() => {
    expect(screen.getByText('Shoot a few product photos')).toBeInTheDocument();
    expect(screen.queryByText('Help us refresh our café menu')).not.toBeInTheDocument();
  });
});

test('navigates between the main pages and opens a job detail page', async () => {
  authenticate();
  render(<App />);

  fireEvent.click(screen.getByRole('link', { name: 'Open account' }));
  expect(screen.getByRole('heading', { name: 'Your account' })).toBeInTheDocument();

  fireEvent.click(screen.getByRole('link', { name: /Back to jobs/i }));
  expect(await screen.findByRole('link', { name: /Help us refresh our café menu/i })).toBeInTheDocument();
  fireEvent.click(screen.getByRole('link', { name: /Help us refresh our café menu/i }));
  expect(screen.getByRole('heading', { name: 'Help us refresh our café menu' })).toBeInTheDocument();

  fireEvent.click(screen.getByRole('link', { name: 'PartTimeJobs home' }));
  fireEvent.click(screen.getByRole('link', { name: /Chats/i }));
  expect(screen.getByRole('heading', { name: 'Your chats' })).toBeInTheDocument();
});

test('validates required fields on the create-job page', () => {
  authenticate();
  render(<App />);

  fireEvent.click(screen.getByRole('button', { name: 'Create a job' }));
  fireEvent.click(screen.getByRole('button', { name: /Preview job/i }));

  expect(screen.getByText('Add a title for the job.')).toBeInTheDocument();
  expect(screen.getByText('Choose a deadline in the future.')).toBeInTheDocument();
});

test('creates a job with INR paise converted for display', async () => {
  authenticate();
  const createdDetail = {
    job: {
      ...initialJobDetailResponses[0].job,
      id: 'job-created',
      title: 'Design a small flyer',
      description: 'Create a friendly launch flyer.',
      requirements: 'Comfortable with simple layout and typography.',
      duration: { value: 2, unit: 'HOUR' },
      pay_amount: 1234,
      recruiter: currentUserResponse.user,
      viewer: { is_owner: true, allowed_actions: ['MANAGE_REQUESTS'] },
    },
  };
  const createJob = jest.spyOn(marketService, 'createJob').mockResolvedValue({
    job: { id: 'job-created' },
  });
  marketService.getJob.mockImplementation(async (jobId) => (
    jobId === 'job-created'
      ? createdDetail
      : initialJobDetailResponses.find((response) => response.job.id === jobId)
  ));
  const toLocalDateTime = (hoursFromNow) => {
    const date = new Date(Date.now() + hoursFromNow * 60 * 60 * 1000);
    return new Date(date.getTime() - date.getTimezoneOffset() * 60 * 1000)
      .toISOString()
      .slice(0, 16);
  };

  render(<App />);
  fireEvent.click(screen.getByRole('button', { name: 'Create a job' }));

  userEvent.type(screen.getByLabelText('Job title'), 'Design a small flyer');
  userEvent.type(screen.getByLabelText('What needs to be done?'), 'Create a friendly launch flyer.');
  userEvent.type(screen.getByLabelText('Requirements'), 'Comfortable with simple layout and typography.');
  userEvent.type(screen.getByLabelText('How long will it take?'), '2');
  userEvent.type(screen.getByLabelText('Pay INR'), '12.34');
  fireEvent.change(screen.getByLabelText('Request deadline'), { target: { value: toLocalDateTime(2) } });
  fireEvent.change(screen.getByLabelText('Job expiry'), { target: { value: toLocalDateTime(5) } });
  fireEvent.click(screen.getByRole('button', { name: /Preview job/i }));

  expect(await screen.findByRole('heading', { name: 'Design a small flyer' })).toBeInTheDocument();
  expect(screen.getAllByText('₹12.34').length).toBeGreaterThan(0);
  expect(createJob).toHaveBeenCalledWith(
    expect.objectContaining({ pay_amount: 1234, currency: 'INR' }),
    expect.any(Object),
  );
});

test('requires a login before opening chats', () => {
  render(<App />);

  fireEvent.click(screen.getByRole('link', { name: /Chats/i }));
  expect(screen.getByRole('heading', { name: 'Log in to your account' })).toBeInTheDocument();
});

test('shows new application notifications and lets the user mark one as read', async () => {
  authenticate();
  marketService.listNotifications.mockResolvedValue({
    unread_count: 1,
    items: [{
      id: 'notification-1',
      event_type: 'NEW_APPLICATION',
      title: 'New application',
      message: 'A worker applied for “Design a flyer”.',
      job_id: 'job-505',
      request_id: 'request-1',
      selection_id: null,
      created_at: new Date().toISOString(),
      read_at: null,
    }],
  });
  render(<App />);

  fireEvent.click(await screen.findByRole('link', { name: /Notifications, 1 unread/i }));
  expect(await screen.findByRole('heading', { name: 'Notifications' })).toBeInTheDocument();
  fireEvent.click(await screen.findByRole('button', { name: 'Mark as read' }));

  await waitFor(() => {
    expect(marketService.markNotificationRead).toHaveBeenCalledWith('notification-1');
    expect(screen.getByRole('link', { name: 'Notifications' })).toBeInTheDocument();
  });
});

test('marks all unread notifications as read with one action', async () => {
  authenticate();
  const unreadNotifications = {
    unread_count: 2,
    items: ['notification-1', 'notification-2'].map((id) => ({
      id,
      event_type: 'NEW_APPLICATION',
      title: 'New application',
      message: 'A worker applied for “Design a flyer”.',
      job_id: 'job-505',
      request_id: `${id}-request`,
      selection_id: null,
      created_at: new Date().toISOString(),
      read_at: null,
    })),
  };
  marketService.listNotifications
    .mockResolvedValueOnce(unreadNotifications)
    .mockResolvedValueOnce(unreadNotifications)
    .mockResolvedValueOnce({
      unread_count: 0,
      items: unreadNotifications.items.map((item) => ({
        ...item,
        read_at: new Date().toISOString(),
      })),
    });
  marketService.markAllNotificationsRead.mockResolvedValue({ updated_count: 2 });
  render(<App />);

  fireEvent.click(await screen.findByRole('link', { name: /Notifications, 2 unread/i }));
  const markAllButton = await screen.findByRole('button', { name: 'Mark all as read' });
  await waitFor(() => expect(markAllButton).toBeEnabled());
  fireEvent.click(markAllButton);

  await waitFor(() => {
    expect(marketService.markAllNotificationsRead).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('button', { name: 'Mark all as read' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Mark as read' })).not.toBeInTheDocument();
  });
});

test('keeps a selected applicant pending on the payment page', async () => {
  authenticate();
  render(<App />);

  fireEvent.click(screen.getByRole('link', { name: 'Open account' }));
  await screen.findByRole('link', { name: /Make a simple launch flyer/i });
  fireEvent.click(screen.getByRole('link', { name: /Make a simple launch flyer/i }));
  fireEvent.click(await screen.findByRole('link', { name: /Make a simple launch flyer/i }));
  await screen.findByRole('button', { name: 'Select worker' });
  fireEvent.click(screen.getAllByRole('button', { name: 'Select worker' })[0]);
  expect(await screen.findByText(/Continue with .*Singh\?/)).toBeInTheDocument();

  fireEvent.click(screen.getByRole('button', { name: /Review payment/i }));
  expect(await screen.findByRole('heading', { name: 'Review payment' })).toBeInTheDocument();
  expect(screen.getAllByText('PENDING').length).toBeGreaterThan(0);
  expect(screen.getByText('Selection · selection-demo')).toBeInTheDocument();
});
