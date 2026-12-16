import { Link, useLocation, useOutletContext, useParams } from 'react-router-dom';
import Avatar from '../components/Avatar';
import FullPageHeader from '../components/FullPageHeader';
import Icon from '../components/Icon';
import StatusBadge from '../components/StatusBadge';
import { formatDuration, formatPay, formatTimestamp, formatWorkMode } from '../utils/formatters';

export default function JobDetailPage() {
  const { jobId } = useParams();
  const location = useLocation();
  const {
    jobDetails,
    profile,
    requestStatuses,
    setRequestStatuses,
  } = useOutletContext();
  const job = jobDetails.find((response) => response.job.id === jobId)?.job;

  if (!job) {
    return (
      <main className="focused-page">
        <FullPageHeader title="Job details" />
        <section className="focused-content empty-state">
          <h1>We couldn't find that job</h1>
          <p>It may have been removed, or the link might be out of date.</p>
          <Link className="button button--primary" to="/">Back to open jobs</Link>
        </section>
      </main>
    );
  }

  const isOwner = job.viewer?.is_owner === true;
  const requestStatus = requestStatuses[job.id]?.request?.status || job.viewer?.my_request_status;
  const isOpen = job.status === 'OPEN';
  const canRequest = job.viewer?.allowed_actions?.includes('REQUEST') === true;

  function requestJob() {
    const requestBody = { message: 'I am interested in this job.' };
    setRequestStatuses((current) => ({
      ...current,
      [job.id]: {
        request: {
          id: `req-demo-${job.id}`,
          job_id: job.id,
          worker_id: profile.id,
          status: 'PENDING',
          message: requestBody.message,
          created_at: new Date().toISOString(),
        },
      },
    }));
  }

  return (
    <main className="focused-page">
      <FullPageHeader title="Job details" />
      <div className="focused-content job-detail">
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
                {job.skills.map((skill) => <span className="skill-chip" key={skill}>{skill}</span>)}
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
              <button className="button button--primary button--full" disabled={!isOpen || !canRequest} onClick={requestJob} type="button">
                {isOpen && canRequest ? 'Request this job' : 'Requests are closed'}
              </button>
            )}
            <p className="job-action-card__note">No pressure. You can message the recruiter if you have a question.</p>
          </aside>
        </div>
      </div>
    </main>
  );
}
