import React, { useCallback, useEffect, useState } from 'react';
import { CalendarCheck, Check, RefreshCw, ShieldCheck, X } from 'lucide-react';
import { concertOrganizerApi } from '../../lib/api';
import {
  Concert,
  ConcertWorkflowRequest,
  UserRole,
} from '../../types/parking';

type Provider = {
  id: string;
  name: string;
  address: string;
  verifiedCapacity: number;
};

type AllocationDraft = {
  providerId: string;
  capacity: string;
};

const money = (amount: number) => `₹${amount.toLocaleString('en-IN')}`;

const statusClass: Record<string, string> = {
  pending_approval: 'bg-amber-100 text-amber-900',
  pending_allocation: 'bg-sky-100 text-sky-900',
  awaiting_payment: 'bg-orange-100 text-orange-900',
  active: 'bg-emerald-100 text-emerald-900',
  completed: 'bg-violet-100 text-violet-900',
  cancelled: 'bg-rose-100 text-rose-900',
  draft: 'bg-slate-100 text-slate-800',
};

export const ConcertOperationsPanel: React.FC<{ role: UserRole | null }> = ({
  role,
}) => {
  const [concerts, setConcerts] = useState<Concert[]>([]);
  const [requests, setRequests] = useState<ConcertWorkflowRequest[]>([]);
  const [providers, setProviders] = useState<Provider[]>([]);
  const [drafts, setDrafts] = useState<Record<string, AllocationDraft[]>>({});
  const [refundAmounts, setRefundAmounts] = useState<Record<string, string>>({});
  const [refundReasons, setRefundReasons] = useState<Record<string, string>>({});
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [savingId, setSavingId] = useState('');
  const [error, setError] = useState('');

  const canOperate = role === 'super_admin' || role === 'operations_manager';

  const loadData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const concertResult = await concertOrganizerApi.adminConcerts();
      setConcerts(concertResult.concerts);
      if (canOperate) {
        const [queue, providerResult] = await Promise.all([
          concertOrganizerApi.requestQueue(),
          concertOrganizerApi.allocatableProviders(),
        ]);
        setRequests(queue.requests);
        setProviders(providerResult.providers);
      } else {
        setRequests([]);
        setProviders([]);
      }
    } catch (loadFailure) {
      setError(
        loadFailure instanceof Error
          ? loadFailure.message
          : 'Concert operations could not be loaded.'
      );
    } finally {
      setLoading(false);
    }
  }, [canOperate]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const perform = async (id: string, action: () => Promise<unknown>) => {
    setSavingId(id);
    setError('');
    try {
      await action();
      await loadData();
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Action could not be completed.');
    } finally {
      setSavingId('');
    }
  };

  const reviewApproval = (concert: Concert, approved: boolean) => {
    const message = approved
      ? `Approve "${concert.name}" and send it for provider allocation?`
      : `Return "${concert.name}" to the organizer as a draft?`;
    if (!window.confirm(message)) return;
    void perform(concert.id, () =>
      concertOrganizerApi.reviewApproval(
        concert.id,
        approved,
        notes[concert.id] || ''
      )
    );
  };

  const allocationRows = (concert: Concert): AllocationDraft[] =>
    drafts[concert.id] ??
    (concert.allocations.length
      ? concert.allocations.map((allocation) => ({
          providerId: allocation.providerId,
          capacity: String(allocation.confirmedCapacity),
        }))
      : [{ providerId: providers[0]?.id ?? '', capacity: '' }]);

  const updateAllocation = (
    concertId: string,
    rowIndex: number,
    patch: Partial<AllocationDraft>
  ) => {
    const concert = concerts.find((item) => item.id === concertId);
    if (!concert) return;
    const rows = allocationRows(concert);
    setDrafts((current) => ({
      ...current,
      [concertId]: rows.map((row, index) =>
        index === rowIndex ? { ...row, ...patch } : row
      ),
    }));
  };

  const saveAllocations = (concert: Concert) => {
    const rows = allocationRows(concert);
    const allocations = rows.map((row) => ({
      provider_id: row.providerId,
      confirmed_capacity: Number(row.capacity),
    }));
    if (
      allocations.some(
        (allocation) =>
          !allocation.provider_id ||
          !Number.isInteger(allocation.confirmed_capacity) ||
          allocation.confirmed_capacity < 1
      )
    ) {
      setError('Select a provider and enter a positive whole-number capacity for every allocation.');
      return;
    }
    const confirmedTotal = allocations.reduce(
      (total, allocation) => total + allocation.confirmed_capacity,
      0
    );
    if (confirmedTotal > concert.requestedCapacity) {
      setError(
        `Confirmed capacity cannot exceed the requested ${concert.requestedCapacity.toLocaleString('en-IN')} spaces.`
      );
      return;
    }
    if (!window.confirm(`Confirm ${confirmedTotal.toLocaleString('en-IN')} provider spaces for "${concert.name}"?`)) {
      return;
    }
    void perform(concert.id, () =>
      concertOrganizerApi.updateProviderAllocation(concert.id, allocations)
    );
  };

  const reviewRequest = (
    request: ConcertWorkflowRequest,
    approved: boolean
  ) => {
    const concertName =
      concerts.find((concert) => concert.id === request.concertId)?.name ??
      request.concertId;
    if (
      !window.confirm(
        `${approved ? 'Approve' : 'Reject'} the ${request.type.replaceAll('_', ' ')} request for "${concertName}"?`
      )
    ) {
      return;
    }
    void perform(request.id, () =>
      concertOrganizerApi.reviewRequest(
        request.id,
        approved,
        notes[request.id] || ''
      )
    );
  };

  const issueRefund = (concert: Concert) => {
    const amount = Number(refundAmounts[concert.id]);
    const reason = refundReasons[concert.id]?.trim() ?? '';
    const payment = concert.latestPayment;
    if (
      !payment ||
      !Number.isInteger(amount) ||
      amount < 1 ||
      amount > payment.totalPayable - payment.refundedAmount ||
      reason.length < 3
    ) {
      setError('Enter a valid refund amount within the outstanding balance and a reason of at least 3 characters.');
      return;
    }
    if (!window.confirm(`Issue a ${money(amount)} coordination-fee refund for "${concert.name}"?`)) {
      return;
    }
    void perform(concert.id, () =>
      concertOrganizerApi.refund(concert.id, amount, reason)
    );
  };

  const completeConcert = (concert: Concert) => {
    if (!window.confirm(`Mark "${concert.name}" completed and release its reserved provider capacity?`)) {
      return;
    }
    void perform(concert.id, () => concertOrganizerApi.completeConcert(concert.id));
  };

  return (
    <section className="space-y-5">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-emerald-700">
            <ShieldCheck className="h-4 w-4" />
            Operations-controlled workflow
          </p>
          <h2 className="mt-1 font-display text-2xl font-extrabold">Concert approvals &amp; coordination</h2>
          <p className="mt-1 text-sm text-slate-500">
            Provider capacity changes are restricted to ParkView operations. Coordination payments remain separate from attendee bookings.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void loadData()}
          disabled={loading}
          className="inline-flex items-center gap-2 rounded-xl border border-slate-300 px-3 py-2 text-sm font-bold disabled:opacity-50"
        >
          <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
          Refresh
        </button>
      </header>

      {error && (
        <div role="alert" className="rounded-xl border border-rose-300 bg-rose-50 p-3 text-sm text-rose-800">
          {error}
        </div>
      )}

      {loading ? (
        <div className="rounded-2xl border bg-white p-8 text-center text-sm text-slate-500">
          Loading concert workflow…
        </div>
      ) : concerts.length === 0 ? (
        <div className="rounded-2xl border border-dashed bg-white p-10 text-center">
          <CalendarCheck className="mx-auto h-9 w-9 text-emerald-700" />
          <p className="mt-3 font-bold">No organizer concerts have been submitted.</p>
        </div>
      ) : (
        <div className="space-y-4">
          {concerts.map((concert) => {
            const payment = concert.latestPayment;
            const refundable =
              payment &&
              ['paid', 'partially_refunded'].includes(payment.status) &&
              payment.totalPayable > payment.refundedAmount;
            const isPastEvent = concert.eventDate < new Date().toISOString().slice(0, 10);
            return (
              <article
                key={concert.id}
                className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h3 className="font-display text-lg font-bold">{concert.name}</h3>
                    <p className="mt-1 text-xs text-slate-500">
                      {concert.venue} · {concert.eventDate} · {concert.id}
                    </p>
                  </div>
                  <span className={`rounded-full px-3 py-1 text-xs font-bold ${statusClass[concert.status] ?? statusClass.draft}`}>
                    {concert.status.replaceAll('_', ' ')}
                  </span>
                </div>

                <div className="mt-4 grid gap-3 text-sm sm:grid-cols-3">
                  <p><span className="text-slate-500">Requested:</span> <strong>{concert.requestedCapacity.toLocaleString('en-IN')}</strong></p>
                  <p><span className="text-slate-500">Confirmed:</span> <strong>{concert.confirmedCapacity.toLocaleString('en-IN')}</strong></p>
                  <p><span className="text-slate-500">Coordination fee:</span> <strong>{money(concert.finalCoordinationFee)}</strong></p>
                </div>

                {canOperate && concert.status === 'pending_approval' && (
                  <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50/60 p-4">
                    <label className="block text-xs font-semibold">
                      Review notes
                      <textarea
                        rows={2}
                        value={notes[concert.id] ?? ''}
                        onChange={(event) =>
                          setNotes((current) => ({
                            ...current,
                            [concert.id]: event.target.value,
                          }))
                        }
                        className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2"
                      />
                    </label>
                    <div className="mt-3 flex gap-2">
                      <button
                        type="button"
                        disabled={savingId === concert.id}
                        onClick={() => reviewApproval(concert, true)}
                        className="inline-flex items-center gap-1 rounded-lg bg-emerald-700 px-3 py-2 text-xs font-bold text-white disabled:opacity-50"
                      >
                        <Check className="h-4 w-4" /> Approve for allocation
                      </button>
                      <button
                        type="button"
                        disabled={savingId === concert.id}
                        onClick={() => reviewApproval(concert, false)}
                        className="inline-flex items-center gap-1 rounded-lg bg-rose-700 px-3 py-2 text-xs font-bold text-white disabled:opacity-50"
                      >
                        <X className="h-4 w-4" /> Return to organizer
                      </button>
                    </div>
                  </div>
                )}

                {canOperate && concert.status === 'pending_allocation' && (
                  <div className="mt-4 rounded-xl border border-sky-200 bg-sky-50/60 p-4">
                    <h4 className="text-sm font-bold">Assign verified provider capacity</h4>
                    {allocationRows(concert).map((row, index) => (
                      <div key={`${concert.id}-${index}`} className="mt-2 grid gap-2 sm:grid-cols-[minmax(0,1fr)_160px_auto]">
                        <select
                          value={row.providerId}
                          onChange={(event) =>
                            updateAllocation(concert.id, index, {
                              providerId: event.target.value,
                            })
                          }
                          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                        >
                          <option value="">Select verified provider</option>
                          {providers.map((provider) => (
                            <option key={provider.id} value={provider.id}>
                              {provider.name} · max {provider.verifiedCapacity}
                            </option>
                          ))}
                        </select>
                        <input
                          type="number"
                          min={1}
                          placeholder="Spaces"
                          value={row.capacity}
                          onChange={(event) =>
                            updateAllocation(concert.id, index, {
                              capacity: event.target.value,
                            })
                          }
                          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            setDrafts((current) => ({
                              ...current,
                              [concert.id]: [
                                ...allocationRows(concert),
                                { providerId: providers[0]?.id ?? '', capacity: '' },
                              ],
                            }))
                          }
                          className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-bold"
                        >
                          Add provider
                        </button>
                      </div>
                    ))}
                    <p className="mt-2 text-xs text-slate-600">
                      Partial capacity may be confirmed while sourcing more spaces. Payment stays locked until all {concert.requestedCapacity.toLocaleString('en-IN')} requested spaces are confirmed; each provider is checked against verified capacity and existing reservations.
                    </p>
                    <button
                      type="button"
                      disabled={savingId === concert.id || providers.length === 0}
                      onClick={() => saveAllocations(concert)}
                      className="mt-3 rounded-lg bg-sky-800 px-3 py-2 text-xs font-bold text-white disabled:opacity-50"
                    >
                      Confirm {allocationRows(concert)
                        .reduce((total, row) => total + (Number(row.capacity) || 0), 0)
                        .toLocaleString('en-IN')} provider spaces
                    </button>
                    {providers.length === 0 && (
                      <p className="mt-2 text-xs text-rose-700">No active verified providers are available.</p>
                    )}
                  </div>
                )}

                {canOperate && (
                  <div className="mt-4 space-y-3">
                    {requests
                      .filter((request) => request.concertId === concert.id)
                      .map((request) => (
                        <div key={request.id} className="rounded-xl border border-violet-200 bg-violet-50/60 p-4">
                          <p className="text-sm font-bold capitalize">
                            {request.type.replaceAll('_', ' ')} request
                            {request.additionalCapacity
                              ? ` · +${request.additionalCapacity.toLocaleString('en-IN')} spaces`
                              : ''}
                          </p>
                          <p className="mt-1 text-xs text-slate-600">{request.reason || 'No reason provided'}</p>
                          <label className="mt-3 block text-xs font-semibold">
                            Review notes
                            <input
                              value={notes[request.id] ?? ''}
                              onChange={(event) =>
                                setNotes((current) => ({
                                  ...current,
                                  [request.id]: event.target.value,
                                }))
                              }
                              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2"
                            />
                          </label>
                          <div className="mt-3 flex gap-2">
                            <button
                              type="button"
                              disabled={savingId === request.id}
                              onClick={() => reviewRequest(request, true)}
                              className="rounded-lg bg-emerald-700 px-3 py-2 text-xs font-bold text-white disabled:opacity-50"
                            >
                              Approve request
                            </button>
                            <button
                              type="button"
                              disabled={savingId === request.id}
                              onClick={() => reviewRequest(request, false)}
                              className="rounded-lg bg-rose-700 px-3 py-2 text-xs font-bold text-white disabled:opacity-50"
                            >
                              Reject request
                            </button>
                          </div>
                        </div>
                      ))}
                  </div>
                )}

                {payment && (
                  <div className="mt-4 rounded-xl border border-slate-200 p-4 text-sm dark:border-slate-700">
                    <div className="flex flex-wrap justify-between gap-2">
                      <p className="font-bold">Organizer coordination payment</p>
                      <span className="capitalize">{payment.status.replaceAll('_', ' ')}</span>
                    </div>
                    <p className="mt-1 text-xs text-slate-500">
                      {money(payment.totalPayable)} · {payment.paymentMethod} · {payment.transactionId || 'No transaction ID'} · {payment.gateway}
                    </p>
                    <p className="mt-1 text-xs text-slate-500">
                      Refunded: {money(payment.refundedAmount)} · Attendee collections and provider settlements are excluded.
                    </p>
                    {refundable && (
                      <div className="mt-3 grid gap-2 sm:grid-cols-[160px_minmax(0,1fr)_auto]">
                        <input
                          type="number"
                          min={1}
                          max={payment.totalPayable - payment.refundedAmount}
                          value={refundAmounts[concert.id] ?? ''}
                          onChange={(event) =>
                            setRefundAmounts((current) => ({
                              ...current,
                              [concert.id]: event.target.value,
                            }))
                          }
                          placeholder="Refund amount ₹"
                          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                        />
                        <input
                          value={refundReasons[concert.id] ?? ''}
                          onChange={(event) =>
                            setRefundReasons((current) => ({
                              ...current,
                              [concert.id]: event.target.value,
                            }))
                          }
                          placeholder="Refund reason"
                          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                        />
                        <button
                          type="button"
                          disabled={savingId === concert.id}
                          onClick={() => issueRefund(concert)}
                          className="rounded-lg border border-rose-300 px-3 py-2 text-xs font-bold text-rose-800 disabled:opacity-50"
                        >
                          Issue refund
                        </button>
                      </div>
                    )}
                  </div>
                )}

                {canOperate && concert.status === 'active' && isPastEvent && (
                  <button
                    type="button"
                    disabled={savingId === concert.id}
                    onClick={() => completeConcert(concert)}
                    className="mt-4 rounded-lg bg-violet-700 px-3 py-2 text-xs font-bold text-white disabled:opacity-50"
                  >
                    Mark completed &amp; release capacity
                  </button>
                )}
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
};
