import React, { useState } from 'react';
import { Landmark, MapPin, PlusCircle, ShieldCheck } from 'lucide-react';
import { PortalNavItem, RolePortalShell } from '../../components/shared/RolePortalShell';
import { CameraOverlay, HudBox } from '../../components/shared/CameraOverlay';
import { StatusBadge } from '../../components/shared/StatusBadge';
import { useParkViewStore } from '../../store/useParkViewStore';

const GOVT_NAV: PortalNavItem[] = [
  { to: '/government', label: 'Traffic & Zones', icon: Landmark, end: true },
];

const SIGNAL_CURB_BOXES: HudBox[] = [
  {
    id: 'curb-1',
    label: 'CURB STRIP A • CLEAR 110m',
    x: 8,
    y: 58,
    w: 58,
    h: 22,
    status: 'curb_candidate',
  },
  {
    id: 'flow-1',
    label: 'LANE 1 • MOVING',
    x: 16,
    y: 22,
    w: 22,
    h: 18,
    status: 'free',
  },
];

/**
 * 6. GOVERNMENT (TRAFFIC AUTHORITY) EXPERIENCE
 * Design movement: Minimalist & Formal, restrained palette, high clarity.
 * Enforces rule: Govt Parking Zones are visible to DRIVERS ONLY.
 */
