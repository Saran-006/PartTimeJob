import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import FullPageHeader from '../components/FullPageHeader';
import StatusBadge from '../components/StatusBadge';
import {
  decideReport,
  getReport,
  sendReportMessage,
  updateReportReview,
} from '../api/chatService';
import { formatPay, formatTimestamp } from '../utils/formatters';

const OUTCOMES = [
  ['FULL_WORKER_PAY', 'Full worker pay'],
  ['HALF_WORKER_PAY', 'Half worker pay'],
  ['NO_WORKER_PAY', 'No worker pay / refund'],
];

function statusTone(status) {
  if (status === 'RESOLVED') return 'green';
  if (status === 'AWAITING_RESPONSE') return 'yellow';
  if (status === 'UNDER_REVIEW') return 'lavender';
  return 'muted';
}

export default function TicketDetailPage() {
  const { ticketId } = useParams();
  const [details, setDetails] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [reviewMessage, setReviewMessage] = useState('');
  const [decisionReason, setDecisionReason] = useState('');
  const [outcome, setOutcome] = useState(OUTCOMES[0][0]);
  const [busy, setBusy] = useState(false);

  const refresh = useCallback(async () => {
    const response = await getReport(ticketId);
    setDetails(response);
  }, [ticketId]);

  useEffect(() => {
    let cancelled = false;
    getReport(ticketId)
      .then((response) => {
        if (!cancelled) setDetails(response);
      })
      .catch((requestError) => {
        if (!cancelled) setError(requestError.message);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => { cancelled = true; };
  }, [ticketId]);

  async function perform(action) {
    setError('');
    setBusy(true);
    try {
      await action();
      await refresh();
      setMessage('');
      setReviewMessage('');
      setDecisionReason('');
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setBusy(false);
    }
  }

  async function postMessage(event) {
    event.preventDefault();
    if (!message.trim()) return;
    await perform(() => sendReportMessage(ticketId, message.trim()));
  }

  async function startReview() {
    await perform(() => updateReportReview(ticketId, 'START_REVIEW'));
  }

  async function requestInformation(event) {
    event.preventDefault();
    if (!reviewMessage.trim()) return;
    await perform(() => updateReportReview(ticketId, 'REQUEST_INFO', reviewMessage.trim()));
  }

  async function makeDecision(event) {
    event.preventDefault();
    if (!decisionReason.trim()) return;
    await perform(() => decideReport(ticketId, outcome, decisionReason.trim()));
  }

  const report = details?.report;
  const evidence = details?.evidence_snapshot || {};
  const progress = Math.max(0, Math.min(100, Number(details?.progress_percent) || 0));

  return (
    <main className="focused-page">
      <FullPageHeader title="Ticket details" backTo="/account/tickets" />
      <div className="focused-content ticket-detail-page">
        <Link className="ticket-back-link" to="/account/tickets">← All tickets</Link>
        {loading ? <p className="card-empty">Loading ticket...</p> : error && !report ? (
          <p className="work-submit-error" role="alert">{error}</p>
        ) : report && (
          <>
            <header className="ticket-detail-heading">
              <span className="eyebrow eyebrow--muted">Ticket {report.id}</span>
              <h1>{report.subject}</h1>
              <div className="ticket-detail-heading__meta">
                <StatusBadge tone={statusTone(report.status)}>{report.status.replaceAll('_', ' ')}</StatusBadge>
                <span>{report.type.replaceAll('_', ' ')}</span>
                <span>Opened {formatTimestamp(report.created_at)}</span>
              </div>
            </header>

            {error && <p className="work-submit-error" role="alert">{error}</p>}

            <section className="ticket-progress-card" aria-label="Ticket progress">
              <div className="ticket-progress-card__heading">
                <strong>Review progress</strong>
                <span>{progress}%</span>
              </div>
              <div
                className="ticket-progress"
                role="progressbar"
                aria-label="Ticket review progress"
                aria-valuemin="0"
                aria-valuemax="100"
                aria-valuenow={progress}
              >
                <span style={{ width: `${progress}%` }} />
              </div>
              <div className="ticket-progress-steps">
                <span className={progress >= 0 ? 'is-complete' : ''}>Reported</span>
                <span className={progress >= 50 ? 'is-complete' : ''}>Under review</span>
                <span className={progress >= 100 ? 'is-complete' : ''}>Decision</span>
              </div>
            </section>

            {report.outcome && (
              <section className="ticket-decision-card">
                <h2>Decision</h2>
                <strong>{OUTCOMES.find(([value]) => value === report.outcome)?.[1] || report.outcome.replaceAll('_', ' ')}</strong>
                <p>{report.decision_reason || 'No decision reason was provided.'}</p>
                {report.worker_payout_amount != null && <small>Worker payout: {formatPay(report.worker_payout_amount)}</small>}
                {report.refund_amount != null && <small>Refund: {formatPay(report.refund_amount)}</small>}
              </section>
            )}

            <section className="ticket-evidence-card">
              <h2>Assignment evidence</h2>
              <p>{report.description}</p>
              {evidence.job_id && <p><strong>Job:</strong> {evidence.job_id}</p>}
              {evidence.submission_summary && <p><strong>Work summary:</strong> {evidence.submission_summary}</p>}
              {evidence.proof_photo_url && (
                <a href={evidence.proof_photo_url} target="_blank" rel="noreferrer">
                  <img className="ticket-proof-image" src={evidence.proof_photo_url} alt="Work submission proof" />
                  <span>Open submitted proof</span>
                </a>
              )}
              {Array.isArray(evidence.assignment_chat_messages) && evidence.assignment_chat_messages.length > 0 && (
                <details className="ticket-chat-evidence">
                  <summary>Assignment chat evidence ({evidence.assignment_chat_messages.length} messages)</summary>
                  <div className="ticket-chat-evidence__messages">
                    {evidence.assignment_chat_messages.map((chatMessage) => (
                      <p key={chatMessage.id}>
                        <strong>{chatMessage.sender_id}</strong> · {formatTimestamp(chatMessage.created_at)}
                        <span>{chatMessage.text}</span>
                      </p>
                    ))}
                  </div>
                </details>
              )}
            </section>

            <section className="ticket-timeline">
              <h2>Ticket history and messages</h2>
              {details.events?.length ? details.events.map((event) => (
                <article className="ticket-timeline-event" key={event.id}>
                  <span className="ticket-timeline-event__marker" aria-hidden="true" />
                  <div>
                    <div className="ticket-timeline-event__heading">
                      <strong>{event.event_type.replaceAll('_', ' ')}</strong>
                      <time>{formatTimestamp(event.created_at)}</time>
                    </div>
                    <p>{event.message}</p>
                    <small>{event.actor_id}</small>
                  </div>
                </article>
              )) : <p className="card-empty">No activity has been recorded yet.</p>}

              {report.status !== 'RESOLVED' && (
                <form className="ticket-message-form" onSubmit={postMessage}>
                  <label htmlFor="ticket-message">Add a message</label>
                  <textarea id="ticket-message" rows="3" maxLength="5000" value={message} onChange={(event) => setMessage(event.target.value)} />
                  <button className="button button--primary" disabled={busy || !message.trim()} type="submit">
                    Send message
                  </button>
                </form>
              )}
            </section>

            {details.is_admin && report.status !== 'RESOLVED' && (
              <section className="ticket-admin-panel">
                <h2>Admin actions</h2>
                {report.status === 'OPEN' && (
                  <button className="button button--outline" type="button" disabled={busy} onClick={startReview}>
                    Start review
                  </button>
                )}
                <form onSubmit={requestInformation}>
                  <label htmlFor="ticket-review-message">Request information from participants</label>
                  <textarea id="ticket-review-message" rows="3" maxLength="5000" value={reviewMessage} onChange={(event) => setReviewMessage(event.target.value)} />
                  <button className="button button--outline" disabled={busy || !reviewMessage.trim()} type="submit">
                    Request information
                  </button>
                </form>
                {report.status === 'UNDER_REVIEW' && (
                  <form onSubmit={makeDecision}>
                    <label htmlFor="ticket-outcome">Decision</label>
                    <select id="ticket-outcome" value={outcome} onChange={(event) => setOutcome(event.target.value)}>
                      {OUTCOMES.map(([value, label]) => <option value={value} key={value}>{label}</option>)}
                    </select>
                    <label htmlFor="ticket-decision-reason">Reason for decision</label>
                    <textarea id="ticket-decision-reason" rows="4" maxLength="1000" required value={decisionReason} onChange={(event) => setDecisionReason(event.target.value)} />
                    <button className="button button--primary" disabled={busy || decisionReason.trim().length < 3} type="submit">
                      {busy ? 'Saving decision...' : 'Finalize and settle'}
                    </button>
                  </form>
                )}
              </section>
            )}
          </>
        )}
      </div>
    </main>
  );
}
