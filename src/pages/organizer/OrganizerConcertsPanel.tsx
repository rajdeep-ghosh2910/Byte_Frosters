import React, { FormEvent, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  BarChart3,
  CalendarDays,
  Download,
  Edit3,
  FileText,
  MapPin,
  Plus,
  RefreshCw,
  ShieldCheck,
  Wallet,
} from 'lucide-react';
import {
  concertOrganizerApi,
} from '../../lib/api';
import {
  Concert,
  ConcertBookingAnalytics,
  ConcertStatus,
} from '../../types/parking';
import { useParkViewStore } from '../../store/useParkViewStore';

type ConcertForm = {
  name: string;
  description: string;
  venue: string;
  venueAddress: string;
  eventDate: string;
  startTime: string;
  endTime: string;
  expectedAudience: string;
  requestedCapacity: string;
};

const today = () => new Date().toISOString().slice(0, 10);
const emptyForm = (): ConcertForm => ({
  name: '',
  description: '',
  venue: '',
  venueAddress: '',
  eventDate: today(),
  startTime: '18:00',
  endTime: '23:00',
  expectedAudience: '',
  requestedCapacity: '',
});
const inr = (amount: number) => `₹${amount.toLocaleString('en-IN')}`;

const statusClass: Record<ConcertStatus, string> = {
  draft: 'bg-slate-100 text-slate-700',
  pending_approval: 'bg-amber-100 text-amber-800',
  pending_allocation: 'bg-sky-100 text-sky-800',
  awaiting_payment: 'bg-orange-100 text-orange-800',
  active: 'bg-emerald-100 text-emerald-800',
  completed: 'bg-violet-100 text-violet-800',
  cancelled: 'bg-rose-100 text-rose-800',
};

const statusLabel = (status: ConcertStatus) =>
  status.replaceAll('_', ' ').replace(/\b\w/g, (letter) => letter.toUpperCase());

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

const downloadFile = (name: string, content: string, type: string) => {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = name;
  anchor.click();
  URL.revokeObjectURL(url);
};

