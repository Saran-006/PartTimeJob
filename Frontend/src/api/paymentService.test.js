import { getTransactionHistory } from './paymentService';

jest.mock('./authService', () => ({
  getAccessToken: () => 'test-token',
}));

describe('getTransactionHistory', () => {
  const originalFetch = global.fetch;

  beforeEach(() => {
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: jest.fn().mockResolvedValue({ items: [], next_page: null }),
    });
  });

  afterEach(() => {
    global.fetch = originalFetch;
    jest.clearAllMocks();
  });

  it('requests fresh authenticated transaction data', async () => {
    await getTransactionHistory();

    expect(global.fetch).toHaveBeenCalledWith(
      expect.stringContaining('/api/payments/transactions?page=0&limit=50'),
      expect.objectContaining({
        cache: 'no-store',
        headers: { Authorization: 'Bearer test-token' },
      }),
    );
  });
});
