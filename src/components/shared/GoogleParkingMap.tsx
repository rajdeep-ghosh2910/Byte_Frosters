import React, { useEffect, useRef, useState } from 'react';
import {
  Crosshair,
  ExternalLink,
  KeyRound,
  Navigation,
  Sparkles,
} from 'lucide-react';
import { ParkingLocation } from '../../types/parking';
import {
  LatLng,
  buildGoogleMapsDirectionsUrl,
  formatDistanceKm,
  haversineKm,
  loadGoogleMapsScript,
} from '../../lib/geo';
import { StatusBadge } from './StatusBadge';

interface GoogleParkingMapProps {
  locations: ParkingLocation[];
  userLocation: LatLng;
  locationSource: 'gps' | 'default';
  selectedLocationId: string | null;
  nearestLocationId: string | null;
  onSelectLocation: (id: string) => void;
  onViewLocation: (id: string) => void;
  onRequestGps: () => void;
  gpsLoading?: boolean;
}

interface GoogleMapsGlobal {
  maps: {
    Map: new (el: HTMLElement, opts: Record<string, unknown>) => {
      fitBounds: (bounds: unknown, padding?: number) => void;
      panTo: (latLng: LatLng) => void;
    };
    Marker: new (opts: Record<string, unknown>) => {
      addListener: (event: string, cb: () => void) => void;
      setMap: (map: unknown) => void;
    };
    Polyline: new (opts: Record<string, unknown>) => {
      setMap: (map: unknown) => void;
    };
    LatLngBounds: new () => {
      extend: (latLng: LatLng) => void;
    };
    SymbolPath: {
      CIRCLE: unknown;
    };
  };
}

