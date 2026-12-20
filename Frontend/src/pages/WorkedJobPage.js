import { useEffect, useState } from 'react';
import { Link, useParams, useOutletContext } from 'react-router-dom';
import FullPageHeader from '../components/FullPageHeader';
import AssignmentReportForm from '../components/AssignmentReportForm';
import StatusBadge from '../components/StatusBadge';
import { submitWorkSubmission } from '../api/marketService';
import { formatDuration, formatPay } from '../utils/formatters';

const MAX_PROOF_SIZE = 1_000_000;
const ACCEPTED_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];

function readImageAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('The proof photo could not be read.'));
      }
    };
    reader.onerror = () => reject(reader.error || new Error('The proof photo could not be read.'));
    reader.readAsDataURL(file);
  });
}

export default function WorkedJobPage() {
  const { jobId } = useParams();
  const pageData = useOutletContext() || {};
  const {
    activeJobs = { WORKING: { items: [] } },
    jobDetails = [],
    profile,
    setActiveJobs,
  } = pageData;
  const workingJob = activeJobs.WORKING.items.find((job) => job.job_id === jobId);
  const jobDetail = jobDetails.find((response) => response.job.id === jobId)?.job;
  const [summary, setSummary] = useState('');
  const [photoName, setPhotoName] = useState('');
  const [proofPhotoData, setProofPhotoData] = useState('');
  const [photoError, setPhotoError] = useState('');
  const [message, setMessage] = useState('');
  const [submissionStatus, setSubmissionStatus] = useState('NONE');
  const [reviewFeedback, setReviewFeedback] = useState('');
  const [activeReportId, setActiveReportId] = useState(null);
  const [submissionError, setSubmissionError] = useState('');
  const [isReadingPhoto, setIsReadingPhoto] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [now, setNow] = useState(Date.now());

  const duration = workingJob?.duration || jobDetail?.duration;
  const durationValue = Number(duration?.value);
  const hasDuration = Number.isFinite(durationValue)
    && durationValue > 0
    && ['HOUR', 'DAY'].includes(duration?.unit);
  const durationMinutes = hasDuration
    ? durationValue * (duration.unit === 'DAY' ? 24 * 60 : 60)
    : 0;
  const minimumMinutes = durationMinutes / 2;
  const startedAt = workingJob?.start_time ? Date.parse(workingJob.start_time) : NaN;
  const hasStartTime = Number.isFinite(startedAt);
  const hasTimerData = hasStartTime && hasDuration;
  const elapsed = hasStartTime ? Math.max(0, (now - startedAt) / 60000) : 0;
  const timeRequirementMet = hasTimerData && elapsed >= minimumMinutes;

  useEffect(() => {
    setSubmissionStatus(workingJob?.submission_status || 'NONE');
    setReviewFeedback(workingJob?.review_feedback || '');
    setActiveReportId(workingJob?.active_report_id || null);
  }, [workingJob?.assignment_id, workingJob?.submission_status, workingJob?.review_feedback, workingJob?.active_report_id]);

  useEffect(() => {
    if (!hasStartTime) return undefined;
    const update = () => setNow(Date.now());
    update();
    const timer = window.setInterval(update, 1000);
    return () => window.clearInterval(timer);
  }, [hasStartTime, startedAt]);

  async function handlePhotoChange(event) {
    const input = event.currentTarget;
    const file = input.files?.[0];
    setPhotoError('');
    setPhotoName('');
    setProofPhotoData('');
    if (!file) return;
    if (!ACCEPTED_IMAGE_TYPES.includes(file.type)) {
      setPhotoError('Choose a JPG, PNG, WebP, or GIF image for proof.');
      input.value = '';
      return;
    }
    if (file.size > MAX_PROOF_SIZE) {
      setPhotoError('The proof photo must be smaller than 1 MB.');
      input.value = '';
      return;
    }

    setIsReadingPhoto(true);
    try {
      const dataUrl = await readImageAsDataUrl(file);
      setPhotoName(file.name);
      setProofPhotoData(dataUrl);
    } catch (error) {
      setPhotoError(error.message);
      input.value = '';
    } finally {
      setIsReadingPhoto(false);
    }
  }

  async function submitResult(event) {
    event.preventDefault();
    if (!canSubmit) return;
    setSubmissionError('');
    setIsSubmitting(true);
    try {
      const response = await submitWorkSubmission(
        workingJob.assignment_id,
        {
          summary: summary.trim(),
          message: message.trim() || undefined,
          proof_photo_url: proofPhotoData,
        },
        profile,
      );
      setSubmissionStatus(response.submission_status);
      setReviewFeedback('');
      setActiveJobs?.((current) => ({
        ...current,
        WORKING: {
          ...current.WORKING,
          items: current.WORKING.items.map((job) => (
            job.assignment_id === workingJob.assignment_id
              ? {
                ...job,
                status: 'IN_PROGRESS',
                submission_status: response.submission_status,
                review_feedback: null,
                submitted_at: response.submitted_at,
              }
              : job
          )),
        },
      }));
    } catch (error) {
      setSubmissionError(error.message);
    } finally {
      setIsSubmitting(false);
    }
  }

  if (!workingJob) {
    return (
      <main className="focused-page">
        <FullPageHeader title="Worked job" backTo="/account" />
        <section className="focused-content empty-state"><h1>Job not found</h1></section>
      </main>
    );
  }

  const summaryMissing = !summary.trim();
  const photoMissing = !proofPhotoData;
  const canSubmit = timeRequirementMet
    && !summaryMissing
    && !photoMissing
    && !isReadingPhoto
    && !isSubmitting;
  const missingDetails = [
    ...(summaryMissing ? ['a work summary'] : []),
    ...(photoMissing ? ['a proof photo'] : []),
  ];
  const submitHint = !hasStartTime
    ? 'The saved job start time is unavailable. Refresh to reload this assignment.'
    : !hasDuration
      ? 'The estimated job duration is unavailable, so submission is disabled.'
      : !timeRequirementMet
        ? `${Math.ceil(Math.max(0, minimumMinutes - elapsed))} minutes until the half-time requirement is met.`
        : missingDetails.length > 0
          ? `Time requirement met. Add ${missingDetails.join(' and ')} to enable submission.`
          : 'Time requirement met. Your submission is ready.';

  return (
    <main className="focused-page">
      <FullPageHeader title="Worked job" backTo="/account" />
      <div className="focused-content worked-job-page">
        <section className="worked-job-summary">
          <span className="eyebrow eyebrow--muted">Your current work</span>
          <h1>{workingJob.title}</h1>
          <p>With {workingJob.recruiter?.display_name || 'the recruiter'} · {formatPay(workingJob.pay_amount, workingJob.currency)}</p>
          <StatusBadge tone="green">{workingJob.status.replace('_', ' ')}</StatusBadge>
          {workingJob.chat_id && <Link to={`/chats/${encodeURIComponent(workingJob.chat_id)}`}>Open assignment chat</Link>}
        </section>

        {submissionStatus === 'PENDING_REVIEW' && (
          <section className="work-submission-state" role="status">
            <StatusBadge tone="lavender">Awaiting recruiter review</StatusBadge>
            <p>Your summary and proof photo were saved. The recruiter can review them from Account → Recruited jobs.</p>
            {workingJob.chat_id && <Link to={`/chats/${encodeURIComponent(workingJob.chat_id)}`}>Discuss the review in chat</Link>}
          </section>
        )}

        {submissionStatus === 'CHANGES_REQUESTED' && (
          <section className="work-submission-state work-submission-state--feedback">
            <StatusBadge tone="yellow">Changes requested</StatusBadge>
            <p>{reviewFeedback || 'The recruiter requested an update. Revise your work and submit it again.'}</p>
            {workingJob.chat_id && <Link to={`/chats/${encodeURIComponent(workingJob.chat_id)}`}>Ask the recruiter to clarify in chat</Link>}
          </section>
        )}

        {activeReportId && (
          <section className="work-submission-state work-submission-state--feedback" role="status">
            <StatusBadge tone="yellow">Admin review in progress</StatusBadge>
            <p>Work submission and settlement are paused while this report is reviewed.</p>
            <Link to={`/account/tickets/${encodeURIComponent(activeReportId)}`}>View report ticket</Link>
          </section>
        )}

        {!activeReportId && submissionStatus === 'CHANGES_REQUESTED' && (
          <AssignmentReportForm
            assignmentId={workingJob.assignment_id}
            type="UNCLEAR_REWORK"
            hint="Please first discuss the requested changes in the assignment chat. Send this ticket if the rework remains unclear."
            onCreated={(report) => setActiveReportId(report.id)}
          />
        )}

        {!activeReportId && ['PENDING_REVIEW', 'CHANGES_REQUESTED'].includes(submissionStatus) && (
          <AssignmentReportForm
            assignmentId={workingJob.assignment_id}
            type="RECRUITER_UNFAIRNESS"
            hint="Use this if you believe the submitted work meets the agreed requirements and the review is unfair."
            onCreated={(report) => setActiveReportId(report.id)}
          />
        )}

        {!activeReportId && ['NONE', 'CHANGES_REQUESTED'].includes(submissionStatus) && (
          <AssignmentReportForm
            assignmentId={workingJob.assignment_id}
            type="UNABLE_TO_COMPLETE"
            hint="Explain what you completed, what prevented completion, and any partial progress for admin review."
            onCreated={(report) => setActiveReportId(report.id)}
          />
        )}

        {submissionStatus === 'APPROVED' && (
          <section className="work-submission-state" role="status">
            <StatusBadge tone="green">Work approved</StatusBadge>
            <p>The recruiter approved this submission and marked the assignment complete.</p>
          </section>
        )}

        {!activeReportId && submissionStatus !== 'PENDING_REVIEW' && submissionStatus !== 'APPROVED' && (
          <form className="worked-submit-card" onSubmit={submitResult}>
            <h2>{submissionStatus === 'CHANGES_REQUESTED' ? 'Resubmit your work' : 'Submit your result'}</h2>
            <p>Submission becomes available after half of the estimated work time has passed ({hasDuration ? formatDuration(duration) : 'duration unavailable'}).</p>
            <div className="work-time-progress">
              <span>{!hasTimerData
                ? 'Saved start time or job duration is unavailable.'
                : timeRequirementMet
                  ? 'Half-time requirement met'
                  : `${Math.ceil(Math.max(0, minimumMinutes - elapsed))} minutes minimum remaining`}</span>
              <div><span style={{ width: `${hasTimerData ? Math.min(100, (elapsed / minimumMinutes) * 100) : 0}%` }} /></div>
            </div>
            <p className="work-submit-hint" role="status">{submitHint}</p>
            <div className="form-field">
              <label htmlFor="work-summary">Work summary</label>
              <textarea id="work-summary" rows="5" maxLength="2000" value={summary} onChange={(event) => setSummary(event.target.value)} placeholder="Describe what you completed and what is included." />
            </div>
            <div className="form-field">
              <label htmlFor="work-photo">Proof photo <span className="optional-label">Image under 1 MB</span></label>
              <input id="work-photo" type="file" accept="image/jpeg,image/png,image/webp,image/gif" onChange={handlePhotoChange} />
              {photoName && <small className="work-photo-name">{photoName}</small>}
              {photoError && <p className="work-submit-error" role="alert">{photoError}</p>}
            </div>
            <div className="form-field">
              <label htmlFor="worker-message">Message to recruiter <span className="optional-label">Optional</span></label>
              <textarea id="worker-message" rows="3" maxLength="1000" value={message} onChange={(event) => setMessage(event.target.value)} />
            </div>
            {submissionError && <p className="work-submit-error" role="alert">{submissionError}</p>}
            <button className="button button--primary button--full" type="submit" disabled={!canSubmit}>
              {isReadingPhoto ? 'Reading proof photo...' : isSubmitting ? 'Submitting...' : 'Submit completed work'}
            </button>
          </form>
        )}
      </div>
    </main>
  );
}
