import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Navigation,
  Receipt,
  RefreshCw,
} from 'lucide-react';
import { DriverShell } from '../../components/shared/BottomNav';
import { CountdownRing } from '../../components/shared/CountdownRing';
import { useParkViewStore } from '../../store/useParkViewStore';
import { buildGoogleMapsDirectionsUrl } from '../../lib/geo';

/**
 * 3e & 3f. HOLD COUNTDOWN + ACTIVE PARKING SESSION
 * Design movement: Spatial UI with layered depth & large confident typography.
 * - During 'holding': 15:00 CountdownRing, directions button, "I've arrived".
 * - On expiry ('expired'): "Spot released" state with rebook option.
 * - During 'active': live elapsed-time timer, running cost estimate, "Leave and pay".
 * - On 'completed': final bill breakdown (1 hr minimum + extra time).
 */
export const HoldCountdownPage: React.FC = () => {
  const navigate = useNavigate();
  const activeBooking = useParkViewStore((s) => s.activeBooking);
  const locations = useParkViewStore((s) => s.locations);
  const userLocation = useParkViewStore((s) => s.userLocation);
  const holdSpeedMultiplier = useParkViewStore((s) => s.holdSpeedMultiplier);
  const markDriverArrived = useParkViewStore((s) => s.markDriverArrived);
  const expireCurrentHold = useParkViewStore((s) => s.expireCurrentHold);
  const completeParkingSession = useParkViewStore(
    (s) => s.completeParkingSession
  );
  const clearActiveBooking = useParkViewStore((s) => s.clearActiveBooking);

  const [now, setNow] = useState(Date.now());
  // Simulated demo minutes parked so user can immediately see extra-time billing math
  const [demoExtraMinutes, setDemoExtraMinutes] = useState(0);

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(id);
  }, []);

  // Auto-expire hold when timer hits 0
  useEffect(() => {
    if (
      activeBooking?.phase === 'holding' &&
      now >= activeBooking.holdExpiresAt
    ) {
      expireCurrentHold();
    }
  }, [activeBooking, now, expireCurrentHold]);

  if (!activeBooking) {
    return (
      <DriverShell>
        <div className="mx-auto max-w-xl px-4 py-16 text-center">
          <h1 className="font-display text-2xl font-bold text-[#111318]">
            No active reservation
          </h1>
          <button
            type="button"
            onClick={() => navigate('/driver')}
            className="mt-5 rounded-2xl bg-emerald-700 px-5 py-3 text-sm font-bold text-white shadow-sm hover:bg-emerald-800"
          >
            Find a Parking Spot
          </button>
        </div>
      </DriverShell>
    );
  }

  const totalHoldSec = holdSpeedMultiplier === 30 ? 30 : 15 * 60;
  const remainingSec = Math.max(
    0,
    Math.ceil((activeBooking.holdExpiresAt - now) / 1000)
  );
  const isUrgent = remainingSec <= 120;

  // Elapsed session calculations
  const arrivedAt = activeBooking.arrivedAt ?? now;
  const endTs = activeBooking.exitedAt ?? now;
  const elapsedSec = Math.max(0, Math.floor((endTs - arrivedAt) / 1000));
  const totalSimulatedMinutes = Math.floor(elapsedSec / 60) + demoExtraMinutes;
  const extraMinutesOver1Hr = Math.max(0, totalSimulatedMinutes - 60);
  const extraCost = Math.round(
    (extraMinutesOver1Hr / 60) * activeBooking.ratePerHour
  );
  const totalBill = activeBooking.minPrepaidAmount + extraCost;

  const formatElapsed = (sec: number) => {
    const h = Math.floor(sec / 3600);
    const m = Math.floor((sec % 3600) / 60) + demoExtraMinutes;
    const s = sec % 60;
    const adjH = h + Math.floor(m / 60);
    const adjM = m % 60;
    return `${adjH.toString().padStart(2, '0')}:${adjM
      .toString()
      .padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  };

  return (
    <DriverShell>
      <div className="mx-auto max-w-xl px-4 py-8 sm:px-6">
        {/* PHASE 1: HOLDING COUNTDOWN */}
        {activeBooking.phase === 'holding' && (
          <motion.div
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            className="spatial-layer rounded-[32px] p-6 text-center sm:p-8"
          >
            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1 text-xs font-bold text-emerald-800 border border-emerald-200">
              Bay {activeBooking.slotId} Locked • {activeBooking.id}
            </span>

            <h1 className="mt-3 font-display text-2xl font-extrabold text-[#111318]">
              Head to {activeBooking.locationName}
            </h1>
            <p className="mt-1 text-xs text-[#4B5262]">
              {activeBooking.zoneLabel}
            </p>

            <div className="my-7 flex justify-center">
              <CountdownRing
                remainingSeconds={remainingSec}
                totalSeconds={totalHoldSec}
                isUrgent={isUrgent}
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <a
                href={buildGoogleMapsDirectionsUrl(
                  userLocation,
                  locations.find((l) => l.id === activeBooking.locationId)
                    ?.coordinates ?? userLocation
                )}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center gap-2 rounded-2xl border border-emerald-900/15 bg-white py-3.5 text-sm font-bold text-slate-900 transition hover:bg-emerald-50"
              >
                <Navigation className="h-4 w-4 text-emerald-700" /> Directions
              </a>

              <button
                type="button"
                onClick={markDriverArrived}
                className="inline-flex items-center justify-center gap-2 rounded-2xl bg-emerald-700 py-3.5 text-sm font-bold text-white shadow-lg transition hover:bg-emerald-800"
              >
                <CheckCircle2 className="h-4 w-4" /> I&apos;ve arrived
              </button>
            </div>

            <button
              type="button"
              onClick={expireCurrentHold}
              className="mt-5 text-xs font-semibold text-[#717889] hover:text-[#EA580C]"
            >
              Simulate hold expiry now →
            </button>
          </motion.div>
        )}

        {/* PHASE 2: EXPIRED */}
        {activeBooking.phase === 'expired' && (
          <motion.div
            initial={{ opacity: 0, scale: 0.96 }}
            animate={{ opacity: 1, scale: 1 }}
            className="spatial-layer rounded-[32px] p-8 text-center"
          >
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-amber-100 text-amber-700">
              <AlertTriangle className="h-8 w-8" />
            </div>
            <h1 className="mt-4 font-display text-2xl font-extrabold text-[#111318]">
              Spot Released
            </h1>
            <p className="mt-2 text-sm text-[#4B5262]">
              The 15-minute arrival window for{' '}
              <span className="font-mono-tabular font-bold">
                {activeBooking.slotId}
              </span>{' '}
              expired, so the bay is open for other drivers again.
            </p>
            <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:justify-center">
              <button
                type="button"
                onClick={() => {
                  const locId = activeBooking.locationId;
                  clearActiveBooking();
                  navigate(`/driver/location/${locId}/slots`);
                }}
                className="inline-flex items-center justify-center gap-2 rounded-2xl bg-emerald-700 px-6 py-3.5 text-sm font-bold text-white shadow-md hover:bg-emerald-800"
              >
                <RefreshCw className="h-4 w-4" /> Rebook a Bay
              </button>
              <button
                type="button"
                onClick={() => {
                  clearActiveBooking();
                  navigate('/driver');
                }}
                className="rounded-2xl border border-black/15 bg-white px-6 py-3.5 text-sm font-bold text-[#111318]"
              >
                Back to Discover
              </button>
            </div>
          </motion.div>
        )}

        {/* PHASE 3: ACTIVE PARKING SESSION */}
        {activeBooking.phase === 'active' && (
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            className="spatial-layer rounded-[32px] p-6 sm:p-8"
          >
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-2 rounded-full bg-emerald-50 px-3 py-1 text-xs font-bold text-emerald-800">
                <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
                Session Active
              </span>
              <span className="font-mono-tabular text-xs font-semibold text-[#717889]">
                Bay {activeBooking.slotId}
              </span>
            </div>

            <h1 className="mt-4 font-display text-2xl font-extrabold text-[#111318]">
              {activeBooking.locationName}
            </h1>
            <p className="text-xs text-[#4B5262]">
              Spot stays locked to you until you exit. No maximum stay.
            </p>

            {/* Elapsed Timer Display */}
            <div className="mt-6 rounded-3xl bg-[#111318] p-6 text-center text-white">
              <span className="text-[11px] font-semibold uppercase tracking-[0.18em] text-slate-400">
                Elapsed Parking Time
              </span>
              <p className="mt-2 font-mono-tabular text-4xl font-bold tracking-tight text-white">
                {formatElapsed(elapsedSec)}
              </p>
              <div className="mt-4 flex items-center justify-center gap-2">
                <button
                  type="button"
                  onClick={() => setDemoExtraMinutes((m) => m + 45)}
                  className="rounded-xl bg-white/10 px-3 py-1.5 font-mono-tabular text-xs font-semibold text-teal-300 hover:bg-white/20"
                >
                  +45m (Demo Stay)
                </button>
              </div>
            </div>

            {/* Running Cost */}
            <div className="mt-5 space-y-2.5 rounded-2xl bg-[#F7FAF8] p-4 text-sm border border-emerald-900/10">
              <div className="flex justify-between">
                <span className="text-slate-600">Minimum 1 hr status</span>
                <span className="font-semibold text-emerald-700">
                  Prepaid (₹{activeBooking.minPrepaidAmount})
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-600">
                  Extra stay ({extraMinutesOver1Hr} min)
                </span>
                <span className="font-mono-tabular font-semibold text-slate-900">
                  ₹{extraCost}.00
                </span>
              </div>
              <div className="flex justify-between border-t border-emerald-900/10 pt-2.5">
                <span className="font-bold text-slate-900">Running Total</span>
                <span className="font-mono-tabular text-lg font-bold text-emerald-700">
                  ₹{totalBill}.00
                </span>
              </div>
            </div>

            <button
              type="button"
              onClick={() => void completeParkingSession(demoExtraMinutes)}
              className="mt-6 inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-emerald-700 py-4 text-sm font-bold text-white shadow-lg transition hover:bg-emerald-800"
            >
              <Clock className="h-4 w-4" /> Leave and Pay (₹{extraCost} due)
            </button>
          </motion.div>
        )}

        {/* PHASE 4: COMPLETED BILL BREAKDOWN */}
        {activeBooking.phase === 'completed' && (
          <motion.div
            initial={{ opacity: 0, scale: 0.97 }}
            animate={{ opacity: 1, scale: 1 }}
            className="spatial-layer rounded-[32px] p-6 sm:p-8"
          >
            <div className="flex items-center gap-3">
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-100 text-emerald-700">
                <Receipt className="h-6 w-6" />
              </div>
              <div>
                <h1 className="font-display text-2xl font-extrabold text-[#111318]">
                  Exit Receipt
                </h1>
                <p className="text-xs text-[#4B5262]">
                  Bay {activeBooking.slotId} is now free for other drivers.
                </p>
              </div>
            </div>

            <div className="mt-6 space-y-3 rounded-2xl border border-black/8 bg-white p-4 text-sm">
              <div className="flex justify-between">
                <span className="text-[#4B5262]">1st Hour Minimum (Prepaid)</span>
                <span className="font-mono-tabular font-semibold">
                  ₹{activeBooking.minPrepaidAmount}.00
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#4B5262]">
                  Extra Time ({extraMinutesOver1Hr} min @ ₹{activeBooking.ratePerHour}/hr)
                </span>
                <span className="font-mono-tabular font-semibold">
                  ₹{extraCost}.00
                </span>
              </div>
              <div className="flex justify-between border-t border-dashed border-emerald-900/15 pt-3">
                <span className="font-bold text-slate-900">Total Paid</span>
                <span className="font-mono-tabular text-xl font-bold text-emerald-700">
                  ₹{totalBill}.00
                </span>
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                clearActiveBooking();
                navigate('/driver');
              }}
              className="mt-6 w-full rounded-2xl bg-emerald-700 py-3.5 text-sm font-bold text-white shadow-md hover:bg-emerald-800"
            >
              Done • Back to Discover
            </button>
          </motion.div>
        )}
      </div>
    </DriverShell>
  );
};
