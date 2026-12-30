import { useState } from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { Outlet, Route, Routes, MemoryRouter } from 'react-router-dom';
import ApplicantsPage from './ApplicantsPage';
import { getUsersByIds } from '../api/authService';
import {
  discardPendingSelection,
  getPendingSelection,
  listJobRequests,
} from '../api/marketService';
import { createPayment } from '../api/paymentService';

jest.mock('../api/authService', () => ({
  getUsersByIds: jest.fn(),
}));

jest.mock('../api/marketService', () => ({
  getPendingSelection: jest.fn(),
  listJobRequests: jest.fn(),
  selectWorker: jest.fn(),
  discardPendingSelection: jest.fn(),
}));

jest.mock('../api/paymentService', () => ({
  createPayment: jest.fn(),
}));

function ApplicantsContext() {
  const [selectionResponse, setSelectionResponse] = useState(null);
  return (
    <Outlet context={{
      jobDetails: [{ job: { id: 'job-1', title: 'Weekend help', pay_amount: 5000, currency: 'INR', duration: { value: 4, unit: 'HOUR' }, work_mode: 'REMOTE', status: 'OPEN' } }],
      profile: { id: 'recruiter-1' },
      selectionResponse,
      setSelectionResponse,
      activeJobs: {},
    }} />
  );
}

describe('ApplicantsPage', () => {
  beforeEach(() => {
    listJobRequests.mockResolvedValue({
      items: [{
        request_id: 'request-1',
        worker_id: 'worker-1',
        status: 'SELECTED_PENDING_PAYMENT',
        message: 'I can help.',
        created_at: '2026-12-19T10:00:00Z',
        worker: { id: 'worker-1', display_name: 'Worker One', bio: '', skills: [] },
      }],
    });
    getPendingSelection.mockResolvedValue({
      selection: {
        id: 'selection-1',
        job_id: 'job-1',
        request_id: 'request-1',
        status: 'PENDING_PAYMENT',
        payment_expires_at: new Date(Date.now() + 10 * 60 * 1000).toISOString(),
      },
    });
    getUsersByIds.mockResolvedValue({ data: { users: [] } });
    discardPendingSelection.mockResolvedValue({ selection: null });
  });

  afterEach(() => {
    jest.restoreAllMocks();
    jest.clearAllMocks();
  });

  it('restores a pending selection after the applicants page is refreshed', async () => {
    render(
      <MemoryRouter initialEntries={['/account/active/recruiting/job-1']}>
        <Routes>
          <Route element={<ApplicantsContext />}>
            <Route path="/account/active/recruiting/:jobId" element={<ApplicantsPage />} />
          </Route>
        </Routes>
      </MemoryRouter>,
    );

    expect(await screen.findByText('Continue with Worker One?')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /review payment/i })).toBeEnabled();
    expect(getPendingSelection).toHaveBeenCalledWith('job-1', { id: 'recruiter-1' });
  });

  it('shows loading instead of the empty state while requests are pending', async () => {
    let resolveRequests;
    listJobRequests.mockReturnValue(new Promise((resolve) => {
      resolveRequests = resolve;
    }));

    render(
      <MemoryRouter initialEntries={['/account/active/recruiting/job-1']}>
        <Routes>
          <Route element={<ApplicantsContext />}>
            <Route path="/account/active/recruiting/:jobId" element={<ApplicantsPage />} />
          </Route>
        </Routes>
      </MemoryRouter>,
    );

    expect(screen.getByText('Loading applicants…')).toBeInTheDocument();
    expect(screen.queryByText('No requests yet')).not.toBeInTheDocument();

    resolveRequests({ items: [] });
    expect(await screen.findByText('No requests yet')).toBeInTheDocument();
  });

  it('lets the recruiter discard the expired checkout selection after a 409', async () => {
    createPayment.mockRejectedValue(Object.assign(new Error('Checkout is no longer available.'), {
      status: 409,
    }));
    jest.spyOn(window, 'confirm').mockReturnValue(true);

    render(
      <MemoryRouter initialEntries={['/account/active/recruiting/job-1']}>
        <Routes>
          <Route element={<ApplicantsContext />}>
            <Route path="/account/active/recruiting/:jobId" element={<ApplicantsPage />} />
          </Route>
        </Routes>
      </MemoryRouter>,
    );

    await screen.findByText('Continue with Worker One?');
    fireEvent.click(screen.getByRole('button', { name: /Review payment/i }));
    fireEvent.click(await screen.findByRole('button', { name: 'Discard selection & start over' }));

    await waitFor(() => {
      expect(discardPendingSelection).toHaveBeenCalledWith('job-1', { id: 'recruiter-1' });
      expect(screen.queryByText('Continue with Worker One?')).not.toBeInTheDocument();
    });
    expect(screen.getByRole('button', { name: 'Select worker' })).toBeInTheDocument();
    expect(screen.getByText('Selection discarded. You can choose a worker and start over.')).toBeInTheDocument();
  });
});
