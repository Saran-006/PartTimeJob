import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import ProfilePage from './ProfilePage';
import { getPublicUser, isSessionValid } from '../api/authService';
import {
  getMyAssignments,
  getPublicUserRating,
  submitAssignmentRating,
} from '../api/marketService';

jest.mock('../api/authService', () => ({
  getPublicUser: jest.fn(),
  isSessionValid: jest.fn(),
}));

jest.mock('../api/marketService', () => ({
  getMyAssignments: jest.fn(),
  getPublicUserRating: jest.fn(),
  submitAssignmentRating: jest.fn(),
}));

test('shows a public profile with a zero rating and no contact details', async () => {
  isSessionValid.mockReturnValue(false);
  getPublicUser.mockResolvedValue({
    data: {
      user: {
        id: 'user-asha',
        display_name: 'Asha Kumar',
        headline: 'Frontend Developer',
        bio: 'Building useful interfaces.',
        phone: '+91 98765 43210',
      },
    },
  });
  getPublicUserRating.mockResolvedValue({
    user_id: 'user-asha',
    average: 0,
    count: 0,
  });

  render(
    <MemoryRouter initialEntries={['/profiles/user-asha']}>
      <Routes>
        <Route path="/profiles/:userId" element={<ProfilePage />} />
      </Routes>
    </MemoryRouter>,
  );

  expect(await screen.findByRole('heading', { name: 'Asha Kumar' })).toBeInTheDocument();
  expect(screen.getByText('0.0')).toBeInTheDocument();
  expect(screen.getByText('0 ratings')).toBeInTheDocument();
  expect(screen.queryByText('+91 98765 43210')).not.toBeInTheDocument();
});

test('allows rating only a completed assignment shared with the profile user', async () => {
  isSessionValid.mockReturnValue(true);
  getPublicUser.mockResolvedValue({
    data: { user: { id: 'user-asha', display_name: 'Asha Kumar' } },
  });
  getMyAssignments.mockResolvedValue({
    items: [
      {
        assignment_id: 'assignment-complete',
        title: 'Flyer design',
        status: 'COMPLETED',
        other_user_id: 'user-asha',
        my_rating: null,
      },
      {
        assignment_id: 'assignment-active',
        title: 'Active work',
        status: 'IN_PROGRESS',
        other_user_id: 'user-asha',
        my_rating: null,
      },
      {
        assignment_id: 'assignment-reported',
        title: 'Reported settlement',
        status: 'COMPLETED',
        other_user_id: 'user-asha',
        has_been_reported: true,
        my_rating: null,
      },
    ],
  });
  getPublicUserRating
    .mockResolvedValueOnce({ user_id: 'user-asha', average: 0, count: 0 })
    .mockResolvedValueOnce({ user_id: 'user-asha', average: 5, count: 1 });
  submitAssignmentRating.mockResolvedValue({});

  render(
    <MemoryRouter initialEntries={['/profiles/user-asha']}>
      <Routes>
        <Route path="/profiles/:userId" element={<ProfilePage />} />
      </Routes>
    </MemoryRouter>,
  );

  expect(await screen.findByRole('heading', { name: 'Rate your experience' })).toBeInTheDocument();
  expect(screen.getByText('Flyer design')).toBeInTheDocument();
  expect(screen.queryByText('Active work')).not.toBeInTheDocument();
  expect(screen.queryByText('Reported settlement')).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Rate 5 stars' }));
  fireEvent.click(screen.getByRole('button', { name: 'Save rating' }));

  expect(await screen.findByText('5.0')).toBeInTheDocument();
  expect(submitAssignmentRating).toHaveBeenCalledWith('assignment-complete', 5);
});
