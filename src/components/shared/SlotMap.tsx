import React, { useState } from 'react';
import { motion } from 'framer-motion';
import {
  Accessibility,
  ArrowDownRight,
  ArrowUpRight,
  Ban,
  CarFront,
  Maximize2,
  Zap,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { ParkingSlot, ParkingZoneFloor } from '../../types/parking';

interface SlotMapProps {
  zones: ParkingZoneFloor[];
  activeZoneId: string;
  onZoneChange: (zoneId: string) => void;
  selectedSlotId: string | null;
  onSelectSlot?: (slot: ParkingSlot) => void;
  mode?: 'driver' | 'organizer' | 'mall';
  readOnly?: boolean;
}

/**
 * Reusable BookMyShow-style top-down parking slot map.
 * Uses tactile Skeuomorphic/Neumorphic bays so tapping a slot feels physical.
 * Shared across Driver, Event Organizer, and Mall Facility views.
 */
export const SlotMap: React.FC<SlotMapProps> = ({
  zones,
  activeZoneId,
  onZoneChange,
  selectedSlotId,
  onSelectSlot,
  mode = 'driver',
  readOnly = false,
}) => {
  const [zoom, setZoom] = useState(1);

  const activeZone = zones.find((z) => z.id === activeZoneId) ?? zones[0];
  if (!activeZone) return null;

  // Group slots by row index for aisle rendering
  const rows: ParkingSlot[][] = [];
  for (let r = 0; r < activeZone.rows; r++) {
    rows.push(
      activeZone.slots
        .filter((s) => s.row === r)
        .sort((a, b) => a.col - b.col)
    );
  }

  const counts = {
    available: activeZone.slots.filter((s) => s.status === 'available').length,
    held: activeZone.slots.filter((s) => s.status === 'held').length,
    taken: activeZone.slots.filter((s) => s.status === 'taken').length,
  };

  return (
    <div className="space-y-4">
      {/* Zone / Floor Switcher & Zoom Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2" role="tablist" aria-label="Parking Floors or Zones">
          {zones.map((z) => {
            const isActive = z.id === activeZone.id;
            return (
              <button
                key={z.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => onZoneChange(z.id)}
                className={`rounded-2xl px-4 py-2 text-xs font-bold tracking-wide transition-all ${
                  isActive
                    ? 'bg-[#111318] text-white shadow-md'
                    : 'bg-white text-[#4B5262] border border-black/10 hover:bg-[#ECEAE3]'
                }`}
              >
                {z.shortLabel}
              </button>
            );
          })}
        </div>

        {/* Zoom Controls (handy on mobile & dense lots) */}
        <div className="inline-flex items-center gap-1 rounded-2xl border border-black/10 bg-white p-1">
          <button
            type="button"
            onClick={() => setZoom((z) => Math.max(0.8, Number((z - 0.15).toFixed(2))))}
            className="rounded-xl p-1.5 text-[#4B5262] hover:bg-[#F6F5F1]"
            aria-label="Zoom out map"
          >
            <ZoomOut className="h-4 w-4" />
          </button>
          <span className="font-mono-tabular px-2 text-xs font-semibold text-[#111318]">
            {Math.round(zoom * 100)}%
          </span>
          <button
            type="button"
            onClick={() => setZoom((z) => Math.min(1.35, Number((z + 0.15).toFixed(2))))}
            className="rounded-xl p-1.5 text-[#4B5262] hover:bg-[#F6F5F1]"
            aria-label="Zoom in map"
          >
            <ZoomIn className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => setZoom(1)}
            className="rounded-xl p-1.5 text-[#4B5262] hover:bg-[#F6F5F1]"
            aria-label="Reset zoom"
          >
            <Maximize2 className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Legend */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-black/8 bg-white px-4 py-2.5 text-xs">
        <div className="flex flex-wrap items-center gap-4">
          <span className="inline-flex items-center gap-1.5 font-medium text-[#111318]">
            <span className="h-3 w-3 rounded-[4px] border border-emerald-500 bg-white shadow-xs" />
            Available ({counts.available})
          </span>
          <span className="inline-flex items-center gap-1.5 font-medium text-[#4B5262]">
            <span className="h-3 w-3 rounded-[4px] border border-amber-600 bg-amber-200" />
            Held ({counts.held})
          </span>
          <span className="inline-flex items-center gap-1.5 font-medium text-[#4B5262]">
            <span className="h-3 w-3 rounded-[4px] border border-slate-500 bg-slate-400" />
            Occupied ({counts.taken})
          </span>
          <span className="inline-flex items-center gap-1.5 font-medium text-[#4B5262]">
            <span className="h-3 w-3 rounded-[4px] border border-dashed border-slate-400 bg-slate-200" />
            Blocked
          </span>
          {mode === 'driver' && (
            <span className="inline-flex items-center gap-1.5 font-semibold text-emerald-800">
              <span className="h-3 w-3 rounded-[4px] bg-emerald-700" />
              Your Selection
            </span>
          )}
        </div>
        <span className="text-[11px] font-medium text-[#717889]">
          {activeZone.label}
        </span>
      </div>

      {/* Scrollable / Pannable Tactile Parking Lot Surface */}
      <div className="relative overflow-auto rounded-[28px] border border-black/8 bg-[#ECEDE7] p-4 shadow-inner sm:p-7">
        <div
          className="mx-auto min-w-[600px] origin-top-left transition-transform duration-200"
          style={{ transform: `scale(${zoom})` }}
        >
          {/* Entry Marker */}
          <div className="mb-4 flex items-center justify-between">
            <div className="inline-flex items-center gap-2 rounded-xl bg-[#111318] px-3 py-1.5 text-xs font-bold text-emerald-400 shadow-sm">
              <ArrowDownRight className="h-4 w-4" />
              <span>ENTRY: {activeZone.entryLabel}</span>
            </div>
            <div className="text-[11px] font-mono-tabular uppercase tracking-widest text-[#717889]">
              Top-Down Deck View
            </div>
          </div>

          {/* Slot Rows + Driving Aisles */}
          <div className="space-y-3">
            {rows.map((rowSlots, rowIdx) => (
              <React.Fragment key={rowIdx}>
                <div
                  className="grid gap-2.5 sm:gap-3"
                  style={{
                    gridTemplateColumns: `repeat(${activeZone.cols}, minmax(0, 1fr))`,
                  }}
                >
                  {rowSlots.map((slot) => {
                    const isSelected = selectedSlotId === slot.id;
                    const isSelectable =
                      !readOnly && slot.status === 'available';

                    const tactileClass = isSelected
                      ? 'slot-tactile-selected'
                      : slot.status === 'available'
                      ? 'slot-tactile-available'
                      : slot.status === 'held'
                      ? 'slot-tactile-held'
                      : slot.status === 'taken'
                      ? 'slot-tactile-taken'
                      : 'slot-tactile-blocked';

                    return (
                      <motion.button
                        key={slot.id}
                        type="button"
                        whileTap={isSelectable ? { scale: 0.96 } : undefined}
                        disabled={!isSelectable && !isSelected && readOnly}
                        onClick={() => {
                          if (!readOnly && (slot.status === 'available' || isSelected)) {
                            onSelectSlot?.(slot);
                          }
                        }}
                        aria-label={`Slot ${slot.id}, ${
                          isSelected ? 'Selected by you' : slot.status
                        }${slot.size !== 'standard' ? `, ${slot.size}` : ''}`}
                        aria-pressed={isSelected}
                        className={`group relative flex h-24 flex-col items-center justify-between rounded-2xl p-2.5 text-center transition-all focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700 ${tactileClass} ${
                          isSelectable || isSelected
                            ? 'cursor-pointer'
                            : 'cursor-not-allowed opacity-90'
                        }`}
                      >
                        {/* Top Bay ID */}
                        <span
                          className={`font-mono-tabular text-xs font-bold tracking-tight ${
                            isSelected ? 'text-white' : 'text-[#111318]'
                          }`}
                        >
                          {slot.id}
                        </span>

                        {/* Center Visual Indicator */}
                        <div className="flex items-center justify-center">
                          {slot.status === 'taken' ? (
                            <CarFront className="h-5 w-5 opacity-75" />
                          ) : slot.status === 'blocked' ? (
                            <Ban className="h-4 w-4 opacity-70" />
                          ) : slot.size === 'ev' ? (
                            <Zap
                              className={`h-4 w-4 ${
                                isSelected ? 'text-amber-200' : 'text-emerald-600'
                              }`}
                            />
                          ) : slot.size === 'accessible' ? (
                            <Accessibility
                              className={`h-4 w-4 ${
                                isSelected ? 'text-white' : 'text-blue-600'
                              }`}
                            />
                          ) : (
                            <span
                              className={`h-1.5 w-6 rounded-full ${
                                isSelected
                                  ? 'bg-white/60'
                                  : slot.status === 'held'
                                  ? 'bg-amber-600/40'
                                  : 'bg-emerald-500/30'
                              }`}
                            />
                          )}
                        </div>

                        {/* Bottom micro label */}
                        <span
                          className={`text-[10px] font-semibold uppercase tracking-wider ${
                            isSelected
                              ? 'text-emerald-50'
                              : slot.status === 'held'
                              ? 'text-amber-900'
                              : slot.status === 'taken'
                              ? 'text-slate-700'
                              : 'text-[#717889]'
                          }`}
                        >
                          {isSelected
                            ? 'Picked'
                            : slot.status === 'held'
                            ? 'Held'
                            : slot.status === 'taken'
                            ? 'Full'
                            : slot.status === 'blocked'
                            ? 'Closed'
                            : slot.size === 'ev'
                            ? 'EV'
                            : 'Open'}
                        </span>
                      </motion.button>
                    );
                  })}
                </div>

                {/* Driving Aisle */}
                {activeZone.aisleAfterRows.includes(rowIdx) && (
                  <div className="relative my-3 flex h-10 items-center justify-between rounded-xl border-y border-dashed border-slate-400/50 bg-[#D7D4CB] px-4">
                    <span className="font-mono-tabular text-[10px] font-bold uppercase tracking-[0.22em] text-slate-600">
                      ← Driving Lane →
                    </span>
                    <span className="font-mono-tabular text-[10px] font-semibold text-slate-600">
                      ONE-WAY AISLE
                    </span>
                    <span className="font-mono-tabular text-[10px] font-bold uppercase tracking-[0.22em] text-slate-600">
                      ← Driving Lane →
                    </span>
                  </div>
                )}
              </React.Fragment>
            ))}
          </div>

          {/* Exit Marker */}
          <div className="mt-4 flex items-center justify-end">
            <div className="inline-flex items-center gap-2 rounded-xl bg-[#111318] px-3 py-1.5 text-xs font-bold text-amber-300 shadow-sm">
              <span>EXIT: {activeZone.exitLabel}</span>
              <ArrowUpRight className="h-4 w-4" />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
