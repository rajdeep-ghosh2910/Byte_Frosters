import React from 'react';

type BadgeVariant =
  | 'available'
  | 'held'
  | 'taken'
  | 'blocked'
  | 'drivers_only'
  | 'live'
  | 'event'
  | 'mall'
  | 'govt'
  | 'PRIVATE_PROPERTY';

interface StatusBadgeProps {
  variant: BadgeVariant;
  label?: string;
  className?: string;
}

const VARIANT_STYLES: Record<BadgeVariant, { bg: string; dot?: string; defaultLabel: string }> = {
  available: {
    bg: 'bg-emerald-50 text-emerald-800 border-emerald-200',
    dot: 'bg-emerald-500',
    defaultLabel: 'Available',
  },
  held: {
    bg: 'bg-slate-100 text-slate-700 border-slate-300',
    dot: 'bg-slate-500',
    defaultLabel: 'Booked',
  },
  taken: {
    bg: 'bg-slate-100 text-slate-700 border-slate-300',
    dot: 'bg-slate-500',
    defaultLabel: 'Occupied',
  },
  blocked: {
    bg: 'bg-stone-100 text-stone-600 border-stone-300',
    defaultLabel: 'Not Bookable',
  },
  drivers_only: {
    bg: 'bg-slate-900 text-amber-300 border-slate-700',
    dot: 'bg-amber-400',
    defaultLabel: 'Visible to: Drivers',
  },
  live: {
    bg: 'bg-emerald-50 text-emerald-800 border-emerald-200',
    dot: 'bg-emerald-500 animate-pulse',
    defaultLabel: 'Live',
  },
  event: {
    bg: 'bg-orange-50 text-orange-800 border-orange-200',
    defaultLabel: 'Event Pop-up',
  },
  mall: {
    bg: 'bg-blue-50 text-blue-800 border-blue-200',
    defaultLabel: 'Mall Facility',
  },
  govt: {
    bg: 'bg-slate-100 text-slate-800 border-slate-300',
    defaultLabel: 'Govt Zone',
  },
  PRIVATE_PROPERTY: {
    bg: 'bg-emerald-50 text-emerald-800 border-emerald-300',
    dot: 'bg-emerald-600',
    defaultLabel: 'Private Partner',
  },
};

export const StatusBadge: React.FC<StatusBadgeProps> = ({
  variant,
  label,
  className = '',
}) => {
  const style = VARIANT_STYLES[variant];
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold tracking-tight ${style.bg} ${className}`}
    >
      {style.dot && <span className={`h-1.5 w-1.5 rounded-full ${style.dot}`} />}
      {label ?? style.defaultLabel}
    </span>
  );
};
