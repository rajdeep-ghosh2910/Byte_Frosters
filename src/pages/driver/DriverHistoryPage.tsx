import React from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowRight, Receipt, RefreshCw } from 'lucide-react';
import { DriverShell } from '../../components/shared/BottomNav';
import { useParkViewStore } from '../../store/useParkViewStore';

const SEEDED_HISTORY = [
  {
    id: 'PV-884120',
    locationId: 'quest-mall',
    locationName: 'Quest Mall Multi-Level',
    slotId: 'A04',
    date: 'Yesterday • 7:05 PM – 8:40 PM',
    total: 95,
    breakdown: '₹60 (1st hr min) + ₹35 (35m extra)',
  },
  {
    id: 'PV-773901',
    locationId: 'park-street-govt',
    locationName: 'Park Street — KMC Smart Bay',
    slotId: 'K-A03',
    date: 'Nov 22 • 5:10 PM – 6:10 PM',
    total: 40,
    breakdown: '₹40 (1st hr min)',
  },
];

export const DriverHistoryPage: React.FC = () => {
  const navigate = useNavigate();
  const bookingHistory = useParkViewStore((s) => s.bookingHistory);

  return (
    <DriverShell>
      <div className="mx-auto max-w-3xl px-4 py-6 sm:px-6">
        <h1 className="font-display text-2xl font-extrabold text-[#111318] sm:text-3xl">
          Trip History &amp; Receipts
        </h1>
        <p className="mt-1 text-sm text-[#4B5262]">
          Completed parking sessions and instant rebooking.
        </p>

        <div className="mt-6 space-y-4">
          {bookingHistory.map((b) => {
            const total = b.minPrepaidAmount + (b.finalExtraCharged ?? 0);
            const statusLabel =
              b.phase === 'expired' ? 'Hold expired' : 'Completed';
            return (
              <div
                key={b.id}
                className="flex flex-wrap items-center justify-between gap-4 rounded-3xl border border-emerald-200 bg-white p-5 shadow-xs"
              >
                <div>
                  <span className="font-mono-tabular text-xs font-bold text-emerald-700">
                    {b.id} • {statusLabel}
                  </span>
                  <h2 className="mt-1 font-display text-lg font-bold text-slate-900">
                    {b.locationName}
                  </h2>
                  <p className="text-xs text-slate-600">
                    Slot {b.slotId} • {b.zoneLabel}
                  </p>
                </div>
                <div className="text-right">
                  <p className="font-mono-tabular text-xl font-bold text-slate-900">
                    ₹{total}.00
                  </p>
                  <button
                    type="button"
                    onClick={() => navigate(`/driver/location/${b.locationId}/slots`)}
                    className="mt-2 inline-flex items-center gap-1 text-xs font-bold text-emerald-700 hover:underline"
                  >
                    <RefreshCw className="h-3.5 w-3.5" /> Book again
                  </button>
                </div>
              </div>
            );
          })}

          {SEEDED_HISTORY.map((item) => (
            <div
              key={item.id}
              className="flex flex-wrap items-center justify-between gap-4 rounded-3xl border border-black/8 bg-white p-5"
            >
              <div className="flex items-start gap-3.5">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#F6F5F1] text-[#0D9488]">
                  <Receipt className="h-5 w-5" />
                </div>
                <div>
                  <span className="font-mono-tabular text-[11px] font-semibold text-[#717889]">
                    {item.id} • {item.date}
                  </span>
                  <h2 className="font-display text-base font-bold text-[#111318]">
                    {item.locationName} (Slot {item.slotId})
                  </h2>
                  <p className="mt-0.5 text-xs text-[#4B5262]">{item.breakdown}</p>
                </div>
              </div>

              <div className="flex items-center gap-4">
                <span className="font-mono-tabular text-lg font-bold text-[#111318]">
                  ₹{item.total}.00
                </span>
                <button
                  type="button"
                  onClick={() =>
                    navigate(`/driver/location/${item.locationId}/slots`)
                  }
                  className="inline-flex items-center gap-1 rounded-xl bg-[#F6F5F1] px-3 py-2 text-xs font-bold text-[#111318] hover:bg-[#ECEAE3]"
                >
                  Rebook <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </DriverShell>
  );
};
