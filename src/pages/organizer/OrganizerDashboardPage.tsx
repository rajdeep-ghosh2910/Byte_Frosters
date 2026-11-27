import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Activity,
  Camera,
  LayoutDashboard,
  Plus,
  SlidersHorizontal,
  TrendingUp,
} from 'lucide-react';
import { PortalNavItem, RolePortalShell } from '../../components/shared/RolePortalShell';
import { useParkViewStore } from '../../store/useParkViewStore';

export const ORGANIZER_NAV: PortalNavItem[] = [
  { to: '/organizer', label: 'Overview', icon: LayoutDashboard, end: true },
  { to: '/organizer/capture', label: 'Space Capture', icon: Camera },
  { to: '/organizer/monitor', label: 'Editor & Live', icon: SlidersHorizontal },
];

const HOURLY_BARS = [
  { hr: '5P', pct: 32 },
  { hr: '6P', pct: 58 },
  { hr: '7P', pct: 86 },
  { hr: '8P', pct: 95 },
  { hr: '9P', pct: 88 },
  { hr: '10P', pct: 64 },
];

/**
 * 4a & 4b. ORGANIZER DASHBOARD + CREATE EVENT
 * Design movement: Bento Grid with Maximalist accents (bold coral, big numbers, expressive bars).
 */
