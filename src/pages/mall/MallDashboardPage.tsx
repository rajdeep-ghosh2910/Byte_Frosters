import React, { useState } from 'react';
import { Building2, Cctv, IndianRupee, LayoutGrid } from 'lucide-react';
import { PortalNavItem, RolePortalShell } from '../../components/shared/RolePortalShell';
import { SlotMap } from '../../components/shared/SlotMap';
import { useParkViewStore } from '../../store/useParkViewStore';

export const MALL_NAV: PortalNavItem[] = [
  { to: '/mall', label: 'Occupancy & Rates', icon: LayoutGrid, end: true },
  { to: '/mall/cameras', label: 'CCTV & Mapping', icon: Cctv },
];

/**
 * 5c. MALL DASHBOARD & PRICING SETUP
 * Design movement: Clean Minimalism with data-dense, well-spaced bento tiles (#2563EB).
 */
export const MallDashboardPage: React.FC = () => {
  const locations = useParkViewStore((s) => s.locations);
  const mallCameras = useParkViewStore((s) => s.mallCameras);
  const updateMallPricing = useParkViewStore((s) => s.updateMallPricing);

  // Rule: Mall owners only see their mall facilities (never govt zones)
  const mallLocations = locations.filter((l) => l.category === 'mall');
  const [selectedMallId, setSelectedMallId] = useState(
    mallLocations[0]?.id ?? 'quest-mall'
  );
  const currentMall =
    mallLocations.find((m) => m.id === selectedMallId) ?? mallLocations[0];

  const [activeZoneId, setActiveZoneId] = useState(
    currentMall?.zones[0]?.id ?? ''
  );
  const [baseRate, setBaseRate] = useState(currentMall?.pricePerHour ?? 60);
  const [peakMult, setPeakMult] = useState(currentMall?.peakMultiplier ?? 1.25);

  if (!currentMall) return null;

  const activeZone =
    currentMall.zones.find((z) => z.id === activeZoneId) ??
    currentMall.zones[0];
  const occupiedCount = currentMall.totalSpots - currentMall.availableSpots;
  const occupancyPct = Math.round(
    (occupiedCount / Math.max(1, currentMall.totalSpots)) * 100
  );

  const handleSaveRates = (e: React.FormEvent) => {
    e.preventDefault();
    updateMallPricing(currentMall.id, baseRate, peakMult);
  };

  return (
    <RolePortalShell
      roleLabel="Mall / Facility"
      accentClass="bg-blue-100 text-[#1D4ED8]"
      navItems={MALL_NAV}
    >
      <div className="mx-auto max-w-6xl px-4 py-6 sm:px-6 lg:px-8">
        <header className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="font-mono-tabular text-xs font-bold uppercase tracking-[0.16em] text-[#2563EB]">
              Facility Operations • Clean Minimalism
            </p>
            <h1 className="mt-1 font-display text-2xl font-extrabold text-[#111318] sm:text-3xl">
              {currentMall.name}
            </h1>
          </div>

          <select
            value={currentMall.id}
            onChange={(e) => {
              const next = mallLocations.find((m) => m.id === e.target.value);
              setSelectedMallId(e.target.value);
              if (next) {
                setActiveZoneId(next.zones[0]?.id ?? '');
                setBaseRate(next.pricePerHour);
                setPeakMult(next.peakMultiplier ?? 1.25);
              }
            }}
            className="rounded-xl border border-black/15 bg-white px-3.5 py-2 text-xs font-bold"
          >
            {mallLocations.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name}
              </option>
            ))}
          </select>
        </header>

        {/* Data-Dense Bento Tiles */}
        <section className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-2xl border border-black/8 bg-white p-5">
            <span className="text-xs font-semibold text-[#717889]">
              Live Occupancy
            </span>
            <p className="mt-2 font-mono-tabular text-3xl font-bold text-[#111318]">
              {occupancyPct}%
            </p>
            <p className="mt-1 text-xs text-[#4B5262]">
              {occupiedCount} of {currentMall.totalSpots} bays filled
            </p>
          </div>

          <div className="rounded-2xl border border-black/8 bg-white p-5">
            <span className="text-xs font-semibold text-[#717889]">
              Available Bays
            </span>
            <p className="mt-2 font-mono-tabular text-3xl font-bold text-emerald-700">
              {currentMall.availableSpots}
            </p>
            <p className="mt-1 text-xs text-[#4B5262]">Synced to Driver Map</p>
          </div>

          <div className="rounded-2xl border border-black/8 bg-white p-5">
            <span className="text-xs font-semibold text-[#717889]">
              Active CCTV Feeds
            </span>
            <p className="mt-2 font-mono-tabular text-3xl font-bold text-[#2563EB]">
              {mallCameras.filter((c) => c.status === 'online').length}/
              {mallCameras.length}
            </p>
            <p className="mt-1 text-xs text-[#4B5262]">ANPR &amp; bay vision</p>
          </div>

          <div className="rounded-2xl border border-black/8 bg-white p-5">
            <span className="text-xs font-semibold text-[#717889]">
              Effective Peak Rate
            </span>
            <p className="mt-2 font-mono-tabular text-3xl font-bold text-[#111318]">
              ₹{Math.round(baseRate * peakMult)}
              <span className="text-sm font-normal text-[#717889]">/hr</span>
            </p>
            <p className="mt-1 text-xs text-[#4B5262]">Min 1 hr prepaid</p>
          </div>
        </section>

        {/* Pricing Setup + Reusable SlotMap */}
        <section className="mt-6 grid gap-6 lg:grid-cols-12">
          <form
            onSubmit={handleSaveRates}
            className="rounded-3xl border border-black/8 bg-white p-6 lg:col-span-4"
          >
            <div className="flex items-center gap-2 border-b border-black/8 pb-3">
              <IndianRupee className="h-4 w-4 text-[#2563EB]" />
              <h2 className="font-display text-lg font-bold text-[#111318]">
                Pricing Setup
              </h2>
            </div>

            <div className="mt-4 space-y-4">
              <div>
                <label className="text-xs font-semibold text-[#4B5262]">
                  Base Hourly Rate (₹/hr)
                </label>
                <input
                  type="number"
                  min={20}
                  max={300}
                  value={baseRate}
                  onChange={(e) => setBaseRate(Number(e.target.value))}
                  className="font-mono-tabular mt-1.5 w-full rounded-xl border border-black/15 bg-[#F6F5F1] px-3.5 py-2.5 text-sm font-bold"
                />
              </div>

              <div>
                <label className="text-xs font-semibold text-[#4B5262]">
                  Minimum Prepayment
                </label>
                <div className="mt-1.5 flex items-center justify-between rounded-xl bg-[#F6F5F1] px-3.5 py-2.5 text-xs font-semibold text-[#4B5262]">
                  <span>1 Hour Fixed Rule</span>
                  <span className="font-mono-tabular font-bold text-[#111318]">
                    ₹{baseRate}.00
                  </span>
                </div>
              </div>

              <div>
                <div className="flex justify-between text-xs font-semibold text-[#4B5262]">
                  <span>Weekend / Peak Multiplier</span>
                  <span className="font-mono-tabular text-[#2563EB]">
                    {peakMult}x
                  </span>
                </div>
                <input
                  type="range"
                  min={1}
                  max={2}
                  step={0.05}
                  value={peakMult}
                  onChange={(e) => setPeakMult(Number(e.target.value))}
                  className="mt-2 w-full accent-[#2563EB]"
                />
              </div>

              <button
                type="submit"
                className="inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-[#2563EB] py-3 text-sm font-bold text-white shadow-sm hover:bg-[#1D4ED8]"
              >
                <Building2 className="h-4 w-4" /> Apply Rate Card
              </button>
            </div>
          </form>

          <div className="lg:col-span-8">
            <SlotMap
              zones={currentMall.zones}
              activeZoneId={activeZone.id}
              onZoneChange={setActiveZoneId}
              selectedSlotId={null}
              mode="mall"
              readOnly
            />
          </div>
        </section>
      </div>
    </RolePortalShell>
  );
};
