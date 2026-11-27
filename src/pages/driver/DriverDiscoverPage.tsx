import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  ArrowRight,
  Footprints,
  MapPin,
  Navigation,
  Search,
  Sparkles,
  Star,
} from 'lucide-react';
import { DriverShell } from '../../components/shared/BottomNav';
import { StatusBadge } from '../../components/shared/StatusBadge';
import { useParkViewStore } from '../../store/useParkViewStore';
import { LocationCategory } from '../../types/parking';

const FILTERS: { id: LocationCategory | 'all'; label: string }[] = [
  { id: 'all', label: 'All Zones' },
  { id: 'mall', label: 'Malls' },
  { id: 'event', label: 'Events' },
  { id: 'govt', label: 'Roadside / Govt' },
];

/**
 * 3a. DRIVER HOME / DISCOVER
 * Map-led parking discovery with interactive location pins and live availability.
 */
export const DriverDiscoverPage: React.FC = () => {
  const navigate = useNavigate();
  const locations = useParkViewStore((s) => s.locations);
  const searchQuery = useParkViewStore((s) => s.searchQuery);
  const setSearchQuery = useParkViewStore((s) => s.setSearchQuery);
  const activeCategory = useParkViewStore((s) => s.activeCategory);
  const setActiveCategory = useParkViewStore((s) => s.setActiveCategory);
  const activeBooking = useParkViewStore((s) => s.activeBooking);
  const tickSimulatedLotActivity = useParkViewStore(
    (s) => s.tickSimulatedLotActivity
  );

  const [focusedPinId, setFocusedPinId] = useState<string>('quest-mall');

  // Simulate live lot status changes every 4.5s so availability feels alive
  useEffect(() => {
    const interval = setInterval(() => {
      tickSimulatedLotActivity();
    }, 4500);
    return () => clearInterval(interval);
  }, [tickSimulatedLotActivity]);

  const filtered = locations.filter((loc) => {
    const matchesCat =
      activeCategory === 'all' || loc.category === activeCategory;
    const q = searchQuery.trim().toLowerCase();
    const matchesQuery =
      !q ||
      loc.name.toLowerCase().includes(q) ||
      loc.neighborhood.toLowerCase().includes(q) ||
      loc.address.toLowerCase().includes(q);
    return matchesCat && matchesQuery;
  });

  const pinnedLocation =
    filtered.find((l) => l.id === focusedPinId) ?? filtered[0] ?? null;

  return (
    <DriverShell>
      <div className="mx-auto max-w-6xl px-4 py-6 sm:px-6 lg:px-8">
        {/* Top Greeting & Active Hold Banner */}
        <header className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="font-mono-tabular text-xs font-semibold uppercase tracking-[0.16em] text-emerald-700">
              PARKVIEW · KOLKATA
            </p>
            <h1 className="mt-1 font-display text-2xl font-extrabold tracking-tight text-[#111318] sm:text-3xl">
              Find a place to park
            </h1>
            <p className="mt-1 text-sm text-[#4B5262]">Live availability, clear prices, and a bay ready when you arrive.</p>
          </div>

          {activeBooking &&
            (activeBooking.phase === 'holding' ||
              activeBooking.phase === 'active') && (
              <button
                type="button"
                onClick={() => navigate(`/driver/hold/${activeBooking.id}`)}
                className="inline-flex items-center gap-2 rounded-2xl bg-emerald-700 px-4 py-2.5 text-xs font-bold text-white shadow-md transition hover:bg-emerald-800"
              >
                <span className="h-2 w-2 rounded-full bg-amber-300 animate-ping" />
                <span>
                  {activeBooking.phase === 'holding'
                    ? `Hold Active: ${activeBooking.slotId}`
                    : `Parked at ${activeBooking.slotId}`}
                </span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            )}
        </header>

        {/* Search and filter */}
        <div className="mt-6 space-y-3">
          <div className="flex items-center gap-3 rounded-2xl border border-black/8 bg-white px-4 py-3.5 shadow-sm">
            <Search className="h-5 w-5 shrink-0 text-emerald-700" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search Park Street, Quest Mall, Navratri, Salt Lake..."
              aria-label="Where are you going?"
              className="w-full bg-transparent text-sm font-medium text-[#111318] placeholder:text-[#717889] focus:outline-none"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="text-xs font-semibold text-[#717889] hover:text-[#111318]"
              >
                Clear
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Filter parking types">
            {FILTERS.map((f) => {
              const active = activeCategory === f.id;
              return (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setActiveCategory(f.id)}
                  className={`rounded-full px-4 py-1.5 text-xs font-bold transition-all ${
                    active
                      ? 'bg-emerald-700 text-white shadow-sm'
                      : 'bg-white text-[#4B5262] border border-black/10 hover:bg-[#ECEAE3]'
                  }`}
                >
                  {f.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Map-first parking discovery */}
        <section className="mt-6 grid gap-5 lg:grid-cols-12">
          {/* Mock Vector Map of Kolkata */}
          <div className="relative h-[390px] overflow-hidden rounded-[28px] border border-black/10 bg-[#E5EDE5] shadow-sm sm:h-[460px] lg:col-span-8 lg:h-[540px]">
            {/* Stylized Hooghly River + Arterial Roads SVG */}
            <svg
              viewBox="0 0 100 100"
              preserveAspectRatio="none"
              className="absolute inset-0 h-full w-full"
              aria-hidden="true"
            >
              {/* Hooghly River on West */}
              <path
                d="M0,0 L16,0 Q20,35 12,68 L18,100 L0,100 Z"
                fill="#D2E4DF"
              />
              {/* Maidan Green */}
              <rect
                x="20"
                y="28"
                width="14"
                height="24"
                rx="3"
                fill="#BBD9C5"
              />
              {/* Arterial Roads: EM Bypass, Park St, Prince Anwar Shah */}
              <path
                d="M72,5 L80,95 M16,38 L78,40 M25,75 L76,78 M42,10 L48,92"
                stroke="#FFFFFF"
                strokeWidth="1.6"
                strokeLinecap="round"
                fill="none"
                opacity="0.85"
              />
              <path
                d="M16,38 L78,40"
                stroke="#F59E0B"
                strokeWidth="0.5"
                strokeDasharray="2 2"
                fill="none"
                opacity="0.7"
              />
            </svg>

            {/* Floating Map Header */}
            <div className="absolute left-3 top-3 inline-flex items-center gap-2 rounded-full border border-white/80 bg-white/90 px-3.5 py-2 text-xs font-semibold text-[#111318] shadow-sm backdrop-blur">
              <Navigation className="h-3.5 w-3.5 text-emerald-700" />
              <span>Central &amp; South Kolkata</span>
            </div>

            {/* Interactive Parking Pins */}
            {filtered.map((loc) => {
              const isSelected = pinnedLocation?.id === loc.id;
              const pinTone =
                loc.category === 'event'
                  ? 'bg-[#EA580C]'
                  : loc.category === 'govt'
                  ? 'bg-slate-900'
                  : 'bg-emerald-700';

              return (
                <button
                  key={loc.id}
                  type="button"
                  onClick={() => setFocusedPinId(loc.id)}
                  style={{
                    left: `${loc.coordinates.x}%`,
                    top: `${loc.coordinates.y}%`,
                  }}
                  className={`absolute -translate-x-1/2 -translate-y-1/2 transition-transform ${
                    isSelected ? 'z-20 scale-110' : 'z-10 hover:scale-105'
                  }`}
                  aria-label={`${loc.name}, ₹${loc.pricePerHour} per hour, ${loc.availableSpots} spots open`}
                >
                  <div
                    className={`flex items-center gap-1 rounded-full px-2.5 py-1 font-mono-tabular text-xs font-bold text-white shadow-lg ring-2 ${
                      isSelected ? 'ring-white scale-105' : 'ring-white/70'
                    } ${pinTone}`}
                  >
                    <span>₹{loc.pricePerHour}</span>
                  </div>
                </button>
              );
            })}

            {/* Floating Glass Preview Card for Selected Pin */}
            {pinnedLocation && (
              <div className="absolute inset-x-3 bottom-3 flex items-center justify-between gap-3 rounded-2xl border border-white/80 bg-white/95 p-3.5 shadow-lg backdrop-blur">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="truncate font-display text-sm font-bold text-[#111318]">
                      {pinnedLocation.name}
                    </span>
                    <StatusBadge
                      variant={
                        pinnedLocation.category === 'govt'
                          ? 'drivers_only'
                          : pinnedLocation.category
                      }
                    />
                  </div>
                  <p className="mt-0.5 text-xs text-[#4B5262]">
                    {pinnedLocation.availableSpots} of {pinnedLocation.totalSpots}{' '}
                    bays open • {pinnedLocation.walkMinutes} min walk
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => navigate(`/driver/location/${pinnedLocation.id}`)}
                  className="shrink-0 rounded-xl bg-emerald-700 px-4 py-2.5 text-xs font-bold text-white transition hover:bg-emerald-800"
                >
                  View Bays
                </button>
              </div>
            )}
          </div>

          {/* Quick booking summary */}
          <div className="flex flex-col gap-4 lg:col-span-4">
            <div className="rounded-[28px] border border-black/8 bg-white p-5 shadow-sm sm:p-6">
              <div className="flex items-center justify-between">
                <StatusBadge variant="live" label="Live availability" />
                <Sparkles className="h-4 w-4 text-emerald-600" />
              </div>
              <h2 className="mt-5 font-display text-xl font-bold leading-snug text-[#111318]">
                Your next spot is just a few taps away.
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-[#4B5262]">
                Choose a nearby location, pick an open bay, and hold it while you drive over.
              </p>
              <div className="mt-5 grid grid-cols-3 gap-2 rounded-2xl bg-[#F6F5F1] p-3 text-center">
                <div>
                  <span className="font-mono-tabular text-lg font-bold text-emerald-700">
                    {locations.reduce((acc, l) => acc + l.availableSpots, 0)}
                  </span>
                  <span className="block text-[11px] text-[#717889]">Open bays</span>
                </div>
                <div>
                  <span className="font-mono-tabular text-lg font-bold text-[#111318]">
                    15:00
                  </span>
                  <span className="block text-[11px] text-[#717889]">Hold time</span>
                </div>
                <div>
                  <span className="font-mono-tabular text-lg font-bold text-[#111318]">
                    ₹30+
                  </span>
                  <span className="block text-[11px] text-[#717889]">From / hr</span>
                </div>
              </div>
            </div>

            <div className="rounded-[28px] border border-emerald-900/10 bg-emerald-50/70 p-5">
              <p className="text-xs font-semibold uppercase tracking-wider text-[#717889]">
                Tonight in Kolkata
              </p>
              <p className="mt-1 font-display text-base font-bold text-[#111318]">
                Milan Mela Navratri &amp; Garba
              </p>
              <p className="mt-0.5 text-xs text-[#4B5262]">
                Gate 3 turf bays are filling fast — 14 spots left.
              </p>
              <button
                type="button"
                onClick={() => navigate('/driver/location/navratri-milan-mela')}
                className="mt-3 inline-flex items-center gap-1 text-xs font-bold text-emerald-800 hover:underline"
              >
                Reserve Event Spot <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </section>

        {/* Nearby Spots Bento Feed */}
        <section className="mt-8" aria-label="Nearby parking spots">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-xl font-bold text-[#111318]">
              Nearby Spots ({filtered.length})
            </h2>
            <span className="text-xs text-[#717889]">Sorted by distance</span>
          </div>

          {filtered.length === 0 ? (
            <div className="mt-4 rounded-3xl border border-dashed border-black/15 bg-white p-10 text-center">
              <p className="font-display text-base font-bold text-[#111318]">
                No parking zones match &ldquo;{searchQuery}&rdquo;
              </p>
              <p className="mt-1 text-xs text-[#4B5262]">
                Try clearing filters or searching for Park Street, Quest Mall, or Salt Lake.
              </p>
            </div>
          ) : (
            <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {filtered.map((loc, idx) => (
                <motion.article
                  key={loc.id}
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: idx * 0.04 }}
                  className="group flex flex-col justify-between rounded-[24px] border border-black/8 bg-white p-5 shadow-xs transition hover:-translate-y-0.5 hover:shadow-md"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <StatusBadge
                        variant={
                          loc.category === 'govt'
                            ? 'drivers_only'
                            : loc.category
                        }
                      />
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#4B5262]">
                        <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
                        {loc.rating}
                      </span>
                    </div>

                    <h3 className="mt-3 font-display text-lg font-bold text-[#111318]">
                      {loc.name}
                    </h3>
                    <p className="mt-0.5 flex items-center gap-1 text-xs text-[#717889]">
                      <MapPin className="h-3.5 w-3.5 shrink-0" />
                      {loc.neighborhood} • {loc.distanceKm} km
                    </p>

                    <div className="mt-4 flex items-center justify-between rounded-2xl bg-[#F6F5F1] px-3.5 py-2.5">
                      <div>
                        <span className="font-mono-tabular text-lg font-bold text-[#111318]">
                          ₹{loc.pricePerHour}
                        </span>
                        <span className="text-xs text-[#717889]">/hr</span>
                      </div>
                      <div className="text-right">
                        <span className="font-mono-tabular text-sm font-bold text-emerald-700">
                          {loc.availableSpots} open
                        </span>
                        <span className="block text-[11px] text-[#717889]">
                          of {loc.totalSpots} bays
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="mt-4 flex items-center justify-between border-t border-black/6 pt-3.5">
                    <span className="inline-flex items-center gap-1 text-xs font-medium text-[#4B5262]">
                      <Footprints className="h-3.5 w-3.5 text-emerald-700" />
                      {loc.walkMinutes} min walk
                    </span>
                    <button
                      type="button"
                      onClick={() => navigate(`/driver/location/${loc.id}`)}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-700 px-3.5 py-2 text-xs font-bold text-white transition hover:bg-emerald-800"
                    >
                      Pick Slot <ArrowRight className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </motion.article>
              ))}
            </div>
          )}
        </section>
      </div>
    </DriverShell>
  );
};
