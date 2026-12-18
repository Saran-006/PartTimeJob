import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import App from './App';

beforeEach(() => {
  window.history.replaceState({}, '', '/');
});

test('shows open jobs and filters them by search text', async () => {
  render(<App />);

  expect(screen.getByRole('heading', { name: /find work that fits your life/i })).toBeInTheDocument();
  expect(screen.getByText('Help us refresh our café menu')).toBeInTheDocument();

  userEvent.type(screen.getByLabelText('Search jobs, skills or keywords'), 'photography');

  await waitFor(() => {
    expect(screen.getByText('Shoot a few product photos')).toBeInTheDocument();
    expect(screen.queryByText('Help us refresh our café menu')).not.toBeInTheDocument();
  });
});

test('navigates between the main pages and opens a job detail page', async () => {
  render(<App />);

  fireEvent.click(screen.getByRole('link', { name: 'Open account' }));
  expect(screen.getByRole('heading', { name: 'Your account' })).toBeInTheDocument();

  fireEvent.click(screen.getByRole('link', { name: /Back to jobs/i }));
  fireEvent.click(screen.getByRole('link', { name: /Help us refresh our café menu/i }));
  expect(screen.getByRole('heading', { name: 'Help us refresh our café menu' })).toBeInTheDocument();

  fireEvent.click(screen.getByRole('link', { name: 'PartTimeJobs home' }));
  fireEvent.click(screen.getByRole('link', { name: /Chats/i }));
  expect(screen.getByRole('heading', { name: 'Your chats' })).toBeInTheDocument();
});

test('validates required fields on the create-job page', () => {
  render(<App />);

  fireEvent.click(screen.getByRole('button', { name: 'Create a job' }));
  fireEvent.click(screen.getByRole('button', { name: /Preview job/i }));

  expect(screen.getByText('Add a title for the job.')).toBeInTheDocument();
  expect(screen.getByText('Choose a deadline in the future.')).toBeInTheDocument();
});

test('creates a demo job with INR paise converted for display', () => {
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

  expect(screen.getByRole('heading', { name: 'Design a small flyer' })).toBeInTheDocument();
  expect(screen.getAllByText('₹12.34').length).toBeGreaterThan(0);
});

test('opens a conversation and lets the user send a mock message', () => {
  render(<App />);

  fireEvent.click(screen.getByRole('link', { name: /Chats/i }));
  fireEvent.click(screen.getByRole('link', { name: /Ravi Menon/i }));

  const composer = screen.getByLabelText('Write a message');
  userEvent.type(composer, 'Thanks, Ravi!{enter}');

  expect(screen.getByText('Thanks, Ravi!')).toBeInTheDocument();
});

test('keeps a selected applicant pending on the demo payment page', () => {
  render(<App />);

  fireEvent.click(screen.getByRole('link', { name: 'Open account' }));
  fireEvent.click(screen.getByRole('link', { name: /Make a simple launch flyer/i }));
  fireEvent.click(screen.getAllByRole('button', { name: 'Select worker' })[0]);
  expect(screen.getByText('Continue with Kabir Singh?')).toBeInTheDocument();

  fireEvent.click(screen.getByRole('button', { name: /Review payment/i }));
  expect(screen.getByText('No payment QR yet')).toBeInTheDocument();
  expect(screen.getByText(/worker is not accepted until the backend verifies payment/i)).toBeInTheDocument();
});
