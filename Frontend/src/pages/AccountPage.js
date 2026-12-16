import { useState } from 'react';
import { Link, useOutletContext } from 'react-router-dom';
import Avatar from '../components/Avatar';
import FullPageHeader from '../components/FullPageHeader';
import Icon from '../components/Icon';
import StatusBadge from '../components/StatusBadge';
import { jobHistoryResponse, transactionHistoryResponse } from '../data/mockData';
import { formatDate, formatDuration, formatPay } from '../utils/formatters';

export default function AccountPage() {
  const { activeJobs, profile, setProfile } = useOutletContext();
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(profile);
  const [notice, setNotice] = useState('');
  const workingJobs = activeJobs.WORKING.items;
  const recruitingJobs = activeJobs.RECRUITING.items;

  function saveProfile(event) {
    event.preventDefault();
    setProfile({
      ...profile,
      display_name: draft.display_name.trim() || profile.display_name,
      bio: draft.bio.trim(),
      skills: draft.skills,
    });
    setEditing(false);
    setNotice('Your profile was updated for this demo session.');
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

        <section className="profile-card">
          <div className="profile-card__main">
            <Avatar name={profile.display_name} size="large" />
            <div>
              <span className="eyebrow eyebrow--muted">Your profile</span>
              <h2>{profile.display_name}</h2>
              <p>{profile.bio}</p>
              <span className="profile-card__contact">{profile.email} <span>·</span> {profile.phone}</span>
              <div className="skill-list">
                {profile.skills.map((skill) => <span className="skill-chip" key={skill}>{skill}</span>)}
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
              <textarea id="profile-bio" rows="3" maxLength="300" value={draft.bio} onChange={(event) => setDraft({ ...draft, bio: event.target.value })} />
            </div>
            <div className="form-field">
              <label htmlFor="profile-skills">Skills <span className="optional-label">Separate with commas</span></label>
              <input id="profile-skills" value={draft.skills.join(', ')} onChange={(event) => updateSkills(event.target.value)} />
            </div>
            <button className="button button--primary" type="submit">Save changes</button>
          </form>
        )}

        <div className="account-section-heading">
          <div>
            <span className="eyebrow eyebrow--muted">Your activity</span>
            <h2>Jobs and history</h2>
          </div>
          <span className="account-section-heading__caption">Two sides of good work</span>
        </div>

        <div className="account-jobs-grid">
          <section className="account-list-card">
            <div className="account-list-card__heading">
              <span className="account-list-card__icon account-list-card__icon--mint"><Icon name="briefcase" /></span>
              <div><h3>Working</h3><p>Jobs you’re doing for someone else</p></div>
            </div>
            {workingJobs.length > 0 ? workingJobs.map((job) => (
              <div className="account-job-row" key={job.job_id}>
                <div className="account-job-row__main">
                  <strong>{job.title}</strong>
                  <span>With {job.recruiter.display_name} · {formatDuration(job.duration)}</span>
                  <small>Due {formatDate(job.expires_at)} · {formatPay(job.pay_amount, job.currency)}</small>
                </div>
                <StatusBadge tone="green">{job.status.replace('_', ' ')}</StatusBadge>
              </div>
            )) : <p className="card-empty">No active work just yet.</p>}
          </section>

          <section className="account-list-card">
            <div className="account-list-card__heading">
              <span className="account-list-card__icon account-list-card__icon--peach"><Icon name="user" /></span>
              <div><h3>Recruiting</h3><p>Jobs you’ve posted and people who’ve replied</p></div>
            </div>
            {recruitingJobs.length > 0 ? recruitingJobs.map((job) => (
              <Link className="account-job-row account-job-row--link" to={`/account/active/recruiting/${job.job_id}`} key={job.job_id}>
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
          </div>
          {jobHistoryResponse.items.map((item) => (
            <details className="history-row" key={item.assignment_id}>
              <summary>
                <span><strong>{item.title}</strong><small>{item.role} · {formatDate(item.completed_at)}</small></span>
                <span className="history-row__right"><StatusBadge tone={item.status === 'COMPLETED' ? 'green' : 'muted'}>{item.status}</StatusBadge><Icon name="chevron" size={17} /></span>
              </summary>
              <p>{item.status === 'COMPLETED' ? `This ${item.role.toLowerCase()} job was completed. ${item.pay_amount ? `The recorded amount was ${formatPay(item.pay_amount, item.currency)}.` : ''}` : 'This job was cancelled and is kept here for your records.'}</p>
            </details>
          ))}
        </section>

        <section className="account-history-card">
          <div className="account-list-card__heading">
            <span className="account-list-card__icon account-list-card__icon--yellow"><span>₹</span></span>
            <div><h3>Transaction history</h3><p>Payments and refunds from your jobs</p></div>
          </div>
          {transactionHistoryResponse.items.map((transaction) => (
            <details className="history-row transaction-row" key={transaction.id}>
              <summary>
                <span><strong>{jobHistoryResponse.items.find((job) => job.job_id === transaction.job_id)?.title || `Job ${transaction.job_id}`}</strong><small>{transaction.type.replace('_', ' ')} · {formatDate(transaction.created_at)}</small></span>
                <span className="history-row__right"><strong>{formatPay(transaction.amount, transaction.currency)}</strong><StatusBadge tone={transaction.status === 'SUCCEEDED' ? 'green' : 'muted'}>{transaction.status}</StatusBadge><Icon name="chevron" size={17} /></span>
              </summary>
              <p>Reference {transaction.id}. This is sample transaction information for the frontend demo.</p>
            </details>
          ))}
        </section>

        <section className="account-links-card">
          <Link to="/support"><span><strong>Contact us</strong><small>Need a hand? We’re here.</small></span><Icon name="chevron" /></Link>
          <Link to="/terms"><span><strong>Terms and policy</strong><small>How PartTimeJobs works.</small></span><Icon name="chevron" /></Link>
          <button type="button" onClick={() => setNotice('This frontend demo has no sign-in session to log out of.')}>
            <span><strong>Log out</strong><small>End your session on this device.</small></span><Icon name="chevron" />
          </button>
        </section>
        <p className="demo-note">Your account and activity above use sample data stored only in this page session.</p>
      </div>
    </main>
  );
}
