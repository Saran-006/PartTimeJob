import { useEffect, useState } from 'react';
import { Link, useOutletContext } from 'react-router-dom';
import FullPageHeader from '../components/FullPageHeader';
import Icon from '../components/Icon';
import LoadingBanner from '../components/LoadingBanner';
import StatusBadge from '../components/StatusBadge';
import { getMyWorkSubmissions, reviewWorkSubmission } from '../api/marketService';
import { formatDate, formatPay, formatTimestamp } from '../utils/formatters';

export default function RecruitedJobsPage() {
  const {
    activeJobs = { RECRUITING: { items: [] } },
    apiError = '',
    marketDataLoading = false,
  } = useOutletContext() || {};
  const jobs = activeJobs.RECRUITING.items;
  const [submissions, setSubmissions] = useState([]);
  const [submissionsLoading, setSubmissionsLoading] = useState(true);
  const [submissionError, setSubmissionError] = useState('');
  const [feedbackById, setFeedbackById] = useState({});
  const [reviewingId, setReviewingId] = useState('');

  useEffect(() => {
    let cancelled = false;
    getMyWorkSubmissions()
      .then((response) => {
        if (!cancelled) setSubmissions(response.items || []);
      })
      .catch((error) => {
        if (!cancelled) setSubmissionError(error.message);
      })
      .finally(() => {
        if (!cancelled) setSubmissionsLoading(false);
      });
    return () => { cancelled = true; };
  }, []);

  async function reviewSubmission(submission, decision) {
    const feedback = (feedbackById[submission.assignment_id] || '').trim();
    if (decision === 'REQUEST_CHANGES' && !feedback) {
      setSubmissionError('Add feedback before requesting changes.');
      return;
    }
    setSubmissionError('');
    setReviewingId(submission.assignment_id);
    try {
      const response = await reviewWorkSubmission(
        submission.assignment_id,
        decision,
        feedback || undefined,
      );
      setSubmissions((current) => current.map((item) => (
        item.assignment_id === submission.assignment_id
          ? {
            ...item,
            assignment_status: response.assignment_status,
            submission_status: response.submission_status,
            review_feedback: response.review_feedback,
            reviewed_at: new Date().toISOString(),
          }
          : item
      )));
    } catch (error) {
      setSubmissionError(error.message);
    } finally {
      setReviewingId('');
    }
  }

  return (
    <main className="focused-page">
      <FullPageHeader title="Recruited jobs" backTo="/account" />
      <div className="focused-content recruited-jobs-page">
        <div className="history-page__heading">
          <span className="eyebrow eyebrow--muted">Jobs you posted</span>
          <h1>Recruited jobs</h1>
          <p>Review applications and verify submitted work here.</p>
        </div>

        <section className="work-submissions-section">
          <div className="work-submissions-section__heading">
            <div>
              <span className="eyebrow eyebrow--muted">Recruiter review</span>
              <h2>Work submissions</h2>
            </div>
            <Icon name="check" />
          </div>
          {submissionError && <p className="work-submit-error" role="alert">{submissionError}</p>}
          {submissionsLoading ? (
            <LoadingBanner>Loading submitted work…</LoadingBanner>
          ) : submissions.length > 0 ? (
            <div className="work-submission-list">
              {submissions.map((submission) => (
                <article className="work-submission-card" key={submission.assignment_id}>
                  <div className="work-submission-card__heading">
                    <div>
                      <h3>{submission.job_title}</h3>
                      <p>Submitted by {submission.worker_display_name} · {submission.submitted_at ? formatTimestamp(submission.submitted_at) : 'Date unavailable'}</p>
                    </div>
                    <StatusBadge tone={submission.submission_status === 'APPROVED' ? 'green' : submission.submission_status === 'PENDING_REVIEW' ? 'yellow' : 'muted'}>
                      {submission.submission_status.replaceAll('_', ' ')}
                    </StatusBadge>
                  </div>
                  <p className="work-submission-card__summary">{submission.submission_summary || 'No summary provided.'}</p>
                  {submission.submission_message && (
                    <p className="work-submission-card__message"><strong>Message:</strong> {submission.submission_message}</p>
                  )}
                  {submission.proof_photo_url && (
                    <a
                      className="work-submission-photo-link"
                      href={submission.proof_photo_url}
                      target="_blank"
                      rel="noreferrer"
                    >
                      <img src={submission.proof_photo_url} alt={`Proof submitted for ${submission.job_title}`} />
                      <span>Open full-size proof</span>
                    </a>
                  )}
                  {submission.review_feedback && (
                    <p className="work-submission-card__feedback"><strong>Review feedback:</strong> {submission.review_feedback}</p>
                  )}
                  {submission.submission_status === 'PENDING_REVIEW' && (
                    <div className="work-submission-card__actions">
                      <div className="form-field">
                        <label htmlFor={`review-feedback-${submission.assignment_id}`}>Feedback <span className="optional-label">Required to request changes</span></label>
                        <textarea
                          id={`review-feedback-${submission.assignment_id}`}
                          rows="3"
                          maxLength="2000"
                          value={feedbackById[submission.assignment_id] || ''}
                          onChange={(event) => setFeedbackById((current) => ({
                            ...current,
                            [submission.assignment_id]: event.target.value,
                          }))}
                          placeholder="Tell the worker what needs to be corrected."
                        />
                      </div>
                      <div className="work-submission-card__buttons">
                        <button
                          className="button button--primary"
                          type="button"
                          disabled={reviewingId === submission.assignment_id}
                          onClick={() => reviewSubmission(submission, 'APPROVE')}
                        >
                          {reviewingId === submission.assignment_id ? 'Saving...' : 'Approve work'}
                        </button>
                        <button
                          className="button button--outline"
                          type="button"
                          disabled={reviewingId === submission.assignment_id || !(feedbackById[submission.assignment_id] || '').trim()}
                          onClick={() => reviewSubmission(submission, 'REQUEST_CHANGES')}
                        >
                          Request changes
                        </button>
                      </div>
                    </div>
                  )}
                </article>
              ))}
            </div>
          ) : !submissionError ? (
            <p className="card-empty">No work has been submitted for review yet.</p>
          ) : null}
        </section>

        <div className="work-submissions-section__heading recruited-job-list-heading">
          <div>
            <span className="eyebrow eyebrow--muted">Jobs you posted</span>
            <h2>Your jobs</h2>
          </div>
        </div>
        <div className="recruited-job-list">
          {marketDataLoading ? (
            <LoadingBanner>Loading your jobs…</LoadingBanner>
          ) : apiError ? null : jobs.length > 0 ? jobs.map((job) => (
            <Link
              className="recruited-job-card"
              key={job.job_id}
              to={`/account/active/recruiting/${job.job_id}`}
            >
              <div>
                <span className="eyebrow eyebrow--muted">Recruited job</span>
                <h2>{job.title}</h2>
                <p>{job.request_count || 0} applications · Closes {formatDate(job.expires_at)}</p>
              </div>
              <div className="recruited-job-card__right">
                <strong>{formatPay(job.pay_amount, job.currency)}</strong>
                <StatusBadge tone="green">{job.status}</StatusBadge>
                <Icon name="chevron" />
              </div>
            </Link>
          )) : (
            <div className="empty-state"><h3>No recruited jobs yet</h3><Link to="/jobs/create" className="button button--primary">Post a job</Link></div>
          )}
        </div>
      </div>
    </main>
  );
}
