import { useOutletContext } from 'react-router-dom';
import FullPageHeader from '../components/FullPageHeader';
import Icon from '../components/Icon';
import StatusBadge from '../components/StatusBadge';
import { transactionHistoryResponse } from '../data/mockData';
import { formatDate, formatPay } from '../utils/formatters';

export default function TransactionPage() {
  const { jobHistory = { items: [] } } = useOutletContext();

  return (
    <main className="focused-page">
      <FullPageHeader title="Transaction history" backTo="/account" />
      <div className="focused-content history-page">
        <div className="history-page__heading">
          <span className="eyebrow eyebrow--muted">Payments and refunds</span>
          <h1>Transaction history</h1>
          <p>Review all worked and recruited payments.</p>
        </div>
        <section className="account-history-card">
          {transactionHistoryResponse.items.map((transaction) => {
            const historyJob = jobHistory.items.find((job) => job.job_id === transaction.job_id);
            const participation = historyJob?.role === 'WORKER' ? 'Worked' : 'Recruited';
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
        </section>
      </div>
    </main>
  );
}
