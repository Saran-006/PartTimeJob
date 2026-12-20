import { useState } from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Outlet, Route, Routes } from 'react-router-dom';
import JobDetailPage from './JobDetailPage';
import { getJob } from '../api/marketService';

jest.mock('../api/marketService', () => ({
  getJob: jest.fn(),
  createJobRequest: jest.fn(),
}));

const profile = { id: 'worker-1' };

function JobContext() {
  const [jobDetails, setJobDetails] = useState([]);
  return (
    <Outlet context={{
      jobDetails,
      setJobDetails,
      profile,
      requestStatuses: {},
      setRequestStatuses: jest.fn(),
    }} />
  );
}

describe('JobDetailPage', () => {
  afterEach(() => {
    jest.clearAllMocks();
  });

  it('shows a loading state instead of claiming an uncached feed job is missing', async () => {
    let resolveJob;
    getJob.mockReturnValue(new Promise((resolve) => {
      resolveJob = resolve;
    }));

    render(
      <MemoryRouter initialEntries={['/jobs/job-1']}>
        <Routes>
          <Route element={<JobContext />}>
            <Route path="/jobs/:jobId" element={<JobDetailPage />} />
          </Route>
        </Routes>
      </MemoryRouter>,
    );

    expect(screen.getByRole('heading', { name: 'Loading job…' })).toBeInTheDocument();
    expect(screen.queryByText("We couldn't find that job")).not.toBeInTheDocument();

    await act(async () => {
      resolveJob({
        job: {
          id: 'job-1',
          title: 'Birthday Party DJ',
          description: 'Help with music.',
          requirements: 'Bring DJ equipment.',
          skills: [],
          duration: { value: 4, unit: 'HOUR' },
          pay_amount: 200000,
          currency: 'INR',
          work_mode: 'REMOTE',
          location: null,
          status: 'OPEN',
          recruiter: { display_name: 'Recruiter', bio: '', avatar_url: null },
          viewer: { is_owner: false, my_request_status: null, allowed_actions: ['REQUEST'] },
        },
      });
    });
    expect(await screen.findByRole('heading', { name: 'Birthday Party DJ' })).toBeInTheDocument();
  });

  it('lets signed-out visitors proceed to login instead of labeling an open job as closed', async () => {
    getJob.mockResolvedValue({
      job: {
        id: 'job-2',
        title: 'Help with a poster',
        description: 'Design a small event poster.',
        requirements: 'Use the supplied copy.',
        skills: [],
        duration: { value: 2, unit: 'HOUR' },
        pay_amount: 50000,
        currency: 'INR',
        work_mode: 'REMOTE',
        location: null,
        status: 'OPEN',
        recruiter: { display_name: 'Recruiter', bio: '', avatar_url: null },
        viewer: null,
      },
    });

    render(
      <MemoryRouter initialEntries={['/jobs/job-2']}>
        <Routes>
          <Route element={<JobContext />}>
            <Route path="/jobs/:jobId" element={<JobDetailPage />} />
          </Route>
          <Route path="/login" element={<h1>Log in to continue</h1>} />
        </Routes>
      </MemoryRouter>,
    );

    const requestButton = await screen.findByRole('button', { name: 'Log in to request this job' });
    expect(requestButton).toBeEnabled();
    fireEvent.click(requestButton);
    expect(await screen.findByRole('heading', { name: 'Log in to continue' })).toBeInTheDocument();
  });
});
