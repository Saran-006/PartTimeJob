import { useEffect, useState } from 'react';
import { Link, useLocation, useOutletContext, useParams } from 'react-router-dom';
import { QRCodeSVG } from 'qrcode.react';
import Avatar from '../components/Avatar';
import FullPageHeader from '../components/FullPageHeader';
import Icon from '../components/Icon';
import StatusBadge from '../components/StatusBadge';
import { getPayment } from '../api/paymentService';
import { jobRequestsByJob } from '../data/mockData';
import { formatPay } from '../utils/formatters';

export default function PaymentPage() {
  const { paymentId } = useParams();
  const location = useLocation();
  const outletContext = useOutletContext() || {};
  const { jobDetails = [], selectionResponse } = outletContext;
  const selection = location.state?.selection || selectionResponse?.selection;
  const [payment, setPayment] = useState(location.state?.payment || null);
  const [isLoading, setIsLoading] = useState(!location.state?.payment);
  const [error, setError] = useState('');
  const jobId = selection?.job_id;
  const job = jobDetails.find((response) => response.job.id === jobId)?.job;
  const applicant = location.state?.worker || jobRequestsByJob[jobId]?.items.find(
    (request) => request.request_id === selection?.request_id,
  )?.worker;
  const amount = payment?.amount ?? selection?.amount ?? job?.pay_amount;
  const currency = payment?.currency || selection?.currency || job?.currency || 'INR';
  const status = payment?.status || selection?.status || 'PENDING';
  const isPending = status === 'PENDING';
  const checkoutUrl = payment?.checkout_url || null;
  const statusTone = status === 'SUCCEEDED' ? 'green' : isPending ? 'yellow' : 'muted';
  const backTo = job ? `/account/active/recruiting/${job.id}` : '/account';

  useEffect(() => {
    let cancelled = false;
    async function loadPayment() {
      try {
        setError('');
        const result = await getPayment(paymentId);
        if (!cancelled) setPayment(result);
      } catch (requestError) {
        if (!cancelled) setError(requestError.message);
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    }
    loadPayment();
    return () => {
      cancelled = true;
    };
  }, [paymentId]);

  useEffect(() => {
    if (!payment?.id || payment.status !== 'PENDING') return undefined;
    let cancelled = false;
    const timer = window.setInterval(async () => {
      try {
        const updatedPayment = await getPayment(payment.id);
        if (!cancelled) {
          setPayment(updatedPayment);
          setError('');
        }
      } catch (requestError) {
        if (!cancelled) setError(requestError.message);
      }
    }, 2000);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [payment?.id, payment?.status]);

  return (
    <main className="focused-page">
      <FullPageHeader title="Payment" backTo={backTo} />
      <div className="focused-content payment-page">
        <div className="payment-heading">
          <span className="eyebrow eyebrow--muted">One last step</span>
          <h1>Review payment</h1>
          <p>Complete payment securely with Stripe Checkout.</p>
        </div>

        <section className="payment-card">
          <div className="payment-card__top">
            <div>
              <span className="eyebrow eyebrow--muted">Payment status</span>
              <h2>{isLoading && !payment ? 'Loading payment…' : status.replaceAll('_', ' ')}</h2>
            </div>
            <StatusBadge tone={statusTone}>{status.replaceAll('_', ' ')}</StatusBadge>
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
            <span>Total in {currency}</span>
            <strong>{amount == null ? '—' : formatPay(amount, currency)}</strong>
          </div>

          {isPending && checkoutUrl && (
            <div className="payment-qr-container">
              <QRCodeSVG value={checkoutUrl} size={196} level="M" includeMargin />
              <strong>Scan to open Stripe Checkout</strong>
              <p>Your payment is processed by Stripe. This page updates after Stripe confirms it.</p>
              <a className="button button--primary payment-open-checkout" href={checkoutUrl} target="_blank" rel="noreferrer">
                Continue to Stripe checkout <span aria-hidden="true">→</span>
              </a>
            </div>
          )}

          {status === 'SUCCEEDED' && (
            <div className="payment-notice payment-notice--success">
              <span className="payment-notice__icon"><Icon name="check" size={18} /></span>
              <p><strong>Payment confirmed.</strong> The worker has been accepted and a recruiter-worker chat is ready.</p>
            </div>
          )}
          {status === 'FAILED' && (
            <div className="payment-notice" role="status">
              <span className="payment-notice__icon"><Icon name="close" size={18} /></span>
              <p><strong>Payment was not completed.</strong> Return to applicants and create a new selection to try again.</p>
            </div>
          )}
          {status === 'EXPIRED' && (
            <div className="payment-notice">
              <span className="payment-notice__icon"><Icon name="clock" size={18} /></span>
              <p><strong>This payment has expired.</strong> Return to applicants and create a new selection to try again.</p>
            </div>
          )}
          {error && <div className="payment-error" role="alert">{error}</div>}
          {!payment && !isLoading && !error && (
            <div className="payment-error" role="alert">Payment details could not be loaded.</div>
          )}
          <span className="payment-reference">
            {payment?.selection_id ? `Selection · ${payment.selection_id}` : `Payment · ${paymentId}`}
          </span>
        </section>

        <Link className="payment-back-link" to={backTo}>
          <Icon name="arrow" size={17} /> Back to applicants
        </Link>
      </div>
    </main>
  );
}