export const GovernmentPortalPage: React.FC = () => {
  const trafficCams = useParkViewStore((s) => s.trafficCams);
  const locations = useParkViewStore((s) => s.locations);
  const publishGovtZone = useParkViewStore((s) => s.publishGovtZone);

  const [selectedCamId, setSelectedCamId] = useState(
    trafficCams[0]?.id ?? ''
  );
  const activeCam =
    trafficCams.find((c) => c.id === selectedCamId) ?? trafficCams[0];

  const [zoneName, setZoneName] = useState('Gariahat Flyover North Bay');
  const [neighborhood, setNeighborhood] = useState('Gariahat / Rashbehari');
  const [capacity, setCapacity] = useState(14);
  const [rate, setRate] = useState(35);
  const [hours, setHours] = useState('07:00 AM – 10:30 PM');

  const govtZones = locations.filter((l) => l.category === 'govt');

  const handlePublish = (e: React.FormEvent) => {
    e.preventDefault();
    if (!zoneName.trim()) return;
    publishGovtZone({
      name: zoneName,
      neighborhood,
      capacity,
      pricePerHour: rate,
      openHours: hours,
      coordinates: activeCam?.coordinates ?? {
        x: 56,
        y: 66,
        lat: 22.5186,
        lng: 88.3654,
      },
    });
  };

  return (
    <RolePortalShell
      roleLabel="Traffic Authority Portal"
      accentClass="bg-slate-900 text-amber-300"
      navItems={GOVT_NAV}
      formal
    >
      <div className="mx-auto max-w-6xl px-4 py-6 sm:px-6 lg:px-8">
        <header className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-300 pb-4">
          <div>
            <p className="font-mono-tabular text-xs font-bold uppercase tracking-[0.16em] text-slate-600">
              Kolkata Traffic Police • Municipal Curb Control
            </p>
            <h1 className="mt-1 font-display text-2xl font-extrabold text-slate-900 sm:text-3xl">
              Signal CCTV &amp; Roadside Parking Zones
            </h1>
          </div>
          <StatusBadge variant="drivers_only" />
        </header>

        {/* 6b. Signal CCTV List + Neo-Brutalist Feed Viewer */}
        <section className="mt-6 grid gap-6 lg:grid-cols-12">
          <div className="space-y-3 lg:col-span-4">
            <h2 className="text-xs font-bold uppercase tracking-wider text-slate-600">
              Traffic-Signal Junctions
            </h2>
            {trafficCams.map((cam) => {
              const active = cam.id === activeCam?.id;
              return (
                <button
                  key={cam.id}
                  type="button"
                  onClick={() => {
                    setSelectedCamId(cam.id);
                    setZoneName(`${cam.corridor} — Regulated Curb`);
                    setNeighborhood(cam.corridor);
                    setCapacity(cam.estimatedCurbCapacity);
                  }}
                  className={`w-full rounded-xl border p-4 text-left transition ${
                    active
                      ? 'border-slate-900 bg-white shadow-sm'
                      : 'border-slate-300 bg-white/70 hover:bg-white'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="font-mono-tabular text-xs font-bold text-slate-900">
                      {cam.rtspRef}
                    </span>
                    <span className="rounded bg-emerald-100 px-2 py-0.5 font-mono-tabular text-[10px] font-bold text-emerald-800">
                      ONLINE
                    </span>
                  </div>
                  <p className="mt-1 font-display text-sm font-bold text-slate-900">
                    {cam.junction}
                  </p>
                  <p className="mt-1 text-xs text-slate-600">
                    Candidate: {cam.curbCandidateLabel}
                  </p>
                </button>
              );
            })}
          </div>

          <div className="lg:col-span-8">
            <CameraOverlay
              cameraLabel={`${activeCam?.rtspRef ?? 'KTP'} • ${
                activeCam?.junction ?? ''
              }`}
              timestamp="ROADSIDE CURB OVERLAY"
              boxes={SIGNAL_CURB_BOXES}
              footerText={`Amber overlay marks clear roadside strip (${activeCam?.estimatedCurbCapacity} bays est.) eligible for Driver-only publication.`}
            />
          </div>
        </section>

        {/* 6c & 6d. Create Govt Parking Zone + Published Zones (Visible to: Drivers) */}
        <section className="mt-8 grid gap-6 lg:grid-cols-12">
          <form
            onSubmit={handlePublish}
            className="rounded-2xl border border-slate-300 bg-white p-6 lg:col-span-6"
          >
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h2 className="font-display text-lg font-bold text-slate-900">
                Create Govt Parking Zone
              </h2>
              <StatusBadge variant="drivers_only" />
            </div>

            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label className="text-xs font-semibold text-slate-700">
                  Zone Name
                </label>
                <input
                  type="text"
                  value={zoneName}
                  onChange={(e) => setZoneName(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-sm"
                  required
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-slate-700">
                  Corridor / Area
                </label>
                <input
                  type="text"
                  value={neighborhood}
                  onChange={(e) => setNeighborhood(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-slate-700">
                  Operating Hours
                </label>
                <input
                  type="text"
                  value={hours}
                  onChange={(e) => setHours(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-slate-700">
                  Capacity (Bays)
                </label>
                <input
                  type="number"
                  min={4}
                  max={40}
                  value={capacity}
                  onChange={(e) => setCapacity(Number(e.target.value))}
                  className="font-mono-tabular mt-1 w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-sm font-bold"
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-slate-700">
                  Flat Govt Rate (₹/hr)
                </label>
                <input
                  type="number"
                  min={10}
                  max={150}
                  value={rate}
                  onChange={(e) => setRate(Number(e.target.value))}
                  className="font-mono-tabular mt-1 w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-sm font-bold"
                />
              </div>
            </div>

            <div className="mt-4 flex items-center gap-2 rounded-lg bg-slate-100 px-3 py-2 text-xs text-slate-700">
              <ShieldCheck className="h-4 w-4 text-amber-700" />
              <span>
                Published zones appear on the <strong>Driver</strong> map only —
                hidden from Organizers and Malls.
              </span>
            </div>

            <button
              type="submit"
              className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-slate-900 py-3 text-sm font-bold text-white hover:bg-slate-800"
            >
              <PlusCircle className="h-4 w-4" /> Publish Govt Zone
            </button>
          </form>

          {/* Active Govt Zones */}
          <div className="space-y-3 lg:col-span-6">
            <h2 className="text-xs font-bold uppercase tracking-wider text-slate-600">
              Published Govt Zones ({govtZones.length})
            </h2>
            {govtZones.map((gz) => (
              <div
                key={gz.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-300 bg-white p-4"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="font-display text-base font-bold text-slate-900">
                      {gz.name}
                    </h3>
                    <StatusBadge variant="drivers_only" />
                  </div>
                  <p className="mt-1 flex items-center gap-1 text-xs text-slate-600">
                    <MapPin className="h-3.5 w-3.5" />
                    {gz.neighborhood} • {gz.openHours}
                  </p>
                </div>
                <div className="text-right font-mono-tabular">
                  <span className="text-base font-bold text-slate-900">
                    ₹{gz.pricePerHour}/hr
                  </span>
                  <span className="block text-xs text-slate-600">
                    {gz.availableSpots}/{gz.totalSpots} bays open
                  </span>
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>
    </RolePortalShell>
  );
};
