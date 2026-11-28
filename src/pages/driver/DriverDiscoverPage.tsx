import React, { useCallback, useEffect, useMemo, useState } from 'react';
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
import { GoogleParkingMap } from '../../components/shared/GoogleParkingMap';
import { StatusBadge } from '../../components/shared/StatusBadge';
import { useParkViewStore } from '../../store/useParkViewStore';
import { LocationCategory } from '../../types/parking';
import {
  estimateDrivingMinutes,
  formatDistanceKm,
  haversineKm,
} from '../../lib/geo';
import { privateNetworkApi } from '../../lib/privateApi';

const FILTERS: { id: LocationCategory | 'all'; label: string }[] = [
  { id: 'all', label: 'All Zones' },
  { id: 'mall', label: 'Malls' },
  { id: 'event', label: 'Events' },
  { id: 'govt', label: 'Roadside / Govt' },
  { id: 'PRIVATE_PROPERTY', label: 'Private Network' },
];

/**
 * 3a. DRIVER HOME / DISCOVER (Google Maps Connected)
 * Shows driver's exact GPS location, highlights the shortest parking spot from their spot,
 * and sorts nearby bays dynamically by real Haversine distance.
 */
export const DriverDiscoverPage: React.FC = () => {
  const navigate = useNavigate();
  const locations = useParkViewStore((s) => s.locations);
  const userLocation = useParkViewStore((s) => s.userLocation);
  const locationSource = useParkViewStore((s) => s.locationSource);
  const setUserLocation = useParkViewStore((s) => s.setUserLocation);
  const searchQuery = useParkViewStore((s) => s.searchQuery);
  const setSearchQuery = useParkViewStore((s) => s.setSearchQuery);
  const activeCategory = useParkViewStore((s) => s.activeCategory);
  const setActiveCategory = useParkViewStore((s) => s.setActiveCategory);
  const activeBooking = useParkViewStore((s) => s.activeBooking);
  const pushToast = useParkViewStore((s) => s.pushToast);
  const tickSimulatedLotActivity = useParkViewStore(
    (s) => s.tickSimulatedLotActivity
  );

  const [focusedPinId, setFocusedPinId] = useState<string | null>(null);
  const [gpsLoading, setGpsLoading] = useState(false);
  const [vehicleFilter, setVehicleFilter] = useState<string>('All');
  const [bookingModeFilter, setBookingModeFilter] = useState<'hourly' | 'daily' | 'monthly'>('hourly');
  const [coveredOnly, setCoveredOnly] = useState(false);
  const [securedOnly, setSecuredOnly] = useState(false);
  const [matchingPrivateLocIds, setMatchingPrivateLocIds] = useState<Set<string> | null>(null);

  const requestExactGps = useCallback(
    (silent = false) => {
      if (!('geolocation' in navigator)) {
        if (!silent) {
          pushToast({
            title: 'Geolocation unavailable',
            description: 'Using Park Street, Kolkata as your reference point.',
            tone: 'warning',
          });
        }
        return;
      }
      setGpsLoading(true);
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          setUserLocation(
            { lat: pos.coords.latitude, lng: pos.coords.longitude },
            'gps'
          );
          setGpsLoading(false);
          if (!silent) {
            pushToast({
              title: 'Exact GPS location locked',
              description: 'Sorted parking spots by shortest distance from you.',
              tone: 'success',
            });
          }
        },
        () => {
          setGpsLoading(false);
          if (!silent) {
            pushToast({
              title: 'Location permission declined',
              description:
                'Showing distances from Park Street Center, Kolkata.',
              tone: 'info',
            });
          }
        },
        { enableHighAccuracy: true, timeout: 6000 }
      );
    },
    [setUserLocation, pushToast]
  );

  // Attempt silent GPS lock on initial load
  useEffect(() => {
    requestExactGps(true);
  }, [requestExactGps]);

  // Simulate live lot status changes every 4.5s
  useEffect(() => {
    const interval = setInterval(() => {
      tickSimulatedLotActivity();
    }, 4500);
    return () => clearInterval(interval);
  }, [tickSimulatedLotActivity]);

  // Sync Private Parking Network attribute filters when active
  useEffect(() => {
    const needsPrivateQuery =
      activeCategory === 'PRIVATE_PROPERTY' ||
      vehicleFilter !== 'All' ||
      coveredOnly ||
      securedOnly;
    if (!needsPrivateQuery) {
      setMatchingPrivateLocIds(null);
      return;
    }
    const params: Record<string, string> = {};
    if (vehicleFilter !== 'All') params.vehicle_type = vehicleFilter;
    if (coveredOnly) params.covered = 'true';
    if (securedOnly) params.security = 'true';
    if (searchQuery.trim()) params.q = searchQuery.trim();
    void privateNetworkApi
      .searchPrivateParking(params)
      .then((res) => {
        setMatchingPrivateLocIds(
          new Set(
            res.properties
              .map((p) => p.linkedLocationId || p.id)
              .filter(Boolean)
          )
        );
      })
      .catch(() => setMatchingPrivateLocIds(null));
  }, [activeCategory, vehicleFilter, coveredOnly, securedOnly, searchQuery]);

  // Filter & sort by shortest real distance from driver's exact location
  const filteredWithDistance = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return locations
      .filter((loc) => {
        const matchesCat =
          activeCategory === 'all' || loc.category === activeCategory;
        const matchesPrivateAttrs =
          loc.category !== 'PRIVATE_PROPERTY' ||
          !matchingPrivateLocIds ||
          matchingPrivateLocIds.has(loc.id);
        const matchesQuery =
          !q ||
          loc.name.toLowerCase().includes(q) ||
          loc.neighborhood.toLowerCase().includes(q) ||
          loc.address.toLowerCase().includes(q);
        return matchesCat && matchesPrivateAttrs && matchesQuery;
      })
      .map((loc) => ({
        ...loc,
        liveDistanceKm: haversineKm(userLocation, loc.coordinates),
      }))
      .sort((a, b) => a.liveDistanceKm - b.liveDistanceKm);
  }, [locations, activeCategory, matchingPrivateLocIds, searchQuery, userLocation]);

  const nearestLocation = filteredWithDistance[0] ?? null;

  return (
    <DriverShell>
      <div className="mx-auto max-w-6xl px-4 py-6 sm:px-6 lg:px-8">
        {/* Top Greeting & Active Hold Banner */}
        <header className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="font-mono-tabular text-xs font-semibold uppercase tracking-[0.16em] text-[#0D9488]">
              Google Maps •{' '}
              {locationSource === 'gps' ? 'Exact GPS Active' : 'Kolkata Grid'}
            </p>
            <h1 className="mt-1 font-display text-2xl font-extrabold tracking-tight text-[#111318] sm:text-3xl">
              Where are you going?
            </h1>
          </div>

          {activeBooking &&
            (activeBooking.phase === 'confirmed' ||
              activeBooking.phase === 'holding' ||
              activeBooking.phase === 'active') && (
              <button
                type="button"
                onClick={() => navigate(`/driver/hold/${activeBooking.id}`)}
                className="inline-flex items-center gap-2 rounded-2xl bg-[#0D9488] px-4 py-2.5 text-xs font-bold text-white shadow-md transition hover:bg-[#0F766E]"
              >
                <span className="h-2 w-2 rounded-full bg-amber-300 animate-ping" />
                <span>
                  {activeBooking.phase === 'active'
                    ? `Parked at ${activeBooking.slotId}`
                    : `🎟️ Ticket: Bay ${activeBooking.slotId} • View Pass`}
                </span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            )}
        </header>

        {/* Glassmorphism Search + Filter Chips */}
        <div className="mt-5 space-y-3">
          <div className="liquid-glass flex items-center gap-3 rounded-2xl px-4 py-3">
            <Search className="h-5 w-5 shrink-0 text-[#0D9488]" />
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

          <div
            className="flex flex-wrap items-center gap-2"
            role="group"
            aria-label="Filter parking types"
          >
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

          {/* Vehicle Type, Mode, Covered & Security Filters + Monthly Pass shortcut */}
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={vehicleFilter}
                onChange={(e) => setVehicleFilter(e.target.value)}
                aria-label="Vehicle type filter"
                className="rounded-full border border-black/10 bg-white px-3 py-1 font-semibold text-[#4B5262]"
              >
                <option value="All">All Vehicles</option>
                <option value="Cars">Cars</option>
                <option value="Two-wheelers">Two-wheelers</option>
                <option value="SUVs">SUVs</option>
              </select>
              <select
                value={bookingModeFilter}
                onChange={(e) => {
                  const val = e.target.value as 'hourly' | 'daily' | 'monthly';
                  setBookingModeFilter(val);
                  if (val === 'monthly') navigate('/driver/monthly');
                }}
                aria-label="Booking duration filter"
                className="rounded-full border border-black/10 bg-white px-3 py-1 font-semibold text-[#4B5262]"
              >
                <option value="hourly">Hourly</option>
                <option value="daily">Daily</option>
                <option value="monthly">Monthly Pass →</option>
              </select>
              <button
                type="button"
                onClick={() => setCoveredOnly((v) => !v)}
                className={`rounded-full border px-3 py-1 font-semibold ${
                  coveredOnly
                    ? 'border-emerald-700 bg-emerald-50 text-emerald-800'
                    : 'border-black/10 bg-white text-[#4B5262]'
                }`}
              >
                Covered Parking
              </button>
              <button
                type="button"
                onClick={() => setSecuredOnly((v) => !v)}
                className={`rounded-full border px-3 py-1 font-semibold ${
                  securedOnly
                    ? 'border-emerald-700 bg-emerald-50 text-emerald-800'
                    : 'border-black/10 bg-white text-[#4B5262]'
                }`}
              >
                CCTV &amp; Gate Security
              </button>
            </div>
            <button
              type="button"
              onClick={() => navigate('/driver/monthly')}
              className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-3 py-1 font-bold text-emerald-800 hover:bg-emerald-100"
            >
              <Sparkles className="h-3.5 w-3.5" /> ParkView Monthly &amp; AutoCare →
            </button>
          </div>
        </div>

        {/* Bento Grid: Live Google Map + Shortest Parking Spotlight */}
        <section className="mt-6 grid gap-5 lg:grid-cols-12">
          <div className="lg:col-span-7">
            <GoogleParkingMap
              locations={filteredWithDistance}
              userLocation={userLocation}
              locationSource={locationSource}
              selectedLocationId={focusedPinId ?? nearestLocation?.id ?? null}
              nearestLocationId={nearestLocation?.id ?? null}
              onSelectLocation={(id) => setFocusedPinId(id)}
              onViewLocation={(id) => navigate(`/driver/location/${id}`)}
              onRequestGps={() => requestExactGps(false)}
              onDestinationPicked={({ name, coords }) => {
                // Find the shortest parking spot from the searched destination
                const sorted = [...locations].sort(
                  (a, b) =>
                    haversineKm(coords, a.coordinates) -
                    haversineKm(coords, b.coordinates)
                );
                if (sorted[0]) {
                  setFocusedPinId(sorted[0].id);
                  pushToast({
                    title: `Nearest bay to ${name}`,
                    description: `${sorted[0].name} (${formatDistanceKm(
                      haversineKm(coords, sorted[0].coordinates)
                    )} away)`,
                    tone: 'info',
                  });
                }
              }}
              gpsLoading={gpsLoading}
            />
          </div>

          {/* Right Bento Column: Shortest Spot Card + Live Stats */}
          <div className="flex flex-col justify-between gap-4 lg:col-span-5">
            {nearestLocation ? (
              <div className="rounded-3xl bg-[#111318] p-6 text-white shadow-lg">
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/20 px-3 py-1 text-xs font-bold text-emerald-300">
                    <Sparkles className="h-3.5 w-3.5" /> Shortest From Your Spot
                  </span>
                  <span className="font-mono-tabular text-xs font-bold text-teal-300">
                    {formatDistanceKm(nearestLocation.liveDistanceKm)}
                  </span>
                </div>

                <h2 className="mt-4 font-display text-2xl font-bold leading-snug">
                  {nearestLocation.name}
                </h2>
                <p className="mt-1 text-xs text-slate-300">
                  {nearestLocation.neighborhood} •{' '}
                  {nearestLocation.availableSpots} of{' '}
                  {nearestLocation.totalSpots} bays open • ₹
                  {nearestLocation.pricePerHour}/hr
                </p>

                <div className="mt-5 flex flex-wrap gap-2.5">
                  <button
                    type="button"
                    onClick={() =>
                      navigate(`/driver/location/${nearestLocation.id}/slots`)
                    }
                    className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-2xl bg-[#0D9488] px-4 py-3 text-xs font-bold text-white transition hover:bg-[#0F766E]"
                  >
                    Pick Slot <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                  <a
                    href={`https://www.google.com/maps/dir/?api=1&origin=${userLocation.lat},${userLocation.lng}&destination=${nearestLocation.coordinates.lat},${nearestLocation.coordinates.lng}&travelmode=driving`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center justify-center gap-1.5 rounded-2xl border border-white/20 bg-white/10 px-4 py-3 text-xs font-bold text-white transition hover:bg-white/20"
                  >
                    <Navigation className="h-3.5 w-3.5 text-teal-300" />{' '}
                    Route ({estimateDrivingMinutes(nearestLocation.liveDistanceKm)}m)
                  </a>
                </div>
              </div>
            ) : null}

            <div className="rounded-3xl border border-black/8 bg-white p-5">
              <div className="flex items-center justify-between">
                <p className="text-xs font-semibold uppercase tracking-wider text-[#717889]">
                  Tonight in Kolkata
                </p>
                <StatusBadge variant="live" label="Live Bays" />
              </div>
              <p className="mt-1.5 font-display text-base font-bold text-[#111318]">
                Milan Mela Navratri &amp; Garba
              </p>
              <p className="mt-0.5 text-xs text-[#4B5262]">
                Gate 3 turf bays are filling fast — book ahead with a 15-min
                hold.
              </p>
              <button
                type="button"
                onClick={() => navigate('/driver/location/navratri-milan-mela')}
                className="mt-3 inline-flex items-center gap-1 text-xs font-bold text-[#EA580C] hover:underline"
              >
                Reserve Event Spot <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </section>

        {/* Nearby Spots Bento Feed (Sorted by shortest distance) */}
        <section className="mt-8" aria-label="Nearby parking spots">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-xl font-bold text-[#111318]">
              Nearby Spots ({filteredWithDistance.length})
            </h2>
            <span className="text-xs text-[#717889]">
              Sorted by shortest distance from you
            </span>
          </div>

          {filteredWithDistance.length === 0 ? (
            <div className="mt-4 rounded-3xl border border-dashed border-black/15 bg-white p-10 text-center">
              <p className="font-display text-base font-bold text-[#111318]">
                No parking zones match &ldquo;{searchQuery}&rdquo;
              </p>
              <p className="mt-1 text-xs text-[#4B5262]">
                Try clearing filters or searching for Park Street, Quest Mall, or
                Salt Lake.
              </p>
            </div>
          ) : (
            <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {filteredWithDistance.map((loc, idx) => (
                <motion.article
                  key={loc.id}
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: idx * 0.04 }}
                  className={`group flex flex-col justify-between rounded-3xl border bg-white p-5 shadow-xs transition hover:-translate-y-0.5 hover:shadow-md ${
                    idx === 0
                      ? 'border-[#0D9488]/40 ring-1 ring-[#0D9488]/20'
                      : 'border-black/8'
                  }`}
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <StatusBadge
                          variant={
                            loc.category === 'govt'
                              ? 'drivers_only'
                              : loc.category
                          }
                        />
                        {idx === 0 && (
                          <span className="rounded-full bg-emerald-600 px-2 py-0.5 text-[10px] font-bold text-white">
                            Shortest
                          </span>
                        )}
                      </div>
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
                      {loc.neighborhood} •{' '}
                      <strong className="font-mono-tabular text-[#111318]">
                        {formatDistanceKm(loc.liveDistanceKm)}
                      </strong>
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
                      <Footprints className="h-3.5 w-3.5 text-[#0D9488]" />
                      {loc.walkMinutes} min walk
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setFocusedPinId(loc.id)}
                        className="rounded-xl border border-black/10 px-2.5 py-2 text-xs font-bold text-[#4B5262] hover:bg-[#F6F5F1]"
                      >
                        Map
                      </button>
                      <button
                        type="button"
                        onClick={() => navigate(`/driver/location/${loc.id}`)}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-[#0D9488] px-3.5 py-2 text-xs font-bold text-white transition hover:bg-[#0F766E]"
                      >
                        Pick Slot <ArrowRight className="h-3.5 w-3.5" />
                      </button>
                    </div>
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
