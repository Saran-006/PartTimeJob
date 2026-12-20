import { useEffect, useState } from 'react';
import { Link, useNavigate, useOutletContext, useParams } from 'react-router-dom';
import Avatar from '../components/Avatar';
import FullPageHeader from '../components/FullPageHeader';
import Icon from '../components/Icon';
import StatusBadge from '../components/StatusBadge';
import { formatDuration, formatPay, formatTimestamp, formatWorkMode } from '../utils/formatters';
import {
  getPendingSelection,
  listJobRequests,
  selectWorker as selectMarketWorker,
} from '../api/marketService';
import { createPayment } from '../api/paymentService';
import { getUsersByIds } from '../api/authService';

export default function ApplicantsPage() {
  const { jobId } = useParams();
  const { jobDetails, profile, selectionResponse, setSelectionResponse, activeJobs } = useOutletContext();
  const navigate = useNavigate();
  const job = jobDetails.find((response) => response.job.id === jobId)?.job;
  const [applicants, setApplicants] = useState([]);
  const [applicantError, setApplicantError] = useState('');
  const [isCreatingPayment, setIsCreatingPayment] = useState(false);
  useEffect(() => {
    let cancelled = false;
    async function loadApplicants() {
      try {
        const [response, pendingSelectionResponse] = await Promise.all([
          listJobRequests(jobId, profile),
          getPendingSelection(jobId, profile),
        ]);
        const requests = response.items || [];
        if (!cancelled) {
          setSelectionResponse(pendingSelectionResponse);
        }
        const ids = requests.map((request) => request.worker_id || request.worker?.id).filter(Boolean);
        if (ids.length > 0) {
          try {
            const profileResponse = await getUsersByIds(ids);
            const usersById = new Map(
              (profileResponse.data?.users || []).map((user) => [user.id, user]),
            );
            if (!cancelled) {
              setApplicants(requests.map((request) => {
                const workerId = request.worker_id || request.worker?.id;
                return {
                  ...request,
                  worker: { ...request.worker, ...usersById.get(workerId) },
                };
              }));
              return;
            }
          } catch {
            // Market request snapshots remain available if the auth service is offline.
          }
        }
        if (!cancelled) setApplicants(requests);
      } catch (error) {
        if (!cancelled) setApplicantError(error.message);
      }
    }
    loadApplicants();
    return () => {
      cancelled = true;
    };
  }, [jobId, profile, setSelectionResponse]);
  const currentSelection = selectionResponse?.selection?.job_id === jobId ? selectionResponse.selection : null;

  if (!job) {
    return (
      <main className="focused-page">
        <FullPageHeader title="Applicants" />
        <section className="focused-content empty-state"><h1>Job not found</h1><Link to="/account">Back to account</Link></section>
      </main>
    );
  }

  async function selectApplicant(request) {
    try {
      setApplicantError('');
      const response = await selectMarketWorker(job.id, request.request_id, profile);
      setSelectionResponse(response);
    } catch (error) {
      setApplicantError(error.message);
    }
  }

  async function continueToPayment() {
    if (!currentSelection || isCreatingPayment) return;
    try {
      setApplicantError('');
      setIsCreatingPayment(true);
      const payment = await createPayment(currentSelection.id);
      const worker = applicants.find(
        (item) => item.request_id === currentSelection.request_id,
      )?.worker;
      navigate(`/payments/${payment.id}`, {
        state: { selection: currentSelection, payment, worker },
      });
    } catch (error) {
      setApplicantError(error.message);
    } finally {
      setIsCreatingPayment(false);
    }
  }

  return (
    <main className="focused-page">
      <FullPageHeader title="Review requests" backTo="/account" />
      <div className="focused-content applicants-page">
        {applicantError && (
          <div className="confirmation-banner">
            <Icon name="close" />
            {applicantError}
          </div>
        )}
        <span className="eyebrow eyebrow--muted">Your job · Open for requests</span>
        <div className="applicants-heading">
          <div>
            <h1><Link to={`/jobs/${job.id}`}>{job.title}</Link></h1>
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
              const isBusy = request.already_working === true || activeJobs?.WORKING?.items?.some((item) => item.worker_id === worker.id);
              const isUnavailable = Boolean(currentSelection) && !isSelected;
              const canSelect = !isBusy && !isUnavailable;
              return (
                <article className={`applicant-card${isSelected ? ' applicant-card--selected' : ''}${isBusy || isUnavailable ? ' applicant-card--unavailable' : ''}`} key={request.request_id}>
                  <div className="applicant-card__header">
                    <Link to={`/profiles/${worker.id}`} aria-label={`View ${worker.display_name}'s profile`}>
                      <Avatar name={worker.display_name} size="large" />
                    </Link>
                    <div className="applicant-card__identity">
                      <h3><Link to={`/profiles/${worker.id}`}>{worker.display_name}</Link></h3>
                      <span>{formatTimestamp(request.created_at)} · <StatusBadge tone="muted">{request.status}</StatusBadge></span>
                    </div>
                    {isSelected && <span className="applicant-card__selected"><Icon name="check" size={15} /> Selected</span>}
                    {isBusy && <span className="applicant-card__busy">Already working</span>}
                  </div>
                  <p>{worker.bio}</p>
                  <div className="skill-list">{worker.skills.map((skill) => <span className="skill-chip" key={skill}>{skill}</span>)}</div>
                  <blockquote>“{request.message}”</blockquote>
                  <div className="applicant-card__actions">
                    <button className={`button ${isSelected ? 'button--selected' : 'button--outline'}`} type="button" disabled={!canSelect} onClick={() => selectApplicant(request)}>
                      {isSelected ? 'Selected' : isBusy ? 'Already working' : isUnavailable ? 'Selection complete' : 'Select worker'}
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
            <div><strong>Continue with {applicants.find((item) => item.request_id === currentSelection.request_id)?.worker?.display_name || 'this worker'}?</strong><span>The worker is accepted after the demo payment is confirmed.</span></div>
            <button className="button button--primary" type="button" disabled={isCreatingPayment} onClick={continueToPayment}>
              {isCreatingPayment ? 'Preparing checkout…' : 'Review payment'} <span aria-hidden="true">→</span>
            </button>
          </div>
        )}
      </div>
    </main>
  );
}