export const OrganizerDashboardPage: React.FC = () => {
  const navigate = useNavigate();
  const organizerEvents = useParkViewStore((s) => s.organizerEvents);
  const createOrganizerEvent = useParkViewStore((s) => s.createOrganizerEvent);

  const [showCreate, setShowCreate] = useState(false);
  const [name, setName] = useState('Park Circus Winter Carnival');
  const [date, setDate] = useState('Dec 12, 2026');
  const [time, setTime] = useState('05:00 PM – 11:30 PM');
  const [locationName, setLocationName] = useState('Park Circus Maidan, Kolkata');
  const [pricePerHour, setPricePerHour] = useState(75);

  const totalSpots = organizerEvents.reduce((a, e) => a + e.spotsCreated, 0);
  const totalBooked = organizerEvents.reduce((a, e) => a + e.bookedCount, 0);
  const totalEarnings = organizerEvents.reduce((a, e) => a + e.earningsToday, 0);

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    createOrganizerEvent({ name, date, time, locationName, pricePerHour });
    setShowCreate(false);
    navigate('/organizer/capture');
  };

  return (
    <RolePortalShell
      roleLabel="Event Organizer"
      accentClass="bg-orange-100 text-[#C2410C]"
      navItems={ORGANIZER_NAV}
    >
      <div className="mx-auto max-w-6xl px-4 py-6 sm:px-6 lg:px-8">
        <header className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="font-mono-tabular text-xs font-bold uppercase tracking-[0.16em] text-[#EA580C]">
              Organizer Studio • Kolkata
            </p>
            <h1 className="mt-1 font-display text-3xl font-extrabold tracking-tight text-[#111318]">
              Event Parking Command
            </h1>
          </div>

          <button
            type="button"
            onClick={() => setShowCreate((v) => !v)}
            className="inline-flex items-center gap-2 rounded-2xl bg-[#EA580C] px-5 py-3 text-sm font-bold text-white shadow-lg transition hover:bg-[#C2410C]"
          >
            <Plus className="h-4 w-4" />
            {showCreate ? 'Close Form' : 'Create Event'}
          </button>
        </header>

        {/* 4b. Inline Create Event Drawer */}
        {showCreate && (
          <form
            onSubmit={handleCreate}
            className="mt-6 rounded-3xl border-2 border-[#EA580C]/30 bg-white p-6 shadow-md"
          >
            <h2 className="font-display text-xl font-bold text-[#111318]">
              New Pop-Up Event Lot
            </h2>
            <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <div>
                <label className="text-xs font-semibold text-[#4B5262]">
                  Event Name
                </label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-black/15 bg-[#F6F5F1] px-3.5 py-2.5 text-sm"
                  required
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-[#4B5262]">
                  Date
                </label>
                <input
                  type="text"
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-black/15 bg-[#F6F5F1] px-3.5 py-2.5 text-sm"
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-[#4B5262]">
                  Booking Window
                </label>
                <input
                  type="text"
                  value={time}
                  onChange={(e) => setTime(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-black/15 bg-[#F6F5F1] px-3.5 py-2.5 text-sm"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="text-xs font-semibold text-[#4B5262]">
                  Venue / Ground Address
                </label>
                <input
                  type="text"
                  value={locationName}
                  onChange={(e) => setLocationName(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-black/15 bg-[#F6F5F1] px-3.5 py-2.5 text-sm"
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-[#4B5262]">
                  Hourly Rate (₹/hr)
                </label>
                <input
                  type="number"
                  min={20}
                  max={500}
                  value={pricePerHour}
                  onChange={(e) => setPricePerHour(Number(e.target.value))}
                  className="font-mono-tabular mt-1 w-full rounded-xl border border-black/15 bg-[#F6F5F1] px-3.5 py-2.5 text-sm font-bold"
                />
              </div>
            </div>
            <div className="mt-5 flex justify-end gap-3">
              <button
                type="submit"
                className="inline-flex items-center gap-2 rounded-2xl bg-[#111318] px-6 py-3 text-sm font-bold text-white hover:bg-[#EA580C]"
              >
                <Camera className="h-4 w-4" /> Create &amp; Capture Space
              </button>
            </div>
          </form>
        )}

        {/* 4a. Maximalist Bento Grid KPIs + Expressive Chart */}
        <section className="mt-6 grid gap-4 md:grid-cols-12">
          <div className="rounded-3xl bg-[#111318] p-6 text-white md:col-span-5">
            <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-orange-400">
              <TrendingUp className="h-4 w-4" /> Gross Event Earnings
            </span>
            <p className="mt-3 font-mono-tabular text-5xl font-extrabold tracking-tight">
              ₹{totalEarnings.toLocaleString('en-IN')}
            </p>
            <p className="mt-2 text-xs text-slate-300">
              Across {organizerEvents.length} active Kolkata pop-up venues
            </p>
          </div>

          <div className="grid grid-cols-2 gap-4 md:col-span-3">
            <div className="rounded-3xl bg-[#EA580C] p-5 text-white">
              <span className="text-xs font-semibold uppercase tracking-wider text-orange-100">
                Spots Built
              </span>
              <p className="mt-2 font-mono-tabular text-4xl font-extrabold">
                {totalSpots}
              </p>
              <p className="mt-1 text-[11px] text-orange-100">AR-mapped bays</p>
            </div>
            <div className="rounded-3xl border border-black/10 bg-white p-5">
              <span className="text-xs font-semibold uppercase tracking-wider text-[#717889]">
                Booked
              </span>
              <p className="mt-2 font-mono-tabular text-4xl font-extrabold text-[#111318]">
                {totalBooked}
              </p>
              <p className="mt-1 text-[11px] text-emerald-700 font-semibold">
                {Math.round((totalBooked / Math.max(1, totalSpots)) * 100)}% fill
              </p>
            </div>
          </div>

          {/* Expressive Mock Hourly Arrival Chart */}
          <div className="flex flex-col justify-between rounded-3xl border border-black/10 bg-white p-5 md:col-span-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-[#4B5262]">
                Peak Arrival Curve
              </span>
              <Activity className="h-4 w-4 text-[#EA580C]" />
            </div>
            <div className="mt-4 flex h-24 items-end gap-2">
              {HOURLY_BARS.map((b) => (
                <div
                  key={b.hr}
                  className="flex flex-1 flex-col items-center gap-1"
                >
                  <div
                    style={{ height: `${b.pct}%` }}
                    className="w-full rounded-t-lg bg-gradient-to-t from-[#EA580C] to-amber-400"
                  />
                  <span className="font-mono-tabular text-[10px] font-bold text-[#717889]">
                    {b.hr}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Active Events List */}
        <section className="mt-8">
          <h2 className="font-display text-xl font-bold text-[#111318]">
            Your Event Venues
          </h2>
          <div className="mt-4 grid gap-4 md:grid-cols-2">
            {organizerEvents.map((ev) => (
              <div
                key={ev.id}
                className="flex flex-col justify-between rounded-3xl border border-black/8 bg-white p-5"
              >
                <div>
                  <div className="flex items-center justify-between">
                    <span
                      className={`rounded-full px-3 py-1 text-xs font-bold ${
                        ev.status === 'live'
                          ? 'bg-orange-100 text-[#EA580C]'
                          : 'bg-slate-100 text-slate-700'
                      }`}
                    >
                      {ev.status === 'live' ? '● LIVE NOW' : 'UPCOMING'}
                    </span>
                    <span className="font-mono-tabular text-sm font-bold text-[#111318]">
                      ₹{ev.pricePerHour}/hr
                    </span>
                  </div>
                  <h3 className="mt-3 font-display text-xl font-bold text-[#111318]">
                    {ev.name}
                  </h3>
                  <p className="mt-0.5 text-xs text-[#4B5262]">
                    {ev.locationName} • {ev.date} ({ev.time})
                  </p>
                </div>

                <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-black/8 pt-4">
                  <span className="font-mono-tabular text-xs font-semibold text-[#4B5262]">
                    {ev.bookedCount}/{ev.spotsCreated} bays occupied
                  </span>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => navigate('/organizer/capture')}
                      className="rounded-xl border border-black/15 px-3 py-2 text-xs font-bold text-[#111318] hover:bg-[#F6F5F1]"
                    >
                      AR Capture
                    </button>
                    <button
                      type="button"
                      onClick={() => navigate('/organizer/monitor')}
                      className="rounded-xl bg-[#111318] px-3.5 py-2 text-xs font-bold text-white hover:bg-[#EA580C]"
                    >
                      Monitor Grid
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>
    </RolePortalShell>
  );
};
