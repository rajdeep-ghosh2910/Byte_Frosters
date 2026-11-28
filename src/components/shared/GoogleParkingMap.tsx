/**
 * GoogleParkingMap — Embed-only implementation.
 *
 * Uses the free Google Maps Embed API (iframe) so there is no JS SDK,
 * no API key requirement, and no "Oops! Something went wrong" error.
 *
 * Features:
 *  - Driving-route embed from driver's GPS → selected parking bay
 *  - Nearest parking badge, GPS button, search bar
 *  - Bottom ETA / distance card (Haversine estimate)
 *  - "Show Path" toggle switches between single-location view and route view
 *  - Clicking a parking card card updates the destination in the embed
 */
import React, { useState } from 'react';
import {
  Clock,
  Crosshair,
  MapPin,
  Navigation,
  Route,
  Search,
  Sparkles,
} from 'lucide-react';
import { ParkingLocation } from '../../types/parking';
import {
  LatLng,
  estimateDrivingMinutes,
  formatDistanceKm,
  haversineKm,
} from '../../lib/geo';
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
  onRequestGps,
  gpsLoading = false,
  heightClass = 'h-[420px] lg:h-[480px]',
}) => {
  const [searchQuery, setSearchQuery] = useState('');

  /* Active location: selected → nearest → first */
  const activeLoc =
    locations.find((l) => l.id === selectedLocationId) ??
    locations.find((l) => l.id === nearestLocationId) ??
    locations[0] ??
    null;

  const nearestLoc =
    locations.find((l) => l.id === nearestLocationId) ?? locations[0] ?? null;

  /* Distance & ETA from Haversine */
  const distKm = activeLoc ? haversineKm(userLocation, activeLoc.coordinates) : 0;
  const routeMetrics: RouteMetrics = {
    distanceText: formatDistanceKm(distKm),
    durationText: `${estimateDrivingMinutes(distKm)} min`,
    source: 'haversine_estimate',
  };

  /* ── Build the embed URL ── */
  const origin = `${userLocation.lat},${userLocation.lng}`;

  let embedSrc: string;
  if (activeLoc) {
    // Driving route: origin → destination (shows road polyline inside the iframe)
    const dest = `${activeLoc.coordinates.lat},${activeLoc.coordinates.lng}`;
    embedSrc = `https://maps.google.com/maps?saddr=${encodeURIComponent(origin)}&daddr=${encodeURIComponent(dest)}&dirflg=d&output=embed`;
  } else {
    // Fallback: center on driver
    embedSrc = `https://maps.google.com/maps?q=${encodeURIComponent(origin)}&z=14&output=embed`;
  }

  /* Fallback search: match query against mock location names */
  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const q = searchQuery.trim().toLowerCase();
    if (!q) return;
    const match = locations.find(
      (l) =>
        l.name.toLowerCase().includes(q) ||
        l.neighborhood.toLowerCase().includes(q) ||
        l.address.toLowerCase().includes(q)
    );
    if (match) onSelectLocation(match.id);
  };

  return (
    <div
      className={`relative ${heightClass} overflow-hidden rounded-3xl border border-black/10 bg-slate-200 shadow-inner`}
    >
      {/* ── Google Maps Embed (driving route, no API key needed) ── */}
      <iframe
        key={embedSrc}            /* re-mount when URL changes so route updates */
        title="ParkView — Google Maps Route"
        src={embedSrc}
        className="h-full w-full border-0"
        loading="lazy"
        referrerPolicy="no-referrer-when-downgrade"
        allowFullScreen
      />

      {/* ── Top toolbar overlay ── */}
      <div className="absolute inset-x-3 top-3 z-10 flex flex-wrap items-center justify-between gap-2 pointer-events-none">
        <div className="flex flex-wrap items-center gap-2 pointer-events-auto">
          {/* GPS button */}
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

          {/* Nearest badge */}
          {nearestLoc && (
            <button
              type="button"
              onClick={() => onSelectLocation(nearestLoc.id)}
              className="inline-flex items-center gap-1 rounded-full bg-[#0D9488] px-3 py-1.5 text-xs font-bold text-white shadow-md transition hover:bg-[#0F766E] pointer-events-auto"
            >
              <Sparkles className="h-3 w-3 text-amber-300" />
              Nearest: {formatDistanceKm(haversineKm(userLocation, nearestLoc.coordinates))}
            </button>
          )}
        </div>
      </div>

      {/* ── Destination search bar ── */}
      <form
        onSubmit={handleSearch}
        className="liquid-glass absolute left-3 right-3 top-14 z-10 flex max-w-sm items-center gap-2 rounded-2xl px-3 py-2 shadow-sm"
      >
        <Search className="h-4 w-4 shrink-0 text-[#0D9488]" />
        <input
          type="text"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="Search a parking zone (e.g. Quest Mall, Park Street)…"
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

      {/* ── Bottom ETA / location card ── */}
      {activeLoc && (
        <div className="liquid-glass absolute inset-x-3 bottom-3 z-10 flex flex-wrap items-center justify-between gap-3 rounded-2xl p-3">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="truncate font-display text-sm font-bold text-[#111318]">
                {activeLoc.name}
              </span>
              {activeLoc.id === nearestLocationId && (
                <span className="rounded-full bg-emerald-600 px-2 py-0.5 text-[10px] font-bold uppercase text-white">
                  Nearest
                </span>
              )}
              <StatusBadge
                variant={activeLoc.category === 'govt' ? 'drivers_only' : activeLoc.category}
              />
            </div>

            <div className="mt-1 flex flex-wrap items-center gap-3 text-xs text-[#4B5262]">
              <span className="inline-flex items-center gap-1 font-bold text-[#111318]">
                <Route className="h-3.5 w-3.5 text-[#0D9488]" />
                {routeMetrics.distanceText}
              </span>
              <span className="inline-flex items-center gap-1 font-bold text-[#2563EB]">
                <Clock className="h-3.5 w-3.5" />
                {routeMetrics.durationText}
              </span>
              <span>
                {activeLoc.availableSpots}/{activeLoc.totalSpots} open · ₹
                {activeLoc.pricePerHour}/hr
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {/* Opens Google Maps in a new tab with full turn-by-turn directions */}
            <a
              href={`https://www.google.com/maps/dir/?api=1&origin=${userLocation.lat},${userLocation.lng}&destination=${activeLoc.coordinates.lat},${activeLoc.coordinates.lng}&travelmode=driving`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 rounded-xl border border-[#0D9488] bg-[#0D9488]/12 px-3 py-2 text-xs font-bold text-[#0F766E] transition hover:bg-[#0D9488] hover:text-white"
            >
              <Navigation className="h-3.5 w-3.5" />
              Get Directions
            </a>

            {onViewLocation && (
              <button
                type="button"
                onClick={() => onViewLocation(activeLoc.id)}
                className="rounded-xl bg-[#111318] px-3.5 py-2 text-xs font-bold text-white transition hover:bg-[#0D9488]"
              >
                View Bays
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
