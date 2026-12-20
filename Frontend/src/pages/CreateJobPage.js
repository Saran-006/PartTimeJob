import { useState } from 'react';
import { useNavigate, useOutletContext } from 'react-router-dom';
import FullPageHeader from '../components/FullPageHeader';
import Icon from '../components/Icon';
import {
  createJob as createMarketJob,
  getJob as getMarketJob,
} from '../api/marketService';

const blankForm = {
  title: '',
  description: '',
  requirements: '',
  skills: [],
  durationValue: '',
  durationUnit: 'hours',
  payAmount: '',
  workMode: 'Remote',
  location: '',
  requestDeadline: '',
  expiresAt: '',
};

export default function CreateJobPage() {
  const { jobDetails, jobs, profile, setJobDetails, setJobs } = useOutletContext();
  const [form, setForm] = useState(blankForm);
  const [skillInput, setSkillInput] = useState('');
  const [errors, setErrors] = useState({});
  const [submitError, setSubmitError] = useState('');
  const navigate = useNavigate();

  function updateField(event) {
    const { name, value } = event.target;
    setForm((current) => ({ ...current, [name]: value }));
  }

  function addSkill(event) {
    event.preventDefault();
    const skill = skillInput.trim().replace(/,$/, '');
    if (skill && !form.skills.some((item) => item.toLowerCase() === skill.toLowerCase())) {
      setForm((current) => ({ ...current, skills: [...current.skills, skill] }));
    }
    setSkillInput('');
  }

  function removeSkill(skillToRemove) {
    setForm((current) => ({
      ...current,
      skills: current.skills.filter((skill) => skill !== skillToRemove),
    }));
  }

  function validate() {
    const nextErrors = {};
    if (!form.title.trim()) nextErrors.title = 'Add a title for the job.';
    if (!form.description.trim()) nextErrors.description = 'Tell people what the work involves.';
    if (!form.requirements.trim()) nextErrors.requirements = 'Add the skills or details someone will need.';
    if (!Number.isFinite(Number(form.durationValue)) || Number(form.durationValue) <= 0) {
      nextErrors.durationValue = 'Duration must be greater than zero.';
    }
    if (!Number.isFinite(Number(form.payAmount)) || Math.round(Number(form.payAmount) * 100) <= 0) {
      nextErrors.payAmount = 'Pay must be at least ₹0.01.';
    }
    if (form.workMode === 'On-site' && !form.location.trim()) {
      nextErrors.location = 'Add a location for on-site work.';
    }

    const now = Date.now();
    const deadline = new Date(form.requestDeadline).getTime();
    const expiry = new Date(form.expiresAt).getTime();
    if (!form.requestDeadline || !Number.isFinite(deadline) || deadline <= now) {
      nextErrors.requestDeadline = 'Choose a deadline in the future.';
    }
    if (!form.expiresAt || !Number.isFinite(expiry) || expiry <= now) {
      nextErrors.expiresAt = 'Choose an expiry time in the future.';
    } else if (Number.isFinite(deadline) && expiry <= deadline) {
      nextErrors.expiresAt = 'Expiry must be after the request deadline.';
    }

    setErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  }

  async function submitJob(event) {
    event.preventDefault();
    if (!validate()) return;

    const createJobRequest = {
      title: form.title.trim(),
      description: form.description.trim(),
      requirements: form.requirements.trim(),
      skills: form.skills,
      duration: {
        value: Number(form.durationValue),
        unit: form.durationUnit === 'hours' ? 'HOUR' : 'DAY',
      },
      pay_amount: Math.round(Number(form.payAmount) * 100),
      currency: 'INR',
      work_mode: form.workMode === 'Remote' ? 'REMOTE' : 'ON_SITE',
      location: form.workMode === 'Remote' ? null : form.location.trim(),
      request_deadline: new Date(form.requestDeadline).toISOString(),
      expires_at: new Date(form.expiresAt).toISOString(),
      slots: 1,
    };
    try {
      setSubmitError('');
      const created = await createMarketJob(createJobRequest, profile);
      const id = created.job.id;
      const detail = await getMarketJob(id, 'WORKER', profile);
      const newJob = detail.job;
      const newJobSummary = {
        id: newJob.id,
        title: newJob.title,
        description_preview: newJob.description.slice(0, 160),
        duration: newJob.duration,
        pay_amount: newJob.pay_amount,
        currency: newJob.currency,
        work_mode: newJob.work_mode,
        location: newJob.location,
        recruiter: newJob.recruiter,
        status: newJob.status,
        skills: newJob.skills,
      };

      setJobs([newJobSummary, ...jobs]);
      setJobDetails([...jobDetails, detail]);
      navigate(`/jobs/${id}`, {
        state: { confirmation: 'Your job was created in MarketService.' },
      });
    } catch (error) {
      setSubmitError(error.message);
    }
  }

  return (
    <main className="focused-page">
      <FullPageHeader title="Post a job" label="Close and go back" />
      <div className="focused-content create-job-page">
        <div className="create-job-intro">
          <span className="eyebrow eyebrow--muted">A few details, then you’re done</span>
          <h1>Post a small job.</h1>
          <p>Share what you need and find someone who’s a good fit. You can always chat through the details later.</p>
        </div>

        <form className="job-form" onSubmit={submitJob} noValidate>
          {submitError && (
            <div className="confirmation-banner">
              <Icon name="close" />
              {submitError}
            </div>
          )}
          <div className="form-section">
            <div className="form-section__heading"><span>01</span><h2>The basics</h2></div>
            <div className="form-field">
              <label htmlFor="title">Job title</label>
              <input id="title" name="title" maxLength="100" placeholder="e.g. Help with product photos" value={form.title} onChange={updateField} aria-invalid={Boolean(errors.title)} />
              {errors.title && <span className="field-error">{errors.title}</span>}
            </div>
            <div className="form-field">
              <label htmlFor="description">What needs to be done?</label>
              <textarea id="description" name="description" rows="4" maxLength="1200" placeholder="Describe the work and what a good result looks like." value={form.description} onChange={updateField} aria-invalid={Boolean(errors.description)} />
              {errors.description && <span className="field-error">{errors.description}</span>}
            </div>
            <div className="form-field">
              <label htmlFor="requirements">Requirements</label>
              <textarea id="requirements" name="requirements" rows="3" maxLength="800" placeholder="What should someone know or be able to do?" value={form.requirements} onChange={updateField} aria-invalid={Boolean(errors.requirements)} />
              {errors.requirements && <span className="field-error">{errors.requirements}</span>}
            </div>
            <div className="form-field">
              <label htmlFor="skill-input">Skills <span className="optional-label">Optional</span></label>
              <div className="skill-entry">
                <input id="skill-input" placeholder="Add a skill and press Enter" value={skillInput} onChange={(event) => setSkillInput(event.target.value)} onKeyDown={(event) => {
                  if (event.key === 'Enter' || event.key === ',') addSkill(event);
                }} />
                <button className="button button--outline" type="button" onClick={addSkill}>Add</button>
              </div>
              {form.skills.length > 0 && (
                <div className="skill-list">
                  {form.skills.map((skill) => (
                    <span className="skill-chip" key={skill}>
                      {skill}
                      <button type="button" onClick={() => removeSkill(skill)} aria-label={`Remove ${skill}`}><Icon name="close" size={13} /></button>
                    </span>
                  ))}
                </div>
              )}
            </div>
          </div>

          <div className="form-section">
            <div className="form-section__heading"><span>02</span><h2>Time and pay</h2></div>
            <div className="form-row">
              <div className="form-field">
                <label htmlFor="durationValue">How long will it take?</label>
                <div className="input-with-select">
                  <input id="durationValue" name="durationValue" type="number" min="0.1" step="0.1" placeholder="3" value={form.durationValue} onChange={updateField} aria-invalid={Boolean(errors.durationValue)} />
                  <select name="durationUnit" aria-label="Duration unit" value={form.durationUnit} onChange={updateField}>
                    <option value="hours">Hours</option><option value="days">Days</option>
                  </select>
                </div>
                {errors.durationValue && <span className="field-error">{errors.durationValue}</span>}
              </div>
              <div className="form-field">
                <label htmlFor="payAmount">Pay <span className="optional-label">INR</span></label>
                <div className="currency-input"><span>₹</span><input id="payAmount" name="payAmount" type="number" min="0.01" step="0.01" placeholder="1,200" value={form.payAmount} onChange={updateField} aria-invalid={Boolean(errors.payAmount)} /></div>
                {errors.payAmount && <span className="field-error">{errors.payAmount}</span>}
              </div>
            </div>
          </div>

          <div className="form-section">
            <div className="form-section__heading"><span>03</span><h2>Where and when</h2></div>
            <div className="form-field">
              <label>Work mode</label>
              <div className="choice-row">
                {['Remote', 'On-site'].map((mode) => (
                  <label className={`choice-card${form.workMode === mode ? ' is-selected' : ''}`} key={mode}>
                    <input type="radio" name="workMode" value={mode} checked={form.workMode === mode} onChange={updateField} />
                    <span className="choice-card__mark" />
                    <span><strong>{mode}</strong><small>{mode === 'Remote' ? 'From wherever you are' : 'Meet up at a location'}</small></span>
                  </label>
                ))}
              </div>
            </div>
            {form.workMode === 'On-site' && (
              <div className="form-field">
                <label htmlFor="location">Location</label>
                <input id="location" name="location" placeholder="Area, city" value={form.location} onChange={updateField} aria-invalid={Boolean(errors.location)} />
                {errors.location && <span className="field-error">{errors.location}</span>}
              </div>
            )}
            <div className="form-row">
              <div className="form-field">
                <label htmlFor="requestDeadline">Request deadline</label>
                <input id="requestDeadline" name="requestDeadline" type="datetime-local" value={form.requestDeadline} onChange={updateField} aria-invalid={Boolean(errors.requestDeadline)} />
                {errors.requestDeadline && <span className="field-error">{errors.requestDeadline}</span>}
              </div>
              <div className="form-field">
                <label htmlFor="expiresAt">Job expiry</label>
                <input id="expiresAt" name="expiresAt" type="datetime-local" value={form.expiresAt} onChange={updateField} aria-invalid={Boolean(errors.expiresAt)} />
                {errors.expiresAt && <span className="field-error">{errors.expiresAt}</span>}
              </div>
            </div>
            <p className="form-helper"><Icon name="briefcase" size={15} /> Worker slots are set to one for this project.</p>
          </div>

          <div className="form-submit-row">
            <span>Your listing stays on this device for now. No backend is connected.</span>
            <button className="button button--primary" type="submit">Preview job <span aria-hidden="true">→</span></button>
          </div>
        </form>
      </div>
    </main>
  );
}
