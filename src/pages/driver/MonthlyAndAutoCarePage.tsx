import React, { useCallback, useEffect, useState } from 'react';
import {
  CalendarCheck,
  CarFront,
  CheckCircle2,
  Droplets,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Star,
} from 'lucide-react';
import { DriverShell } from '../../components/shared/BottomNav';
import {
  AutoCareBookingItem,
  AutoCareServiceItem,
  MonthlySubscriptionItem,
  PrivatePropertyItem,
  SubscriptionPlanItem,
  privateNetworkApi,
} from '../../lib/privateApi';
import { useParkViewStore } from '../../store/useParkViewStore';

function getLocalDateInputValue(): string {
  const now = new Date();
  now.setMinutes(now.getMinutes() - now.getTimezoneOffset());
  return now.toISOString().slice(0, 10);
}

export const MonthlyAndAutoCarePage: React.FC = () => {
  const pushToast = useParkViewStore((s) => s.pushToast);

  const [tab, setTab] = useState<'monthly' | 'autocare'>('monthly');
  const [properties, setProperties] = useState<PrivatePropertyItem[]>([]);
  const [plans, setPlans] = useState<SubscriptionPlanItem[]>([]);
  const [mySubs, setMySubs] = useState<MonthlySubscriptionItem[]>([]);
  const [services, setServices] = useState<AutoCareServiceItem[]>([]);
  const [careBookings, setCareBookings] = useState<AutoCareBookingItem[]>([]);
  const [loading, setLoading] = useState(true);

  // Subscribe form
  const [selectedPlanId, setSelectedPlanId] = useState('');
  const [selectedPropId, setSelectedPropId] = useState('');
  const [vehicleReg, setVehicleReg] = useState('WB-02-PV-2026');
  const [startDate, setStartDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [autoRenew, setAutoRenew] = useState(true);

  // AutoCare booking form
  const [selectedServiceId, setSelectedServiceId] = useState('');
  const [carePropId, setCarePropId] = useState('');
  const [careDate, setCareDate] = useState(getLocalDateInputValue);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [propsRes, plansRes, svcRes] = await Promise.all([
        privateNetworkApi.searchPrivateParking(),
        privateNetworkApi.listMonthlyPlans(),
        privateNetworkApi.listAutoCareServices(),
      ]);
      setProperties(propsRes.properties);
      setPlans(plansRes.plans);
      setServices(svcRes.services);
      if (!selectedPropId && propsRes.properties[0]) {
        setSelectedPropId(propsRes.properties[0].id);
        setCarePropId(propsRes.properties[0].id);
      }
      if (!selectedPlanId && plansRes.plans[0]) setSelectedPlanId(plansRes.plans[0].id);
      if (!selectedServiceId && svcRes.services[0]) setSelectedServiceId(svcRes.services[0].id);

      try {
        const [subsRes, cbRes] = await Promise.all([
          privateNetworkApi.listMySubscriptions(),
          privateNetworkApi.listAutoCareBookings(),
        ]);
        setMySubs(subsRes.subscriptions);
        setCareBookings(cbRes.bookings);
      } catch {
        // Optional when logged out
      }
    } catch (err) {
      pushToast({
        title: 'Failed to load plans',
        description: err instanceof Error ? err.message : 'Please try again.',
        tone: 'warning',
      });
    } finally {
      setLoading(false);
    }
  }, [pushToast, selectedPlanId, selectedPropId, selectedServiceId]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const handleSubscribe = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedPlanId || !selectedPropId) {
      pushToast({
        title: 'Select a property and plan',
        description: 'An active private parking property must be selected.',
        tone: 'warning',
      });
      return;
    }
    try {
      const res = await privateNetworkApi.subscribeMonthly({
        plan_id: selectedPlanId,
        property_id: selectedPropId,
        vehicle_reg: vehicleReg.trim().toUpperCase(),
        start_date: startDate,
        auto_renew: autoRenew,
      });
      pushToast({
        title: 'Monthly Slot Reserved!',
        description: `Dedicated bay ${res.subscription.reservedSlotId} reserved until ${res.subscription.endDate}.`,
        tone: 'success',
      });
      await loadAll();
    } catch (err) {
      pushToast({
        title: 'Subscription failed',
        description: err instanceof Error ? err.message : 'Sign in or pick another property.',
        tone: 'error',
      });
    }
  };

  const handleBookAutoCare = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedServiceId || !carePropId) {
      pushToast({
        title: 'Select a service and parking location',
        tone: 'warning',
      });
      return;
    }
    try {
      await privateNetworkApi.bookAutoCare({
        service_id: selectedServiceId,
        property_id: carePropId,
        subscription_id:
          mySubs.find(
            (subscription) =>
              subscription.propertyId === carePropId &&
              subscription.vehicleReg === vehicleReg.trim().toUpperCase() &&
              subscription.status === 'active'
          )?.id ?? null,
        vehicle_reg: vehicleReg.trim().toUpperCase(),
        scheduled_date: careDate,
      });
      pushToast({
        title: 'AutoCare Scheduled',
        description: 'Our certified wash team has been notified.',
        tone: 'success',
      });
      await loadAll();
    } catch (err) {
      pushToast({
        title: 'AutoCare booking failed',
        description: err instanceof Error ? err.message : 'Please sign in first.',
        tone: 'error',
      });
    }
  };

  return (
    <DriverShell>
      <div className="mx-auto max-w-6xl px-4 py-6 sm:px-6 space-y-6">
        <header className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 dark:bg-emerald-950/60 px-3 py-1 text-xs font-bold text-emerald-700 dark:text-emerald-300">
              <Sparkles className="h-3.5 w-3.5" /> ParkView Private Parking Network
            </span>
            <h1 className="mt-2 font-display text-2xl font-extrabold sm:text-3xl">
              ParkView Monthly &amp; AutoCare
            </h1>
            <p className="mt-1 text-sm text-[#4B5262] dark:text-slate-400">
              Guaranteed dedicated parking bays plus scheduled car wash &amp; detailing at your bay.
            </p>
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setTab('monthly')}
              className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold ${
                tab === 'monthly'
                  ? 'bg-emerald-700 text-white'
                  : 'border border-black/10 dark:border-white/10 bg-white dark:bg-slate-900'
              }`}
            >
              <CalendarCheck className="h-4 w-4" /> ParkView Monthly
            </button>
            <button
              type="button"
              onClick={() => setTab('autocare')}
              className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold ${
                tab === 'autocare'
                  ? 'bg-emerald-700 text-white'
                  : 'border border-black/10 dark:border-white/10 bg-white dark:bg-slate-900'
              }`}
            >
              <Droplets className="h-4 w-4" /> ParkView AutoCare
            </button>
          </div>
        </header>

        {tab === 'monthly' && (
          <div className="grid gap-6 lg:grid-cols-12">
            <div className="space-y-4 lg:col-span-7">
              <h2 className="font-display text-lg font-bold">Select a Reserved Plan (1 / 3 / 6 / 12 Months)</h2>
              <div className="grid gap-3 sm:grid-cols-2">
                {plans.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setSelectedPlanId(p.id)}
                    className={`rounded-2xl border p-4 text-left transition ${
                      selectedPlanId === p.id
                        ? 'border-emerald-600 bg-emerald-50/70 dark:bg-emerald-950/30 shadow-sm'
                        : 'border-black/10 dark:border-white/10 bg-white dark:bg-slate-900'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="rounded-full bg-emerald-100 dark:bg-emerald-900/60 px-2.5 py-0.5 text-[11px] font-bold text-emerald-800 dark:text-emerald-200">
                        {p.durationMonths} Month{p.durationMonths > 1 ? 's' : ''}
                      </span>
                      <span className="text-xs font-semibold text-[#717889]">{p.vehicleType}</span>
                    </div>
                    <p className="mt-2 font-display text-base font-bold">{p.name}</p>
                    <p className="mt-1 font-mono-tabular text-2xl font-extrabold text-emerald-700 dark:text-emerald-400">
                      ₹{p.price.toLocaleString('en-IN')}
                    </p>
                    <p className="mt-1 text-[11px] text-[#717889]">
                      Includes 100% dedicated reserved bay even when temporarily out.
                    </p>
                  </button>
                ))}
              </div>

              <div className="rounded-2xl border border-black/10 dark:border-white/10 bg-white dark:bg-slate-900 p-5">
                <div className="flex items-center justify-between">
                  <h3 className="font-display text-base font-bold">My Active Monthly Reservations</h3>
                  <button
                    type="button"
                    onClick={() => void loadAll()}
                    className="text-xs font-semibold text-emerald-700 dark:text-emerald-400 inline-flex items-center gap-1"
                  >
                    <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} /> Sync
                  </button>
                </div>
                {mySubs.length === 0 ? (
                  <p className="mt-3 text-xs text-[#717889]">No active monthly passes yet.</p>
                ) : (
                  <div className="mt-3 space-y-2.5">
                    {mySubs.map((s) => (
                      <div
                        key={s.id}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-black/8 dark:border-white/10 p-3 text-xs"
                      >
                        <div>
                          <p className="font-bold">
                            Reserved Bay: <span className="font-mono-tabular text-emerald-700">{s.reservedSlotId}</span>
                          </p>
                          <p className="text-[#717889]">
                            {s.vehicleReg} • {s.startDate} → {s.endDate} • ₹{s.amountPaid.toLocaleString('en-IN')}
                          </p>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="rounded-full bg-emerald-50 dark:bg-emerald-950/60 px-2.5 py-0.5 font-bold capitalize text-emerald-700 dark:text-emerald-300">
                            {s.status}
                          </span>
                          {s.status === 'active' && (
                            <>
                              <button
                                type="button"
                                onClick={() => void privateNetworkApi.renewSubscription(s.id).then(() => loadAll())}
                                className="rounded-lg border border-emerald-600 px-2.5 py-1 font-bold text-emerald-700"
                              >
                                Renew
                              </button>
                              <button
                                type="button"
                                onClick={() => void privateNetworkApi.cancelSubscription(s.id).then(() => loadAll())}
                                className="rounded-lg border border-rose-500/40 px-2.5 py-1 font-bold text-rose-600"
                              >
                                Cancel
                              </button>
                            </>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            <form
              onSubmit={handleSubscribe}
              className="rounded-2xl border border-black/10 dark:border-white/10 bg-white dark:bg-slate-900 p-6 space-y-4 lg:col-span-5 h-fit"
            >
              <h2 className="flex items-center gap-2 font-display text-lg font-bold">
                <ShieldCheck className="h-5 w-5 text-emerald-700" /> Reserve Dedicated Monthly Slot
              </h2>
              <div>
                <label className="text-xs font-semibold">Private Network Location</label>
                <select
                  value={selectedPropId}
                  onChange={(e) => setSelectedPropId(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-black/15 dark:border-white/15 bg-transparent px-3 py-2 text-sm"
                >
                  {properties.length === 0 && <option value="">No active private properties yet</option>}
                  {properties.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.propertyCode} — {p.propertyName} ({p.availableSlots ?? p.verifiedCapacity} open)
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-xs font-semibold">Vehicle Number</label>
                <input
                  type="text"
                  required
                  value={vehicleReg}
                  onChange={(e) => setVehicleReg(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-black/15 dark:border-white/15 bg-transparent px-3 py-2 text-sm font-mono-tabular uppercase"
                />
              </div>
              <div>
                <label className="text-xs font-semibold">Start Date</label>
                <input
                  type="date"
                  required
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-black/15 dark:border-white/15 bg-transparent px-3 py-2 text-sm"
                />
              </div>
              <label className="flex items-center gap-2 text-xs">
                <input
                  type="checkbox"
                  checked={autoRenew}
                  onChange={(e) => setAutoRenew(e.target.checked)}
                />
                Enable automatic monthly renewal
              </label>
              <button
                type="submit"
                disabled={properties.length === 0}
                className="w-full rounded-xl bg-emerald-700 py-3 text-xs font-bold text-white hover:bg-emerald-800 disabled:opacity-50"
              >
                Confirm &amp; Pay Online
              </button>
            </form>
          </div>
        )}

        {tab === 'autocare' && (
          <div className="grid gap-6 lg:grid-cols-12">
            <div className="space-y-4 lg:col-span-7">
              <h2 className="font-display text-lg font-bold">AutoCare Packages (Separate from Parking Revenue)</h2>
              <div className="grid gap-3 sm:grid-cols-3">
                {services.map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => setSelectedServiceId(s.id)}
                    className={`rounded-2xl border p-4 text-left transition ${
                      selectedServiceId === s.id
                        ? 'border-emerald-600 bg-emerald-50/70 dark:bg-emerald-950/30'
                        : 'border-black/10 dark:border-white/10 bg-white dark:bg-slate-900'
                    }`}
                  >
                    <span className="rounded-full bg-teal-100 dark:bg-teal-900/50 px-2.5 py-0.5 text-[11px] font-bold text-teal-800 dark:text-teal-200">
                      {s.tier}
                    </span>
                    <p className="mt-2 font-display text-base font-bold">{s.name}</p>
                    <p className="mt-1 text-xs text-[#717889]">{s.description}</p>
                    <p className="mt-3 font-mono-tabular text-xl font-extrabold text-emerald-700 dark:text-emerald-400">
                      ₹{s.price}
                    </p>
                    <p className="text-[11px] text-[#717889]">
                      {s.washesPerMonth} washes • {s.interiorCleansPerMonth} interior clean(s)
                    </p>
                  </button>
                ))}
              </div>

              <div className="rounded-2xl border border-black/10 dark:border-white/10 bg-white dark:bg-slate-900 p-5">
                <h3 className="font-display text-base font-bold">Your AutoCare Bookings &amp; Quality Ratings</h3>
                {careBookings.length === 0 ? (
                  <p className="mt-3 text-xs text-[#717889]">No AutoCare bookings scheduled yet.</p>
                ) : (
                  <div className="mt-3 space-y-2.5">
                    {careBookings.map((b) => (
                      <div
                        key={b.id}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-black/8 dark:border-white/10 p-3 text-xs"
                      >
                        <div>
                          <p className="font-bold">
                            <CarFront className="mr-1 inline h-3.5 w-3.5 text-emerald-700" />
                            {b.vehicleReg} • {b.scheduledDate}
                          </p>
                          <p className="text-[#717889]">
                            Package ₹{b.amountPaid} • Status: <strong className="capitalize">{b.status}</strong>
                          </p>
                        </div>
                        {b.status === 'completed' && !b.rating && (
                          <div className="flex items-center gap-1">
                            {[4, 5].map((stars) => (
                              <button
                                key={stars}
                                type="button"
                                onClick={() =>
                                  void privateNetworkApi
                                    .updateAutoCareStatus(b.id, {
                                      status: 'completed',
                                      rating: stars,
                                      feedback: 'Great service',
                                    })
                                    .then(() => loadAll())
                                }
                                className="inline-flex items-center gap-0.5 rounded-lg bg-amber-50 px-2 py-1 font-bold text-amber-700"
                              >
                                <Star className="h-3 w-3 fill-amber-400 text-amber-500" /> Rate {stars}
                              </button>
                            ))}
                          </div>
                        )}
                        {b.rating && (
                          <span className="inline-flex items-center gap-1 font-bold text-emerald-700">
                            <CheckCircle2 className="h-3.5 w-3.5" /> Rated {b.rating}/5
                          </span>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            <form
              onSubmit={handleBookAutoCare}
              className="rounded-2xl border border-black/10 dark:border-white/10 bg-white dark:bg-slate-900 p-6 space-y-4 lg:col-span-5 h-fit"
            >
              <h2 className="flex items-center gap-2 font-display text-lg font-bold">
                <Droplets className="h-5 w-5 text-emerald-700" /> Book Bay-Side Car Care
              </h2>
              <div>
                <label className="text-xs font-semibold">Parking Location</label>
                <select
                  value={carePropId}
                  onChange={(e) => setCarePropId(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-black/15 dark:border-white/15 bg-transparent px-3 py-2 text-sm"
                >
                  {properties.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.propertyCode} — {p.propertyName}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-xs font-semibold">Vehicle Number</label>
                <input
                  type="text"
                  required
                  value={vehicleReg}
                  onChange={(e) => setVehicleReg(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-black/15 dark:border-white/15 bg-transparent px-3 py-2 text-sm font-mono-tabular uppercase"
                />
              </div>
              <div>
                <label className="text-xs font-semibold">Preferred Service Date</label>
                <input
                  type="date"
                  required
                  min={getLocalDateInputValue()}
                  value={careDate}
                  onChange={(e) => setCareDate(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-black/15 dark:border-white/15 bg-transparent px-3 py-2 text-sm"
                />
              </div>
              <button
                type="submit"
                disabled={properties.length === 0}
                className="w-full rounded-xl bg-emerald-700 py-3 text-xs font-bold text-white hover:bg-emerald-800 disabled:opacity-50"
              >
                Schedule AutoCare Wash
              </button>
            </form>
          </div>
        )}
      </div>
    </DriverShell>
  );
};
