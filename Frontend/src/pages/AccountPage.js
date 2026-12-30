import { useEffect, useState } from 'react';
import { Link, useNavigate, useOutletContext } from 'react-router-dom';
import Avatar from '../components/Avatar';
import FullPageHeader from '../components/FullPageHeader';
import Icon from '../components/Icon';
import LoadingBanner from '../components/LoadingBanner';
import StatusBadge from '../components/StatusBadge';
import RatingStars from '../components/RatingStars';
import AssignmentReportForm from '../components/AssignmentReportForm';
import { formatDate, formatDuration, formatPay } from '../utils/formatters';
import { clearSession, updateUserProfile } from '../api/authService';
import { getTransactionHistory } from '../api/paymentService';
import {
  completeAssignment,
  getMyAssignments,
  getPublicUserRating,
  withdrawApplication,
} from '../api/marketService';

export default function AccountPage() {
  const {
    apiError = '',
    activeJobs = { WORKING: { items: [] }, RECRUITING: { items: [] } },
    jobHistory = { items: [] },
    applications = { items: [] },
    marketDataLoading = false,
    setApplications = () => {},
    profile = {
      id: '',
      display_name: '',
      email: '',
      phone: '',
      headline: '',
      bio: '',
      location: '',
      education: '',
      institution: '',
      experience: '',
      skills: [],
    },
    setProfile = () => {},
  } = useOutletContext() || {};
  const navigate = useNavigate();
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(profile);
  const [notice, setNotice] = useState('');
  const [myAssignments, setMyAssignments] = useState([]);
  const [assignmentsLoading, setAssignmentsLoading] = useState(true);
  const [assignmentError, setAssignmentError] = useState('');
  const [profileRating, setProfileRating] = useState({ average: 0, count: 0 });
  const [profileRatingLoaded, setProfileRatingLoaded] = useState(false);
  const [profileRatingError, setProfileRatingError] = useState('');
  const [completingAssignmentId, setCompletingAssignmentId] = useState('');
  const [transactions, setTransactions] = useState([]);
  const [transactionsLoading, setTransactionsLoading] = useState(true);
  const [transactionError, setTransactionError] = useState('');
  const [currentTimeMs, setCurrentTimeMs] = useState(Date.now());
  const workingJobs = activeJobs.WORKING.items;
  const recruitingJobs = activeJobs.RECRUITING.items;

  useEffect(() => {
    const timer = window.setInterval(() => setCurrentTimeMs(Date.now()), 60_000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    let cancelled = false;
    setProfileRatingLoaded(false);
    setProfileRatingError('');
    setAssignmentError('');
    getMyAssignments()
      .then((response) => {
        if (!cancelled) setMyAssignments(response.items);
      })
      .catch((error) => {
        if (!cancelled) setAssignmentError(error.message);
      })
      .finally(() => {
        if (!cancelled) setAssignmentsLoading(false);
      });
    if (profile.id) {
      getPublicUserRating(profile.id)
        .then((response) => {
          if (!cancelled) {
            setProfileRating(response);
            setProfileRatingLoaded(true);
          }
        })
        .catch((error) => {
          if (!cancelled) setProfileRatingError(error.message);
        });
    }
    return () => { cancelled = true; };
  }, [profile.id]);

  useEffect(() => {
    if (!profile.id) {
      setTransactions([]);
      setTransactionsLoading(false);
      return undefined;
    }

    let cancelled = false;
    setTransactionsLoading(true);
    setTransactionError('');
    setTransactions([]);
    getTransactionHistory(0, 3)
      .then((response) => {
        if (!cancelled) setTransactions(response.items);
      })
      .catch((error) => {
        if (!cancelled) setTransactionError(error.message);
      })
      .finally(() => {
        if (!cancelled) setTransactionsLoading(false);
      });
    return () => { cancelled = true; };
  }, [profile.id]);

  async function confirmAssignmentCompletion(assignment) {
    setAssignmentError('');
    setCompletingAssignmentId(assignment.assignment_id);
    try {
      const response = await completeAssignment(assignment.assignment_id, profile);
      setMyAssignments((current) => current.map((item) => (
        item.assignment_id === assignment.assignment_id ? { ...item, ...response } : item
      )));
      setNotice(response.status === 'COMPLETED'
        ? 'Both participants confirmed. This work is complete.'
        : 'Your confirmation is saved. Completion is waiting for the other participant.');
    } catch (error) {
      setAssignmentError(error.message);
    } finally {
      setCompletingAssignmentId('');
    }
  }

  async function cancelApplication(application) {
    if (!window.confirm('Cancel this application?')) return;
    try {
      await withdrawApplication(application.job_id, application.request_id, profile);
      setApplications((current) => ({
        ...current,
        items: current.items.map((item) =>
          item.request_id === application.request_id
            ? { ...item, status: 'WITHDRAWN' }
            : item,
        ),
      }));
      setNotice('Your application was cancelled.');
    } catch (error) {
      setNotice(error.message);
    }
  }

  async function saveProfile(event) {
    event.preventDefault();
    const updatedProfile = {
      display_name: draft.display_name.trim() || profile.display_name,
      phone: draft.phone,
      avatar_url: draft.avatar_url,
      headline: draft.headline.trim(),
      bio: draft.bio.trim(),
      location: draft.location.trim(),
      education: draft.education.trim(),
      institution: draft.institution.trim(),
      experience: draft.experience.trim(),
      skills: draft.skills,
    };
    try {
      const response = await updateUserProfile(updatedProfile);
      setProfile(response.data.user);
      setEditing(false);
      setNotice('Your profile was updated.');
    } catch (error) {
      setNotice(error.message);
    }
  }

  function updateSkills(value) {
    setDraft((current) => ({
      ...current,
      skills: value.split(',').map((skill) => skill.trim()).filter(Boolean),
    }));
  }

  return (
    <main className="focused-page account-page">
      <FullPageHeader title="Your account" />
      <div className="focused-content account-content">
        <div className="account-heading">
          <div>
            <span className="eyebrow eyebrow--muted">A home for your work</span>
            <h1>Your account</h1>
          </div>
          <Link className="account-heading__home" to="/">Back to jobs <span aria-hidden="true">→</span></Link>
        </div>

        {notice && <div className="confirmation-banner"><Icon name="check" />{notice}</div>}
        {apiError && <p className="auth-error" role="alert">{apiError}</p>}

        <section className="profile-card">
          <div className="profile-card__main">
            <Avatar name={profile.display_name} size="large" />
            <div className="profile-card__identity">
              <span className="eyebrow eyebrow--muted">Your profile</span>
              <h2>{profile.display_name}</h2>
              <strong className="profile-card__headline">{profile.headline}</strong>
              <div className="profile-rating-summary profile-rating-summary--account">
                <RatingStars value={profileRating.average} />
                <strong>{profileRatingLoaded ? profileRating.average.toFixed(1) : '...'}</strong>
                <span>{profileRatingError || (profileRatingLoaded
                  ? `${profileRating.count} ${profileRating.count === 1 ? 'rating' : 'ratings'}`
                  : 'Loading rating')}</span>
              </div>
              <span className="profile-card__contact">{profile.email} <span>·</span> {profile.phone}</span>
              <div className="profile-card__details">
                <div>
                  <span className="profile-card__detail-label">About</span>
                  <p>{profile.bio}</p>
                </div>
                <div>
                  <span className="profile-card__detail-label">Education</span>
                  <p><strong>{profile.education}</strong><small>{profile.institution}</small></p>
                </div>
                <div>
                  <span className="profile-card__detail-label">Experience</span>
                  <p>{profile.experience}</p>
                </div>
                <div>
                  <span className="profile-card__detail-label">Location</span>
                  <p>{profile.location}</p>
                </div>
              </div>
              <div>
                <span className="profile-card__detail-label">Skills</span>
                <div className="skill-list">
                  {(profile.skills || []).map((skill) => <span className="skill-chip" key={skill}>{skill}</span>)}
                </div>
              </div>
            </div>
          </div>
          <button className="button button--outline" type="button" onClick={() => {
            setDraft(profile);
            setEditing((current) => !current);
          }}>
            {editing ? 'Cancel editing' : 'Edit profile'}
          </button>
        </section>

        {editing && (
          <form className="profile-edit-form" onSubmit={saveProfile}>
            <div className="form-field">
              <label htmlFor="profile-name">Display name</label>
              <input id="profile-name" value={draft.display_name} onChange={(event) => setDraft({ ...draft, display_name: event.target.value })} />
            </div>
            <div className="form-field">
              <label htmlFor="profile-bio">About you</label>
              <textarea id="profile-bio" rows="4" maxLength="500" value={draft.bio} onChange={(event) => setDraft({ ...draft, bio: event.target.value })} />
            </div>
            <div className="form-field">
              <label htmlFor="profile-headline">Professional headline</label>
              <input id="profile-headline" value={draft.headline} onChange={(event) => setDraft({ ...draft, headline: event.target.value })} />
            </div>
            <div className="form-field">
              <label htmlFor="profile-location">Location</label>
              <input id="profile-location" value={draft.location} onChange={(event) => setDraft({ ...draft, location: event.target.value })} />
            </div>
            <div className="form-field">
              <label htmlFor="profile-education">Education</label>
              <input id="profile-education" value={draft.education} onChange={(event) => setDraft({ ...draft, education: event.target.value })} />
            </div>
            <div className="form-field">
              <label htmlFor="profile-institution">Institution</label>
              <input id="profile-institution" value={draft.institution} onChange={(event) => setDraft({ ...draft, institution: event.target.value })} />
            </div>
            <div className="form-field">
              <label htmlFor="profile-experience">Experience</label>
              <input id="profile-experience" value={draft.experience} onChange={(event) => setDraft({ ...draft, experience: event.target.value })} />
            </div>
            <div className="form-field">
              <label htmlFor="profile-skills">Skills <span className="optional-label">Separate with commas</span></label>
              <input id="profile-skills" value={draft.skills.join(', ')} onChange={(event) => updateSkills(event.target.value)} />
            </div>
            <button className="button button--primary" type="submit">Save changes</button>
          </form>
        )}

        <section className="account-list-card assignment-confirmations">
          <div className="account-list-card__heading">
            <span className="account-list-card__icon account-list-card__icon--mint"><Icon name="check" /></span>
            <div><h3>Work completion</h3><p>Both participants confirm before a job is completed</p></div>
          </div>
          {assignmentError && <p className="assignment-confirmations__error" role="alert">{assignmentError}</p>}
          {assignmentsLoading ? <LoadingBanner>Loading your assignments…</LoadingBanner> : assignmentError ? null : (
            myAssignments.filter((assignment) => assignment.status !== 'CANCELLED').length > 0
              ? myAssignments.filter((assignment) => assignment.status !== 'CANCELLED').map((assignment) => (
                <div className="assignment-confirmation-row" key={assignment.assignment_id}>
                  <div className="account-job-row__main">
                    <strong>{assignment.title}</strong>
                    <span>With {assignment.other_display_name}</span>
                    {assignment.status === 'COMPLETED' ? (
                      <small>Both participants confirmed completion.</small>
                    ) : assignment.submission_status === 'PENDING_REVIEW' ? (
                      <small>Submitted work is waiting for the recruiter’s review.</small>
                    ) : assignment.submission_status === 'CHANGES_REQUESTED' ? (
                      <small>Changes were requested; resubmit the work before confirming completion.</small>
                    ) : assignment.my_completed_at ? (
                      <small>Your confirmation is saved; waiting for the other participant.</small>
                    ) : (
                      <small>Confirm when the agreed work is complete.</small>
                    )}
                    {assignment.chat_id && (
                      <Link to={`/chats/${encodeURIComponent(assignment.chat_id)}`}>Open assignment chat</Link>
                    )}
                  </div>
                  {assignment.status === 'COMPLETED' ? (
                    assignment.has_been_reported ? (
                      <span className="text-button">Settled by report · ratings disabled</span>
                    ) : (
                      <Link className="text-button" to={`/profiles/${encodeURIComponent(assignment.other_user_id)}`}>
                        Rate or view profile
                      </Link>
                    )
                  ) : ['PENDING_REVIEW', 'CHANGES_REQUESTED'].includes(assignment.submission_status) ? (
                    <Link
                      className="button button--outline"
                      to={assignment.participant_role === 'RECRUITER'
                        ? '/account/recruited'
                        : `/account/worked/${encodeURIComponent(assignment.job_id)}`}
                    >
                      {assignment.participant_role === 'RECRUITER' ? 'Review submission' : 'Review requested changes'}
                    </Link>
                  ) : (
                    <button
                      className="button button--outline"
                      disabled={Boolean(assignment.my_completed_at) || completingAssignmentId === assignment.assignment_id}
                      onClick={() => confirmAssignmentCompletion(assignment)}
                      type="button"
                    >
                      {completingAssignmentId === assignment.assignment_id
                        ? 'Saving...'
                        : assignment.my_completed_at ? 'Confirmed' : 'Confirm complete'}
                    </button>
                  )}
                  {assignment.participant_role === 'RECRUITER'
                    && ['CONFIRMED', 'IN_PROGRESS'].includes(assignment.status)
                    && assignment.submission_status === 'NONE'
                    && !assignment.active_report_id
                    && Date.parse(assignment.chat_expires_at) <= currentTimeMs && (
                      <AssignmentReportForm
                        assignmentId={assignment.assignment_id}
                        type="RECRUITER_NON_RESPONSE"
                        hint="The assignment chat has expired and no work submission was made. Explain the attempts to contact the worker."
                        onCreated={(report) => setMyAssignments((current) => current.map((item) => (
                          item.assignment_id === assignment.assignment_id
                            ? { ...item, active_report_id: report.id }
                            : item
                        )))}
                      />
                    )}
                  {assignment.active_report_id && (
                    <Link className="text-button" to={`/account/tickets/${encodeURIComponent(assignment.active_report_id)}`}>
                      View report ticket
                    </Link>
                  )}
                </div>
              ))
              : <p className="card-empty">No active assignments to confirm.</p>
          )}
        </section>

        <div className="account-section-heading">
          <div>
            <span className="eyebrow eyebrow--muted">Your activity</span>
            <h2>Jobs and history</h2>
          </div>
          <Link className="section-see-all" to="/account/recruited">Review jobs and submitted work <span aria-hidden="true">›</span></Link>
        </div>

        <section className="account-list-card applications-card">
          <div className="account-list-card__heading">
            <span className="account-list-card__icon account-list-card__icon--lavender"><Icon name="briefcase" /></span>
            <div><h3>My applications</h3><p>Requests you have sent to recruiters</p></div>
          </div>
          {marketDataLoading ? <LoadingBanner>Loading your applications…</LoadingBanner> : apiError ? null : applications.items.length > 0 ? applications.items.map((application) => {
            const cancellable = application.status === 'PENDING';
            return (
              <div className="account-job-row application-row" key={application.request_id}>
                <div className="account-job-row__main">
                  <strong>{application.title}</strong>
                  <span>With {application.recruiter.display_name}</span>
                  <small>Applied {formatDate(application.applied_at)} · {formatPay(application.pay_amount, application.currency)}</small>
                </div>
                <div className="application-row__actions">
                  <StatusBadge tone={application.status === 'WITHDRAWN' ? 'muted' : 'green'}>
                    {application.status.replace('_', ' ')}
                  </StatusBadge>
                  {cancellable && (
                    <button
                      type="button"
                      className="text-button application-cancel"
                      onClick={() => cancelApplication(application)}
                    >
                      Cancel
                    </button>
                  )}
                </div>
              </div>
            );
          }) : <p className="card-empty">You have not applied to any jobs yet.</p>}
        </section>

        <div className="account-jobs-grid">
          <section className="account-list-card">
            <div className="account-list-card__heading">
              <span className="account-list-card__icon account-list-card__icon--mint"><Icon name="briefcase" /></span>
              <div><h3>Worked</h3><p>Jobs you’re doing for someone else</p></div>
            </div>
            {marketDataLoading ? <LoadingBanner>Loading your work…</LoadingBanner> : apiError ? null : workingJobs.length > 0 ? workingJobs.map((job) => (
              <Link className="account-job-row account-job-row--link" to={`/account/worked/${job.job_id}`} key={job.job_id}>
                <div className="account-job-row__main">
                  <strong>{job.title}</strong>
                  <span>With {job.recruiter.display_name} · {formatDuration(job.duration)}</span>
                  <small>Due {formatDate(job.expires_at)} · {formatPay(job.pay_amount, job.currency)}</small>
                </div>
                <StatusBadge tone="green">{job.status.replace('_', ' ')}</StatusBadge>
                <Icon name="chevron" />
              </Link>
            )) : <p className="card-empty">No active work just yet.</p>}
          </section>

          <section className="account-list-card">
            <div className="account-list-card__heading">
              <span className="account-list-card__icon account-list-card__icon--peach"><Icon name="user" /></span>
              <div><h3>Recruited</h3><p>Jobs you’ve posted and people who’ve joined</p></div>
            </div>
            {marketDataLoading ? <LoadingBanner>Loading your jobs…</LoadingBanner> : apiError ? null : recruitingJobs.length > 0 ? recruitingJobs.map((job) => (
              <Link className="account-job-row account-job-row--link" to="/account/recruited" key={job.job_id}>
                <div className="account-job-row__main">
                  <strong>{job.title}</strong>
                  <span>{job.request_count} requests · Closes {formatDate(job.expires_at)}</span>
                  <small>{formatPay(job.pay_amount, job.currency)} · <StatusBadge tone="green">{job.status}</StatusBadge></small>
                </div>
                <Icon name="chevron" />
              </Link>
            )) : <p className="card-empty">You haven’t posted a job yet.</p>}
          </section>
        </div>

        <section className="account-history-card">
          <div className="account-list-card__heading">
            <span className="account-list-card__icon account-list-card__icon--lavender"><Icon name="calendar" /></span>
            <div><h3>Job history</h3><p>Finished and closed work</p></div>
            <Link className="section-see-all" to="/account/history">See all <span aria-hidden="true">›</span></Link>
          </div>
          {marketDataLoading ? <LoadingBanner>Loading job history…</LoadingBanner> : apiError ? null : jobHistory.items.length === 0 ? (
            <p className="card-empty">No completed jobs yet.</p>
          ) : jobHistory.items.slice(0, 3).map((item) => (
            <details className="history-row" key={item.assignment_id}>
              <summary>
                <span>
                  <strong>{item.title}</strong>
                  <small>
                    {item.role === 'WORKER' ? 'Worked on this job' : 'Recruited for this job'}
                    {' · '}
                    {formatDate(item.end_time || item.completed_at || item.start_time)}
                  </small>
                </span>
                <span className="history-row__right">
                  <StatusBadge tone={item.role === 'WORKER' ? 'green' : 'lavender'}>
                    {item.role === 'WORKER' ? 'Worked' : 'Recruited'}
                  </StatusBadge>
                  <StatusBadge tone={item.status === 'COMPLETED' ? 'green' : 'muted'}>{item.status}</StatusBadge>
                  <Icon name="chevron" size={17} />
                </span>
              </summary>
              <p>
                {item.role === 'WORKER'
                  ? 'You worked on this job.'
                  : 'You recruited for this job.'}
                {' '}
                {item.start_time ? `Started ${formatDate(item.start_time)}.` : ''}
                {' '}
                {item.end_time ? `Ended ${formatDate(item.end_time)}.` : ''}
                {' '}
                {item.pay_amount ? `Recorded amount: ${formatPay(item.pay_amount, item.currency)}.` : ''}
              </p>
            </details>
          ))}
        </section>

        <section className="account-history-card">
          <div className="account-list-card__heading">
            <span className="account-list-card__icon account-list-card__icon--yellow"><span>₹</span></span>
            <div><h3>Transaction history</h3><p>Latest payments and refunds</p></div>
            <Link className="section-see-all" to="/account/transactions">See all <span aria-hidden="true">›</span></Link>
          </div>
          {transactionsLoading && <p className="card-empty">Loading transactions...</p>}
          {!transactionsLoading && transactionError && <p className="card-empty" role="alert">{transactionError}</p>}
          {!transactionsLoading && !transactionError && transactions.length === 0 && (
            <p className="card-empty">No transactions yet.</p>
          )}
          {!transactionsLoading && !transactionError && transactions.map((transaction) => {
            const historyJob = jobHistory.items.find((job) => job.job_id === transaction.job_id);
            const participation = transaction.role === 'WORKER' ? 'Worked' : 'Recruited';
            const participationTone = transaction.role === 'WORKER' ? 'green' : 'lavender';
            return (
              <details className="history-row transaction-row" key={transaction.id}>
                <summary>
                  <span>
                    <strong>{historyJob?.title || `Job ${transaction.job_id}`}</strong>
                    <small>{transaction.type.replace('_', ' ')} · {participation} · {formatDate(transaction.created_at)}</small>
                  </span>
                  <span className="history-row__right">
                    <StatusBadge tone={participationTone}>{participation}</StatusBadge>
                    <strong>{formatPay(transaction.amount, transaction.currency)}</strong>
                    <StatusBadge tone={transaction.status === 'SUCCEEDED' || transaction.status === 'REFUNDED' ? 'green' : 'muted'}>{transaction.status}</StatusBadge>
                    <Icon name="chevron" size={17} />
                  </span>
                </summary>
                <p>Reference {transaction.id}. This is {participation.toLowerCase()}-related PaymentService transaction information.</p>
              </details>
            );
          })}
        </section>

        <section className="account-list-card account-tickets-card">
          <div className="account-list-card__heading">
            <span className="account-list-card__icon account-list-card__icon--yellow"><Icon name="calendar" /></span>
            <div><h3>My tickets</h3><p>View report history, messages, decisions, and progress</p></div>
            <Link className="section-see-all" to="/account/tickets">Open tickets <span aria-hidden="true">›</span></Link>
          </div>
        </section>

        <section className="account-links-card">
          <Link to="/support"><span><strong>Contact us</strong><small>Need a hand? We’re here.</small></span><Icon name="chevron" /></Link>
          <Link to="/terms"><span><strong>Terms and policy</strong><small>How PartTimeJobs works.</small></span><Icon name="chevron" /></Link>
          <button type="button" onClick={() => {
            clearSession();
            navigate('/login', { replace: true });
          }}>
            <span><strong>Log out</strong><small>End your session on this device.</small></span><Icon name="chevron" />
          </button>
        </section>
      </div>
    </main>
  );
}
