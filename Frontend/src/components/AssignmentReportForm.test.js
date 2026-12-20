import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import AssignmentReportForm from './AssignmentReportForm';
import { createReport } from '../api/chatService';

jest.mock('../api/chatService', () => ({
  createReport: jest.fn(),
}));

test('creates a report and exposes its progress ticket', async () => {
  createReport.mockResolvedValue({
    report: { id: 'rpt-1' },
  });
  render(
    <MemoryRouter>
      <AssignmentReportForm assignmentId="assignment-1" type="UNCLEAR_REWORK" />
    </MemoryRouter>,
  );

  fireEvent.click(screen.getByRole('button', { name: 'Report unclear rework' }));
  fireEvent.change(screen.getByLabelText('Subject'), { target: { value: 'Unclear requested changes' } });
  fireEvent.change(screen.getByLabelText('Explain what happened'), {
    target: { value: 'I asked for clarification in the assignment chat but still do not understand the requested correction.' },
  });
  fireEvent.click(screen.getByRole('button', { name: 'Send to admin review' }));

  await waitFor(() => expect(createReport).toHaveBeenCalledWith({
    assignment_id: 'assignment-1',
    type: 'UNCLEAR_REWORK',
    subject: 'Unclear requested changes',
    description: 'I asked for clarification in the assignment chat but still do not understand the requested correction.',
  }));
  expect(await screen.findByRole('link', { name: 'Track report progress' }))
    .toHaveAttribute('href', '/account/tickets/rpt-1');
});