export const OrganizerConcertsPanel: React.FC = () => {
  const navigate = useNavigate();
  const concerts = useParkViewStore((state) => state.organiserConcerts);
  const loading = useParkViewStore((state) => state.organiserConcertsLoading);
  const loadError = useParkViewStore((state) => state.organiserConcertsError);
  const loadConcerts = useParkViewStore((state) => state.getOrganiserConcerts);
  const createConcert = useParkViewStore((state) => state.createConcert);
  const updateConcert = useParkViewStore((state) => state.updateConcert);
  const submitConcertForApproval = useParkViewStore(
    (state) => state.submitConcertForApproval
  );
  const requestAdditionalCapacity = useParkViewStore(
    (state) => state.requestAdditionalCapacity
  );
  const requestCancellation = useParkViewStore(
    (state) => state.requestConcertCancellation
  );
  const calculateCoordinationFee = useParkViewStore(
    (state) => state.calculateCoordinationFee
  );
  const pushToast = useParkViewStore((state) => state.pushToast);

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<ConcertForm>(emptyForm);
  const [saving, setSaving] = useState(false);
  const [actionError, setActionError] = useState('');
  const [analytics, setAnalytics] = useState<ConcertBookingAnalytics | null>(null);
  const [analyticsLoading, setAnalyticsLoading] = useState(false);
  const [analyticsError, setAnalyticsError] = useState('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [vehicleCategory, setVehicleCategory] = useState<
    '' | 'two_wheeler' | 'four_wheeler'
  >('');
  const [providerId, setProviderId] = useState('');
  const [additionalCapacity, setAdditionalCapacity] = useState('');
  const [requestReason, setRequestReason] = useState('');
  const [showAdditionalRequest, setShowAdditionalRequest] = useState(false);
  const [showCancellationRequest, setShowCancellationRequest] = useState(false);

  const selectedConcert = useMemo(
    () => concerts.find((concert) => concert.id === selectedId) ?? null,
    [concerts, selectedId]
  );

  useEffect(() => {
    void loadConcerts().catch(() => undefined);
  }, [loadConcerts]);

  useEffect(() => {
    if (!selectedId && concerts.length > 0) setSelectedId(concerts[0].id);
  }, [concerts, selectedId]);

  useEffect(() => {
    if (!selectedConcert) {
      setAnalytics(null);
      return;
    }
    let active = true;
    setAnalyticsLoading(true);
    setAnalyticsError('');
    void concertOrganizerApi
      .analytics(selectedConcert.id, {
        fromDate: fromDate || undefined,
        toDate: toDate || undefined,
        vehicleCategory: vehicleCategory || undefined,
        providerId: providerId || undefined,
      })
      .then((result) => {
        if (active) setAnalytics(result);
      })
      .catch((error: unknown) => {
        if (active) {
          setAnalyticsError(
            error instanceof Error ? error.message : 'Booking analytics could not be loaded.'
          );
        }
      })
      .finally(() => {
        if (active) setAnalyticsLoading(false);
      });
    return () => {
      active = false;
    };
  }, [selectedConcert, fromDate, toDate, vehicleCategory, providerId]);

  const beginEdit = (concert: Concert) => {
    setEditingId(concert.id);
    setForm({
      name: concert.name,
      description: concert.description,
      venue: concert.venue,
      venueAddress: concert.venueAddress,
      eventDate: concert.eventDate,
      startTime: concert.startTime,
      endTime: concert.endTime,
      expectedAudience: String(concert.expectedAudience),
      requestedCapacity: String(concert.requestedCapacity),
    });
    setShowForm(true);
  };

  const handleSaveConcert = async (event: FormEvent) => {
    event.preventDefault();
    setSaving(true);
    setActionError('');
    const payload = {
      name: form.name.trim(),
      description: form.description.trim(),
      venue: form.venue.trim(),
      venue_address: form.venueAddress.trim(),
      event_date: form.eventDate,
      start_time: form.startTime,
      end_time: form.endTime,
      expected_audience: Number(form.expectedAudience),
      requested_capacity: Number(form.requestedCapacity),
    };
    try {
      const concert = editingId
        ? await updateConcert(editingId, payload)
        : await createConcert(payload);
      setSelectedId(concert.id);
      setShowForm(false);
      setEditingId(null);
      setForm(emptyForm());
      pushToast({
        title: editingId ? 'Concert details saved' : 'Concert draft created',
        description: `${concert.name} is saved to your organizer account.`,
        tone: 'success',
      });
    } catch (error) {
      setActionError(
        error instanceof Error ? error.message : 'Concert could not be saved.'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleSubmitApproval = async (concert: Concert) => {
    if (!window.confirm(`Submit "${concert.name}" for ParkView approval?`)) return;
    setActionError('');
    try {
      const updated = await submitConcertForApproval(concert.id);
      pushToast({
        title: 'Concert submitted',
        description: 'ParkView operations will review the event and parking request.',
        tone: 'success',
      });
      setSelectedId(updated.id);
    } catch (error) {
      setActionError(error instanceof Error ? error.message : 'Submission failed.');
    }
  };

  const handleAdditionalCapacity = async (event: FormEvent) => {
    event.preventDefault();
    if (!selectedConcert) return;
    setActionError('');
    try {
      await requestAdditionalCapacity(
        selectedConcert.id,
        Number(additionalCapacity),
        requestReason
      );
      setShowAdditionalRequest(false);
      setAdditionalCapacity('');
      setRequestReason('');
      pushToast({
        title: 'Capacity request submitted',
        description: 'The current allocation remains unchanged until operations approves.',
        tone: 'success',
      });
    } catch (error) {
      setActionError(
        error instanceof Error ? error.message : 'Capacity request failed.'
      );
    }
  };

  const handleCancellation = async (event: FormEvent) => {
    event.preventDefault();
    if (!selectedConcert) return;
    setActionError('');
    try {
      await requestCancellation(selectedConcert.id, requestReason);
      setShowCancellationRequest(false);
      setRequestReason('');
      pushToast({
        title: 'Cancellation request submitted',
        description: 'The concert remains active until ParkView reviews the request.',
        tone: 'info',
      });
    } catch (error) {
      setActionError(
        error instanceof Error ? error.message : 'Cancellation request failed.'
      );
    }
  };

  const downloadInvoice = async (concert: Concert) => {
    setActionError('');
    try {
      const invoice = await concertOrganizerApi.invoice(concert.id);
      const html = `<!doctype html><html><head><meta charset="utf-8"><title>ParkView invoice ${escapeHtml(invoice.invoiceNumber)}</title><style>body{font:16px Arial,sans-serif;max-width:760px;margin:48px auto;color:#15201a}h1{color:#087c67}table{width:100%;border-collapse:collapse;margin-top:24px}td{padding:12px;border-bottom:1px solid #dce5df}td:last-child{text-align:right;font-weight:700}.muted{color:#68756e;font-size:13px}</style></head><body><h1>ParkView Coordination Fee Invoice</h1><p class="muted">Invoice ${escapeHtml(invoice.invoiceNumber)}</p><h2>${escapeHtml(invoice.concertName)}</h2><p>${escapeHtml(invoice.venue)} · ${escapeHtml(invoice.eventDate)}</p><table><tr><td>Confirmed parking capacity</td><td>${invoice.confirmedCapacity.toLocaleString('en-IN')} spaces</td></tr><tr><td>Coordination fee per confirmed space</td><td>₹${invoice.coordinationFeePerSpace.toLocaleString('en-IN')}</td></tr><tr><td>Total coordination fee</td><td>₹${invoice.coordinationFeeTotal.toLocaleString('en-IN')}</td></tr><tr><td>Payment transaction amount</td><td>₹${invoice.totalPaid.toLocaleString('en-IN')}</td></tr><tr><td>Refunded from this transaction</td><td>₹${invoice.refundedAmount.toLocaleString('en-IN')}</td></tr><tr><td>Payment status</td><td>${escapeHtml(invoice.paymentStatus)}</td></tr><tr><td>Payment method</td><td>${escapeHtml(invoice.paymentMethod)}</td></tr><tr><td>Transaction ID</td><td>${escapeHtml(invoice.transactionId ?? 'Pending')}</td></tr></table><p class="muted">Attendee parking payments and provider settlements are excluded from this organiser invoice.</p></body></html>`;
      downloadFile(
        `parkview-coordination-invoice-${concert.id}.html`,
        html,
        'text/html;charset=utf-8'
      );
    } catch (error) {
      setActionError(error instanceof Error ? error.message : 'Invoice is unavailable.');
    }
  };

  const downloadReport = () => {
    if (!selectedConcert || !analytics) return;
    const quoteCsv = (value: string | number) =>
      `"${String(value).replace(/"/g, '""')}"`;
    const rows = [
      ['Concert', selectedConcert.name],
      ['Event date', selectedConcert.eventDate],
      ['Venue', selectedConcert.venue],
      ['Requested capacity', selectedConcert.requestedCapacity],
      ['Confirmed capacity', selectedConcert.confirmedCapacity],
      ['Total bookings', analytics.totalBookings],
      ['Remaining capacity', analytics.remainingCapacity],
      ['Parking utilisation %', analytics.utilisationPercentage],
      ['Two-wheeler bookings', analytics.vehicleBookings.two_wheeler],
      ['Four-wheeler bookings', analytics.vehicleBookings.four_wheeler],
      ['Attendee parking collection (informational)', analytics.attendeeParkingCollection],
      ...analytics.dailyBookingTrends.map((trend) => [
        `Bookings ${trend.date}`,
        trend.bookings,
      ]),
      ...analytics.providerDistribution.map((provider) => [
        `Provider ${provider.providerName}`,
        `${provider.bookingCount} bookings / ${provider.confirmedCapacity} allocated`,
      ]),
    ];
    downloadFile(
      `parkview-booking-report-${selectedConcert.id}.csv`,
      rows.map((row) => row.map(quoteCsv).join(',')).join('\r\n'),
      'text/csv;charset=utf-8'
    );
  };

  const estimatedFee = calculateCoordinationFee(Number(form.requestedCapacity || 0));

  return (
    <div className="mx-auto max-w-7xl space-y-6 px-4 py-6 sm:px-6 lg:px-8">
      <section className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.16em] text-teal-700">
            Concert operations
          </p>
          <h2 className="mt-1 font-display text-2xl font-extrabold text-slate-900 dark:text-white">
            Concerts, capacity &amp; coordination payments
          </h2>
          <p className="mt-1 max-w-3xl text-sm text-slate-600 dark:text-slate-300">
            Submit an event for approval. ParkView confirms provider capacity; you pay only
            the coordination fee on confirmed spaces.
          </p>
        </div>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => void loadConcerts().catch(() => undefined)}
            disabled={loading}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-200 px-3 py-2 text-sm font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
          <button
            type="button"
            onClick={() => {
              setEditingId(null);
              setForm(emptyForm());
              setShowForm((open) => !open);
            }}
            className="inline-flex items-center gap-2 rounded-xl bg-teal-700 px-4 py-2 text-sm font-bold text-white hover:bg-teal-800"
          >
            <Plus className="h-4 w-4" />
            Create concert
          </button>
        </div>
      </section>

      {loadError && (
        <div role="alert" className="rounded-2xl border border-rose-300 bg-rose-50 p-4 text-sm text-rose-800">
          {loadError}
        </div>
      )}
      {actionError && (
        <div role="alert" className="rounded-2xl border border-rose-300 bg-rose-50 p-4 text-sm text-rose-800">
          {actionError}
        </div>
      )}

      {showForm && (
        <form
          onSubmit={handleSaveConcert}
          className="rounded-3xl border border-teal-900/10 bg-white p-5 shadow-sm dark:border-teal-500/20 dark:bg-[#111B16]"
        >
          <div className="flex items-center justify-between gap-3">
            <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white">
              {editingId ? 'Edit concert details' : 'Create concert draft'}
            </h3>
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="text-sm font-semibold text-slate-500 hover:text-slate-900 dark:hover:text-white"
            >
              Close
            </button>
          </div>
          <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">
              Concert name
              <input
                required
                minLength={2}
                maxLength={200}
                value={form.name}
                onChange={(event) => setForm({ ...form, name: event.target.value })}
                className="mt-1 block w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
              />
            </label>
            <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">
              Venue
              <input
                required
                value={form.venue}
                onChange={(event) => setForm({ ...form, venue: event.target.value })}
                className="mt-1 block w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
              />
            </label>
            <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">
              Venue address
              <input
                required
                minLength={4}
                value={form.venueAddress}
                onChange={(event) => setForm({ ...form, venueAddress: event.target.value })}
                className="mt-1 block w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
              />
            </label>
            <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">
              Event date
              <input
                required
                type="date"
                min={today()}
                value={form.eventDate}
                onChange={(event) => setForm({ ...form, eventDate: event.target.value })}
                className="mt-1 block w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
              />
            </label>
            <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">
              Start time
              <input
                required
                type="time"
                value={form.startTime}
                onChange={(event) => setForm({ ...form, startTime: event.target.value })}
                className="mt-1 block w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
              />
            </label>
            <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">
              End time
              <input
                required
                type="time"
                value={form.endTime}
                onChange={(event) => setForm({ ...form, endTime: event.target.value })}
                className="mt-1 block w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
              />
            </label>
            <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">
              Expected audience
              <input
                required
                type="number"
                min={1}
                max={1_000_000}
                value={form.expectedAudience}
                onChange={(event) => setForm({ ...form, expectedAudience: event.target.value })}
                className="mt-1 block w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
              />
            </label>
            <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">
              Requested parking capacity
              <input
                required
                type="number"
                min={1}
                max={100_000}
                value={form.requestedCapacity}
                onChange={(event) => setForm({ ...form, requestedCapacity: event.target.value })}
                className="mt-1 block w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
              />
              <span className="mt-1 block font-normal">
                Estimated coordination fee: {inr(estimatedFee)} at ₹10 per space. Final fee
                is based on confirmed capacity.
              </span>
            </label>
            <label className="text-xs font-semibold text-slate-600 dark:text-slate-300 sm:col-span-2 lg:col-span-3">
              Description
              <textarea
                rows={3}
                maxLength={5000}
                value={form.description}
                onChange={(event) => setForm({ ...form, description: event.target.value })}
                className="mt-1 block w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
              />
            </label>
          </div>
          <div className="mt-4 flex justify-end">
            <button
              type="submit"
              disabled={saving}
              className="rounded-xl bg-teal-700 px-5 py-2.5 text-sm font-bold text-white hover:bg-teal-800 disabled:opacity-50"
            >
              {saving ? 'Saving…' : editingId ? 'Save changes' : 'Save draft'}
            </button>
          </div>
        </form>
      )}

      {loading && concerts.length === 0 ? (
        <div className="rounded-3xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500 dark:border-slate-800 dark:bg-[#111B16]">
          Loading your concerts…
        </div>
      ) : concerts.length === 0 ? (
        <section className="rounded-3xl border border-dashed border-slate-300 bg-white px-6 py-12 text-center dark:border-slate-700 dark:bg-[#111B16]">
          <CalendarDays className="mx-auto h-10 w-10 text-teal-700" />
          <h3 className="mt-3 font-display text-xl font-bold text-slate-900 dark:text-white">
            No concerts yet
          </h3>
          <p className="mx-auto mt-2 max-w-lg text-sm text-slate-500">
            Create a concert draft to request approval and verified parking capacity.
            No provider capacity is confirmed until ParkView operations allocates it.
          </p>
          <button
            type="button"
            onClick={() => setShowForm(true)}
            className="mt-5 rounded-xl bg-teal-700 px-5 py-2.5 text-sm font-bold text-white hover:bg-teal-800"
          >
            Create your first concert
          </button>
        </section>
      ) : (
        <div className="grid gap-5 lg:grid-cols-[320px_minmax(0,1fr)]">
          <aside className="space-y-3">
            {concerts.map((concert) => (
              <button
                key={concert.id}
                type="button"
                onClick={() => setSelectedId(concert.id)}
                className={`w-full rounded-2xl border p-4 text-left transition ${
                  selectedConcert?.id === concert.id
                    ? 'border-teal-600 bg-teal-50 dark:bg-teal-950/30'
                    : 'border-slate-200 bg-white hover:border-teal-400 dark:border-slate-800 dark:bg-[#111B16]'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <p className="font-bold text-slate-900 dark:text-white">{concert.name}</p>
                  <span className={`shrink-0 rounded-full px-2 py-1 text-[10px] font-bold ${statusClass[concert.status]}`}>
                    {statusLabel(concert.status)}
                  </span>
                </div>
                <p className="mt-2 text-xs text-slate-500">
                  {concert.eventDate} · {concert.venue}
                </p>
                <p className="mt-2 text-xs font-semibold text-teal-800 dark:text-teal-300">
                  {concert.confirmedCapacity.toLocaleString('en-IN')} / {concert.requestedCapacity.toLocaleString('en-IN')} spaces confirmed
                </p>
              </button>
            ))}
          </aside>

          {selectedConcert && (
            <main className="min-w-0 space-y-5">
              <section className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-[#111B16]">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="font-display text-2xl font-extrabold text-slate-900 dark:text-white">
                        {selectedConcert.name}
                      </h3>
                      <span className={`rounded-full px-2.5 py-1 text-xs font-bold ${statusClass[selectedConcert.status]}`}>
                        {statusLabel(selectedConcert.status)}
                      </span>
                    </div>
                    <p className="mt-2 flex items-center gap-1.5 text-sm text-slate-600 dark:text-slate-300">
                      <MapPin className="h-4 w-4 text-teal-700" />
                      {selectedConcert.venue} · {selectedConcert.venueAddress}
                    </p>
                    <p className="mt-1 text-xs text-slate-500">
                      {selectedConcert.eventDate} · {selectedConcert.startTime}–{selectedConcert.endTime} · Expected audience {selectedConcert.expectedAudience.toLocaleString('en-IN')}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {['draft', 'pending_approval'].includes(selectedConcert.status) && (
                      <button
                        type="button"
                        onClick={() => beginEdit(selectedConcert)}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                        Edit details
                      </button>
                    )}
                    {selectedConcert.status === 'draft' && (
                      <button
                        type="button"
                        onClick={() => void handleSubmitApproval(selectedConcert)}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-teal-700 px-3 py-2 text-xs font-bold text-white hover:bg-teal-800"
                      >
                        <ShieldCheck className="h-3.5 w-3.5" />
                        Submit for approval
                      </button>
                    )}
                    {selectedConcert.status === 'awaiting_payment' && (
                      <button
                        type="button"
                        onClick={() => navigate(`/organizer/concerts/${selectedConcert.id}/payment`)}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-700 px-3 py-2 text-xs font-bold text-white hover:bg-emerald-800"
                      >
                        <Wallet className="h-3.5 w-3.5" />
                        Pay coordination fee
                      </button>
                    )}
                    {selectedConcert.latestPayment &&
                      ['paid', 'partially_refunded', 'refunded'].includes(selectedConcert.latestPayment.status) && (
                        <button
                          type="button"
                          onClick={() => void downloadInvoice(selectedConcert)}
                          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                        >
                          <FileText className="h-3.5 w-3.5" />
                          Invoice
                        </button>
                      )}
                    <button
                      type="button"
                      onClick={downloadReport}
                      disabled={!analytics}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                    >
                      <Download className="h-3.5 w-3.5" />
                      Booking report
                    </button>
                  </div>
                </div>
                {selectedConcert.approvalNotes && (
                  <p className="mt-3 rounded-xl bg-amber-50 p-3 text-xs text-amber-900 dark:bg-amber-950/40 dark:text-amber-100">
                    ParkView review: {selectedConcert.approvalNotes}
                  </p>
                )}
              </section>

              <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                {[
                  ['Requested parking capacity', selectedConcert.requestedCapacity.toLocaleString('en-IN')],
                  ['Confirmed parking capacity', selectedConcert.confirmedCapacity.toLocaleString('en-IN')],
                  ['Total parking bookings', analytics?.totalBookings.toLocaleString('en-IN') ?? '—'],
                  ['Remaining capacity', analytics?.remainingCapacity.toLocaleString('en-IN') ?? '—'],
                ].map(([label, value]) => (
                  <div key={label} className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#111B16]">
                    <p className="text-xs font-semibold text-slate-500">{label}</p>
                    <p className="mt-2 font-mono-tabular text-2xl font-extrabold text-slate-900 dark:text-white">{value}</p>
                  </div>
                ))}
              </section>

              <section className="grid gap-4 md:grid-cols-2">
                <div className="rounded-3xl border border-teal-900/10 bg-white p-5 dark:border-teal-500/20 dark:bg-[#111B16]">
                  <h4 className="font-display text-base font-bold text-slate-900 dark:text-white">Financial overview</h4>
                  <div className="mt-3 space-y-2.5 text-sm">
                    <div className="flex justify-between gap-3">
                      <span className="text-slate-500">Coordination fee paid</span>
                      <strong>{inr(analytics?.coordinationFeePaid ?? 0)}</strong>
                    </div>
                    <div className="flex justify-between gap-3">
                      <span className="text-slate-500">Coordination payment status</span>
                      <strong>{selectedConcert.organiserPaymentStatus.replaceAll('_', ' ')}</strong>
                    </div>
                    <div className="flex justify-between gap-3">
                      <span className="text-slate-500">Attendee parking collection</span>
                      <strong>{inr(analytics?.attendeeParkingCollection ?? 0)}</strong>
                    </div>
                    <div className="flex justify-between gap-3">
                      <span className="text-slate-500">Provider settlement status</span>
                      <strong>
                        {analytics
                          ? `${analytics.providerSettlementStatus.paid} paid · ${analytics.providerSettlementStatus.pending} pending`
                          : '—'}
                      </strong>
                    </div>
                  </div>
                  <p className="mt-3 rounded-xl bg-slate-50 p-3 text-[11px] leading-relaxed text-slate-600 dark:bg-slate-900 dark:text-slate-300">
                    Attendee collections and provider settlements are separate, read-only
                    transaction metrics—not organiser expenses or liabilities. Only the
                    confirmed-capacity coordination fee is charged to the organiser.
                  </p>
                </div>

                <div className="rounded-3xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#111B16]">
                  <div className="flex items-center justify-between gap-2">
                    <h4 className="font-display text-base font-bold text-slate-900 dark:text-white">Parking utilisation</h4>
                    <span className="font-mono-tabular text-xl font-extrabold text-teal-700">
                      {analytics?.utilisationPercentage ?? 0}%
                    </span>
                  </div>
                  <div className="mt-3 h-3 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                    <div
                      className="h-full rounded-full bg-teal-600 transition-all"
                      style={{ width: `${Math.min(100, analytics?.utilisationPercentage ?? 0)}%` }}
                    />
                  </div>
                  <div className="mt-4 grid grid-cols-2 gap-3">
                    <div className="rounded-xl bg-slate-50 p-3 dark:bg-slate-900">
                      <p className="text-xs text-slate-500">Two-wheeler bookings</p>
                      <p className="mt-1 text-xl font-extrabold">{analytics?.vehicleBookings.two_wheeler ?? 0}</p>
                    </div>
                    <div className="rounded-xl bg-slate-50 p-3 dark:bg-slate-900">
                      <p className="text-xs text-slate-500">Four-wheeler bookings</p>
                      <p className="mt-1 text-xl font-extrabold">{analytics?.vehicleBookings.four_wheeler ?? 0}</p>
                    </div>
                  </div>
                </div>
              </section>

              <section className="rounded-3xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#111B16]">
                <div className="flex flex-wrap items-end justify-between gap-3">
                  <div>
                    <h4 className="flex items-center gap-2 font-display text-base font-bold text-slate-900 dark:text-white">
                      <BarChart3 className="h-4 w-4 text-teal-700" />
                      Booking analytics
                    </h4>
                    <p className="mt-1 text-xs text-slate-500">Filters apply to the booking report and charts.</p>
                  </div>
                  <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
                    <label className="text-[11px] font-semibold text-slate-500">
                      From
                      <input type="date" value={fromDate} onChange={(event) => setFromDate(event.target.value)} className="mt-1 block rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900" />
                    </label>
                    <label className="text-[11px] font-semibold text-slate-500">
                      To
                      <input type="date" value={toDate} onChange={(event) => setToDate(event.target.value)} className="mt-1 block rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900" />
                    </label>
                    <label className="text-[11px] font-semibold text-slate-500">
                      Vehicle
                      <select value={vehicleCategory} onChange={(event) => setVehicleCategory(event.target.value as typeof vehicleCategory)} className="mt-1 block w-full rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900">
                        <option value="">All</option>
                        <option value="two_wheeler">Two-wheeler</option>
                        <option value="four_wheeler">Four-wheeler</option>
                      </select>
                    </label>
                    <label className="text-[11px] font-semibold text-slate-500">
                      Provider
                      <select value={providerId} onChange={(event) => setProviderId(event.target.value)} className="mt-1 block w-full rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900">
                        <option value="">All providers</option>
                        {selectedConcert.allocations.map((allocation) => (
                          <option key={allocation.providerId} value={allocation.providerId}>{allocation.providerName}</option>
                        ))}
                      </select>
                    </label>
                  </div>
                </div>
                {analyticsError && <p role="alert" className="mt-3 text-sm text-rose-700">{analyticsError}</p>}
                {analyticsLoading ? (
                  <p className="mt-5 text-sm text-slate-500">Loading analytics…</p>
                ) : (
                  <div className="mt-5">
                    {analytics?.dailyBookingTrends.length ? (
                      <div className="flex h-40 items-end gap-2 overflow-x-auto border-b border-slate-200 pb-2 dark:border-slate-700">
                        {analytics.dailyBookingTrends.map((trend) => {
                          const peak = Math.max(...analytics.dailyBookingTrends.map((row) => row.bookings), 1);
                          const height = Math.max(4, (trend.bookings / peak) * 100);
                          return (
                            <div key={trend.date} className="flex min-w-12 flex-1 flex-col items-center justify-end gap-1">
                              <span className="text-[10px] font-bold text-slate-600">{trend.bookings}</span>
                              <div className="w-full rounded-t-md bg-teal-600" style={{ height: `${height}%` }} title={`${trend.date}: ${trend.bookings} bookings`} />
                              <span className="text-[9px] text-slate-500">{trend.date.slice(5)}</span>
                            </div>
                          );
                        })}
                      </div>
                    ) : (
                      <div className="rounded-xl bg-slate-50 p-5 text-center text-sm text-slate-500 dark:bg-slate-900">
                        No attendee bookings match these filters yet.
                      </div>
                    )}
                  </div>
                )}
              </section>

              <section className="grid gap-4 xl:grid-cols-2">
                <div className="rounded-3xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#111B16]">
                  <h4 className="font-display text-base font-bold text-slate-900 dark:text-white">Secured parking locations</h4>
                  {selectedConcert.allocations.length ? (
                    <div className="mt-3 divide-y divide-slate-100 dark:divide-slate-800">
                      {selectedConcert.allocations.map((allocation) => (
                        <div key={allocation.id} className="flex items-center justify-between gap-3 py-3">
                          <div className="min-w-0">
                            <p className="truncate text-sm font-bold text-slate-900 dark:text-white">{allocation.providerName}</p>
                            <p className="truncate text-xs text-slate-500">{allocation.address}</p>
                          </div>
                          <span className="shrink-0 rounded-lg bg-teal-50 px-2.5 py-1 text-xs font-bold text-teal-800 dark:bg-teal-950/50 dark:text-teal-300">
                            {allocation.confirmedCapacity.toLocaleString('en-IN')} spaces
                          </span>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="mt-3 rounded-xl bg-slate-50 p-4 text-sm text-slate-500 dark:bg-slate-900">
                      Provider locations will appear after ParkView confirms allocation.
                    </p>
                  )}
                  <p className="mt-2 text-[11px] text-slate-500">Provider assignment and confirmed rates are managed by ParkView; organisers cannot edit them.</p>
                </div>

                <div className="rounded-3xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#111B16]">
                  <h4 className="font-display text-base font-bold text-slate-900 dark:text-white">Provider-wise bookings</h4>
                  {analytics?.providerDistribution.length ? (
                    <div className="mt-3 overflow-x-auto">
                      <table className="w-full text-left text-xs">
                        <thead className="text-slate-500">
                          <tr>
                            <th className="pb-2">Provider</th>
                            <th className="pb-2">Allocated</th>
                            <th className="pb-2">Bookings</th>
                            <th className="pb-2">Settlement</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                          {analytics.providerDistribution.map((provider) => (
                            <tr key={provider.providerId}>
                              <td className="py-2.5 font-semibold">{provider.providerName}</td>
                              <td className="py-2.5">{provider.confirmedCapacity.toLocaleString('en-IN')}</td>
                              <td className="py-2.5">{provider.bookingCount}</td>
                              <td className="py-2.5 capitalize">{provider.settlementStatus.replaceAll('_', ' ')}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  ) : (
                    <p className="mt-3 rounded-xl bg-slate-50 p-4 text-sm text-slate-500 dark:bg-slate-900">
                      No provider allocation or booking distribution is available yet.
                    </p>
                  )}
                  <p className="mt-2 text-[11px] text-slate-500">Settlement figures are status-only and read-only.</p>
                </div>
              </section>

              {['active', 'awaiting_payment', 'pending_allocation'].includes(selectedConcert.status) && (
                <section className="flex flex-wrap gap-3 rounded-3xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#111B16]">
                  {!showAdditionalRequest ? (
                    <button type="button" onClick={() => { setShowAdditionalRequest(true); setShowCancellationRequest(false); }} className="rounded-xl border border-teal-700 px-4 py-2 text-xs font-bold text-teal-800 hover:bg-teal-50 dark:text-teal-300 dark:hover:bg-teal-950/30">
                      Request additional capacity
                    </button>
                  ) : (
                    <form onSubmit={handleAdditionalCapacity} className="grid w-full gap-3 sm:grid-cols-3">
                      <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                        Additional spaces
                        <input required type="number" min={1} max={100000} value={additionalCapacity} onChange={(event) => setAdditionalCapacity(event.target.value)} className="mt-1 block w-full rounded-lg border border-slate-200 bg-white px-3 py-2 dark:border-slate-700 dark:bg-slate-900" />
                      </label>
                      <label className="text-xs font-semibold text-slate-600 dark:text-slate-300 sm:col-span-2">
                        Reason
                        <input required minLength={3} value={requestReason} onChange={(event) => setRequestReason(event.target.value)} className="mt-1 block w-full rounded-lg border border-slate-200 bg-white px-3 py-2 dark:border-slate-700 dark:bg-slate-900" />
                      </label>
                      <div className="flex gap-2 sm:col-span-3">
                        <button type="submit" className="rounded-xl bg-teal-700 px-4 py-2 text-xs font-bold text-white">Submit request</button>
                        <button type="button" onClick={() => setShowAdditionalRequest(false)} className="rounded-xl border px-4 py-2 text-xs font-bold">Close</button>
                      </div>
                    </form>
                  )}
                  {!showCancellationRequest ? (
                    <button type="button" onClick={() => { setShowCancellationRequest(true); setShowAdditionalRequest(false); }} className="rounded-xl border border-rose-300 px-4 py-2 text-xs font-bold text-rose-800 hover:bg-rose-50 dark:border-rose-900 dark:text-rose-300 dark:hover:bg-rose-950/30">
                      Request cancellation
                    </button>
                  ) : (
                    <form onSubmit={handleCancellation} className="grid w-full gap-3 sm:grid-cols-[1fr_auto_auto]">
                      <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                        Cancellation reason
                        <input required minLength={3} value={requestReason} onChange={(event) => setRequestReason(event.target.value)} className="mt-1 block w-full rounded-lg border border-slate-200 bg-white px-3 py-2 dark:border-slate-700 dark:bg-slate-900" />
                      </label>
                      <button type="submit" className="self-end rounded-xl bg-rose-700 px-4 py-2 text-xs font-bold text-white">Submit request</button>
                      <button type="button" onClick={() => setShowCancellationRequest(false)} className="self-end rounded-xl border px-4 py-2 text-xs font-bold">Close</button>
                    </form>
                  )}
                </section>
              )}
            </main>
          )}
        </div>
      )}
    </div>
  );
};
