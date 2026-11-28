import React, { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Calendar,
  Car,
  Clock,
  CreditCard,
  Lock,
  Minus,
  Plus,
  ShieldCheck,
  Smartphone,
  Wallet,
} from 'lucide-react';
import { DriverShell } from '../../components/shared/BottomNav';
import { PricingBreakdown } from '../../components/shared/PricingBreakdown';
import { useParkViewStore } from '../../store/useParkViewStore';

const DATES = [
  { id: 'today', label: 'Today', sub: '28 Nov' },
  { id: 'tomorrow', label: 'Tomorrow', sub: '29 Nov' },
  { id: 'sun', label: 'Sun', sub: '30 Nov' },
  { id: 'mon', label: 'Mon', sub: '01 Dec' },
];

const TIME_SLOTS = [
  '10:00 AM',
  '12:00 PM',
  '02:00 PM',
  '04:00 PM',
  '06:00 PM',
  '08:00 PM',
  '10:00 PM',
];

/**
 * BookMyShow-Style Advance Parking Ticket Booking & Checkout
 */
export const BookingPaymentPage: React.FC = () => {
  const { locationId } = useParams<{ locationId: string }>();
  const navigate = useNavigate();

  const activeBooking = useParkViewStore((s) => s.activeBooking);
  const confirmMockPayment = useParkViewStore((s) => s.confirmMockPayment);
  const walletBalance = useParkViewStore((s) => s.walletBalance);

  // Advance booking state
  const [selectedDate, setSelectedDate] = useState(DATES[0]);
  const [selectedSlotTime, setSelectedSlotTime] = useState('06:00 PM');
  const [durationHours, setDurationHours] = useState(2);
  const [vehicleNumber, setVehicleNumber] = useState('WB-02-AK-9142');
  const [vehicleType, setVehicleType] = useState<'car' | 'suv' | 'ev'>('car');

  // Payment state
  const [method, setMethod] = useState<'upi' | 'card' | 'wallet'>('upi');
  const [upiId, setUpiId] = useState('aarav.sen@okaxis');
  const [cardLast4] = useState('4821');
  const [processing, setProcessing] = useState(false);

  if (!activeBooking) {
    return (
      <DriverShell hideBottomNav>
        <div className="mx-auto max-w-xl px-4 py-16 text-center">
          <h1 className="font-display text-2xl font-bold text-[#111318]">
            No slot selected yet
          </h1>
          <p className="mt-2 text-sm text-[#4B5262]">
            Pick an open parking bay on the map first.
          </p>
          <button
            type="button"
            onClick={() =>
              navigate(
                locationId
                  ? `/driver/location/${locationId}/slots`
                  : '/driver'
              )
            }
            className="mt-5 rounded-2xl bg-emerald-700 px-5 py-3 text-sm font-bold text-white shadow-md hover:bg-emerald-800"
          >
            Choose a Slot
          </button>
        </div>
      </DriverShell>
    );
  }

  const totalAmount = durationHours * activeBooking.ratePerHour;

  const handlePay = async (e: React.FormEvent) => {
    e.preventDefault();
    setProcessing(true);
    try {
      await confirmMockPayment(method, {
        bookingDate: `${selectedDate.label}, ${selectedDate.sub}`,
        timeSlot: `${selectedSlotTime} – ${durationHours} hrs`,
        durationHours,
        vehicleNumber: vehicleNumber.toUpperCase().trim(),
        totalAmount,
      });
      const latestId =
        useParkViewStore.getState().activeBooking?.id ?? activeBooking.id;
      navigate(`/driver/hold/${latestId}`, { replace: true });
    } catch {
      // toast already surfaced by store
    } finally {
      setProcessing(false);
    }
  };

  return (
    <DriverShell hideBottomNav>
      <div className="mx-auto max-w-4xl px-4 py-6 sm:px-6">
        <button
          type="button"
          onClick={() =>
            navigate(`/driver/location/${activeBooking.locationId}/slots`)
          }
          className="inline-flex items-center gap-1.5 text-xs font-bold text-[#4B5262] hover:text-[#111318]"
        >
          <ArrowLeft className="h-4 w-4" /> Change Bay
        </button>

        <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
          <div>
            <span className="font-mono-tabular text-xs font-bold uppercase tracking-wider text-[#0D9488]">
              Advance Ticket Booking
            </span>
            <h1 className="mt-1 font-display text-2xl font-extrabold tracking-tight text-[#111318] sm:text-3xl">
              Book Your Parking Ticket
            </h1>
          </div>
          <div className="rounded-2xl bg-teal-50 px-3.5 py-1.5 text-xs font-bold text-[#0D9488]">
            Bay {activeBooking.slotId} • {activeBooking.locationName}
          </div>
        </div>

        <div className="mt-6 grid gap-6 lg:grid-cols-12">
          {/* Left Column: Date, Time & Vehicle Selection */}
          <div className="space-y-5 lg:col-span-7">
            {/* 1. Date Selection */}
            <div className="spatial-layer rounded-3xl p-5">
              <label className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#717889]">
                <Calendar className="h-4 w-4 text-[#0D9488]" />
                1. Select Booking Date
              </label>
              <div className="mt-3 grid grid-cols-4 gap-2">
                {DATES.map((d) => {
                  const isSelected = selectedDate.id === d.id;
                  return (
                    <button
                      key={d.id}
                      type="button"
                      onClick={() => setSelectedDate(d)}
                      className={`flex flex-col items-center justify-center rounded-2xl p-2.5 text-center transition ${
                        isSelected
                          ? 'bg-[#111318] text-white shadow-md'
                          : 'border border-black/10 bg-white text-[#4B5262] hover:bg-[#ECEAE3]'
                      }`}
                    >
                      <span className="text-xs font-bold">{d.label}</span>
                      <span
                        className={`text-[11px] ${
                          isSelected ? 'text-teal-300' : 'text-[#717889]'
                        }`}
                      >
                        {d.sub}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 2. Arrival Time Slot */}
            <div className="spatial-layer rounded-3xl p-5">
              <label className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#717889]">
                <Clock className="h-4 w-4 text-[#0D9488]" />
                2. Select Arrival Time
              </label>
              <div className="mt-3 flex flex-wrap gap-2">
                {TIME_SLOTS.map((t) => {
                  const isSelected = selectedSlotTime === t;
                  return (
                    <button
                      key={t}
                      type="button"
                      onClick={() => setSelectedSlotTime(t)}
                      className={`rounded-xl px-3.5 py-2 text-xs font-bold transition ${
                        isSelected
                          ? 'bg-[#0D9488] text-white shadow-sm'
                          : 'border border-black/10 bg-white text-[#4B5262] hover:bg-[#F6F5F1]'
                      }`}
                    >
                      {t}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 3. Duration Input & Overtime Extension */}
            <div className="spatial-layer rounded-3xl p-5">
              <div className="flex items-center justify-between">
                <label className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#717889]">
                  <Clock className="h-4 w-4 text-[#0D9488]" />
                  3. How many hours will you park?
                </label>
                <span className="font-mono-tabular text-xs font-bold text-emerald-700">
                  ₹{activeBooking.ratePerHour}/hr
                </span>
              </div>

              {/* Direct Number Input + Stepper */}
              <div className="mt-3 flex items-center justify-between gap-3 rounded-2xl border border-black/15 bg-white p-3">
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => setDurationHours((h) => Math.max(1, h - 1))}
                    disabled={durationHours <= 1}
                    className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#F6F5F1] text-base font-bold text-[#111318] transition hover:bg-slate-200 disabled:opacity-30"
                    aria-label="Decrease hours"
                  >
                    <Minus className="h-4 w-4" />
                  </button>

                  <div className="flex items-baseline gap-1">
                    <input
                      type="number"
                      min="1"
                      max="72"
                      value={durationHours}
                      onChange={(e) => {
                        const val = parseInt(e.target.value, 10);
                        if (!isNaN(val) && val >= 1) {
                          setDurationHours(Math.min(72, val));
                        } else if (e.target.value === '') {
                          setDurationHours(1);
                        }
                      }}
                      className="font-mono-tabular w-16 rounded-xl border border-black/15 bg-[#F6F5F1] px-2 py-1 text-center font-display text-2xl font-black text-[#111318] focus:bg-white focus:outline-none"
                    />
                    <span className="font-bold text-sm text-[#4B5262]">
                      Hour{durationHours > 1 ? 's' : ''}
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={() => setDurationHours((h) => Math.min(72, h + 1))}
                    disabled={durationHours >= 72}
                    className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#0D9488] text-base font-bold text-white transition hover:bg-[#0F766E] disabled:opacity-30"
                    aria-label="Increase hours"
                  >
                    <Plus className="h-4 w-4" />
                  </button>
                </div>

                <div className="text-right">
                  <span className="block text-[11px] text-[#717889]">Prepaid Total</span>
                  <span className="font-mono-tabular text-xl font-extrabold text-[#111318]">
                    ₹{durationHours * activeBooking.ratePerHour}
                  </span>
                </div>
              </div>

              {/* Quick Select Preset Pills */}
              <div className="mt-3 flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] font-semibold text-[#717889]">Quick Select:</span>
                {[1, 2, 3, 4, 6, 8, 12, 24].map((hrs) => (
                  <button
                    key={hrs}
                    type="button"
                    onClick={() => setDurationHours(hrs)}
                    className={`rounded-lg px-2.5 py-1 text-xs font-bold transition ${
                      durationHours === hrs
                        ? 'bg-[#111318] text-white shadow-xs'
                        : 'border border-black/10 bg-white text-[#4B5262] hover:bg-[#F6F5F1]'
                    }`}
                  >
                    {hrs}h
                  </button>
                ))}
              </div>

              {/* Overtime Policy Callout */}
              <div className="mt-3 rounded-2xl bg-amber-50 p-3 text-xs border border-amber-200/80 text-amber-900">
                <p className="font-bold">⏱️ Overtime Stay Policy:</p>
                <p className="mt-0.5 leading-relaxed">
                  You are prepaying for <strong>{durationHours} hour{durationHours > 1 ? 's' : ''}</strong>. If your parking time extends, extra stay will be charged automatically at <strong>₹{activeBooking.ratePerHour}/hour</strong> when you exit.
                </p>
              </div>

              {/* Non-Cancellation Policy Callout */}
              <div className="mt-2 rounded-2xl bg-rose-50 p-3 text-xs border border-rose-200/80 text-rose-900">
                <p className="font-bold flex items-center gap-1">
                  <Lock className="h-3.5 w-3.5" /> Strict No-Cancellation Policy:
                </p>
                <p className="mt-0.5 leading-relaxed">
                  Once booked, this ticket cannot be cancelled or refunded. Your selected bay is reserved 100% for you.
                </p>
              </div>
            </div>

            {/* 4. Vehicle Details */}
            <div className="spatial-layer rounded-3xl p-5">
              <label className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#717889]">
                <Car className="h-4 w-4 text-[#0D9488]" />
                4. Vehicle Plate Number
              </label>
              <div className="mt-3 flex flex-wrap gap-2.5">
                <input
                  type="text"
                  value={vehicleNumber}
                  onChange={(e) => setVehicleNumber(e.target.value.toUpperCase())}
                  placeholder="WB-02-AK-9142"
                  className="font-mono-tabular w-full rounded-2xl border border-black/15 bg-white px-4 py-3 text-sm font-bold tracking-wider text-[#111318] focus:border-[#0D9488] focus:outline-none"
                />
              </div>
              <div className="mt-3 flex gap-2">
                {(['car', 'suv', 'ev'] as const).map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setVehicleType(t)}
                    className={`rounded-xl px-3 py-1.5 text-xs font-bold uppercase transition ${
                      vehicleType === t
                        ? 'bg-[#111318] text-white'
                        : 'bg-[#F6F5F1] text-[#717889] hover:bg-slate-200'
                    }`}
                  >
                    {t === 'ev' ? '⚡ EV Car' : t === 'suv' ? '🚙 SUV' : '🚗 Sedan/Hatch'}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Right Column: Pricing Breakdown & Payment Form */}
          <div className="space-y-5 lg:col-span-5">
            <PricingBreakdown
              ratePerHour={activeBooking.ratePerHour}
              slotId={activeBooking.slotId}
              locationName={activeBooking.locationName}
              durationHours={durationHours}
              bookingDate={`${selectedDate.label}, ${selectedDate.sub}`}
              timeSlot={`${selectedSlotTime} (${durationHours}h)`}
            />

            {/* Payment Method & Checkout */}
            <form
              onSubmit={handlePay}
              className="spatial-layer rounded-3xl p-5"
            >
              <h2 className="font-display text-base font-bold text-[#111318]">
                Payment Method
              </h2>

              <div className="mt-3 grid grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={() => setMethod('upi')}
                  className={`flex flex-col items-center justify-center gap-1 rounded-2xl border p-2.5 text-xs font-bold transition ${
                    method === 'upi'
                      ? 'border-[#0D9488] bg-teal-50 text-[#0F766E]'
                      : 'border-black/10 bg-white text-[#4B5262]'
                  }`}
                >
                  <Smartphone className="h-4 w-4" />
                  <span>UPI</span>
                </button>
                <button
                  type="button"
                  onClick={() => setMethod('card')}
                  className={`flex flex-col items-center justify-center gap-1 rounded-2xl border p-2.5 text-xs font-bold transition ${
                    method === 'card'
                      ? 'border-[#0D9488] bg-teal-50 text-[#0F766E]'
                      : 'border-black/10 bg-white text-[#4B5262]'
                  }`}
                >
                  <CreditCard className="h-4 w-4" />
                  <span>Card</span>
                </button>
                <button
                  type="button"
                  onClick={() => setMethod('wallet')}
                  className={`flex flex-col items-center justify-center gap-1 rounded-2xl border p-2.5 text-xs font-bold transition ${
                    method === 'wallet'
                      ? 'border-[#0D9488] bg-teal-50 text-[#0F766E]'
                      : 'border-black/10 bg-white text-[#4B5262]'
                  }`}
                >
                  <Wallet className="h-4 w-4" />
                  <span>Wallet</span>
                </button>
              </div>

              {method === 'upi' && (
                <div className="mt-3">
                  <input
                    type="text"
                    value={upiId}
                    onChange={(e) => setUpiId(e.target.value)}
                    placeholder="name@okaxis"
                    className="font-mono-tabular w-full rounded-xl border border-black/15 bg-[#F6F5F1] px-3.5 py-2 text-xs text-[#111318] focus:bg-white focus:outline-none"
                  />
                  <p className="mt-1 text-[11px] text-[#717889]">
                    GPay, PhonePe, Paytm, or BHIM UPI
                  </p>
                </div>
              )}

              {method === 'card' && (
                <div className="mt-3 rounded-xl border border-black/10 bg-[#F6F5F1] p-2.5 text-xs">
                  <p className="font-mono-tabular font-bold text-[#111318]">
                    •••• •••• •••• {cardLast4}
                  </p>
                  <p className="text-[11px] text-[#717889]">Visa / Mastercard</p>
                </div>
              )}

              {method === 'wallet' && (
                <div className="mt-3 flex items-center justify-between rounded-xl bg-teal-50 p-2.5 text-xs text-[#0F766E]">
                  <span>ParkView Balance:</span>
                  <span className="font-bold">₹{walletBalance}</span>
                </div>
              )}

              {/* Submit CTA */}
              <button
                type="submit"
                disabled={processing}
                className="mt-5 flex w-full items-center justify-center gap-2 rounded-2xl bg-[#0D9488] py-3.5 text-sm font-extrabold text-white shadow-lg transition hover:bg-[#0F766E] disabled:opacity-60"
              >
                <Lock className="h-4 w-4" />
                {processing
                  ? 'Confirming Your Ticket...'
                  : `Book Ticket (Pay ₹${totalAmount})`}
              </button>

              <div className="mt-3 space-y-1 text-center text-[11px] text-[#717889]">
                <div className="flex items-center justify-center gap-1.5">
                  <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
                  <span>Instant M-Ticket • Non-Cancellable Booking</span>
                </div>
                <p className="text-[10px] text-[#717889]">
                  Overtime stay charged automatically at ₹{activeBooking.ratePerHour}/hr upon exit
                </p>
              </div>
            </form>
          </div>
        </div>
      </div>
    </DriverShell>
  );
};
