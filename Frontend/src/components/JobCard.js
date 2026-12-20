import { Link } from 'react-router-dom';
import Avatar from './Avatar';
import Icon from './Icon';
import { formatDuration, formatPay, formatWorkMode } from '../utils/formatters';

export default function JobCard({ job }) {
  const workMode = formatWorkMode(job.work_mode);
  const skills = job.skills || [];

  return (
    <Link to={`/jobs/${job.id}`} className="job-card">
      <div className="job-card__topline">
        <span className="job-card__category">{skills[0] || 'General work'}</span>
        <span className="job-card__posted">{job.status === 'OPEN' ? 'Open now' : job.status}</span>
      </div>
      <h3>{job.title}</h3>
      <p className="job-card__description">{job.description_preview}</p>
      <div className="job-card__tags">
        <span className="job-tag"><Icon name="clock" size={15} />{formatDuration(job.duration)}</span>
        <span className="job-tag job-tag--pay">{formatPay(job.pay_amount, job.currency)}</span>
      </div>
      <div className="job-card__footer">
        <span className="job-card__location">
          <Icon name="location" size={15} />
          {workMode === 'Remote' ? 'Remote' : job.location}
        </span>
        <span className="job-card__recruiter">
          <Avatar name={job.recruiter.display_name} size="tiny" />
          {job.recruiter.display_name}
        </span>
      </div>
    </Link>
  );
}
