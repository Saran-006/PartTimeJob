import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import PeoplePage from './PeoplePage';
import { searchPublicUsers } from '../api/authService';

jest.mock('../api/authService', () => ({
  searchPublicUsers: jest.fn(),
}));

test('searches by name and links to sanitized public profiles', async () => {
  searchPublicUsers.mockResolvedValue({
    data: {
      users: [{
        id: 'user-asha',
        display_name: 'Asha Kumar',
        headline: 'Frontend Developer',
        location: 'Bengaluru',
        bio: 'Building useful interfaces.',
        skills: ['React'],
      }],
    },
  });

  render(
    <MemoryRouter>
      <PeoplePage />
    </MemoryRouter>,
  );

  fireEvent.change(screen.getByRole('textbox', { name: 'Search people by name' }), {
    target: { value: 'Asha' },
  });

  expect(await screen.findByRole('heading', { name: 'Asha Kumar' })).toBeInTheDocument();
  await waitFor(() => expect(searchPublicUsers).toHaveBeenLastCalledWith('Asha'));
  expect(screen.getByRole('link', { name: /view profile/i })).toHaveAttribute(
    'href',
    '/profiles/user-asha',
  );
  expect(screen.queryByText(/phone|email/i)).not.toBeInTheDocument();
});
