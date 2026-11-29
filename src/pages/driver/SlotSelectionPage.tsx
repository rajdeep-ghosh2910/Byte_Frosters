import React, { useEffect, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowLeft, ArrowRight, Lock, Sparkles, Zap } from 'lucide-react';
import { DriverShell } from '../../components/shared/BottomNav';
import { SlotMap } from '../../components/shared/SlotMap';
import { getAuthToken } from '../../lib/api';
import { readEventBookingContext } from '../../lib/eventBooking';
import { useParkViewStore } from '../../store/useParkViewStore';

/**
 * 3c. SLOT SELECTION MAP
 * Key feature: BookMyShow-style top-down tactile grid with aisles, entry/exit markers,
 * floor/zone switcher, zoom/pan, sticky bottom summary bar, and Tatkal instant bay allocation.
 */
export const SlotSelectionPage: React.FC = () => {
  const { locationId } = useParams<{ locationId: string }>();
  const [searchParams] = useSearchParams();
  const isTatkal = searchParams.get('mode') === 'tatkal';
  const eventContext = readEventBookingContext(searchParams);
  const requestedZoneId = searchParams.get('zoneId');
  const navigate = useNavigate();

  const location = useParkViewStore((s) =>
    s.locations.find((l) => l.id === locationId)
  );
  const selectedSlotId = useParkViewStore((s) => s.selectedSlotId);
  const selectSlot = useParkViewStore((s) => s.selectSlot);
  const activeCheckoutLock = useParkViewStore((s) => s.activeCheckoutLock);
  const wsConnected = useParkViewStore((s) => s.wsConnected);
  const startBookingPayment = useParkViewStore((s) => s.startBookingPayment);
  const tickSimulatedLotActivity = useParkViewStore(
    (s) => s.tickSimulatedLotActivity
  );

  const [activeZoneId, setActiveZoneId] = useState<string>(
    requestedZoneId && location?.zones.some((zone) => zone.id === requestedZoneId)
      ? requestedZoneId
      : location?.zones[0]?.id ?? ''
  );

  useEffect(() => {
    if (location && !location.zones.some((z) => z.id === activeZoneId)) {
      setActiveZoneId(
        requestedZoneId && location.zones.some((zone) => zone.id === requestedZoneId)
          ? requestedZoneId
          : location.zones[0]?.id ?? ''
      );
    }
  }, [location, activeZoneId, requestedZoneId]);

  // Subtle live simulation while viewing the slot map
  useEffect(() => {
    const timer = setInterval(() => {
      tickSimulatedLotActivity();
    }, 5500);
    return () => clearInterval(timer);
  }, [tickSimulatedLotActivity]);

  // Auto-select nearest available bay if Tatkal mode is active and none is selected
  useEffect(() => {
    if (isTatkal && location && !selectedSlotId) {
      const activeZone =
        location.zones.find((z) => z.id === activeZoneId) ?? location.zones[0];
      const firstOpen = activeZone?.slots.find((s) => s.status === 'available');
      if (firstOpen) {
        selectSlot(location.id, activeZone.id, firstOpen.id);
      }
    }
  }, [isTatkal, location, activeZoneId, selectedSlotId, selectSlot]);

  if (!location) {
    return (
      <DriverShell hideBottomNav>
        <div className="mx-auto max-w-xl px-4 py-16 text-center">
          <h1 className="font-display text-2xl font-bold">Location not found</h1>
          <button
            type="button"
            onClick={() => navigate('/driver')}
            className="mt-4 rounded-xl bg-emerald-700 px-4 py-2 text-sm font-bold text-white"
          >
            Back to Discover
          </button>
        </div>
      </DriverShell>
    );
  }

  const activeZone =
    location.zones.find((z) => z.id === activeZoneId) ?? location.zones[0];
  const selectedSlot = activeZone?.slots.find((s) => s.id === selectedSlotId);
  const lockReady =
    !getAuthToken() ||
    (activeCheckoutLock?.locationId === location.id &&
      activeCheckoutLock.zoneId === activeZone?.id &&
      activeCheckoutLock.slotId === selectedSlot?.id);

  const handleContinue = () => {
    if (!selectedSlot || !activeZone || !lockReady) return;
    startBookingPayment(location.id, activeZone.id, selectedSlot.id, eventContext ?? undefined);
    navigate(
      isTatkal
        ? `/driver/booking/${location.id}?mode=tatkal`
        : `/driver/booking/${location.id}`
    );
  };

  return (
    <DriverShell hideBottomNav>
      <div className="mx-auto max-w-5xl px-4 pb-32 pt-6 sm:px-6">
        {/* Header */}
        <header className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <button
              type="button"
              onClick={() => navigate(`/driver/location/${location.id}`)}
              className="inline-flex items-center gap-1.5 text-xs font-bold text-[#4B5262] hover:text-[#111318]"
            >
              <ArrowLeft className="h-4 w-4" /> {location.name}
            </button>
            <div className="mt-1 flex items-center gap-2">
              <h1 className="font-display text-2xl font-extrabold tracking-tight text-[#111318] sm:text-3xl">
                {isTatkal ? '⚡ Tatkal Instant Bay' : 'Select Your Parking Bay'}
              </h1>
              {isTatkal && (
                <span className="rounded-full bg-amber-400 px-2.5 py-0.5 text-xs font-black uppercase text-amber-950 shadow-xs">
                  ≤1km Vicinity
                </span>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            {wsConnected && (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-[11px] font-bold text-emerald-800">
                <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
                Live Bay Sync
              </span>
            )}
            <div className="rounded-2xl border border-emerald-900/10 bg-white px-4 py-2 text-right">
              <span className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                Rate
              </span>
              <span className="font-mono-tabular text-base font-bold text-emerald-700">
                ₹{location.pricePerHour}/hr
              </span>
            </div>
          </div>
        </header>

        {/* Tatkal Banner */}
        {isTatkal && (
          <div className="mt-4 flex items-center justify-between rounded-2xl border border-amber-300 bg-amber-50 p-3 shadow-xs">
            <div className="flex items-center gap-2">
              <Zap className="h-5 w-5 fill-amber-500 text-amber-600 animate-pulse" />
              <div>
                <p className="text-xs font-black text-amber-950">
                  ⚡ Tatkal Booking Active: Auto-allocated optimal bay in {activeZone?.label}
                </p>
                <p className="text-[11px] text-amber-800">
                  Located within your 1km vicinity. Reserve immediately with guaranteed 15-minute arrival hold without roaming.
                </p>
              </div>
            </div>
          </div>
        )}

        {/* Reusable Tactile SlotMap */}
        <div className="mt-6">
          <SlotMap
            zones={location.zones}
            activeZoneId={activeZone.id}
            onZoneChange={(zId) => {
              setActiveZoneId(zId);
              selectSlot(location.id, zId, null);
            }}
            selectedSlotId={selectedSlotId}
            onSelectSlot={(slot) => {
              const next = selectedSlotId === slot.id ? null : slot.id;
              selectSlot(location.id, activeZone.id, next);
            }}
            mode="driver"
          />
        </div>
      </div>

      {/* Sticky Bottom Summary Bar */}
      <AnimatePresence>
        {selectedSlot ? (
          <motion.div
            initial={{ y: 80, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 80, opacity: 0 }}
            transition={{ type: 'spring', stiffness: 320, damping: 28 }}
            className="fixed inset-x-0 bottom-0 z-40 border-t border-black/10 bg-white/95 px-4 py-3.5 shadow-[0_-10px_30px_rgba(0,0,0,0.08)] backdrop-blur-xl sm:px-6"
          >
            <div className="mx-auto flex max-w-5xl items-center justify-between gap-4">
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-mono-tabular text-base font-bold text-[#111318]">
                    Slot {selectedSlot.id}
                  </span>
                  <span className="text-slate-300">•</span>
                  <span className="font-mono-tabular text-sm font-bold text-emerald-700">
                    ₹{location.pricePerHour}/hr
                  </span>
                  {isTatkal && (
                    <span className="rounded-full bg-amber-400 px-2 py-0.5 text-[10px] font-black uppercase text-amber-950">
                      ⚡ Tatkal
                    </span>
                  )}
                </div>
                <p className="text-xs text-[#4B5262]">
                  {activeZone.shortLabel} • {isTatkal ? 'Immediate 15m Arrival Hold' : 'Advance Reservation'} • Guaranteed Bay
                </p>
              </div>

              <button
                type="button"
                onClick={handleContinue}
                disabled={!lockReady}
                className={`inline-flex items-center gap-2 rounded-2xl px-5 py-3 text-sm font-bold shadow-md transition ${
                  isTatkal
                    ? 'bg-amber-500 text-slate-950 hover:bg-amber-400 font-black disabled:cursor-wait disabled:opacity-60'
                    : 'bg-emerald-700 text-white hover:bg-emerald-800 disabled:cursor-wait disabled:opacity-60'
                }`}
              >
                {!lockReady ? (
                  <>
                    Securing Bay... <Lock className="h-4 w-4" />
                  </>
                ) : isTatkal ? (
                  <>
                    <Zap className="h-4 w-4 fill-slate-950" /> Confirm Tatkal Bay
                  </>
                ) : (
                  <>
                    Book Ticket <ArrowRight className="h-4 w-4" />
                  </>
                )}
              </button>
            </div>
          </motion.div>
        ) : (
          <div className="fixed inset-x-0 bottom-0 z-30 border-t border-black/8 bg-white/90 px-4 py-3 text-center backdrop-blur-md">
            <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#4B5262]">
              <Sparkles className="h-3.5 w-3.5 text-emerald-700" />
              Tap any available green bay above to select your spot
            </p>
          </div>
        )}
      </AnimatePresence>
    </DriverShell>
  );
};
