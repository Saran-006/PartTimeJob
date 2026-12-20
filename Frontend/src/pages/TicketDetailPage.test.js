import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import TicketDetailPage from './TicketDetailPage';
import { getReport, sendReportMessage } from '../api/chatService';

jest.mock('../api/chatService', () => ({
  decideReport: jest.fn(),
  getReport: jest.fn(),
  sendReportMessage: jest.fn(),
  updateReportReview: jest.fn(),
}));

const reportDetails = {
  report: {
    id: 'rpt-1',
    assignment_id: 'assignment-1',
    type: 'UNCLEAR_REWORK',
    subject: 'Unclear requested changes',
    status: 'UNDER_REVIEW',
    outcome: null,
    decision_reason: null,
    worker_payout_amount: null,
    refund_amount: null,
    created_at: '2025-01-01T10:00:00Z',
    updated_at: '2025-01-01T10:00:00Z',
  },
  evidence_snapshot: { job_id: 'job-1' },
  events: [{
    id: 'event-1',
    event_type: 'CREATED',
    actor_id: 'worker-1',
    message: 'Report opened.',
    created_at: '2025-01-01T10:00:00Z',
  }],
  is_admin: false,
  progress_percent: 50,
};

test('shows ticket history and sends participant messages with the selected ticket ID', async () => {
  getReport.mockResolvedValue(reportDetails);
  sendReportMessage.mockResolvedValue({ event: { id: 'message-1' } });
  render(
    <MemoryRouter initialEntries={['/account/tickets/rpt-1']}>
      <Routes>
        <Route path="/account/tickets/:ticketId" element={<TicketDetailPage />} />
      </Routes>
    </MemoryRouter>,
  );

  expect(await screen.findByRole('heading', { name: 'Unclear requested changes' })).toBeInTheDocument();
  expect(screen.getByText('CREATED')).toBeInTheDocument();
  expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '50');
  fireEvent.change(screen.getByLabelText('Add a message'), { target: { value: 'I can provide another proof image.' } });
  fireEvent.click(screen.getByRole('button', { name: 'Send message' }));

  await waitFor(() => expect(sendReportMessage).toHaveBeenCalledWith(
    'rpt-1',
    'I can provide another proof image.',
  ));
});
