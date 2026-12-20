import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate, useOutletContext, useParams } from 'react-router-dom';
import Avatar from '../components/Avatar';
import FullPageHeader from '../components/FullPageHeader';
import Icon from '../components/Icon';
import StatusBadge from '../components/StatusBadge';
import { formatDuration, formatPay, formatTimestamp, formatWorkMode } from '../utils/formatters';
import {
  createJobRequest as createMarketJobRequest,
  getJob as getMarketJob,
} from '../api/marketService';
import { isSessionValid } from '../api/authService';

export default function JobDetailPage() {
  const { jobId } = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const {
    jobDetails,
    setJobDetails,
    profile,
    requestStatuses,
    setRequestStatuses,
  } = useOutletContext();
  const [requestError, setRequestError] = useState('');
  const [requestMessage, setRequestMessage] = useState('');
  const [loadedJob, setLoadedJob] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const job = jobDetails.find((response) => response.job.id === jobId)?.job
    || (loadedJob?.job.id === jobId ? loadedJob.job : null);

  useEffect(() => {
    let cancelled = false;
    async function loadJob() {
      setIsLoading(true);
      setLoadError('');
      try {
        const detail = await getMarketJob(jobId, 'WORKER', profile);
        if (cancelled) return;
        setLoadedJob(detail);
        setJobDetails((current) => [
          ...current.filter((item) => item.job.id !== jobId),
          detail,
        ]);
      } catch (error) {
        if (!cancelled) setLoadError(error.message);
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    }
    loadJob();
    return () => {
      cancelled = true;
    };
  }, [jobId, profile, setJobDetails]);

  if (!job) {
    return (
      <main className="focused-page">
        <FullPageHeader title="Job details" />
        <section className="focused-content empty-state">
          <h1>{isLoading ? 'Loading job…' : 'We couldn’t load this job'}</h1>
          <p>{loadError || 'It may no longer be available, or the link might be out of date.'}</p>
          <Link className="button button--primary" to="/">Back to open jobs</Link>
        </section>
      </main>
    );
  }

  const isOwner = job.viewer?.is_owner === true;
  const requestStatus = requestStatuses[job.id]?.request?.status || job.viewer?.my_request_status;
  const isOpen = job.status === 'OPEN';
  const isLoggedIn = isSessionValid();
  const canRequest = job.viewer?.allowed_actions?.includes('REQUEST') === true;

  async function requestJob() {
    if (!isSessionValid()) {
      navigate('/login', { state: { from: `/jobs/${jobId}` }, replace: true });
      return;
    }
    try {
      setRequestError('');
      const response = await createMarketJobRequest(
        job.id,
        requestMessage.trim() || 'I am interested in this job.',
        profile,
      );
      setRequestStatuses((current) => ({
        ...current,
        [job.id]: response,
      }));
    } catch (error) {
      setRequestError(error.message);
    }
  }

  return (
    <main className="focused-page">
      <FullPageHeader title="Job details" />
      <div className="focused-content job-detail">
        {requestError && (
          <div className="confirmation-banner">
            <Icon name="close" />
            {requestError}
          </div>
        )}
        {location.state?.confirmation && (
          <div className="confirmation-banner"><Icon name="check" />{location.state.confirmation}</div>
        )}
        <div className="job-detail__eyebrow">
          <span className="eyebrow eyebrow--muted">{job.created_at ? formatTimestamp(job.created_at) : 'Open opportunity'}</span>
          <StatusBadge tone={isOpen ? 'green' : 'muted'}>{isOpen ? 'Open' : job.status}</StatusBadge>
        </div>
        <h1>{job.title}</h1>
        <p className="job-detail__lead">{job.description}</p>

        <div className="detail-tags">
          <span className="detail-tag"><Icon name="clock" />{formatDuration(job.duration)}</span>
          <span className="detail-tag detail-tag--pay">{formatPay(job.pay_amount, job.currency)}</span>
          <span className="detail-tag"><Icon name="location" />{job.location || formatWorkMode(job.work_mode)}</span>
        </div>

        <div className="job-detail__grid">
          <div className="job-detail__main">
            <section className="detail-section">
              <h2>Description and expected result</h2>
              <p>{job.description}</p>
              <h3>Deliverables</h3>
              <p>Agree on the final deliverable with the recruiter before work begins.</p>
            </section>
            <section className="detail-section">
              <h2>What you’ll need</h2>
              <p>{job.requirements}</p>
              <div className="skill-list">
                {(job.skills || []).map((skill) => <span className="skill-chip" key={skill}>{skill}</span>)}
              </div>
            </section>
            <section className="detail-section recruiter-section">
              <h2>About the recruiter</h2>
              <div className="recruiter-card">
                <Avatar name={job.recruiter.display_name} size="large" />
                <div>
                  <h3>{job.recruiter.display_name}</h3>
                  <p>{job.recruiter.bio}</p>
                  <span className="recruiter-card__member"><Icon name="check" size={14} /> PartTimeJobs member</span>
                </div>
              </div>
            </section>
          </div>

          <aside className="job-action-card">
            <span className="eyebrow eyebrow--muted">A little more about it</span>
            <div className="job-action-card__pay">{formatPay(job.pay_amount, job.currency)}<small>for this job</small></div>
            <div className="job-fact"><Icon name="clock" /><span><strong>{formatDuration(job.duration)}</strong><small>Estimated time</small></span></div>
            <div className="job-fact"><Icon name="location" /><span><strong>{formatWorkMode(job.work_mode)}</strong><small>{job.location || 'Work from anywhere'}</small></span></div>
            {isOwner ? (
              <Link to={`/account/active/recruiting/${job.id}`} className="button button--primary button--full">
                View applicants
              </Link>
            ) : requestStatus ? (
              <div className="request-sent">
                <span className="request-sent__check"><Icon name="check" /></span>
                <strong>Request sent</strong>
                <p>This is a demo. Your request is saved for this session only.</p>
              </div>
            ) : (
              <>
                {isOpen && canRequest && (
                  <div className="form-field">
                    <label htmlFor="request-note">Why you’re a good fit</label>
                    <textarea
                      id="request-note"
                      rows="4"
                      maxLength="1000"
                      value={requestMessage}
                      onChange={(event) => setRequestMessage(event.target.value)}
                      placeholder="Hey, I’m … I can help because …"
                    />
                  </div>
                )}
                <button
                  className="button button--primary button--full"
                  disabled={!isOpen || (isLoggedIn && !canRequest)}
                  onClick={requestJob}
                  type="button"
                >
                  {!isOpen
                    ? 'Requests are closed'
                    : !isLoggedIn
                      ? 'Log in to request this job'
                      : canRequest
                        ? 'Request this job'
                        : 'Request unavailable'}
                </button>
              </>
            )}
            <p className="job-action-card__note">No pressure. You can message the recruiter if you have a question.</p>
          </aside>
        </div>
      </div>
    </main>
  );
}
