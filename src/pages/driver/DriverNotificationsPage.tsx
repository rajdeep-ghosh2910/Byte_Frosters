import React from 'react';
import { Bell, CheckCheck } from 'lucide-react';
import { DriverShell } from '../../components/shared/BottomNav';
import { useParkViewStore } from '../../store/useParkViewStore';

export const DriverNotificationsPage: React.FC = () => {
  const notifications = useParkViewStore((s) => s.notifications);
  const markAllNotificationsRead = useParkViewStore(
    (s) => s.markAllNotificationsRead
  );

  return (
    <DriverShell>
      <div className="mx-auto max-w-3xl px-4 py-6 sm:px-6">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="font-display text-2xl font-extrabold text-[#111318] sm:text-3xl">
              Alerts &amp; Updates
            </h1>
            <p className="mt-1 text-sm text-[#4B5262]">
              Hold timers, gate confirmations, and exit receipts.
            </p>
          </div>
          <button
            type="button"
            onClick={markAllNotificationsRead}
            className="inline-flex items-center gap-1.5 rounded-xl border border-black/10 bg-white px-3 py-2 text-xs font-bold text-[#111318] hover:bg-[#ECEAE3]"
          >
            <CheckCheck className="h-4 w-4 text-[#0D9488]" /> Mark all read
          </button>
        </div>

        <div className="mt-6 space-y-3">
          {notifications.map((n) => (
            <div
              key={n.id}
              className={`rounded-3xl border p-5 transition ${
                n.unread
                  ? 'border-[#0D9488]/30 bg-white shadow-xs'
                  : 'border-black/8 bg-white/75'
              }`}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-start gap-3">
                  <div
                    className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
                      n.unread
                        ? 'bg-[#0D9488]/12 text-[#0D9488]'
                        : 'bg-[#F6F5F1] text-[#717889]'
                    }`}
                  >
                    <Bell className="h-4 w-4" />
                  </div>
                  <div>
                    <h2 className="font-display text-base font-bold text-[#111318]">
                      {n.title}
                    </h2>
                    <p className="mt-1 text-xs leading-relaxed text-[#4B5262]">
                      {n.body}
                    </p>
                  </div>
                </div>
                <span className="shrink-0 font-mono-tabular text-[11px] text-[#717889]">
                  {n.time}
                </span>
              </div>
            </div>
          ))}
        </div>
      </div>
    </DriverShell>
  );
};
