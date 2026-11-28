import React from 'react';
import { Calendar, CheckCircle2, Clock, QrCode } from 'lucide-react';

interface PricingBreakdownProps {
  ratePerHour: number;
  slotId: string;
  locationName: string;
  durationHours?: number;
  bookingDate?: string;
  timeSlot?: string;
  compact?: boolean;
}

/**
 * BookMyShow-style Ticket & Pricing Breakdown Card
 * Enforces:
 * 1. User inputs desired hours
 * 2. Overtime stays charged at standard hourly rate upon exit
 * 3. Strict non-cancellable policy once booked
 */
export const PricingBreakdown: React.FC<PricingBreakdownProps> = ({
  ratePerHour,
  slotId,
  locationName,
  durationHours = 2,
  bookingDate,
  timeSlot,
  compact = false,
}) => {
  const baseAmount = ratePerHour * durationHours;

  return (
    <div className="spatial-layer rounded-3xl p-5">
      <div className="flex items-start justify-between gap-4 border-b border-black/8 pb-4">
        <div>
          <span className="inline-flex items-center gap-1 rounded-full bg-teal-50 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#0D9488]">
            Advance Reservation
          </span>
          <h3 className="mt-1.5 font-display text-xl font-extrabold text-[#111318]">
            Bay <span className="font-mono-tabular text-emerald-700">{slotId}</span>
          </h3>
          <p className="text-xs text-[#4B5262]">{locationName}</p>
        </div>
        <div className="text-right">
          <span className="font-mono-tabular text-2xl font-bold text-[#111318]">
            ₹{baseAmount}
          </span>
          <span className="block text-[11px] text-[#717889]">
            ₹{ratePerHour}/hr × {durationHours} hr{durationHours > 1 ? 's' : ''}
          </span>
        </div>
      </div>

      {(bookingDate || timeSlot) && (
        <div className="mt-3.5 flex items-center gap-2 rounded-2xl bg-[#F6F5F1] p-3 text-xs text-[#111318]">
          <Calendar className="h-4 w-4 shrink-0 text-[#0D9488]" />
          <div>
            <span className="font-bold">{bookingDate ?? 'Today'}</span> •{' '}
            <span className="text-[#4B5262]">{timeSlot ?? '06:00 PM – 08:00 PM'}</span>
          </div>
        </div>
      )}

      <div className="mt-4 space-y-2.5 text-sm">
        <div className="flex items-center justify-between text-xs sm:text-sm">
          <span className="text-[#4B5262]">
            Prepaid Parking Fee ({durationHours} hr{durationHours > 1 ? 's' : ''})
          </span>
          <span className="font-mono-tabular font-semibold text-[#111318]">
            ₹{baseAmount}.00
          </span>
        </div>
        <div className="flex items-center justify-between text-xs sm:text-sm">
          <span className="text-[#4B5262]">Convenience &amp; Gateway Fee</span>
          <span className="font-mono-tabular font-semibold text-emerald-700">
            FREE
          </span>
        </div>
        <div className="flex items-center justify-between text-xs sm:text-sm">
          <span className="text-[#4B5262]">Digital M-Ticket &amp; Barrier QR Pass</span>
          <span className="font-mono-tabular font-semibold text-emerald-700">
            INCLUDED
          </span>
        </div>
        <div className="flex items-center justify-between border-t border-dashed border-black/10 pt-3 text-sm">
          <span className="font-bold text-[#111318]">Total Due Now</span>
          <span className="font-mono-tabular text-xl font-extrabold text-emerald-700">
            ₹{baseAmount}.00
          </span>
        </div>
      </div>

      {!compact && (
        <div className="mt-4 space-y-2.5 rounded-2xl border border-black/10 bg-[#FAF9F6] p-3.5 text-xs">
          <div className="flex items-start gap-2 text-emerald-900 font-medium">
            <CheckCircle2 className="mt-0.5 h-4 w-4 text-emerald-700 shrink-0" />
            <span>Guaranteed Spot: Bay {slotId} is reserved exclusively for you.</span>
          </div>
          <div className="flex items-start gap-2 text-emerald-900 font-medium">
            <QrCode className="mt-0.5 h-4 w-4 text-emerald-700 shrink-0" />
            <span>Instant Digital Pass with scannable entry QR code.</span>
          </div>
          {/* Overtime rule */}
          <div className="flex items-start gap-2 text-amber-900 rounded-xl bg-amber-50 p-2.5 border border-amber-200">
            <Clock className="mt-0.5 h-4 w-4 text-amber-700 shrink-0" />
            <div>
              <span className="font-bold">Overtime Policy:</span> If parking time extends beyond {durationHours} hour{durationHours > 1 ? 's' : ''}, extra stay will be charged at <strong>₹{ratePerHour}/hr</strong> automatically when exiting.
            </div>
          </div>
          {/* Advance booking cancellation fee rule */}
          <div className="flex items-start gap-2 text-slate-800 rounded-xl bg-slate-100 p-2.5 border border-black/10">
            <Clock className="mt-0.5 h-4 w-4 text-slate-600 shrink-0" />
            <div>
              <span className="font-bold">Cancellation Policy:</span> Advance bookings can be cancelled before entry; a <strong>25% cancellation fee</strong> applies and the remaining <strong>75% is refunded immediately</strong> to your ParkView Wallet.
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
