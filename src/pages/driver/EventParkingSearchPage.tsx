import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  ArrowLeft,
  ArrowRight,
  CalendarDays,
  Check,
  Clock3,
  MapPin,
  Navigation,
  Radio,
  Sparkles,
} from 'lucide-react';
import { DriverShell } from '../../components/shared/BottomNav';
import { addEventBookingContext } from '../../lib/eventBooking';
import { formatDistanceKm, haversineKm } from '../../lib/geo';
import { useParkViewStore } from '../../store/useParkViewStore';
import { EventBookingContext, ParkingLocation, ParkingZoneFloor } from '../../types/parking';

interface NearbyParkingZone {
  location: ParkingLocation;
  zone: ParkingZoneFloor;
  distanceKm: number;
  availableSlots: number;
  totalSlots: number;
  status: 'available' | 'limited' | 'full';
}

function getAvailabilityStatus(available: number, total: number): NearbyParkingZone['status'] {
  if (available === 0) return 'full';
  return available <= Math.max(2, Math.ceil(total * 0.2))
    ? 'limited'
    : 'available';
}

function formatVenueDistance(distanceKm: number): string {
  return distanceKm < 0.05 ? 'At venue' : formatDistanceKm(distanceKm);
}

function markerPosition(
  eventLocation: ParkingLocation,
  parkingLocation: ParkingLocation
): { left: string; top: string } {
  const longitudeOffset =
    (parkingLocation.coordinates.lng - eventLocation.coordinates.lng) * 1150;
  const latitudeOffset =
    (eventLocation.coordinates.lat - parkingLocation.coordinates.lat) * 1150;
  const left = Math.min(92, Math.max(8, 50 + longitudeOffset));
  const top = Math.min(82, Math.max(18, 50 + latitudeOffset));
  return { left: `${left}%`, top: `${top}%` };
}

