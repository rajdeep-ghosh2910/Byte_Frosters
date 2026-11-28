/**
 * GoogleParkingMap — Embed Route with Uber H3 Hexagonal Spatial Index Algorithm.
 *
 * Uses Uber's H3 spatial indexing algorithm (Resolution 8):
 *  - Driver coordinates mapped to home H3 hexagonal cell
 *  - Parking locations mapped to concentric H3 k-rings (Ring 0, Ring 1, Ring 2...)
 *  - Concentric k-ring expansion to select the shortest optimal match
 *  - 1km vicinity geofence corresponding to H3 Ring 0 + Ring 1 (gridDisk k=1, 7 hex cells)
 */
import React, { useState } from 'react';
import {
  Clock,
  Crosshair,
  MapPin,
  Navigation,
  Radio,
  Route,
  Search,
  Sparkles,
  Zap,
} from 'lucide-react';
import { ParkingLocation } from '../../types/parking';
import {
  LatLng,
  estimateDrivingMinutes,
  formatDistanceKm,
  haversineKm,
} from '../../lib/geo';
import { runUberH3ShortestMatchAlgorithm } from '../../lib/uberH3Algorithm';
import { StatusBadge } from './StatusBadge';

export interface RouteMetrics {
  distanceText: string;
  durationText: string;
  source: 'directions_api' | 'haversine_estimate';
}

interface GoogleParkingMapProps {
  locations: ParkingLocation[];
  userLocation: LatLng;
  locationSource: 'gps' | 'default';
  selectedLocationId: string | null;
  nearestLocationId: string | null;
  onSelectLocation: (id: string) => void;
  onViewLocation?: (id: string) => void;
  onInstantTatkalBook?: (id: string) => void;
  onSimulateNearGps?: () => void;
  onRequestGps: () => void;
  onDestinationPicked?: (place: { name: string; coords: LatLng }) => void;
  gpsLoading?: boolean;
  heightClass?: string;
}

