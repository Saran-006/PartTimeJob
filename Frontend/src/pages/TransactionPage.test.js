import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Outlet, Route, Routes } from 'react-router-dom';
import TransactionPage from './TransactionPage';
import { getTransactionHistory } from '../api/paymentService';

jest.mock('../api/paymentService', () => ({
  getTransactionHistory: jest.fn(),
}));

function TransactionContext() {
  return <Outlet context={{ jobHistory: { items: [] } }} />;
}

describe('TransactionPage', () => {
  afterEach(() => {
    jest.clearAllMocks();
  });

  it('loads real transactions and fetches additional pages on demand', async () => {
    getTransactionHistory
      .mockResolvedValueOnce({
        items: [{
          id: 'transaction-1',
          job_id: 'job-1',
          type: 'JOB_PAYMENT',
          amount: 50000,
          currency: 'INR',
          status: 'SUCCEEDED',
          created_at: '2026-12-19T10:00:00Z',
          role: 'WORKER',
        }],
        next_page: 1,
      })
      .mockResolvedValueOnce({
        items: [{
          id: 'transaction-2',
          job_id: 'job-2',
          type: 'REFUND',
          amount: 20000,
          currency: 'INR',
          status: 'REFUNDED',
          created_at: '2026-12-18T10:00:00Z',
          role: 'RECRUITER',
        }],
        next_page: null,
      });

    render(
      <MemoryRouter initialEntries={['/account/transactions']}>
        <Routes>
          <Route element={<TransactionContext />}>
            <Route path="/account/transactions" element={<TransactionPage />} />
          </Route>
        </Routes>
      </MemoryRouter>,
    );

    expect(await screen.findByText('Job job-1')).toBeInTheDocument();
    expect(getTransactionHistory).toHaveBeenCalledWith();
    fireEvent.click(screen.getByRole('button', { name: 'Load more' }));
    expect(await screen.findByText('Job job-2')).toBeInTheDocument();
    expect(getTransactionHistory).toHaveBeenLastCalledWith(1);
  });

  it('shows a service error instead of falling back to sample records', async () => {
    getTransactionHistory.mockRejectedValue(new Error('PaymentService is unavailable'));

    render(
      <MemoryRouter initialEntries={['/account/transactions']}>
        <Routes>
          <Route element={<TransactionContext />}>
            <Route path="/account/transactions" element={<TransactionPage />} />
          </Route>
        </Routes>
      </MemoryRouter>,
    );

    expect(await screen.findByRole('alert')).toHaveTextContent('PaymentService is unavailable');
    expect(screen.queryByText('Job job-220')).not.toBeInTheDocument();
  });
});
