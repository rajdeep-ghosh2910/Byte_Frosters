import React from 'react';
import { Clock, Info, ShieldCheck } from 'lucide-react';

interface PricingBreakdownProps {
  ratePerHour: number;
  slotId: string;
  locationName: string;
  compact?: boolean;
}

/**
 * Transparent pricing card enforcing the core ParkView billing rule:
 * Minimum 1 hour prepaid now; extra stay billed on exit; no maximum stay.
 */
export const PricingBreakdown: React.FC<PricingBreakdownProps> = ({
  ratePerHour,
  slotId,
  locationName,
  compact = false,
}) => {
  return (
    <div className="spatial-layer rounded-3xl p-5">
      <div className="flex items-start justify-between gap-4 border-b border-black/8 pb-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-[#717889]">
            Billing Summary
          </p>
          <h3 className="mt-1 font-display text-lg font-bold text-[#111318]">
            Slot <span className="font-mono-tabular text-emerald-700">{slotId}</span>
          </h3>
          <p className="text-sm text-[#4B5262]">{locationName}</p>
        </div>
        <div className="text-right">
          <span className="font-mono-tabular text-2xl font-bold text-[#111318]">
            ₹{ratePerHour}
          </span>
          <span className="block text-xs text-[#717889]">per hour</span>
        </div>
      </div>

      <div className="mt-4 space-y-2.5 text-sm">
        <div className="flex items-center justify-between">
          <span className="text-[#4B5262]">Minimum 1-hour prepayment</span>
          <span className="font-mono-tabular font-semibold text-[#111318]">
            ₹{ratePerHour}.00
          </span>
        </div>
        <div className="flex items-center justify-between">
          <span className="text-[#4B5262]">Platform &amp; hold protection</span>
          <span className="font-mono-tabular font-semibold text-emerald-700">
            FREE
          </span>
        </div>
        <div className="flex items-center justify-between border-t border-dashed border-black/10 pt-2.5">
          <span className="font-semibold text-[#111318]">Due now to hold bay</span>
          <span className="font-mono-tabular text-lg font-bold text-emerald-700">
            ₹{ratePerHour}.00
          </span>
        </div>
      </div>

      {!compact && (
        <div className="mt-4 rounded-2xl border border-emerald-200 bg-emerald-50 p-3.5 text-xs leading-relaxed text-emerald-800">
          <div className="flex items-start gap-2.5">
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" />
            <p>
              <strong>Minimum 1 hour is charged now.</strong> If you stay longer,
              the extra time is billed automatically when you leave.{' '}
              <strong>No maximum stay.</strong>
            </p>
          </div>
          <div className="mt-2 flex items-center gap-4 text-[11px] font-medium text-[#4B5262]">
            <span className="inline-flex items-center gap-1">
              <Clock className="h-3.5 w-3.5 text-emerald-700" /> 15-min arrival hold
            </span>
            <span className="inline-flex items-center gap-1">
              <ShieldCheck className="h-3.5 w-3.5 text-emerald-700" /> Bay locked for you
            </span>
          </div>
        </div>
      )}
    </div>
  );
};
