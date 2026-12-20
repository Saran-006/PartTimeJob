import { useState } from 'react';
import { render, screen } from '@testing-library/react';
import { Outlet, Route, Routes, MemoryRouter } from 'react-router-dom';
import ApplicantsPage from './ApplicantsPage';
import { getUsersByIds } from '../api/authService';
import { getPendingSelection, listJobRequests } from '../api/marketService';

jest.mock('../api/authService', () => ({
  getUsersByIds: jest.fn(),
}));

jest.mock('../api/marketService', () => ({
  getPendingSelection: jest.fn(),
  listJobRequests: jest.fn(),
  selectWorker: jest.fn(),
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
      },
    });
    getUsersByIds.mockResolvedValue({ data: { users: [] } });
  });

  afterEach(() => {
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
});
