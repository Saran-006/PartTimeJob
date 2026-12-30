import { render, screen } from '@testing-library/react';
import { MemoryRouter, Outlet, Route, Routes } from 'react-router-dom';
import AccountPage from './AccountPage';
import { getMyAssignments, getPublicUserRating } from '../api/marketService';
import { getTransactionHistory } from '../api/paymentService';

jest.mock('../api/marketService', () => ({
  completeAssignment: jest.fn(),
  getMyAssignments: jest.fn(),
  getPublicUserRating: jest.fn(),
  withdrawApplication: jest.fn(),
}));

jest.mock('../api/paymentService', () => ({
  getTransactionHistory: jest.fn(),
}));

function AccountContext() {
  return (
    <Outlet context={{
      activeJobs: { WORKING: { items: [] }, RECRUITING: { items: [] } },
      jobHistory: { items: [] },
      applications: { items: [] },
      setApplications: jest.fn(),
      profile: {
        id: 'user-1',
        display_name: 'User One',
        email: 'user@example.com',
        phone: '',
        headline: '',
        bio: '',
        location: '',
        education: '',
        institution: '',
        experience: '',
        skills: [],
      },
      setProfile: jest.fn(),
    }} />
  );
}

describe('AccountPage transaction preview', () => {
  beforeEach(() => {
    getMyAssignments.mockResolvedValue({ items: [] });
    getPublicUserRating.mockResolvedValue({ average: 0, count: 0 });
    getTransactionHistory.mockResolvedValue({
      items: [{
        id: 'transaction-live',
        job_id: 'job-live',
        type: 'JOB_PAYMENT',
        amount: 50000,
        currency: 'INR',
        status: 'SUCCEEDED',
        created_at: '2026-12-19T10:00:00Z',
        role: 'WORKER',
      }],
      next_page: null,
    });
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  it('fetches the latest transactions from PaymentService', async () => {
    render(
      <MemoryRouter initialEntries={['/account']}>
        <Routes>
          <Route element={<AccountContext />}>
            <Route path="/account" element={<AccountPage />} />
          </Route>
        </Routes>
      </MemoryRouter>,
    );

    expect(await screen.findByText('Job job-live')).toBeInTheDocument();
    expect(getTransactionHistory).toHaveBeenCalledWith(0, 3);
    expect(screen.queryByText(/Sample PaymentService records/)).not.toBeInTheDocument();
  });
});
