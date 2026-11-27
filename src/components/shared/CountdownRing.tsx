import React from 'react';

interface CountdownRingProps {
  remainingSeconds: number;
  totalSeconds: number;
  size?: number;
  strokeWidth?: number;
  isUrgent?: boolean;
}

/**
 * Spatial UI circular progress ring for the 15-minute arrival hold countdown.
 */
export const CountdownRing: React.FC<CountdownRingProps> = ({
  remainingSeconds,
  totalSeconds,
  size = 188,
  strokeWidth = 10,
  isUrgent = false,
}) => {
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const progress = Math.max(0, Math.min(1, remainingSeconds / Math.max(1, totalSeconds)));
  const dashOffset = circumference * (1 - progress);

  const mins = Math.floor(remainingSeconds / 60);
  const secs = remainingSeconds % 60;
  const formatted = `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;

  return (
    <div
      className="relative inline-flex items-center justify-center"
      style={{ width: size, height: size }}
      role="timer"
      aria-live="polite"
      aria-label={`Hold expires in ${mins} minutes and ${secs} seconds`}
    >
      <svg width={size} height={size} className="-rotate-90">
        {/* Track */}
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="#E5E3DC"
          strokeWidth={strokeWidth}
        />
        {/* Active arc */}
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={isUrgent ? '#EA580C' : '#0D9488'}
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={dashOffset}
          className="transition-[stroke-dashoffset] duration-500 ease-linear"
        />
      </svg>

      <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
        <span className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#717889]">
          Hold Window
        </span>
        <span
          className={`font-mono-tabular text-4xl font-bold tracking-tight ${
            isUrgent ? 'text-[#EA580C]' : 'text-[#111318]'
          }`}
        >
          {formatted}
        </span>
        <span className="mt-0.5 text-xs font-medium text-[#4B5262]">
          {isUrgent ? 'Arrive soon!' : 'Spot reserved'}
        </span>
      </div>
    </div>
  );
};
