import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import FullPageHeader from '../components/FullPageHeader';
import StatusBadge from '../components/StatusBadge';
import { listReports } from '../api/chatService';
import { formatTimestamp } from '../utils/formatters';

function statusTone(status) {
  if (status === 'RESOLVED') return 'green';
  if (status === 'AWAITING_RESPONSE') return 'yellow';
  if (status === 'UNDER_REVIEW') return 'lavender';
  return 'muted';
}

function TicketList({ title, items, emptyText }) {
  return (
    <section className="ticket-list-section">
      <h2>{title}</h2>
      {items.length > 0 ? (
        <div className="ticket-list">
          {items.map((report) => (
            <Link className="ticket-list-item" to={`/account/tickets/${encodeURIComponent(report.id)}`} key={report.id}>
              <span className="ticket-list-item__main">
                <strong>{report.subject}</strong>
                <small>{report.type.replaceAll('_', ' ')} · Updated {formatTimestamp(report.updated_at)}</small>
              </span>
              <StatusBadge tone={statusTone(report.status)}>{report.status.replaceAll('_', ' ')}</StatusBadge>
              <span aria-hidden="true">›</span>
            </Link>
          ))}
        </div>
      ) : <p className="card-empty">{emptyText}</p>}
    </section>
  );
}

export default function TicketsPage() {
  const [reports, setReports] = useState([]);
  const [reviewQueue, setReviewQueue] = useState([]);
  const [isAdmin, setIsAdmin] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;
    listReports()
      .then((response) => {
        if (cancelled) return;
        setReports(response.items || []);
        setReviewQueue(response.review_queue || []);
        setIsAdmin(Boolean(response.is_admin));
      })
      .catch((requestError) => {
        if (!cancelled) setError(requestError.message);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => { cancelled = true; };
  }, []);

  return (
    <main className="focused-page">
      <FullPageHeader title="My tickets" backTo="/account" />
      <div className="focused-content tickets-page">
        <div className="history-page__heading">
          <span className="eyebrow eyebrow--muted">Report history</span>
          <h1>My tickets</h1>
          <p>Follow messages, review progress, and see the decision made for each report.</p>
        </div>
        {error && <p className="work-submit-error" role="alert">{error}</p>}
        {loading ? <p className="card-empty">Loading tickets...</p> : (
          <>
            {isAdmin && (
              <TicketList
                title="Admin review queue"
                items={reviewQueue}
                emptyText="There are no reports waiting for admin review."
              />
            )}
            <TicketList
              title="Ticket history"
              items={reports}
              emptyText="You have not opened or participated in any report tickets."
            />
          </>
        )}
      </div>
    </main>
  );
}
