import React, { useState } from 'react';
import { RolePortalShell } from '../../components/shared/RolePortalShell';
import { SlotMap } from '../../components/shared/SlotMap';
import { ORGANIZER_NAV } from './OrganizerDashboardPage';
import { useParkViewStore } from '../../store/useParkViewStore';

/**
 * 4d & 4e. SLOT LAYOUT EDITOR + LIVE EVENT MONITOR
 * Reuses the exact SlotMap component so organizers see what drivers see.
 */
export const OrganizerEditorMonitorPage: React.FC = () => {
  const locations = useParkViewStore((s) => s.locations);
  const organizerEvents = useParkViewStore((s) => s.organizerEvents);
  const toggleSlotBlocked = useParkViewStore((s) => s.toggleSlotBlocked);

  // Rule: Organizers only see event locations (never govt zones)
  const eventLocations = locations.filter((l) => l.category === 'event');
  const [selectedLocId, setSelectedLocId] = useState(
    eventLocations[0]?.id ?? ''
  );
  const [mode, setMode] = useState<'monitor' | 'edit'>('monitor');

  const currentLoc =
    eventLocations.find((l) => l.id === selectedLocId) ?? eventLocations[0];
  const [activeZoneId, setActiveZoneId] = useState(
    currentLoc?.zones[0]?.id ?? ''
  );

  if (!currentLoc) return null;

  const activeZone =
    currentLoc.zones.find((z) => z.id === activeZoneId) ?? currentLoc.zones[0];
  const takenOrHeld = activeZone.slots.filter(
    (s) => s.status === 'taken' || s.status === 'held'
  ).length;
  const estHourlyRunRate = takenOrHeld * currentLoc.pricePerHour;
  const matchedEvent = organizerEvents.find(
    (e) => e.locationId === currentLoc.id
  );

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
              Live Event Monitor &amp; Driver Preview
            </p>
            <h1 className="mt-1 font-display text-2xl font-extrabold text-[#111318] sm:text-3xl">
              {currentLoc.name}
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={currentLoc.id}
              onChange={(e) => {
                const next = eventLocations.find((l) => l.id === e.target.value);
                setSelectedLocId(e.target.value);
                if (next?.zones[0]) setActiveZoneId(next.zones[0].id);
              }}
              className="rounded-xl border border-black/15 bg-white px-3 py-2 text-xs font-bold"
            >
              {eventLocations.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.name}
                </option>
              ))}
            </select>

            <div className="inline-flex rounded-xl border border-black/10 bg-white p-1">
              <button
                type="button"
                onClick={() => setMode('monitor')}
                className={`rounded-lg px-3 py-1.5 text-xs font-bold ${
                  mode === 'monitor'
                    ? 'bg-[#111318] text-white'
                    : 'text-[#4B5262]'
                }`}
              >
                Live Monitor
              </button>
              <button
                type="button"
                onClick={() => setMode('edit')}
                className={`rounded-lg px-3 py-1.5 text-xs font-bold ${
                  mode === 'edit'
                    ? 'bg-[#EA580C] text-white'
                    : 'text-[#4B5262]'
                }`}
              >
                Edit Blocked Bays
              </button>
            </div>
          </div>
        </header>

        {/* Live Telemetry Strip */}
        <div className="mt-5 grid grid-cols-2 gap-4 sm:grid-cols-4">
          <div className="rounded-2xl border border-black/8 bg-white p-4">
            <span className="text-[11px] font-semibold uppercase text-[#717889]">
              Active / Held Bays
            </span>
            <p className="mt-1 font-mono-tabular text-2xl font-bold text-[#111318]">
              {takenOrHeld}/{activeZone.slots.length}
            </p>
          </div>
          <div className="rounded-2xl border border-black/8 bg-white p-4">
            <span className="text-[11px] font-semibold uppercase text-[#717889]">
              Current Run Rate
            </span>
            <p className="mt-1 font-mono-tabular text-2xl font-bold text-[#EA580C]">
              ₹{estHourlyRunRate}/hr
            </p>
          </div>
          <div className="rounded-2xl border border-black/8 bg-white p-4">
            <span className="text-[11px] font-semibold uppercase text-[#717889]">
              Available Now
            </span>
            <p className="mt-1 font-mono-tabular text-2xl font-bold text-emerald-700">
              {currentLoc.availableSpots}
            </p>
          </div>
          <div className="rounded-2xl border border-black/8 bg-white p-4">
            <span className="text-[11px] font-semibold uppercase text-[#717889]">
              Today&apos;s Revenue
            </span>
            <p className="mt-1 font-mono-tabular text-2xl font-bold text-[#111318]">
              ₹{(matchedEvent?.earningsToday ?? 5400).toLocaleString('en-IN')}
            </p>
          </div>
        </div>

        {mode === 'edit' && (
          <p className="mt-4 rounded-2xl bg-orange-50 px-4 py-2.5 text-xs font-semibold text-[#C2410C]">
            Edit Mode: Click any available bay below to toggle it between Open
            and Blocked (Not Bookable).
          </p>
        )}

        <div className="mt-5">
          <SlotMap
            zones={currentLoc.zones}
            activeZoneId={activeZone.id}
            onZoneChange={setActiveZoneId}
            selectedSlotId={null}
            mode="organizer"
            readOnly={mode === 'monitor'}
            onSelectSlot={(slot) => {
              if (mode === 'edit') {
                toggleSlotBlocked(currentLoc.id, activeZone.id, slot.id);
              }
            }}
          />
        </div>
      </div>
    </RolePortalShell>
  );
};
