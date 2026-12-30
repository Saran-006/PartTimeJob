import { Link, useOutletContext } from 'react-router-dom';
import FullPageHeader from '../components/FullPageHeader';
import Icon from '../components/Icon';
import StatusBadge from '../components/StatusBadge';
import LoadingBanner from '../components/LoadingBanner';
import { formatDate, formatPay } from '../utils/formatters';

export default function HistoryPage() {
  const {
    apiError = '',
    jobHistory = { items: [] },
    marketDataLoading = false,
  } = useOutletContext();

  return (
    <main className="focused-page">
      <FullPageHeader title="Job history" backTo="/account" />
      <div className="focused-content history-page">
        <div className="history-page__heading">
          <span className="eyebrow eyebrow--muted">All completed work</span>
          <h1>Job history</h1>
          <p>See every job you worked on or recruited for.</p>
        </div>
        <section className="account-history-card">
          {marketDataLoading ? (
            <LoadingBanner>Loading job history…</LoadingBanner>
          ) : apiError ? (
            <p className="card-empty" role="alert">{apiError}</p>
          ) : jobHistory.items.length > 0 ? jobHistory.items.map((item) => (
            <details className="history-row" key={item.assignment_id}>
              <summary>
                <span>
                  <strong>{item.title}</strong>
                  <small>{item.role === 'WORKER' ? 'Worked' : 'Recruited'} · {formatDate(item.end_time || item.completed_at || item.start_time)}</small>
                </span>
                <span className="history-row__right">
                  <StatusBadge tone={item.role === 'WORKER' ? 'green' : 'lavender'}>{item.role === 'WORKER' ? 'Worked' : 'Recruited'}</StatusBadge>
                  <StatusBadge tone={item.status === 'COMPLETED' ? 'green' : 'muted'}>{item.status}</StatusBadge>
                  <Icon name="chevron" size={17} />
                </span>
              </summary>
              <p>
                {item.role === 'WORKER' ? 'You worked on this job.' : 'You recruited for this job.'}
                {item.pay_amount ? ` Recorded amount: ${formatPay(item.pay_amount, item.currency)}.` : ''}
              </p>
            </details>
          )) : (
            <div className="empty-state"><h3>No job history yet</h3><Link to="/" className="button button--primary">Explore jobs</Link></div>
          )}
        </section>
      </div>
    </main>
  );
}
