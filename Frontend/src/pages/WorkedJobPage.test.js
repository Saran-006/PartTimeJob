import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Outlet, Route, Routes } from 'react-router-dom';
import WorkedJobPage from './WorkedJobPage';
import { submitWorkSubmission } from '../api/marketService';

jest.mock('../api/marketService', () => ({
  submitWorkSubmission: jest.fn(),
}));

const assignment = {
  assignment_id: 'assignment-1',
  job_id: 'job-1',
  title: 'Design a flyer',
  status: 'CONFIRMED',
  start_time: '2026-12-19T10:00:00.000Z',
  duration: { value: 1, unit: 'HOUR' },
  recruiter: { display_name: 'Asha Kumar' },
  pay_amount: 120000,
  currency: 'INR',
};

function renderWorkedJob(startTime = assignment.start_time) {
  const workingJob = { ...assignment, start_time: startTime };
  return render(
    <MemoryRouter initialEntries={['/account/worked/job-1']}>
      <Routes>
        <Route
          element={(
            <Outlet context={{
              activeJobs: { WORKING: { items: [workingJob] } },
              jobDetails: [],
            }} />
          )}
        >
          <Route path="/account/worked/:jobId" element={<WorkedJobPage />} />
        </Route>
      </Routes>
    </MemoryRouter>,
  );
}

afterEach(() => {
  jest.useRealTimers();
  jest.clearAllMocks();
});

test('recalculates the work timer from the persisted assignment start time after reopening', () => {
  jest.useFakeTimers();
  jest.setSystemTime(new Date('2026-12-19T10:20:00.000Z'));

  const firstView = renderWorkedJob();
  expect(screen.getByText('10 minutes minimum remaining')).toBeInTheDocument();
  firstView.unmount();

  jest.setSystemTime(new Date('2026-12-19T10:21:00.000Z'));
  renderWorkedJob();

  expect(screen.getByText('9 minutes minimum remaining')).toBeInTheDocument();
});

test('does not start a new timer when the assignment has no start time', () => {
  jest.useFakeTimers();
  jest.setSystemTime(new Date('2026-12-19T10:20:00.000Z'));

  renderWorkedJob(null);

  expect(screen.getByText(/saved job start time is unavailable/i)).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Submit completed work' })).toBeDisabled();
});

test('explains that a summary and proof photo are still required after half-time', () => {
  jest.useFakeTimers();
  jest.setSystemTime(new Date('2026-12-19T10:40:00.000Z'));

  renderWorkedJob();

  expect(screen.getByText('Time requirement met. Add a work summary and a proof photo to enable submission.')).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Submit completed work' })).toBeDisabled();
});

test('persists a submission with its proof image after all requirements are met', async () => {
  submitWorkSubmission.mockResolvedValue({
    assignment_id: assignment.assignment_id,
    submission_status: 'PENDING_REVIEW',
    submitted_at: new Date().toISOString(),
  });
  const startTime = new Date(Date.now() - 40 * 60 * 1000).toISOString();
  renderWorkedJob(startTime);

  fireEvent.change(screen.getByLabelText('Work summary'), {
    target: { value: 'Completed the flyer and delivered the source file.' },
  });
  fireEvent.change(screen.getByLabelText(/Proof photo/), {
    target: { files: [new File(['proof'], 'proof.png', { type: 'image/png' })] },
  });

  const submitButton = screen.getByRole('button', {
    name: /Submit completed work|Reading proof photo/,
  });
  await waitFor(() => expect(submitButton).toBeEnabled());
  fireEvent.click(submitButton);

  await waitFor(() => expect(submitWorkSubmission).toHaveBeenCalledWith(
    assignment.assignment_id,
    expect.objectContaining({
      summary: 'Completed the flyer and delivered the source file.',
      proof_photo_url: expect.stringMatching(/^data:image\/png;base64,/),
    }),
    undefined,
  ));
});
