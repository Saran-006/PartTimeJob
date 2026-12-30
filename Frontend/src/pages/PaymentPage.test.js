import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import PaymentPage from './PaymentPage';
import { getPayment } from '../api/paymentService';

jest.mock('../api/paymentService', () => ({
  getPayment: jest.fn(),
}));

describe('PaymentPage', () => {
  afterEach(() => {
    jest.clearAllMocks();
  });

  it('renders a QR code that links directly to Stripe Checkout', async () => {
    getPayment.mockResolvedValue({
      id: 'pay_123',
      selection_id: 'selection_123',
      amount: 12500,
      currency: 'INR',
      status: 'PENDING',
      checkout_url: 'https://checkout.stripe.com/c/pay/cs_test_123',
    });

    render(
      <MemoryRouter initialEntries={['/payments/pay_123']}>
        <Routes>
          <Route path="/payments/:paymentId" element={<PaymentPage />} />
        </Routes>
      </MemoryRouter>,
    );

    expect(await screen.findByText('Scan to open Stripe Checkout')).toBeInTheDocument();
    expect(document.querySelector('svg')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /continue to stripe checkout/i }))
      .toHaveAttribute('href', 'https://checkout.stripe.com/c/pay/cs_test_123');
  });

  it('polls until Stripe confirms the payment', async () => {
    getPayment
      .mockResolvedValueOnce({
        id: 'pay_123',
        status: 'PENDING',
        amount: 12500,
        currency: 'INR',
        checkout_url: 'https://checkout.stripe.com/c/pay/cs_test_123',
      })
      .mockResolvedValueOnce({
        id: 'pay_123',
        status: 'SUCCEEDED',
        amount: 12500,
        currency: 'INR',
        checkout_url: 'https://checkout.stripe.com/c/pay/cs_test_123',
      });

    render(
      <MemoryRouter initialEntries={['/payments/pay_123']}>
        <Routes>
          <Route path="/payments/:paymentId" element={<PaymentPage />} />
        </Routes>
      </MemoryRouter>,
    );

    await waitFor(() => expect(getPayment).toHaveBeenCalledTimes(2), { timeout: 3500 });
    expect(await screen.findByText('Payment confirmed.')).toBeInTheDocument();
  });
});
