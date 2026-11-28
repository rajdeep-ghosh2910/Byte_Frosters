import React from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowRight,
  Clock,
  ExternalLink,
  Footprints,
  MapPin,
  Navigation,
  ShieldCheck,
  Star,
} from 'lucide-react';
import { DriverShell } from '../../components/shared/BottomNav';
import { StatusBadge } from '../../components/shared/StatusBadge';
import { useParkViewStore } from '../../store/useParkViewStore';
import {
  buildGoogleMapsDirectionsUrl,
  formatDistanceKm,
  haversineKm,
} from '../../lib/geo';

/**
 * 3b. LOCATION DETAIL
 * Shows photos/visual header, rate card, availability summary, and walking distance.
 */
export const LocationDetailPage: React.FC = () => {
  const { locationId } = useParams<{ locationId: string }>();
  const navigate = useNavigate();
  const userLocation = useParkViewStore((s) => s.userLocation);
  const location = useParkViewStore((s) =>
    s.locations.find((l) => l.id === locationId)
  );

  if (!location) {
    return (
      <DriverShell>
        <div className="mx-auto max-w-2xl px-4 py-16 text-center">
          <h1 className="font-display text-2xl font-bold">Location not found</h1>
          <button
            type="button"
            onClick={() => navigate('/driver')}
            className="mt-4 rounded-xl bg-emerald-700 px-4 py-2 text-sm font-bold text-white"
          >
            Back to Discover
          </button>
        </div>
      </DriverShell>
    );
  }

  return (
    <DriverShell>
      <div className="mx-auto max-w-4xl px-4 py-6 sm:px-6">
        <button
          type="button"
          onClick={() => navigate('/driver')}
          className="inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold text-[#4B5262] hover:bg-black/5 hover:text-[#111318]"
        >
          <ArrowLeft className="h-4 w-4" /> Back to Discover
        </button>

        {/* Architectural Visual Header */}
        <div
          className={`relative mt-4 overflow-hidden rounded-3xl bg-gradient-to-br ${location.imageGradient} p-6 text-white shadow-xl sm:p-8`}
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <StatusBadge
              variant={
                location.category === 'govt' ? 'drivers_only' : location.category
              }
            />
            <span className="inline-flex items-center gap-1 rounded-full bg-white/15 px-3 py-1 text-xs font-semibold backdrop-blur-md">
              <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
              {location.rating} •{' '}
              {formatDistanceKm(haversineKm(userLocation, location.coordinates))}{' '}
              from you
            </span>
          </div>

          <h1 className="mt-5 font-display text-3xl font-extrabold tracking-tight sm:text-4xl">
            {location.name}
          </h1>
          <p className="mt-1 text-sm text-white/80">{location.subtitle}</p>
          <p className="mt-3 flex items-center gap-1.5 text-xs text-white/75">
            <MapPin className="h-4 w-4 shrink-0 text-emerald-300" />
            {location.address}
          </p>
        </div>

        {/* Key Metrics Bento */}
        <div className="mt-5 grid gap-4 sm:grid-cols-3">
          <div className="rounded-3xl border border-black/8 bg-white p-5">
            <span className="text-xs font-semibold uppercase tracking-wider text-[#717889]">
              Hourly Rate
            </span>
            <p className="mt-1 font-mono-tabular text-3xl font-bold text-[#111318]">
              ₹{location.pricePerHour}
              <span className="text-sm font-medium text-[#717889]">/hr</span>
            </p>
            <p className="mt-1 text-xs text-emerald-800">
              1 hr minimum • No max stay
            </p>
          </div>

          <div className="rounded-3xl border border-black/8 bg-white p-5">
            <span className="text-xs font-semibold uppercase tracking-wider text-[#717889]">
              Live Availability
            </span>
            <p className="mt-1 font-mono-tabular text-3xl font-bold text-emerald-700">
              {location.availableSpots}
              <span className="text-sm font-medium text-[#717889]">
                /{location.totalSpots}
              </span>
            </p>
            <p className="mt-1 text-xs text-[#4B5262]">
              Across {location.zones.length} parking{' '}
              {location.zones.length === 1 ? 'zone' : 'levels'}
            </p>
          </div>

          <div className="rounded-3xl border border-black/8 bg-white p-5">
            <span className="text-xs font-semibold uppercase tracking-wider text-[#717889]">
              Walk to Destination
            </span>
            <p className="mt-1 flex items-center gap-2 font-mono-tabular text-3xl font-bold text-[#111318]">
              <Footprints className="h-6 w-6 text-emerald-700" />
              {location.walkMinutes} min
            </p>
            <p className="mt-1 truncate text-xs text-[#4B5262]">
              to {location.walkDestination}
            </p>
          </div>
        </div>

        {/* Hours & Features */}
        <div className="mt-5 rounded-3xl border border-black/8 bg-white p-6">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-black/8 pb-4">
            <div className="flex items-center gap-2 text-sm font-semibold text-[#111318]">
              <Clock className="h-4 w-4 text-emerald-700" />
              <span>Open: {location.openHours}</span>
            </div>
            {location.eventDate && (
              <span className="rounded-full bg-orange-50 px-3 py-1 text-xs font-bold text-[#EA580C]">
                {location.eventDate}
              </span>
            )}
          </div>

          <div className="mt-4 flex flex-wrap gap-2">
            {location.features.map((feat) => (
              <span
                key={feat}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#F6F5F1] px-3 py-1.5 text-xs font-semibold text-[#4B5262]"
              >
                <ShieldCheck className="h-3.5 w-3.5 text-emerald-700" />
                {feat}
              </span>
            ))}
          </div>

          <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <a
              href={buildGoogleMapsDirectionsUrl(
                userLocation,
                location.coordinates
              )}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center justify-center gap-2 rounded-2xl border border-black/15 bg-white px-4 py-3 text-xs font-bold text-[#111318] transition hover:bg-[#F6F5F1]"
            >
              <Navigation className="h-4 w-4 text-[#2563EB]" />
              Open in Google Maps
              <ExternalLink className="h-3.5 w-3.5 opacity-60" />
            </a>
            <button
              type="button"
              onClick={() => navigate(`/driver/location/${location.id}/slots`)}
              className="inline-flex items-center justify-center gap-2 rounded-2xl bg-emerald-700 px-6 py-3.5 text-sm font-bold text-white shadow-lg transition hover:bg-emerald-800"
            >
              Select Parking Slot <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>
    </DriverShell>
  );
};
