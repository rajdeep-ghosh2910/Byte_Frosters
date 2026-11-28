import React, { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowLeft, ArrowRight, Sparkles } from 'lucide-react';
import { DriverShell } from '../../components/shared/BottomNav';
import { SlotMap } from '../../components/shared/SlotMap';
import { useParkViewStore } from '../../store/useParkViewStore';

/**
 * 3c. SLOT SELECTION MAP
 * Key feature: BookMyShow-style top-down tactile grid with aisles, entry/exit markers,
 * floor/zone switcher, zoom/pan, and a sticky bottom summary bar.
 */
export const SlotSelectionPage: React.FC = () => {
  const { locationId } = useParams<{ locationId: string }>();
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
    location?.zones[0]?.id ?? ''
  );

  useEffect(() => {
    if (location && !location.zones.some((z) => z.id === activeZoneId)) {
      setActiveZoneId(location.zones[0]?.id ?? '');
    }
  }, [location, activeZoneId]);

  // Subtle live simulation while viewing the slot map
  useEffect(() => {
    const timer = setInterval(() => {
      tickSimulatedLotActivity();
    }, 5500);
    return () => clearInterval(timer);
  }, [tickSimulatedLotActivity]);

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

  const handleContinue = () => {
    if (!selectedSlot || !activeZone) return;
    startBookingPayment(location.id, activeZone.id, selectedSlot.id);
    navigate(`/driver/booking/${location.id}`);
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
            <h1 className="mt-1 font-display text-2xl font-extrabold tracking-tight text-[#111318] sm:text-3xl">
              Select Your Parking Bay
            </h1>
          </div>

          <div className="flex items-center gap-2.5">
            {wsConnected && (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-[11px] font-bold text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-950/60 dark:text-emerald-300">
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
                </div>
                <p className="text-xs text-[#4B5262]">
                  {activeZone.shortLabel} • 1 hr min prepaid •{' '}
                  {activeCheckoutLock
                    ? `Temp lock ${activeCheckoutLock.lockId} active`
                    : 'Held 15:00 on pay'}
                </p>
              </div>

              <button
                type="button"
                onClick={handleContinue}
                className="inline-flex items-center gap-2 rounded-2xl bg-emerald-700 px-5 py-3 text-sm font-bold text-white shadow-md transition hover:bg-emerald-800"
              >
                Continue <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          </motion.div>
        ) : (
          <div className="fixed inset-x-0 bottom-0 z-30 border-t border-black/8 bg-white/90 px-4 py-3 text-center backdrop-blur-md">
            <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#4B5262]">
              <Sparkles className="h-3.5 w-3.5 text-emerald-700" />
              Tap any available green bay above to lock it for 15 minutes
            </p>
          </div>
        )}
      </AnimatePresence>
    </DriverShell>
  );
};
