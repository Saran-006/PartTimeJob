import { useEffect, useState } from 'react';
import { useOutletContext } from 'react-router-dom';
import FullPageHeader from '../components/FullPageHeader';
import Icon from '../components/Icon';
import StatusBadge from '../components/StatusBadge';
import { getTransactionHistory } from '../api/paymentService';
import { formatDate, formatPay } from '../utils/formatters';

export default function TransactionPage() {
  const { jobHistory = { items: [] } } = useOutletContext();
  const [transactions, setTransactions] = useState([]);
  const [nextPage, setNextPage] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;
    getTransactionHistory()
      .then((response) => {
        if (!cancelled) {
          setTransactions(response.items);
          setNextPage(response.next_page ?? null);
        }
      })
      .catch((requestError) => {
        if (!cancelled) setError(requestError.message);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => { cancelled = true; };
  }, []);

  async function loadMoreTransactions() {
    if (nextPage === null || loadingMore) return;
    setLoadingMore(true);
    setError('');
    try {
      const response = await getTransactionHistory(nextPage);
      setTransactions((current) => [...current, ...response.items]);
      setNextPage(response.next_page ?? null);
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setLoadingMore(false);
    }
  }

  return (
    <main className="focused-page">
      <FullPageHeader title="Transaction history" backTo="/account" />
      <div className="focused-content history-page">
        <div className="history-page__heading">
          <span className="eyebrow eyebrow--muted">Payments and refunds</span>
          <h1>Transaction history</h1>
          <p>Review all payments and refunds linked to your account.</p>
        </div>
        <section className="account-history-card">
          {loading && <p className="card-empty" role="status">Loading transactions...</p>}
          {!loading && error && transactions.length === 0 && <p className="card-empty" role="alert">{error}</p>}
          {!loading && !error && transactions.length === 0 && (
            <p className="card-empty">No transactions yet.</p>
          )}
          {!loading && transactions.map((transaction) => {
            const historyJob = jobHistory.items.find((job) => job.job_id === transaction.job_id);
            const participation = transaction.role === 'WORKER' ? 'Worked' : 'Recruited';
            return (
              <details className="history-row transaction-row" key={transaction.id}>
                <summary>
                  <span>
                    <strong>{historyJob?.title || `Job ${transaction.job_id}`}</strong>
                    <small>{transaction.type.replace('_', ' ')} · {participation} · {formatDate(transaction.created_at)}</small>
                  </span>
                  <span className="history-row__right">
                    <StatusBadge tone={participation === 'Worked' ? 'green' : 'lavender'}>{participation}</StatusBadge>
                    <strong>{formatPay(transaction.amount, transaction.currency)}</strong>
                    <StatusBadge tone={transaction.status === 'SUCCEEDED' || transaction.status === 'REFUNDED' ? 'green' : 'muted'}>{transaction.status}</StatusBadge>
                    <Icon name="chevron" size={17} />
                  </span>
                </summary>
                <p>Reference {transaction.id}. This is {participation.toLowerCase()}-related transaction information.</p>
              </details>
            );
          })}
          {error && transactions.length > 0 && <p className="card-empty" role="alert">{error}</p>}
          {!loading && nextPage !== null && (
            <button className="button button--outline" type="button" onClick={loadMoreTransactions} disabled={loadingMore}>
              {loadingMore ? 'Loading...' : 'Load more'}
            </button>
          )}
        </section>
      </div>
    </main>
  );
}
