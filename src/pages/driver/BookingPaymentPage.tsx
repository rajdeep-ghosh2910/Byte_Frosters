import React, { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  CreditCard,
  Lock,
  Smartphone,
  Timer,
} from 'lucide-react';
import { DriverShell } from '../../components/shared/BottomNav';
import { PricingBreakdown } from '../../components/shared/PricingBreakdown';
import { useParkViewStore } from '../../store/useParkViewStore';

/**
 * 3d. BOOKING & MOCK PAYMENT UI
 * Design movement: Spatial UI with layered depth.
 * Clearly shows minimum 1-hour prepayment rule ("No maximum stay").
 * // BACKEND LATER: Replace mock payment confirmation with Razorpay/UPI intent.
 */
export const BookingPaymentPage: React.FC = () => {
  const { locationId } = useParams<{ locationId: string }>();
  const navigate = useNavigate();

  const activeBooking = useParkViewStore((s) => s.activeBooking);
  const confirmMockPayment = useParkViewStore((s) => s.confirmMockPayment);
  const holdSpeedMultiplier = useParkViewStore((s) => s.holdSpeedMultiplier);
  const setHoldSpeedMultiplier = useParkViewStore(
    (s) => s.setHoldSpeedMultiplier
  );

  const [method, setMethod] = useState<'upi' | 'card'>('upi');
  const [upiId, setUpiId] = useState('aarav.sen@okaxis');
  const [cardLast4] = useState('4821');
  const [processing, setProcessing] = useState(false);

  if (!activeBooking) {
    return (
      <DriverShell hideBottomNav>
        <div className="mx-auto max-w-xl px-4 py-16 text-center">
          <h1 className="font-display text-2xl font-bold text-[#111318]">
            No slot selected yet
          </h1>
          <p className="mt-2 text-sm text-[#4B5262]">
            Pick an open parking bay on the map first.
          </p>
          <button
            type="button"
            onClick={() =>
              navigate(
                locationId
                  ? `/driver/location/${locationId}/slots`
                  : '/driver'
              )
            }
            className="mt-5 rounded-2xl bg-emerald-700 px-5 py-3 text-sm font-bold text-white"
          >
            Choose a Slot
          </button>
        </div>
      </DriverShell>
    );
  }

  const handlePay = async (e: React.FormEvent) => {
    e.preventDefault();
    setProcessing(true);
    try {
      await confirmMockPayment(method);
      const latestId =
        useParkViewStore.getState().activeBooking?.id ?? activeBooking.id;
      navigate(`/driver/hold/${latestId}`, { replace: true });
    } catch {
      // toast already surfaced by store
    } finally {
      setProcessing(false);
    }
  };

  return (
    <DriverShell hideBottomNav>
      <div className="mx-auto max-w-3xl px-4 py-6 sm:px-6">
        <button
          type="button"
          onClick={() =>
            navigate(`/driver/location/${activeBooking.locationId}/slots`)
          }
          className="inline-flex items-center gap-1.5 text-xs font-bold text-[#4B5262] hover:text-[#111318]"
        >
          <ArrowLeft className="h-4 w-4" /> Change Slot
        </button>

        <h1 className="mt-3 font-display text-3xl font-extrabold tracking-tight text-[#111318]">
          Confirm &amp; Hold Bay
        </h1>
        <p className="mt-1 text-sm text-[#4B5262]">
          {activeBooking.zoneLabel} • Instant 15-minute arrival lock
        </p>

        <div className="mt-6 grid gap-6 md:grid-cols-12">
          {/* Pricing Summary */}
          <div className="md:col-span-6">
            <PricingBreakdown
              ratePerHour={activeBooking.ratePerHour}
              slotId={activeBooking.slotId}
              locationName={activeBooking.locationName}
            />

            {/* Dev / Demo Hold Speed Toggle */}
            <div className="mt-4 flex items-center justify-between rounded-2xl border border-dashed border-black/15 bg-white/80 px-4 py-3 text-xs">
              <div className="flex items-center gap-2 text-[#4B5262]">
                <Timer className="h-4 w-4 text-[#EA580C]" />
                <span>Demo Hold Timer Speed</span>
              </div>
              <div className="inline-flex rounded-xl bg-[#F6F5F1] p-1">
                <button
                  type="button"
                  onClick={() => setHoldSpeedMultiplier(1)}
                  className={`rounded-lg px-2.5 py-1 font-mono-tabular font-bold ${
                    holdSpeedMultiplier === 1
                      ? 'bg-[#111318] text-white'
                      : 'text-[#4B5262]'
                  }`}
                >
                  15:00
                </button>
                <button
                  type="button"
                  onClick={() => setHoldSpeedMultiplier(30)}
                  className={`rounded-lg px-2.5 py-1 font-mono-tabular font-bold ${
                    holdSpeedMultiplier === 30
                      ? 'bg-[#EA580C] text-white'
                      : 'text-[#4B5262]'
                  }`}
                >
                  30s Fast
                </button>
              </div>
            </div>
          </div>

          {/* Mock Payment Screen */}
          <form
            onSubmit={handlePay}
            className="spatial-layer flex flex-col justify-between rounded-3xl p-5 md:col-span-6"
          >
            <div>
              <div className="flex items-center justify-between">
                <h2 className="font-display text-lg font-bold text-[#111318]">
                  Payment Method
                </h2>
                <span className="rounded-full bg-[#F6F5F1] px-2.5 py-1 font-mono-tabular text-[11px] font-semibold text-[#717889]">
                  Simulated UI
                </span>
              </div>

              {/* Method Switcher */}
              <div className="mt-4 grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => setMethod('upi')}
                  className={`flex items-center justify-center gap-2 rounded-2xl border py-3 text-xs font-bold transition ${
                    method === 'upi'
                      ? 'border-emerald-600 bg-emerald-50 text-emerald-800'
                      : 'border-black/10 bg-white text-[#4B5262]'
                  }`}
                >
                  <Smartphone className="h-4 w-4" /> UPI Instant
                </button>
                <button
                  type="button"
                  onClick={() => setMethod('card')}
                  className={`flex items-center justify-center gap-2 rounded-2xl border py-3 text-xs font-bold transition ${
                    method === 'card'
                      ? 'border-emerald-600 bg-emerald-50 text-emerald-800'
                      : 'border-black/10 bg-white text-[#4B5262]'
                  }`}
                >
                  <CreditCard className="h-4 w-4" /> Card
                </button>
              </div>

              {method === 'upi' ? (
                <div className="mt-4 space-y-3">
                  <label className="block text-xs font-semibold text-[#4B5262]">
                    UPI ID
                  </label>
                  <input
                    type="text"
                    value={upiId}
                    onChange={(e) => setUpiId(e.target.value)}
                    className="font-mono-tabular w-full rounded-xl border border-black/15 bg-[#F6F5F1] px-3.5 py-2.5 text-sm text-[#111318] focus:border-emerald-600 focus:bg-white focus:outline-none"
                  />
                  <div className="flex flex-wrap gap-2">
                    {['GPay', 'PhonePe', 'Paytm', 'BHIM'].map((app) => (
                      <span
                        key={app}
                        className="rounded-lg border border-black/10 bg-white px-2.5 py-1 text-[11px] font-semibold text-[#4B5262]"
                      >
                        {app}
                      </span>
                    ))}
                  </div>
                </div>
              ) : (
                <div className="mt-4 space-y-3">
                  <div className="rounded-2xl bg-[#111318] p-4 text-white">
                    <p className="text-[11px] uppercase tracking-wider text-slate-400">
                      Saved HDFC Debit
                    </p>
                    <p className="mt-2 font-mono-tabular text-base font-semibold tracking-widest">
                      •••• •••• •••• {cardLast4}
                    </p>
                    <p className="mt-2 text-xs text-slate-300">Exp 09/28 • CVV •••</p>
                  </div>
                </div>
              )}
            </div>

            <button
              type="submit"
              disabled={processing}
              className="mt-6 inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-emerald-700 py-3.5 text-sm font-bold text-white shadow-lg transition hover:bg-emerald-800 disabled:opacity-60"
            >
              <Lock className="h-4 w-4" />
              {processing
                ? 'Locking Bay...'
                : `Pay ₹${activeBooking.minPrepaidAmount} & Hold Slot`}
            </button>
          </form>
        </div>
      </div>
    </DriverShell>
  );
};
