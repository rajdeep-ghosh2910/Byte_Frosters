import React from 'react';

export interface HudBox {
  id: string;
  label: string;
  x: number; // %
  y: number; // %
  w: number; // %
  h: number; // %
  status: 'car' | 'free' | 'occupied' | 'curb_candidate';
}

interface CameraOverlayProps {
  cameraLabel: string;
  timestamp?: string;
  boxes: HudBox[];
  showDetections?: boolean;
  onBoxClick?: (box: HudBox) => void;
  footerText?: string;
  children?: React.ReactNode;
}

/**
 * Reusable Neo-Brutalist HUD camera viewer (simulated feed + detection overlays).
 * Used across Organizer Space Capture, Mall CCTV Viewer, and Govt Traffic Signal CCTV.
 * // BACKEND LATER: Replace simulated canvas with WebRTC / HLS stream & CV inference.
 */
export const CameraOverlay: React.FC<CameraOverlayProps> = ({
  cameraLabel,
  timestamp = 'LIVE SIM • 24 FPS',
  boxes,
  showDetections = true,
  onBoxClick,
  footerText,
  children,
}) => {
  return (
    <div className="relative overflow-hidden rounded-2xl border-2 border-[#111318] bg-[#0B0E14] text-white shadow-xl">
      {/* Top Neo-Brutalist HUD Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/15 bg-[#121620] px-4 py-2.5 font-mono-tabular text-xs">
        <div className="flex items-center gap-2">
          <span className="h-2.5 w-2.5 rounded-full bg-rose-500 animate-pulse" />
          <span className="font-bold tracking-wide text-white">{cameraLabel}</span>
        </div>
        <span className="text-[11px] font-semibold text-emerald-400">
          {timestamp}
        </span>
      </div>

      {/* Simulated Asphalt / Parking Lot Camera Scene */}
      <div className="relative aspect-[16/9] w-full overflow-hidden bg-gradient-to-br from-[#19202C] via-[#121722] to-[#0D1017]">
        {/* Perspective ground grid */}
        <svg
          viewBox="0 0 100 56"
          preserveAspectRatio="none"
          className="absolute inset-0 h-full w-full opacity-25"
          aria-hidden="true"
        >
          <path
            d="M0,14 L100,14 M0,28 L100,28 M0,42 L100,42 M20,0 L20,56 M40,0 L40,56 M60,0 L60,56 M80,0 L80,56"
            stroke="#94A3B8"
            strokeWidth="0.3"
            strokeDasharray="1.5 1.5"
          />
        </svg>

        {/* Corner HUD brackets */}
        <div className="pointer-events-none absolute inset-3 border border-white/10" />

        {/* Detection / Slot Overlay Boxes */}
        {showDetections &&
          boxes.map((b) => {
            const tone =
              b.status === 'free'
                ? 'border-emerald-400 bg-emerald-400/15 text-emerald-300'
                : b.status === 'occupied' || b.status === 'car'
                ? 'border-rose-400 bg-rose-500/20 text-rose-200'
                : 'border-amber-400 bg-amber-400/15 text-amber-200';

            return (
              <button
                key={b.id}
                type="button"
                onClick={() => onBoxClick?.(b)}
                style={{
                  left: `${b.x}%`,
                  top: `${b.y}%`,
                  width: `${b.w}%`,
                  height: `${b.h}%`,
                }}
                className={`absolute flex flex-col justify-between border-2 p-1 text-left font-mono-tabular text-[10px] font-bold transition hover:brightness-125 ${tone}`}
              >
                <span className="inline-block bg-black/70 px-1 py-0.5 leading-none">
                  {b.label}
                </span>
              </button>
            );
          })}

        {children}
      </div>

      {footerText && (
        <div className="border-t border-white/15 bg-[#121620] px-4 py-2 font-mono-tabular text-[11px] text-slate-300">
          {footerText}
        </div>
      )}
    </div>
  );
};
