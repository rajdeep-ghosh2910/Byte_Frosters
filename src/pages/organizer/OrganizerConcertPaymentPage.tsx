import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, CheckCircle2, CreditCard, Download, ShieldCheck } from 'lucide-react';
import { concertOrganizerApi } from '../../lib/api';
import { useParkViewStore } from '../../store/useParkViewStore';
import { ORGANIZER_NAV } from './OrganizerDashboardPage';
import { RolePortalShell } from '../../components/shared/RolePortalShell';

const inr = (amount: number) => `₹${amount.toLocaleString('en-IN')}`;

const escapeHtml = (value: string) =>
  value.replace(/[&<>"']/g, (character) => {
    const entities: Record<string, string> = {
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;',
    };
    return entities[character];
  });

export const OrganizerConcertPaymentPage: React.FC = () => {
  const { concertId = '' } = useParams<{ concertId: string }>();
  const navigate = useNavigate();
  const concerts = useParkViewStore((state) => state.organiserConcerts);
  const loadConcerts = useParkViewStore((state) => state.getOrganiserConcerts);
  const loading = useParkViewStore((state) => state.organiserConcertsLoading);
  const loadError = useParkViewStore((state) => state.organiserConcertsError);
  const payCoordinationFee = useParkViewStore(
    (state) => state.initiateOrganiserPayment
  );
  const [paymentMethod, setPaymentMethod] = useState<
    'upi' | 'card' | 'netbanking'
  >('upi');
  const [processing, setProcessing] = useState(false);
  const [pageError, setPageError] = useState('');
  const [sandboxNotice, setSandboxNotice] = useState(false);

  const concert = useMemo(
    () => concerts.find((item) => item.id === concertId) ?? null,
    [concertId, concerts]
  );

  useEffect(() => {
    void loadConcerts().catch(() => undefined);
  }, [loadConcerts]);

  const feeTotal = concert
    ? concert.confirmedCapacity * concert.coordinationFeePerSpace
    : 0;
  const amountDue = concert?.coordinationAmountDue ?? 0;
  const payment = concert?.latestPayment;
  const hasInvoice = Boolean(
    payment &&
      ['paid', 'partially_refunded', 'refunded'].includes(payment.status)
  );

  const handlePay = async () => {
    if (!concert) return;
    if (
      concert.confirmedCapacity < concert.requestedCapacity ||
      concert.status !== 'awaiting_payment'
    ) {
      setPageError('Payment becomes available after ParkView confirms the full requested capacity.');
      return;
    }
    if (!window.confirm(`Pay ${inr(amountDue)} coordination fee balance for ${concert.name}?`)) return;
    setProcessing(true);
    setPageError('');
    try {
      const result = await payCoordinationFee(concert.id, paymentMethod);
      setSandboxNotice(result.sandbox);
    } catch (error) {
      setPageError(
        error instanceof Error ? error.message : 'Payment could not be completed.'
      );
    } finally {
      setProcessing(false);
    }
  };

  const downloadInvoice = async () => {
    if (!concert) return;
    setPageError('');
    try {
      const invoice = await concertOrganizerApi.invoice(concert.id);
      const html = `<!doctype html><html><head><meta charset="utf-8"><title>ParkView invoice ${escapeHtml(invoice.invoiceNumber)}</title><style>body{font:16px Arial,sans-serif;max-width:760px;margin:48px auto;color:#15201a}h1{color:#087c67}table{width:100%;border-collapse:collapse;margin-top:24px}td{padding:12px;border-bottom:1px solid #dce5df}td:last-child{text-align:right;font-weight:700}.muted{color:#68756e;font-size:13px}</style></head><body><h1>ParkView Coordination Fee Invoice</h1><p class="muted">Invoice ${escapeHtml(invoice.invoiceNumber)}</p><h2>${escapeHtml(invoice.concertName)}</h2><p>${escapeHtml(invoice.venue)} · ${escapeHtml(invoice.eventDate)}</p><table><tr><td>Confirmed parking capacity</td><td>${invoice.confirmedCapacity.toLocaleString('en-IN')} spaces</td></tr><tr><td>Coordination fee per confirmed space</td><td>₹${invoice.coordinationFeePerSpace.toLocaleString('en-IN')}</td></tr><tr><td>Total coordination fee</td><td>₹${invoice.coordinationFeeTotal.toLocaleString('en-IN')}</td></tr><tr><td>Payment transaction amount</td><td>₹${invoice.totalPaid.toLocaleString('en-IN')}</td></tr><tr><td>Refunded from this transaction</td><td>₹${invoice.refundedAmount.toLocaleString('en-IN')}</td></tr><tr><td>Payment status</td><td>${escapeHtml(invoice.paymentStatus)}</td></tr><tr><td>Payment method</td><td>${escapeHtml(invoice.paymentMethod)}</td></tr><tr><td>Transaction ID</td><td>${escapeHtml(invoice.transactionId ?? 'Pending')}</td></tr></table><p class="muted">This invoice covers the organiser coordination fee only. Attendee parking payments and provider settlements are separate.</p></body></html>`;
      const url = URL.createObjectURL(
        new Blob([html], { type: 'text/html;charset=utf-8' })
      );
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = `parkview-coordination-invoice-${concert.id}.html`;
      anchor.click();
      URL.revokeObjectURL(url);
    } catch (error) {
      setPageError(error instanceof Error ? error.message : 'Invoice is not available.');
    }
  };

  return (
    <RolePortalShell
      roleLabel="Event Organizer"
      accentClass="bg-emerald-100 text-emerald-800"
      navItems={ORGANIZER_NAV}
    >
      <div className="mx-auto max-w-3xl space-y-5 px-4 py-8 sm:px-6">
        <button
          type="button"
          onClick={() => navigate('/organizer')}
          className="inline-flex items-center gap-2 text-sm font-bold text-teal-800 hover:text-teal-950 dark:text-teal-300"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to organizer dashboard
        </button>

        <section className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-[#111B16] sm:p-8">
          <div className="flex items-start gap-3">
            <div className="rounded-2xl bg-teal-50 p-3 text-teal-800 dark:bg-teal-950/50 dark:text-teal-300">
              <CreditCard className="h-6 w-6" />
            </div>
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-teal-700">Organizer coordination payment</p>
              <h1 className="mt-1 font-display text-2xl font-extrabold text-slate-900 dark:text-white">
                Capacity reservation fee
              </h1>
              <p className="mt-1 text-sm text-slate-500">
                This payment covers event coordination only. Attendees pay for their own parking separately.
              </p>
            </div>
          </div>

          {loading && !concert ? (
            <p className="mt-8 text-sm text-slate-500">Loading concert and confirmed capacity…</p>
          ) : !concert ? (
            <div role="alert" className="mt-8 rounded-2xl border border-rose-300 bg-rose-50 p-4 text-sm text-rose-800">
              {loadError || 'This concert is unavailable or does not belong to this organizer.'}
            </div>
          ) : (
            <>
              <div className="mt-7 rounded-2xl bg-slate-50 p-4 dark:bg-slate-900">
                <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">{concert.name}</h2>
                <p className="mt-1 text-sm text-slate-500">{concert.venue} · {concert.eventDate}</p>
                <div className="mt-4 grid gap-3 sm:grid-cols-2">
                  <div className="rounded-xl bg-white p-3 dark:bg-[#111B16]">
                    <p className="text-xs text-slate-500">Requested capacity</p>
                    <p className="mt-1 font-mono-tabular text-lg font-bold">
                      {concert.requestedCapacity.toLocaleString('en-IN')} spaces
                    </p>
                  </div>
                  <div className="rounded-xl bg-white p-3 dark:bg-[#111B16]">
                    <p className="text-xs text-slate-500">Confirmed capacity</p>
                    <p className="mt-1 font-mono-tabular text-lg font-bold">
                      {concert.confirmedCapacity.toLocaleString('en-IN')} spaces
                    </p>
                  </div>
                </div>
              </div>

              <div className="mt-5 divide-y divide-slate-100 rounded-2xl border border-slate-200 px-4 dark:divide-slate-800 dark:border-slate-800">
                <div className="flex justify-between gap-4 py-4 text-sm">
                  <span className="text-slate-600 dark:text-slate-300">Coordination fee</span>
                  <strong>{inr(concert.coordinationFeePerSpace)} per confirmed space</strong>
                </div>
                <div className="flex justify-between gap-4 py-4 text-sm">
                  <span className="text-slate-600 dark:text-slate-300">Confirmed capacity</span>
                  <strong>{concert.confirmedCapacity.toLocaleString('en-IN')}</strong>
                </div>
                <div className="flex justify-between gap-4 py-4 text-base">
                  <span className="font-bold text-slate-900 dark:text-white">Total payable</span>
                  <strong className="font-mono-tabular text-xl text-teal-800 dark:text-teal-300">{inr(feeTotal)}</strong>
                </div>
                {concert.coordinationPaidAmount > 0 && (
                  <div className="flex justify-between gap-4 py-4 text-sm">
                    <span className="text-slate-600 dark:text-slate-300">Previously paid (net of refunds)</span>
                    <strong>{inr(concert.coordinationPaidAmount)}</strong>
                  </div>
                )}
                <div className="flex justify-between gap-4 py-4 text-base">
                  <span className="font-bold text-slate-900 dark:text-white">Total payable now</span>
                  <strong className="font-mono-tabular text-xl text-teal-800 dark:text-teal-300">{inr(amountDue)}</strong>
                </div>
                <div className="flex justify-between gap-4 py-4 text-sm">
                  <span className="text-slate-600 dark:text-slate-300">Payment status</span>
                  <strong className="capitalize">{concert.organiserPaymentStatus.replaceAll('_', ' ')}</strong>
                </div>
              </div>

              <fieldset className="mt-5">
                <legend className="text-sm font-bold text-slate-800 dark:text-white">Payment method</legend>
                <div className="mt-2 grid gap-2 sm:grid-cols-3">
                  {([
                    ['upi', 'UPI'],
                    ['card', 'Card'],
                    ['netbanking', 'Net banking'],
                  ] as const).map(([method, label]) => (
                    <button
                      key={method}
                      type="button"
                      onClick={() => setPaymentMethod(method)}
                      className={`rounded-xl border px-3 py-3 text-sm font-bold ${
                        paymentMethod === method
                          ? 'border-teal-700 bg-teal-50 text-teal-900 dark:bg-teal-950/40 dark:text-teal-200'
                          : 'border-slate-200 text-slate-600 dark:border-slate-700 dark:text-slate-300'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </fieldset>

              <div className="mt-5 flex items-start gap-2 rounded-xl border border-amber-300 bg-amber-50 p-3 text-xs leading-relaxed text-amber-950 dark:border-amber-800 dark:bg-amber-950/30 dark:text-amber-100">
                <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0" />
                <p>
                  Sandbox payment mode: the backend records the provider result; the organizer cannot edit payment status. No real payment is collected until a production gateway is configured.
                </p>
              </div>

              {pageError && (
                <p role="alert" className="mt-4 rounded-xl bg-rose-50 p-3 text-sm text-rose-800">{pageError}</p>
              )}
              {sandboxNotice && payment?.status === 'paid' && (
                <p role="status" className="mt-4 flex items-center gap-2 rounded-xl bg-emerald-50 p-3 text-sm font-semibold text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200">
                  <CheckCircle2 className="h-4 w-4" />
                  Sandbox provider confirmed the payment. Concert status is now active.
                </p>
              )}

              <div className="mt-5 flex flex-wrap gap-3">
                {amountDue > 0 && (
                  <button
                    type="button"
                    disabled={
                      processing ||
                      concert.status !== 'awaiting_payment' ||
                      concert.confirmedCapacity < concert.requestedCapacity
                    }
                    onClick={() => void handlePay()}
                    className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-teal-700 px-5 py-3 text-sm font-bold text-white hover:bg-teal-800 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {processing ? 'Processing…' : `Pay ${inr(amountDue)}`}
                  </button>
                )}
                {hasInvoice && (
                  <button
                    type="button"
                    onClick={() => void downloadInvoice()}
                    className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-teal-700 px-5 py-3 text-sm font-bold text-white hover:bg-teal-800"
                  >
                    <Download className="h-4 w-4" />
                    Download invoice
                  </button>
                )}
              </div>

              {payment && (
                <div className="mt-5 rounded-xl border border-slate-200 p-4 text-xs dark:border-slate-800">
                  <p><span className="text-slate-500">Transaction ID:</span> <strong>{payment.transactionId || 'Not issued'}</strong></p>
                  <p className="mt-1"><span className="text-slate-500">Payment record:</span> <strong>{payment.id}</strong></p>
                  <p className="mt-1"><span className="text-slate-500">Refunded:</span> <strong>{inr(payment.refundedAmount)}</strong></p>
                  <p className="mt-1 text-slate-500">Payment state comes from the backend payment provider.</p>
                </div>
              )}
            </>
          )}
        </section>
      </div>
    </RolePortalShell>
  );
};
