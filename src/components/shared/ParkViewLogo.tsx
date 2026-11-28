import React from 'react';

interface ParkViewLogoProps {
  size?: 'sm' | 'md' | 'lg';
  tone?: 'dark' | 'light';
  showWordmark?: boolean;
}

/**
 * Unifying ParkView geometric mark: a 3x3 parking-bay grid in crisp emerald & white
 * where the center-right bays resolve into a stylized "P" slot pin.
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
            ? 'border border-white/25 bg-white/15'
            : 'border border-emerald-700/20 bg-emerald-950 shadow-sm'
        }`}
        aria-hidden="true"
      >
        {/* Top row */}
        <span className="rounded-[2px] bg-emerald-500" />
        <span className="rounded-[2px] bg-emerald-500" />
        <span className="rounded-[2px] bg-emerald-300" />
        {/* Middle row */}
        <span className="rounded-[2px] bg-emerald-500" />
        <span className="rounded-[2px] bg-white/20" />
        <span className="rounded-[2px] bg-emerald-500" />
        {/* Bottom row */}
        <span className="rounded-[2px] bg-emerald-500" />
        <span className="rounded-[2px] bg-white/15" />
        <span className="rounded-[2px] bg-white" />
      </div>

      {showWordmark && (
        <span
          className={`font-display font-extrabold tracking-tight ${textSize} ${
            tone === 'light' ? 'text-white' : 'text-slate-900 dark:text-white'
          }`}
        >
          Park<span className="text-emerald-700 dark:text-emerald-400">View</span>
        </span>
      )}
    </div>
  );
};
