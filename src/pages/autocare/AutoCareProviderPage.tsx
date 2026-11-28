import React, { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, Droplets, RefreshCw, Wrench } from 'lucide-react';
import { RolePortalShell } from '../../components/shared/RolePortalShell';
import { getAuthToken, parkViewApi, setAuthToken } from '../../lib/api';
import { AutoCareBookingItem, privateNetworkApi } from '../../lib/privateApi';
import { useParkViewStore } from '../../store/useParkViewStore';

const AUTOCARE_NAV = [
  { to: '/autocare/provider', label: 'Service Queue', icon: Droplets, end: true },
];

export const AutoCareProviderPage: React.FC = () => {
  const pushToast = useParkViewStore((s) => s.pushToast);
  const currentRole = useParkViewStore((s) => s.role);
  const setSession = useParkViewStore((s) => s.setSession);
  const [bookings, setBookings] = useState<AutoCareBookingItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [authRequired, setAuthRequired] = useState(false);

  const hasAutoCareRole = ['autocare_provider', 'super_admin', 'operations_manager'].includes(currentRole ?? '');

  const loadJobs = useCallback(async (force = false) => {
    if (!force && (!getAuthToken() || !hasAutoCareRole)) {
      setAuthRequired(true);
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const res = await privateNetworkApi.listAutoCareBookings();
      setAuthRequired(false);
      setBookings(res.bookings);
    } catch {
      setAuthRequired(true);
    } finally {
      setLoading(false);
    }
  }, [hasAutoCareRole]);

  const handleQuickAutoCareLogin = async () => {
    try {
      const res = await parkViewApi.login({
        role: 'autocare_provider',
        identifier: 'autocare@parkview.in',
        secret: '482910',
        use_otp: true,
      });
      setAuthToken(res.access_token);
      setSession(
        res.user.role,
        res.user.full_name,
        res.user.id,
        res.user.identifier,
        res.user.face_enrolled
      );
      setAuthRequired(false);
      await loadJobs(true);
    } catch (err) {
      pushToast({
        title: 'Demo login failed',
        description: err instanceof Error ? err.message : 'Ensure backend is running.',
        tone: 'error',
      });
    }
  };

  useEffect(() => {
    void loadJobs();
  }, [loadJobs]);

  const advanceStatus = async (id: string, status: string) => {
    try {
      await privateNetworkApi.updateAutoCareStatus(id, { status });
      pushToast({ title: `Job updated to ${status}`, tone: 'success' });
      await loadJobs();
    } catch (err) {
      pushToast({
        title: 'Status update failed',
        description: err instanceof Error ? err.message : 'Retry.',
        tone: 'error',
      });
    }
  };

  return (
    <RolePortalShell roleLabel="ParkView AutoCare Crew" accentClass="bg-teal-700 text-white" navItems={AUTOCARE_NAV}>
      <div className="mx-auto max-w-5xl px-4 py-6 sm:px-6 lg:px-8 space-y-5">
        <header className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-teal-700 dark:text-teal-400">
              ParkView AutoCare Operations
            </p>
            <h1 className="font-display text-2xl font-extrabold">Wash &amp; Detailing Dispatch</h1>
          </div>
          <button
            type="button"
            onClick={() => void loadJobs()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-black/10 dark:border-white/10 bg-white dark:bg-slate-900 px-3.5 py-2 text-xs font-bold"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} /> Refresh
          </button>
        </header>

        {authRequired && (
          <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-emerald-400/50 bg-white dark:bg-slate-900 p-4 text-xs shadow-sm">
            <div>
              <p className="font-display text-sm font-bold">AutoCare Team Sign-In Required</p>
              <p className="text-[#717889]">Sign in as Karan AutoCare Team (autocare@parkview.in) to update wash jobs.</p>
            </div>
            <button
              type="button"
              onClick={() => void handleQuickAutoCareLogin()}
              className="rounded-xl bg-emerald-700 px-4 py-2 font-bold text-white hover:bg-emerald-800"
            >
              One-Click AutoCare Sign-In →
            </button>
          </div>
        )}

        <div className="space-y-3">
          {bookings.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-black/15 dark:border-white/15 bg-white dark:bg-slate-900 p-8 text-center text-xs text-[#717889]">
              No pending AutoCare jobs in your queue.
            </div>
          ) : (
            bookings.map((b) => (
              <div
                key={b.id}
                className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-black/10 dark:border-white/10 bg-white dark:bg-slate-900 p-4 text-xs"
              >
                <div>
                  <p className="font-display text-sm font-bold">
                    {b.vehicleReg} • Scheduled {b.scheduledDate}
                  </p>
                  <p className="text-[#717889]">
                    Property: {b.propertyId.slice(0, 8)} • Amount: ₹{b.amountPaid} • Status:{' '}
                    <strong className="capitalize text-emerald-700 dark:text-emerald-400">{b.status}</strong>
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  {b.status === 'pending' && (
                    <button
                      type="button"
                      onClick={() => void advanceStatus(b.id, 'in_progress')}
                      className="inline-flex items-center gap-1 rounded-xl bg-teal-700 px-3 py-1.5 font-bold text-white"
                    >
                      <Wrench className="h-3.5 w-3.5" /> Start Service
                    </button>
                  )}
                  {(b.status === 'pending' || b.status === 'assigned' || b.status === 'in_progress') && (
                    <button
                      type="button"
                      onClick={() => void advanceStatus(b.id, 'completed')}
                      className="inline-flex items-center gap-1 rounded-xl bg-emerald-700 px-3 py-1.5 font-bold text-white"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" /> Mark Completed
                    </button>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </RolePortalShell>
  );
};
