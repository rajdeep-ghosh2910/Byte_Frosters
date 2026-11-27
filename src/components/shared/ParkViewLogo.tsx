import React from 'react';

interface ParkViewLogoProps {
  size?: 'sm' | 'md' | 'lg';
  tone?: 'dark' | 'light';
  showWordmark?: boolean;
}

/**
 * Unifying ParkView geometric mark: a 3x3 parking-bay grid
 * where the center-right bays resolve into a crisp "P" slot pin.
 */
export const ParkViewLogo: React.FC<ParkViewLogoProps> = ({
  size = 'md',
  tone = 'dark',
  showWordmark = true,
}) => {
  const dims =
    size === 'sm' ? 'h-8 w-8' : size === 'lg' ? 'h-12 w-12' : 'h-9 w-9';
  const textSize =
    size === 'sm' ? 'text-lg' : size === 'lg' ? 'text-2xl' : 'text-xl';

  return (
    <div className="inline-flex items-center gap-2.5 select-none">
      <div
        className={`${dims} relative grid grid-cols-3 grid-rows-3 gap-0.5 rounded-xl p-1.5 ${
          tone === 'light'
            ? 'bg-white/15 border border-white/25'
            : 'bg-[#0E1116] border border-black/10 shadow-sm'
        }`}
        aria-hidden="true"
      >
        {/* Top row */}
        <span className="rounded-[2px] bg-[#0D9488]" />
        <span className="rounded-[2px] bg-[#0D9488]" />
        <span className="rounded-[2px] bg-[#14B8A6]" />
        {/* Middle row */}
        <span className="rounded-[2px] bg-[#0D9488]" />
        <span className="rounded-[2px] bg-white/15" />
        <span className="rounded-[2px] bg-[#0D9488]" />
        {/* Bottom row */}
        <span className="rounded-[2px] bg-[#0D9488]" />
        <span className="rounded-[2px] bg-white/10" />
        <span className="rounded-[2px] bg-amber-400" />
      </div>

      {showWordmark && (
        <span
          className={`font-display font-extrabold tracking-tight ${textSize} ${
            tone === 'light' ? 'text-white' : 'text-[#111318]'
          }`}
        >
          Park<span className="text-[#0D9488]">View</span>
        </span>
      )}
    </div>
  );
};