export const EventParkingSearchPage: React.FC = () => {
  const { locationId } = useParams<{ locationId: string }>();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const locations = useParkViewStore((state) => state.locations);
  const organizerEvents = useParkViewStore((state) => state.organizerEvents);
  const refreshLocationsFromBackend = useParkViewStore(
    (state) => state.refreshLocationsFromBackend
  );
  const location = locations.find((item) => item.id === locationId);
  const [scanning, setScanning] = useState(true);
  const [selectedZoneKey, setSelectedZoneKey] = useState<string | null>(null);

  const event = useMemo<EventBookingContext | null>(() => {
    if (!location || location.category !== 'event') return null;
    const organizerEvent = organizerEvents.find(
      (item) => item.locationId === location.id
    );
    const dateAndTime = (location.eventDate ?? '').split('•');
    return {
      id: organizerEvent?.id ?? location.id,
      name: organizerEvent?.name ?? location.name,
      venue: organizerEvent?.locationName ?? location.address,
      date: organizerEvent?.date || dateAndTime[0]?.trim() || 'Event date',
      time: organizerEvent?.time || dateAndTime.slice(1).join('•').trim() || location.openHours,
    };
  }, [location, organizerEvents]);

  useEffect(() => {
    let active = true;
    const loadAvailability = async () => {
      setScanning(true);
      try {
        await refreshLocationsFromBackend();
      } catch {
        // Existing local parking data remains available when the backend is offline.
      } finally {
        window.setTimeout(() => {
          if (active) setScanning(false);
        }, 650);
      }
    };
    void loadAvailability();
    return () => {
      active = false;
    };
  }, [refreshLocationsFromBackend]);

  const nearbyZones = useMemo<NearbyParkingZone[]>(() => {
    if (!location) return [];
    return locations
      .filter((item) => item.category !== 'govt')
      .flatMap((parkingLocation) =>
        parkingLocation.zones.map((zone) => {
          const totalSlots = zone.slots.length;
          const availableSlots = zone.slots.filter(
            (slot) => slot.status === 'available'
          ).length;
          return {
            location: parkingLocation,
            zone,
            distanceKm: haversineKm(location.coordinates, parkingLocation.coordinates),
            availableSlots,
            totalSlots,
            status: getAvailabilityStatus(availableSlots, totalSlots),
          };
        })
      )
      .filter((item) => item.distanceKm <= 20)
      .sort((a, b) => a.distanceKm - b.distanceKm);
  }, [location, locations]);

  const nearestAvailable = nearbyZones.find((zone) => zone.availableSlots > 0) ?? null;
  const closestZone = nearbyZones[0] ?? null;
  const selectedZone =
    nearbyZones.find(
      (item) => `${item.location.id}:${item.zone.id}` === selectedZoneKey
    ) ?? nearestAvailable;
  const alternatives = nearbyZones.filter((item) => item.availableSlots > 0);

  useEffect(() => {
    if (!selectedZoneKey && nearestAvailable) {
      setSelectedZoneKey(`${nearestAvailable.location.id}:${nearestAvailable.zone.id}`);
    }
  }, [nearestAvailable, selectedZoneKey]);

  if (!location || !event) {
    return (
      <DriverShell hideBottomNav>
        <div className="mx-auto max-w-xl px-4 py-16 text-center">
          <h1 className="font-display text-2xl font-bold text-[#111318]">
            Event parking not found
          </h1>
          <p className="mt-2 text-sm text-[#4B5262]">
            Open a listed event to find its nearby parking.
          </p>
          <button
            type="button"
            onClick={() => navigate('/driver')}
            className="mt-5 rounded-xl bg-emerald-700 px-4 py-2 text-sm font-bold text-white"
          >
            Back to events
          </button>
        </div>
      </DriverShell>
    );
  }

  const continueToSlots = (option: NearbyParkingZone) => {
    const params = addEventBookingContext(new URLSearchParams(), event);
    if (searchParams.get('mode') === 'tatkal') params.set('mode', 'tatkal');
    params.set('zoneId', option.zone.id);
    navigate(
      `/driver/location/${option.location.id}/slots?${params.toString()}`
    );
  };

  const statusStyles: Record<NearbyParkingZone['status'], string> = {
    available: 'bg-emerald-500 text-white',
    limited: 'bg-amber-400 text-amber-950',
    full: 'bg-rose-500 text-white',
  };
  const statusLabels: Record<NearbyParkingZone['status'], string> = {
    available: 'Available',
    limited: 'Limited',
    full: 'Full',
  };

  return (
    <DriverShell hideBottomNav>
      <div className="mx-auto max-w-6xl px-4 py-6 sm:px-6 lg:px-8">
        <button
          type="button"
          onClick={() => navigate(`/driver/location/${location.id}`)}
          className="inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold text-[#4B5262] hover:bg-black/5 hover:text-[#111318]"
        >
          <ArrowLeft className="h-4 w-4" /> Back to event
        </button>

        <header className="mt-3 flex flex-wrap items-end justify-between gap-4">
          <div>
            <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-emerald-700">
              <Sparkles className="h-3.5 w-3.5 text-amber-500" />
              Event parking search
            </span>
            <h1 className="mt-1 font-display text-2xl font-extrabold tracking-tight text-[#111318] sm:text-3xl">
              Parking near {event.name}
            </h1>
            <p className="mt-1 flex items-center gap-1.5 text-sm text-[#4B5262]">
              <MapPin className="h-4 w-4 text-emerald-700" />
              {event.venue}
            </p>
          </div>
          <div className="flex flex-wrap gap-2 text-xs font-semibold">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-2 text-[#4B5262] shadow-sm">
              <CalendarDays className="h-3.5 w-3.5 text-emerald-700" />
              {event.date}
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-2 text-[#4B5262] shadow-sm">
              <Clock3 className="h-3.5 w-3.5 text-emerald-700" />
              {event.time}
            </span>
          </div>
        </header>

        {closestZone?.status === 'full' && nearestAvailable && (
          <div
            role="status"
            className="mt-5 rounded-2xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-950"
          >
            <strong>Sorry! Parking is unavailable in your closest vicinity.</strong>{' '}
            However, we found another available parking area in{' '}
            <strong>{nearestAvailable.zone.shortLabel}</strong>,{' '}
            {formatVenueDistance(nearestAvailable.distanceKm) === 'At venue'
              ? 'on-site at the venue.'
              : `just ${formatDistanceKm(nearestAvailable.distanceKm)} away.`}
          </div>
        )}

        <div className="mt-5 grid gap-5 lg:grid-cols-12">
          <section className="lg:col-span-7">
            <div className="relative h-[330px] overflow-hidden rounded-3xl border border-black/10 bg-slate-900 shadow-lg sm:h-[430px]">
              <iframe
                title={`Parking map centered on ${event.venue}`}
                src={`https://maps.google.com/maps?q=${location.coordinates.lat},${location.coordinates.lng}&z=14&output=embed`}
                className="h-full w-full border-0 opacity-90"
                loading="lazy"
                referrerPolicy="no-referrer-when-downgrade"
                allowFullScreen
              />
              <div className="pointer-events-none absolute inset-0">
                <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2">
                  <span className="absolute -inset-5 rounded-full border-2 border-emerald-400/70 animate-ping" />
                  <span className="relative flex h-9 w-9 items-center justify-center rounded-full border-2 border-white bg-slate-950 text-amber-300 shadow-xl">
                    <MapPin className="h-5 w-5" />
                  </span>
                  <span className="absolute left-1/2 top-10 -translate-x-1/2 whitespace-nowrap rounded-full bg-slate-950/90 px-2.5 py-1 text-[10px] font-bold text-white">
                    Event venue
                  </span>
                </div>
              </div>
              {nearbyZones.map((option, index) => {
                const position = markerPosition(location, option.location);
                const isSelected =
                  `${option.location.id}:${option.zone.id}` ===
                  (selectedZone
                    ? `${selectedZone.location.id}:${selectedZone.zone.id}`
                    : null);
                return (
                  <button
                    key={`${option.location.id}:${option.zone.id}`}
                    type="button"
                    aria-label={`${option.zone.shortLabel}: ${option.availableSlots} available slots`}
                    onClick={() =>
                      setSelectedZoneKey(`${option.location.id}:${option.zone.id}`)
                    }
                    className={`absolute z-10 flex h-8 min-w-8 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border-2 border-white px-1 text-[10px] font-black shadow-lg transition hover:scale-110 ${
                      isSelected
                        ? 'ring-4 ring-white/70'
                        : ''
                    } ${option.status === 'available' ? 'bg-emerald-500 text-white' : option.status === 'limited' ? 'bg-amber-400 text-amber-950' : 'bg-rose-500 text-white'}`}
                    style={{
                      left: position.left,
                      top: position.top,
                      marginTop: `${(index % 3) * 10}px`,
                    }}
                  >
                    {option.availableSlots}
                  </button>
                );
              })}
              {scanning && (
                <div className="absolute inset-x-4 bottom-4 flex items-center gap-3 rounded-2xl bg-slate-950/90 px-4 py-3 text-xs font-semibold text-white shadow-xl">
                  <span className="relative flex h-4 w-4 shrink-0">
                    <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
                    <span className="relative inline-flex h-4 w-4 rounded-full bg-emerald-500" />
                  </span>
                  Scanning nearby zones for live availability…
                </div>
              )}
              <a
                href={`https://www.google.com/maps/dir/?api=1&destination=${location.coordinates.lat},${location.coordinates.lng}&travelmode=driving`}
                target="_blank"
                rel="noopener noreferrer"
                className="absolute right-3 top-3 inline-flex items-center gap-1.5 rounded-full bg-white/95 px-3 py-2 text-xs font-bold text-slate-800 shadow"
              >
                <Navigation className="h-3.5 w-3.5 text-blue-600" />
                Venue directions
              </a>
            </div>
            <div className="mt-3 flex flex-wrap gap-3 text-[11px] font-semibold text-[#4B5262]">
              <span className="inline-flex items-center gap-1.5">
                <i className="h-2.5 w-2.5 rounded-full bg-emerald-500" /> Available
              </span>
              <span className="inline-flex items-center gap-1.5">
                <i className="h-2.5 w-2.5 rounded-full bg-amber-400" /> Limited
              </span>
              <span className="inline-flex items-center gap-1.5">
                <i className="h-2.5 w-2.5 rounded-full bg-rose-500" /> Full
              </span>
              <span className="ml-auto inline-flex items-center gap-1">
                <Radio className="h-3.5 w-3.5 text-emerald-700" />
                Venue-centered search
              </span>
            </div>
          </section>

          <section className="lg:col-span-5">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="font-display text-lg font-bold text-[#111318]">
                  Nearby parking zones
                </h2>
                <p className="text-xs text-[#717889]">
                  Nearest options first · capacity and rates per zone
                </p>
              </div>
              <span className="rounded-full bg-emerald-50 px-2.5 py-1 text-[10px] font-bold text-emerald-800">
                {alternatives.length} available
              </span>
            </div>

            {scanning ? (
              <div className="mt-4 space-y-3" aria-label="Checking zone availability">
                {[0, 1, 2].map((item) => (
                  <div
                    key={item}
                    className="h-28 animate-pulse rounded-2xl border border-black/5 bg-white"
                  />
                ))}
              </div>
            ) : nearbyZones.length === 0 ? (
              <div className="mt-4 rounded-2xl border border-dashed border-slate-300 bg-white p-6 text-center text-sm text-[#4B5262]">
                No nearby parking zones were found for this venue.
              </div>
            ) : (
              <div className="mt-4 space-y-3">
                {nearbyZones.map((option, index) => {
                  const key = `${option.location.id}:${option.zone.id}`;
                  const selected = key === selectedZoneKey;
                  return (
                    <motion.article
                      key={key}
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ delay: Math.min(index * 0.04, 0.2) }}
                      className={`rounded-2xl border bg-white p-4 shadow-sm transition ${
                        selected
                          ? 'border-emerald-600 ring-2 ring-emerald-600/15'
                          : 'border-black/8'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => setSelectedZoneKey(key)}
                        className="w-full text-left"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <span
                              className={`inline-flex rounded-full px-2 py-0.5 text-[10px] font-black uppercase ${statusStyles[option.status]}`}
                            >
                              {statusLabels[option.status]}
                            </span>
                            <h3 className="mt-1.5 font-display text-base font-bold text-[#111318]">
                              {option.zone.shortLabel} · {option.location.name}
                            </h3>
                            <p className="mt-0.5 text-xs text-[#717889]">
                              {option.zone.label}
                            </p>
                          </div>
                          {selected && (
                            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-emerald-700 text-white">
                              <Check className="h-4 w-4" />
                            </span>
                          )}
                        </div>
                        <div className="mt-3 grid grid-cols-3 gap-2 border-t border-black/5 pt-3">
                          <div>
                            <span className="block text-[10px] uppercase tracking-wide text-[#717889]">
                              Distance
                            </span>
                            <span className="text-xs font-bold text-[#111318]">
                              {formatVenueDistance(option.distanceKm)}
                            </span>
                          </div>
                          <div>
                            <span className="block text-[10px] uppercase tracking-wide text-[#717889]">
                              Capacity
                            </span>
                            <span className="text-xs font-bold text-[#111318]">
                              {option.totalSlots} slots
                            </span>
                          </div>
                          <div>
                            <span className="block text-[10px] uppercase tracking-wide text-[#717889]">
                              Available
                            </span>
                            <span className={`text-xs font-bold ${option.availableSlots ? 'text-emerald-700' : 'text-rose-600'}`}>
                              {option.availableSlots} slots
                            </span>
                          </div>
                        </div>
                        <p className="mt-2 text-xs font-bold text-[#111318]">
                          ₹{option.location.pricePerHour}/hr
                        </p>
                      </button>
                      {selected && option.availableSlots > 0 && (
                        <button
                          type="button"
                          onClick={() => continueToSlots(option)}
                          className="mt-3 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-700 px-4 py-2.5 text-xs font-bold text-white transition hover:bg-emerald-800"
                        >
                          Choose this zone <ArrowRight className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </motion.article>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      </div>
    </DriverShell>
  );
};