export const GoogleParkingMap: React.FC<GoogleParkingMapProps> = ({
  locations,
  userLocation,
  locationSource,
  selectedLocationId,
  nearestLocationId,
  onSelectLocation,
  onViewLocation,
  onInstantTatkalBook,
  onSimulateNearGps,
  onRequestGps,
  gpsLoading = false,
  heightClass = 'h-[440px] lg:h-[520px]',
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [showRadar, setShowRadar] = useState(true);

  const nonGovtLocations = locations.filter((l) => l.category !== 'govt');

  // Run Uber H3 Hexagonal Dispatch Algorithm
  const uberH3Result = runUberH3ShortestMatchAlgorithm(userLocation, nonGovtLocations, 'all');
  const shortestUberMatch = uberH3Result.nearestOverall;

  /* Active location: selected → Uber shortest match → nearestLocationId → first */
  const activeLoc =
    nonGovtLocations.find((l) => l.id === selectedLocationId) ??
    shortestUberMatch?.location ??
    nonGovtLocations.find((l) => l.id === nearestLocationId) ??
    nonGovtLocations[0] ??
    null;

  const activeUberMatch = uberH3Result.rankedLocations.find(
    (m) => m.location.id === activeLoc?.id
  );

  /* Distance & ETA from Haversine */
  const distKm = activeLoc ? haversineKm(userLocation, activeLoc.coordinates) : 0;
  const isWithin1Km = activeUberMatch ? activeUberMatch.isTatkalEligible : distKm <= 1.0;

  const routeMetrics: RouteMetrics = {
    distanceText: formatDistanceKm(distKm),
    durationText: `${estimateDrivingMinutes(distKm)} min`,
    source: 'haversine_estimate',
  };

  /* Locations within 1km vicinity (Tatkal Radar Zone based on H3 Ring 0 & 1) */
  const within1KmMatches = uberH3Result.rankedLocations.filter((m) => m.isTatkalEligible);

  /* Build embed URL */
  const origin = `${userLocation.lat},${userLocation.lng}`;
  let embedSrc: string;
  if (activeLoc) {
    const dest = `${activeLoc.coordinates.lat},${activeLoc.coordinates.lng}`;
    embedSrc = `https://maps.google.com/maps?saddr=${encodeURIComponent(origin)}&daddr=${encodeURIComponent(dest)}&dirflg=d&output=embed`;
  } else {
    embedSrc = `https://maps.google.com/maps?q=${encodeURIComponent(origin)}&z=14&output=embed`;
  }

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const q = searchQuery.trim().toLowerCase();
    if (!q) return;
    const match = nonGovtLocations.find(
      (l) =>
        l.name.toLowerCase().includes(q) ||
        l.neighborhood.toLowerCase().includes(q) ||
        l.address.toLowerCase().includes(q)
    );
    if (match) onSelectLocation(match.id);
  };

  return (
    <div
      className={`relative ${heightClass} overflow-hidden rounded-3xl border border-black/10 bg-slate-900 shadow-xl`}
    >
      {/* ── Google Maps Embed Route ── */}
      <iframe
        key={embedSrc}
        title="ParkView — Google Maps Route & Hexagons"
        src={embedSrc}
        className="h-full w-full border-0 opacity-90 transition-opacity duration-300"
        loading="lazy"
        referrerPolicy="no-referrer-when-downgrade"
        allowFullScreen
      />

      {/* ── Top Bar Controls: GPS, Mode Toggles, Nearest ── */}
      <div className="absolute inset-x-3 top-3 z-20 flex flex-wrap items-center justify-between gap-2 pointer-events-none">
        <div className="flex flex-wrap items-center gap-1.5 pointer-events-auto">
          {/* GPS Button */}
          <button
            type="button"
            onClick={onRequestGps}
            disabled={gpsLoading}
            className="liquid-glass inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-bold text-[#111318] shadow-sm transition hover:bg-white"
          >
            <Crosshair
              className={`h-3.5 w-3.5 text-[#2563EB] ${gpsLoading ? 'animate-spin' : ''}`}
            />
            <span>
              {gpsLoading
                ? 'Locating…'
                : locationSource === 'gps'
                ? `GPS ${userLocation.lat.toFixed(3)}, ${userLocation.lng.toFixed(3)}`
                : 'Use My GPS'}
            </span>
          </button>

          {/* Simulate 1km Vicinity Button (for testing) */}
          {onSimulateNearGps && (
            <button
              type="button"
              onClick={onSimulateNearGps}
              title="Simulate GPS 450m from Quest Mall to trigger Tatkal 1km vicinity"
              className="liquid-glass inline-flex items-center gap-1.5 rounded-full border border-amber-400/50 bg-amber-500/15 px-2.5 py-1.5 text-xs font-extrabold text-amber-900 shadow-sm transition hover:bg-amber-100"
            >
              <Zap className="h-3.5 w-3.5 text-amber-600 fill-amber-500 animate-pulse" />
              <span>Test 1km Vicinity</span>
            </button>
          )}

          {/* Toggle 1km Radar */}
          <button
            type="button"
            onClick={() => setShowRadar(!showRadar)}
            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-bold shadow-sm transition ${
              showRadar
                ? 'bg-emerald-700 text-white border border-emerald-500'
                : 'liquid-glass text-slate-700 hover:bg-white'
            }`}
          >
            <Radio className="h-3.5 w-3.5 text-emerald-200 animate-pulse" />
            <span>1km Vicinity Radar</span>
          </button>
        </div>

        {/* Shortest Match Pill */}
        {shortestUberMatch && (
          <button
            type="button"
            onClick={() => onSelectLocation(shortestUberMatch.location.id)}
            className="inline-flex items-center gap-1.5 rounded-full bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white shadow-md transition hover:bg-emerald-700 pointer-events-auto"
          >
            <Sparkles className="h-3.5 w-3.5 text-amber-300" />
            <span>Shortest Match: {shortestUberMatch.location.name} ({shortestUberMatch.distanceText})</span>
          </button>
        )}
      </div>

      {/* ── Search Bar ── */}
      <form
        onSubmit={handleSearch}
        className="liquid-glass absolute left-3 right-3 top-14 z-20 flex max-w-sm items-center gap-2 rounded-2xl px-3 py-2 shadow-sm"
      >
        <Search className="h-4 w-4 shrink-0 text-emerald-700" />
        <input
          type="text"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="Search zone (e.g. Quest Mall, South City)…"
          className="w-full bg-transparent text-xs font-semibold text-[#111318] placeholder:text-[#717889] focus:outline-none"
        />
        {searchQuery && (
          <button
            type="button"
            onClick={() => setSearchQuery('')}
            className="text-[#717889] hover:text-[#111318]"
          >
            <MapPin className="h-3.5 w-3.5" />
          </button>
        )}
      </form>

      {/* ── 1km Vicinity Radar Bar ── */}
      {showRadar && (
        <div className="absolute left-3 right-3 bottom-20 z-20 pointer-events-auto">
          {within1KmMatches.length > 0 ? (
            <div className="rounded-2xl border border-amber-400/40 bg-slate-950/90 p-2.5 text-white shadow-2xl backdrop-blur-md">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="relative flex h-3 w-3">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-amber-400 opacity-75"></span>
                    <span className="relative inline-flex rounded-full h-3 w-3 bg-amber-500"></span>
                  </span>
                  <div>
                    <div className="flex items-center gap-1.5">
                      <span className="text-xs font-black text-amber-300 uppercase tracking-wider">
                        ⚡ Tatkal Vicinity Radar (≤1km)
                      </span>
                      <span className="rounded-full bg-emerald-500/30 px-2 py-0.2 text-[10px] font-bold text-emerald-300">
                        {within1KmMatches.length} Zones in Range
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-300">
                      Real-time available parking spaces within 1km driving vicinity.
                    </p>
                  </div>
                </div>

                {/* Nearby Spaces Quick Strip */}
                <div className="flex items-center gap-1.5 overflow-x-auto py-0.5 max-w-full">
                  {within1KmMatches.map((m) => (
                    <button
                      key={m.location.id}
                      type="button"
                      onClick={() => onSelectLocation(m.location.id)}
                      className={`inline-flex items-center gap-1.5 rounded-xl px-2.5 py-1 text-xs font-bold transition ${
                        m.location.id === activeLoc?.id
                          ? 'bg-amber-400 text-slate-950 shadow'
                          : 'bg-slate-800 text-slate-200 hover:bg-slate-700'
                      }`}
                    >
                      <span>{m.location.name}</span>
                      <span className="text-[10px] opacity-80">({m.distanceText})</span>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          ) : (
            <div className="rounded-2xl border border-slate-700/60 bg-slate-950/80 p-2 text-white shadow-xl backdrop-blur-md flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs text-slate-300">
                <Radio className="h-4 w-4 text-emerald-400 animate-pulse" />
                <span>
                  <strong>Shortest Route:</strong>{' '}
                  <span className="text-white font-bold">{shortestUberMatch?.location.name}</span> (
                  {shortestUberMatch?.distanceText}).
                </span>
              </div>
              {onSimulateNearGps && (
                <button
                  type="button"
                  onClick={onSimulateNearGps}
                  className="shrink-0 rounded-xl bg-amber-500/20 px-2 py-1 text-[11px] font-bold text-amber-300 hover:bg-amber-500/30"
                >
                  Simulate ≤1km
                </button>
              )}
            </div>
          )}
        </div>
      )}

      {/* ── Bottom Selected Location & Navigation Bar ── */}
      {activeLoc && (
        <div className="liquid-glass absolute inset-x-3 bottom-3 z-20 flex flex-wrap items-center justify-between gap-3 rounded-2xl p-3 shadow-xl">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="truncate font-display text-sm font-bold text-[#111318]">
                {activeLoc.name}
              </span>
              {activeLoc.id === shortestUberMatch?.location.id && (
                <span className="rounded-full bg-emerald-600 px-2 py-0.5 text-[10px] font-bold uppercase text-white">
                  Shortest Route
                </span>
              )}
              {isWithin1Km ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-amber-500 px-2 py-0.5 text-[10px] font-black uppercase text-slate-950 shadow-sm animate-pulse">
                  <Zap className="h-3 w-3 fill-slate-950" />
                  ⚡ 1km Tatkal Eligible
                </span>
              ) : (
                <span className="rounded-full bg-blue-100 px-2 py-0.5 text-[10px] font-bold text-blue-800">
                  📅 Advance Booking
                </span>
              )}
              <StatusBadge variant={activeLoc.category} />
            </div>

            <div className="mt-1 flex flex-wrap items-center gap-3 text-xs text-[#4B5262]">
              <span className="inline-flex items-center gap-1 font-bold text-[#111318]">
                <Route className="h-3.5 w-3.5 text-emerald-600" />
                {routeMetrics.distanceText}
              </span>
              <span className="inline-flex items-center gap-1 font-bold text-blue-600">
                <Clock className="h-3.5 w-3.5" />
                {routeMetrics.durationText}
              </span>
              <span className="font-semibold text-slate-700">
                {activeLoc.availableSpots}/{activeLoc.totalSpots} open bays · ₹
                {activeLoc.pricePerHour}/hr
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {/* Tatkal Book Button */}
            {onInstantTatkalBook && (
              <button
                type="button"
                onClick={() => onInstantTatkalBook(activeLoc.id)}
                title={isWithin1Km ? 'Instant Tatkal Booking (Within 1km)' : 'Tatkal Booking'}
                className={`inline-flex items-center gap-1 rounded-xl px-3 py-2 text-xs font-black transition ${
                  isWithin1Km
                    ? 'bg-amber-500 text-slate-950 shadow-md hover:bg-amber-400'
                    : 'border border-amber-400/80 bg-amber-50 text-amber-900 hover:bg-amber-100'
                }`}
              >
                <Zap className="h-3.5 w-3.5 fill-current text-amber-600" />
                ⚡ Tatkal
              </button>
            )}

            {/* External Google Maps Turn-by-Turn */}
            <a
              href={`https://www.google.com/maps/dir/?api=1&origin=${userLocation.lat},${userLocation.lng}&destination=${activeLoc.coordinates.lat},${activeLoc.coordinates.lng}&travelmode=driving`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 rounded-xl border border-emerald-600 bg-emerald-50 px-3 py-2 text-xs font-bold text-emerald-800 transition hover:bg-emerald-600 hover:text-white"
            >
              <Navigation className="h-3.5 w-3.5" />
              Directions
            </a>

            {/* Advance Book Button */}
            {onViewLocation && (
              <button
                type="button"
                onClick={() => onViewLocation(activeLoc.id)}
                className="rounded-xl bg-emerald-700 px-3.5 py-2 text-xs font-bold text-white transition hover:bg-emerald-800"
              >
                Advance →
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
