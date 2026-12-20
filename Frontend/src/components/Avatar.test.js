import { render, screen } from '@testing-library/react';
import Avatar from './Avatar';

test('shows a branded fallback when no profile name is available', () => {
  render(<Avatar name="" />);

  expect(screen.getByLabelText('PartTimeJobs profile')).toHaveTextContent('PT');
});
