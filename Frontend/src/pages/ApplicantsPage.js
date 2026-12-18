import { Link, useNavigate, useOutletContext, useParams } from 'react-router-dom';
import Avatar from '../components/Avatar';
import FullPageHeader from '../components/FullPageHeader';
import Icon from '../components/Icon';
import StatusBadge from '../components/StatusBadge';
import { jobRequestsByJob } from '../data/mockData';
import { formatDuration, formatPay, formatTimestamp, formatWorkMode } from '../utils/formatters';

export default function ApplicantsPage() {
  const { jobId } = useParams();
  const { jobDetails, selectionResponse, setSelectionResponse } = useOutletContext();
  const navigate = useNavigate();
  const job = jobDetails.find((response) => response.job.id === jobId)?.job;
  const applicants = jobRequestsByJob[jobId]?.items || [];
  const currentSelection = selectionResponse?.selection?.job_id === jobId ? selectionResponse.selection : null;

  if (!job) {
    return (
      <main className="focused-page">
        <FullPageHeader title="Applicants" />
        <section className="focused-content empty-state"><h1>Job not found</h1><Link to="/account">Back to account</Link></section>
      </main>
    );
  }

  function selectApplicant(request) {
    setSelectionResponse({
      selection: {
        id: `sel-demo-${request.request_id}`,
        job_id: job.id,
        request_id: request.request_id,
        worker_id: request.worker.id,
        recruiter_id: job.recruiter.id,
        status: 'PENDING_PAYMENT',
        amount: job.pay_amount,
        currency: job.currency,
        payment_expires_at: new Date(Date.now() + 15 * 60 * 1000).toISOString(),
      },
    });
  }

  function continueToPayment() {
    navigate(`/payments/demo-${jobId}`, { state: { selection: currentSelection } });
  }

  return (
    <main className="focused-page">
      <FullPageHeader title="Review requests" backTo="/account" />
      <div className="focused-content applicants-page">
        <span className="eyebrow eyebrow--muted">Your job · Open for requests</span>
        <div className="applicants-heading">
          <div>
            <h1>{job.title}</h1>
            <p>{formatPay(job.pay_amount, job.currency)} · {formatDuration(job.duration)} · {formatWorkMode(job.work_mode)}</p>
          </div>
          <StatusBadge tone="green">{job.status}</StatusBadge>
        </div>
        <div className="applicants-section-heading">
          <div><h2>People who are interested</h2><p>{applicants.length} requests to look through</p></div>
          <span className="quiet-count">Selection is a demo</span>
        </div>

        {applicants.length > 0 ? (
          <div className="applicant-list">
            {applicants.map((request) => {
              const isSelected = currentSelection?.request_id === request.request_id;
              const worker = request.worker;
              return (
                <article className={`applicant-card${isSelected ? ' applicant-card--selected' : ''}`} key={request.request_id}>
                  <div className="applicant-card__header">
                    <Avatar name={worker.display_name} size="large" />
                    <div className="applicant-card__identity">
                      <h3>{worker.display_name}</h3>
                      <span>{formatTimestamp(request.created_at)} · <StatusBadge tone="muted">{request.status}</StatusBadge></span>
                    </div>
                    {isSelected && <span className="applicant-card__selected"><Icon name="check" size={15} /> Selected</span>}
                  </div>
                  <p>{worker.bio}</p>
                  <div className="skill-list">{worker.skills.map((skill) => <span className="skill-chip" key={skill}>{skill}</span>)}</div>
                  <blockquote>“{request.message}”</blockquote>
                  <div className="applicant-card__actions">
                    <button className={`button ${isSelected ? 'button--selected' : 'button--outline'}`} type="button" onClick={() => selectApplicant(request)}>
                      {isSelected ? 'Selected for this demo' : 'Select worker'}
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        ) : (
          <div className="empty-state"><h3>No requests yet</h3><p>When someone requests this job, their profile will appear here.</p></div>
        )}

        {currentSelection && (
          <div className="selection-bar">
            <div><strong>Continue with {applicants.find((item) => item.request_id === currentSelection.request_id)?.worker.display_name}?</strong><span>The selection will stay pending until payment is confirmed by a backend.</span></div>
            <button className="button button--primary" type="button" onClick={continueToPayment}>
              Review payment <span aria-hidden="true">→</span>
            </button>
          </div>
        )}
      </div>
    </main>
  );
}
