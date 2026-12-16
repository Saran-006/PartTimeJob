import { Link, useLocation, useOutletContext, useParams } from 'react-router-dom';
import Avatar from '../components/Avatar';
import FullPageHeader from '../components/FullPageHeader';
import Icon from '../components/Icon';
import StatusBadge from '../components/StatusBadge';
import { jobRequestsByJob } from '../data/mockData';
import { formatPay } from '../utils/formatters';

export default function PaymentPage() {
  const { paymentId } = useParams();
  const location = useLocation();
  const { jobDetails, selectionResponse } = useOutletContext();
  const selection = location.state?.selection || selectionResponse?.selection;
  const jobId = selection?.job_id;
  const job = jobDetails.find((response) => response.job.id === jobId)?.job;
  const applicant = jobRequestsByJob[jobId]?.items.find(
    (request) => request.request_id === selection?.request_id,
  )?.worker;
  const amount = selection?.amount ?? job?.pay_amount;
  const currency = selection?.currency || job?.currency || 'INR';

  return (
    <main className="focused-page">
      <FullPageHeader title="Payment" backTo={job ? `/account/active/recruiting/${job.id}` : '/account'} />
      <div className="focused-content payment-page">
        <div className="payment-heading">
          <span className="eyebrow eyebrow--muted">One last step</span>
          <h1>Review payment</h1>
          <p>Payment instructions will appear here once the payment service is connected.</p>
        </div>

        <section className="payment-card">
          <div className="payment-card__top">
            <div>
              <span className="eyebrow eyebrow--muted">Payment status</span>
              <h2>Waiting for payment service</h2>
            </div>
            <StatusBadge tone="yellow">{selection?.status || 'Pending'}</StatusBadge>
          </div>

          <div className="payment-summary">
            <div className="payment-summary__job">
              <span className="payment-summary__icon"><Icon name="briefcase" /></span>
              <span><small>For this job</small><strong>{job?.title || 'Your selected job'}</strong></span>
            </div>
            <div className="payment-summary__person">
              <Avatar name={applicant?.display_name || 'Selected worker'} size="small" />
              <span><small>Selected worker</small><strong>{applicant?.display_name || 'Worker details unavailable'}</strong></span>
            </div>
          </div>

          <div className="payment-total">
            <span>Total in INR</span>
            <strong>{amount == null ? '—' : formatPay(amount, currency)}</strong>
          </div>

          <div className="payment-qr-placeholder">
            <div className="payment-qr-placeholder__symbol"><Icon name="briefcase" size={26} /></div>
            <strong>No payment QR yet</strong>
            <p>A real QR or payment link must come from PaymentService. This demo will not create or verify a payment.</p>
          </div>
          <div className="payment-notice">
            <span className="payment-notice__icon"><Icon name="clock" size={18} /></span>
            <p><strong>This selection is still pending.</strong> The worker is not accepted until the backend verifies payment. No money has been collected.</p>
          </div>
          <span className="payment-reference">{selection?.id ? `Selection · ${selection.id}` : `Demo reference · ${paymentId}`}</span>
        </section>

        <Link className="payment-back-link" to={job ? `/account/active/recruiting/${job.id}` : '/account'}>
          <Icon name="arrow" size={17} /> Back to applicants
        </Link>
      </div>
    </main>
  );
}
