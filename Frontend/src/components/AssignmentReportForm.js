import { useState } from 'react';
import { Link } from 'react-router-dom';
import { createReport } from '../api/chatService';

const REPORT_LABELS = {
  UNCLEAR_REWORK: 'Report unclear rework',
  RECRUITER_UNFAIRNESS: 'Report an unfair review',
  UNABLE_TO_COMPLETE: 'Report incomplete work',
  RECRUITER_NON_RESPONSE: 'Report no response',
};

export default function AssignmentReportForm({
  assignmentId,
  type,
  onCreated,
  hint,
}) {
  const [expanded, setExpanded] = useState(false);
  const [subject, setSubject] = useState('');
  const [description, setDescription] = useState('');
  const [report, setReport] = useState(null);
  const [error, setError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function submit(event) {
    event.preventDefault();
    setError('');
    setIsSubmitting(true);
    try {
      const response = await createReport({
        assignment_id: assignmentId,
        type,
        subject: subject.trim(),
        description: description.trim(),
      });
      setReport(response.report);
      onCreated?.(response.report);
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setIsSubmitting(false);
    }
  }

  if (report) {
    return (
      <div className="assignment-report-success" role="status">
        <p>Your report is saved as a ticket.</p>
        <Link to={`/account/tickets/${encodeURIComponent(report.id)}`}>Track report progress</Link>
      </div>
    );
  }

  return (
    <div className="assignment-report-form">
      {!expanded ? (
        <button className="text-button" type="button" onClick={() => setExpanded(true)}>
          {REPORT_LABELS[type]}
        </button>
      ) : (
        <form onSubmit={submit}>
          <div className="assignment-report-form__heading">
            <strong>{REPORT_LABELS[type]}</strong>
            <button className="text-button" type="button" onClick={() => setExpanded(false)}>Cancel</button>
          </div>
          {hint && <p>{hint}</p>}
          <div className="form-field">
            <label htmlFor={`report-subject-${type}-${assignmentId}`}>Subject</label>
            <input
              id={`report-subject-${type}-${assignmentId}`}
              required
              minLength="3"
              maxLength="160"
              value={subject}
              onChange={(event) => setSubject(event.target.value)}
            />
          </div>
          <div className="form-field">
            <label htmlFor={`report-description-${type}-${assignmentId}`}>Explain what happened</label>
            <textarea
              id={`report-description-${type}-${assignmentId}`}
              required
              minLength={type === 'UNABLE_TO_COMPLETE' ? 30 : 10}
              rows="4"
              maxLength="3000"
              value={description}
              onChange={(event) => setDescription(event.target.value)}
            />
          </div>
          {error && <p className="work-submit-error" role="alert">{error}</p>}
          <button className="button button--primary" type="submit" disabled={isSubmitting}>
            {isSubmitting ? 'Sending report...' : 'Send to admin review'}
          </button>
        </form>
      )}
    </div>
  );
}