/**
 * Google Maps component for ParkView:
 * - Shows the driver's exact GPS location + shortest parking spot.
 * - Uses full Google Maps JS SDK (interactive pins + route polyline) when
 *   VITE_GOOGLE_MAPS_API_KEY (or runtime key) is configured.
 * - Falls back seamlessly to Google Maps Embed + Directions URL when no key is set.
 */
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
}) => {
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const [runtimeKey, setRuntimeKey] = useState<string>(() => {
    const envKey = import.meta.env.VITE_GOOGLE_MAPS_API_KEY as
      | string
      | undefined;
    if (envKey && envKey.trim()) return envKey.trim();
    return localStorage.getItem('parkview_gmaps_key') ?? '';
  });
  const [showKeyModal, setShowKeyModal] = useState(false);
  const [keyInput, setKeyInput] = useState(runtimeKey);
  const [sdkReady, setSdkReady] = useState(false);
  const [sdkError, setSdkError] = useState<string | null>(null);

  const activeLoc =
    locations.find((l) => l.id === selectedLocationId) ??
    locations.find((l) => l.id === nearestLocationId) ??
    locations[0] ??
    null;

  const nearestLoc =
    locations.find((l) => l.id === nearestLocationId) ?? locations[0] ?? null;

  // Load Google Maps JS SDK if an API key is provided
  useEffect(() => {
    if (!runtimeKey) {
      setSdkReady(false);
      return;
    }
    let cancelled = false;
    setSdkError(null);
    loadGoogleMapsScript(runtimeKey)
      .then(() => {
        if (!cancelled) setSdkReady(true);
      })
      .catch(() => {
        if (!cancelled) {
          setSdkError('Could not load Google Maps JS SDK — using Embed mode.');
          setSdkReady(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [runtimeKey]);

  // Render interactive Google Maps JS markers & shortest-route polyline
  useEffect(() => {
    if (!sdkReady || !mapContainerRef.current) return;
    const g = (window as unknown as { google?: GoogleMapsGlobal }).google;
    if (!g?.maps) return;

    const map = new g.maps.Map(mapContainerRef.current, {
      center: userLocation,
      zoom: 13,
      disableDefaultUI: true,
      zoomControl: true,
      gestureHandling: 'greedy',
    });

    const bounds = new g.maps.LatLngBounds();
    bounds.extend(userLocation);

    // 1. Exact Driver GPS Marker
    new g.maps.Marker({
      position: userLocation,
      map,
      title:
        locationSource === 'gps'
          ? 'Your Exact Location (GPS)'
          : 'Your Location (Kolkata Center)',
      icon: {
        path: g.maps.SymbolPath.CIRCLE,
        scale: 9,
        fillColor: '#2563EB',
        fillOpacity: 1,
        strokeColor: '#FFFFFF',
        strokeWeight: 3,
      },
    });

    // 2. Parking Location Markers
    locations.forEach((loc) => {
      const isNearest = loc.id === nearestLocationId;
      const isSelected = loc.id === activeLoc?.id;
      const fill =
        isNearest || isSelected
          ? '#0D9488'
          : loc.category === 'PRIVATE_PROPERTY'
          ? '#059669'
          : loc.category === 'event'
          ? '#EA580C'
          : loc.category === 'govt'
          ? '#1E293B'
          : '#2563EB';

      const marker = new g.maps.Marker({
        position: { lat: loc.coordinates.lat, lng: loc.coordinates.lng },
        map,
        title: `${loc.name} • ₹${loc.pricePerHour}/hr`,
        label: {
          text: isNearest ? `★ ₹${loc.pricePerHour}` : `₹${loc.pricePerHour}`,
          color: '#FFFFFF',
          fontWeight: '700',
          fontSize: '11px',
        },
        icon: {
          path: g.maps.SymbolPath.CIRCLE,
          scale: isNearest || isSelected ? 16 : 13,
          fillColor: fill,
          fillOpacity: 1,
          strokeColor: '#FFFFFF',
          strokeWeight: 2,
        },
      });

      marker.addListener('click', () => onSelectLocation(loc.id));
      bounds.extend({ lat: loc.coordinates.lat, lng: loc.coordinates.lng });
    });

    // 3. Draw shortest / selected route polyline from driver's exact spot
    if (activeLoc) {
      new g.maps.Polyline({
        path: [
          userLocation,
          { lat: activeLoc.coordinates.lat, lng: activeLoc.coordinates.lng },
        ],
        geodesic: true,
        strokeColor: '#0D9488',
        strokeOpacity: 0.9,
        strokeWeight: 4,
        map,
      });
    }

    map.fitBounds(bounds, 48);
  }, [
    sdkReady,
    userLocation,
    locationSource,
    locations,
    nearestLocationId,
    activeLoc,
    onSelectLocation,
  ]);

  const handleSaveKey = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = keyInput.trim();
    if (cleaned) {
      localStorage.setItem('parkview_gmaps_key', cleaned);
    } else {
      localStorage.removeItem('parkview_gmaps_key');
    }
    setRuntimeKey(cleaned);
    setShowKeyModal(false);
  };

  // Embed URL centered on active/nearest parking spot or user location
  const embedTarget = activeLoc
    ? `${activeLoc.coordinates.lat},${activeLoc.coordinates.lng}`
    : `${userLocation.lat},${userLocation.lng}`;
  const embedSrc = `https://maps.google.com/maps?q=${encodeURIComponent(
    embedTarget
  )}&z=14&output=embed`;

  const activeDistance = activeLoc
    ? haversineKm(userLocation, activeLoc.coordinates)
    : 0;

  return (
    <div className="relative h-[360px] overflow-hidden rounded-3xl border border-black/10 bg-[#DFE5E1] shadow-inner lg:h-[410px]">
      {/* Map Surface: Google Maps JS SDK OR Zero-Key Google Maps Embed */}
      {sdkReady ? (
        <div ref={mapContainerRef} className="h-full w-full" />
      ) : (
        <iframe
          title="Google Maps — Kolkata Parking & Driver Location"
          src={embedSrc}
          className="h-full w-full border-0"
          loading="lazy"
          referrerPolicy="no-referrer-when-downgrade"
        />
      )}

      {/* Top Left: Exact GPS Status + Locate Me */}
      <div className="absolute left-3 top-3 z-10 flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={onRequestGps}
          disabled={gpsLoading}
          className="liquid-glass inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-bold text-[#111318] shadow-sm transition hover:bg-white"
        >
          <Crosshair
            className={`h-3.5 w-3.5 text-[#2563EB] ${
              gpsLoading ? 'animate-spin' : ''
            }`}
          />
          <span>
            {gpsLoading
              ? 'Locating...'
              : locationSource === 'gps'
              ? `Exact GPS (${userLocation.lat.toFixed(3)}, ${userLocation.lng.toFixed(3)})`
              : 'Use My Exact GPS'}
          </span>
        </button>

        {nearestLoc && (
          <button
            type="button"
            onClick={() => onSelectLocation(nearestLoc.id)}
            className="inline-flex items-center gap-1 rounded-full bg-[#0D9488] px-3 py-1.5 text-xs font-bold text-white shadow-md transition hover:bg-[#0F766E]"
          >
            <Sparkles className="h-3 w-3 text-amber-300" />
            Shortest: {formatDistanceKm(haversineKm(userLocation, nearestLoc.coordinates))}
          </button>
        )}
      </div>

      {/* Top Right: Optional Google Maps JS API Key Toggle */}
      <div className="absolute right-3 top-3 z-10">
        <button
          type="button"
          onClick={() => setShowKeyModal((v) => !v)}
          className="liquid-glass inline-flex items-center gap-1 rounded-full px-2.5 py-1.5 text-[11px] font-semibold text-[#111318]"
          title="Configure Google Maps JS API Key"
        >
          <KeyRound className="h-3 w-3 text-[#0D9488]" />
          <span>{sdkReady ? 'Maps SDK' : 'API Key'}</span>
        </button>
      </div>

      {showKeyModal && (
        <form
          onSubmit={handleSaveKey}
          className="liquid-glass absolute right-3 top-12 z-20 w-72 rounded-2xl p-3.5 shadow-xl"
        >
          <p className="text-xs font-bold text-[#111318]">
            Google Maps JS API Key (Optional)
          </p>
          <p className="mt-0.5 text-[11px] text-[#4B5262]">
            Paste a key for multi-pin markers &amp; live polyline, or leave blank
            for Embed mode.
          </p>
          <input
            type="text"
            value={keyInput}
            onChange={(e) => setKeyInput(e.target.value)}
            placeholder="AIzaSy..."
            className="font-mono-tabular mt-2 w-full rounded-xl border border-black/15 bg-white px-2.5 py-1.5 text-xs"
          />
          <div className="mt-2 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowKeyModal(false)}
              className="rounded-lg px-2.5 py-1 text-xs font-semibold text-[#4B5262]"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-lg bg-[#0D9488] px-3 py-1 text-xs font-bold text-white"
            >
              Save
            </button>
          </div>
        </form>
      )}

      {sdkError && (
        <div className="absolute left-3 top-12 z-10 rounded-xl bg-amber-100 px-3 py-1 text-[11px] font-semibold text-amber-900">
          {sdkError}
        </div>
      )}

      {/* Bottom Floating Glass Card for Shortest / Selected Parking Spot */}
      {activeLoc && (
        <div className="liquid-glass absolute inset-x-3 bottom-3 z-10 flex flex-wrap items-center justify-between gap-3 rounded-2xl p-3">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="truncate font-display text-sm font-bold text-[#111318]">
                {activeLoc.name}
              </span>
              {activeLoc.id === nearestLocationId && (
                <span className="rounded-full bg-emerald-600 px-2 py-0.5 text-[10px] font-bold uppercase text-white">
                  Shortest
                </span>
              )}
              <StatusBadge
                variant={
                  activeLoc.category === 'govt'
                    ? 'drivers_only'
                    : activeLoc.category
                }
              />
            </div>
            <p className="mt-0.5 font-mono-tabular text-xs text-[#4B5262]">
              {formatDistanceKm(activeDistance)} away •{' '}
              {activeLoc.availableSpots}/{activeLoc.totalSpots} bays open • ₹
              {activeLoc.pricePerHour}/hr
            </p>
          </div>

          <div className="flex items-center gap-2">
            <a
              href={buildGoogleMapsDirectionsUrl(
                userLocation,
                activeLoc.coordinates
              )}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 rounded-xl border border-black/15 bg-white px-3 py-2 text-xs font-bold text-[#111318] transition hover:bg-[#F6F5F1]"
            >
              <Navigation className="h-3.5 w-3.5 text-[#2563EB]" />
              Route
              <ExternalLink className="h-3 w-3 opacity-60" />
            </a>
            <button
              type="button"
              onClick={() => onViewLocation(activeLoc.id)}
              className="rounded-xl bg-[#111318] px-3.5 py-2 text-xs font-bold text-white transition hover:bg-[#0D9488]"
            >
              View Bays
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
