import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  AlertTriangle,
  Camera,
  CarFront,
  CheckCircle2,
  ClipboardList,
  LogIn,
  LogOut,
  PhoneCall,
  QrCode,
  RefreshCw,
  Shield,
  Upload,
} from 'lucide-react';
import { RolePortalShell } from '../../components/shared/RolePortalShell';
import { getAuthToken, parkViewApi, setAuthToken } from '../../lib/api';
import {
  ParkingSessionItem,
  PrivatePropertyItem,
  VenuePassDetails,
  privateNetworkApi,
} from '../../lib/privateApi';
import { useParkViewStore } from '../../store/useParkViewStore';

const ATTENDANT_NAV = [
  { to: '/attendant', label: 'Gate & Bays', icon: Shield, end: true },
];

export const AttendantDashboardPage: React.FC = () => {
  const [searchParams] = useSearchParams();
  const initialQr = searchParams.get('qr') || '';

  const pushToast = useParkViewStore((s) => s.pushToast);
  const currentRole = useParkViewStore((s) => s.role);
  const setSession = useParkViewStore((s) => s.setSession);

  const [properties, setProperties] = useState<PrivatePropertyItem[]>([]);
  const [selectedPropId, setSelectedPropId] = useState('');
  const [slots, setSlots] = useState<Array<{ id: string; status: string; monthlyReserved?: boolean }>>([]);
  const [sessions, setSessions] = useState<ParkingSessionItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [authRequired, setAuthRequired] = useState(false);

  const hasAttendantRole = ['parking_attendant', 'super_admin', 'operations_manager', 'finance_manager'].includes(currentRole ?? '');

  // Entry Gate & QR Scan Form
  const [bookingPin, setBookingPin] = useState(initialQr);
  const [vehicleReg, setVehicleReg] = useState('');
  const [slotId, setSlotId] = useState('');
  const [entryNotes, setEntryNotes] = useState('');
  const [qrResultMsg, setQrResultMsg] = useState<string | null>(null);
  const [scannedVenuePass, setScannedVenuePass] = useState<VenuePassDetails | null>(null);
  const [scanningQr, setScanningQr] = useState(false);
  const qrFileInputRef = useRef<HTMLInputElement | null>(null);

  // Incident Form
  const [incidentSeverity, setIncidentSeverity] = useState<'low' | 'medium' | 'high' | 'critical'>('medium');
  const [incidentDesc, setIncidentDesc] = useState('');
  const [incidentSessionId, setIncidentSessionId] = useState('');

  const loadPropertyState = useCallback(
    async (propId: string) => {
      if (!propId) return;
      try {
        const [avail, sessRes] = await Promise.all([
          privateNetworkApi.getPropertyAvailability(propId),
          privateNetworkApi.listSessions(propId),
        ]);
        setSlots(avail.slots);
        setSessions(sessRes.sessions);
        if (!slotId) {
          const openSlot = avail.slots.find((s) => s.status === 'available');
          if (openSlot) setSlotId(openSlot.id);
        }
      } catch (err) {
        pushToast({
          title: 'Could not refresh gate feed',
          description: err instanceof Error ? err.message : 'Check connection.',
          tone: 'warning',
        });
      }
    },
    [pushToast, slotId]
  );

  const initLoad = useCallback(async (force = false) => {
    if (!force && (!getAuthToken() || !hasAttendantRole)) {
      setAuthRequired(true);
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const res = await privateNetworkApi.listProperties('Active');
      setAuthRequired(false);
      setProperties(res.properties);
      const first = selectedPropId || res.properties[0]?.id || '';
      setSelectedPropId(first);
      if (first) {
        await loadPropertyState(first);
      }
    } catch {
      setAuthRequired(true);
    } finally {
      setLoading(false);
    }
  }, [hasAttendantRole, loadPropertyState, selectedPropId]);

  const handleQuickAttendantLogin = async () => {
    try {
      const res = await parkViewApi.login({
        role: 'parking_attendant',
        identifier: 'attendant@parkview.in',
        secret: '482910',
        use_otp: true,
      });
      setAuthToken(res.access_token);
      setSession(
        res.user.role,
        res.user.full_name,
        res.user.id,
        res.user.identifier,
        res.user.face_enrolled
      );
      setAuthRequired(false);
      await initLoad(true);
    } catch (err) {
      pushToast({
        title: 'Demo login failed',
        description: err instanceof Error ? err.message : 'Ensure backend is running.',
        tone: 'error',
      });
    }
  };

  useEffect(() => {
    void initLoad();
  }, [initLoad]);

  const handleScanQrTokenOrImage = async (opts: { qr_payload?: string; qr_image_b64?: string }) => {
    setScanningQr(true);
    setQrResultMsg(null);
    setScannedVenuePass(null);
    try {
      const res = await privateNetworkApi.verifyVenueQr({
        property_id: selectedPropId || undefined,
        qr_payload: opts.qr_payload,
        qr_image_b64: opts.qr_image_b64,
        vehicle_reg: vehicleReg.trim() || undefined,
        check_in: true,
      });
      setQrResultMsg(res.message);
      if (res.venuePass) {
        setScannedVenuePass(res.venuePass);
        setBookingPin(res.venuePass.bookingPin);
        setVehicleReg(res.venuePass.vehicleNumber);
      } else if (res.booking) {
        setBookingPin(res.booking.bookingPin);
        setVehicleReg(res.booking.vehicleReg);
      }
      pushToast({
        title: res.checkedIn ? 'QR Verified & Checked In!' : 'QR Verified',
        description: res.message,
        tone: 'success',
      });
      if (res.property?.id) {
        setSelectedPropId(res.property.id);
        await loadPropertyState(res.property.id);
      } else if (selectedPropId) {
        await loadPropertyState(selectedPropId);
      }
    } catch (err) {
      pushToast({
        title: 'QR Verification Failed',
        description: err instanceof Error ? err.message : 'Invalid or unrecognised QR pass.',
        tone: 'error',
      });
    } finally {
      setScanningQr(false);
    }
  };

  const handleQrFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        void handleScanQrTokenOrImage({ qr_image_b64: reader.result });
      }
    };
    reader.readAsDataURL(file);
  };

  const handleEntry = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedPropId) return;
    if (!vehicleReg.trim() && bookingPin.trim()) {
      await handleScanQrTokenOrImage({ qr_payload: bookingPin.trim() });
      return;
    }
    if (!vehicleReg.trim()) return;
    try {
      const res = await privateNetworkApi.logEntry({
        property_id: selectedPropId,
        slot_id: slotId || undefined,
        booking_pin: bookingPin.trim() || undefined,
        qr_payload: bookingPin.includes(':') || bookingPin.includes('|') ? bookingPin.trim() : undefined,
        vehicle_reg: vehicleReg.trim().toUpperCase(),
        notes: entryNotes.trim(),
      });
      pushToast({
        title: 'Vehicle Checked In',
        description: `${res.session.vehicleReg} assigned to ${res.session.slotId}`,
        tone: 'success',
      });
      setBookingPin('');
      setVehicleReg('');
      setEntryNotes('');
      await loadPropertyState(selectedPropId);
    } catch (err) {
      pushToast({
        title: 'Entry failed',
        description: err instanceof Error ? err.message : 'Verify PIN or slot availability.',
        tone: 'error',
      });
    }
  };

  const handleExit = async (sessionId: string) => {
    try {
      await privateNetworkApi.logExit(sessionId, 'Checked out at attendant gate');
      pushToast({
        title: 'Vehicle Exit Recorded',
        description: 'Slot released and audit log saved.',
        tone: 'success',
      });
      await loadPropertyState(selectedPropId);
    } catch (err) {
      pushToast({
        title: 'Exit failed',
        description: err instanceof Error ? err.message : 'Please retry.',
        tone: 'error',
      });
    }
  };

  const handleIncident = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedPropId || !incidentDesc.trim()) return;
    const targetSession = incidentSessionId || sessions[0]?.id || 'GENERAL';
    try {
      await privateNetworkApi.reportIncident(targetSession, {
        property_id: selectedPropId,
        severity: incidentSeverity,
        category: 'attendant_gate_report',
        description: incidentDesc.trim(),
      });
      pushToast({
        title: 'Incident Escalated to Operations',
        description: 'ParkView Operations Desk notified.',
        tone: 'warning',
      });
      setIncidentDesc('');
    } catch (err) {
      pushToast({
        title: 'Incident submission failed',
        description: err instanceof Error ? err.message : 'Retry.',
        tone: 'error',
      });
    }
  };

  const currentProperty = properties.find((p) => p.id === selectedPropId) ?? null;
  const activeSessions = sessions.filter((s) => s.status === 'active');

  return (
    <RolePortalShell roleLabel="Gate Attendant" accentClass="bg-emerald-800 text-white" navItems={ATTENDANT_NAV}>
      <div className="mx-auto max-w-6xl px-4 py-6 sm:px-6 lg:px-8 space-y-5">
        <header className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
              ParkView Field Operations • Attendant Console
            </p>
            <h1 className="font-display text-2xl font-extrabold">
              {currentProperty ? currentProperty.propertyName : 'Assigned Parking Gate'}
            </h1>
            {currentProperty && (
              <p className="text-xs text-[#717889]">
                {currentProperty.propertyCode} • {currentProperty.fullAddress}
              </p>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {properties.length > 0 && (
              <select
                value={selectedPropId}
                onChange={(e) => {
                  setSelectedPropId(e.target.value);
                  void loadPropertyState(e.target.value);
                }}
                className="rounded-xl border border-black/15 dark:border-white/15 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-bold"
              >
                {properties.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.propertyCode} — {p.propertyName}
                  </option>
                ))}
              </select>
            )}
            <button
              type="button"
              onClick={() => void initLoad()}
              className="inline-flex items-center gap-1.5 rounded-xl border border-black/10 dark:border-white/10 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-bold"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} /> Refresh
            </button>
          </div>
        </header>

        {authRequired && (
          <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-emerald-400/50 bg-white dark:bg-slate-900 p-4 text-xs shadow-sm">
            <div>
              <p className="font-display text-sm font-bold">Attendant Demo Session Required</p>
              <p className="text-[#717889]">Sign in as Raju Das (attendant@parkview.in) for live gate check-in/out.</p>
            </div>
            <button
              type="button"
              onClick={() => void handleQuickAttendantLogin()}
              className="rounded-xl bg-emerald-700 px-4 py-2 font-bold text-white hover:bg-emerald-800"
            >
              One-Click Attendant Sign-In →
            </button>
          </div>
        )}

        {/* Quick Shift & Support Strip */}
        <div className="grid gap-3 sm:grid-cols-3">
          <div className="rounded-2xl border border-black/10 dark:border-white/10 bg-white dark:bg-slate-900 p-4">
            <p className="text-[11px] font-bold uppercase text-[#717889]">Available Bays</p>
            <p className="mt-1 font-mono-tabular text-2xl font-extrabold text-emerald-700 dark:text-emerald-400">
              {slots.filter((s) => s.status === 'available').length} / {slots.length}
            </p>
          </div>
          <div className="rounded-2xl border border-black/10 dark:border-white/10 bg-white dark:bg-slate-900 p-4">
            <p className="text-[11px] font-bold uppercase text-[#717889]">Active Vehicles Inside</p>
            <p className="mt-1 font-mono-tabular text-2xl font-extrabold">{activeSessions.length}</p>
          </div>
          <div className="rounded-2xl border border-emerald-200 dark:border-emerald-800/50 bg-emerald-50/70 dark:bg-emerald-950/30 p-4">
            <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase text-emerald-800 dark:text-emerald-300">
              <PhoneCall className="h-3.5 w-3.5" /> Central ParkView Desk
            </p>
            <p className="mt-1 text-xs font-bold text-[#111318] dark:text-white">
              +91 33 4099 7100 (24×7 Ops Control)
            </p>
          </div>
        </div>

        <div className="grid gap-5 lg:grid-cols-12">
          {/* Check-in & QR Scan + Slot Allocation */}
          <form
            onSubmit={handleEntry}
            className="rounded-2xl border border-black/10 dark:border-white/10 bg-white dark:bg-slate-900 p-5 space-y-3 lg:col-span-5"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="flex items-center gap-2 font-display text-base font-bold">
                <QrCode className="h-4 w-4 text-emerald-700" /> Scan Entry QR / Booking PIN
              </h2>
              <button
                type="button"
                disabled={scanningQr}
                onClick={() => qrFileInputRef.current?.click()}
                className="inline-flex items-center gap-1 rounded-lg border border-emerald-600/40 bg-emerald-50 dark:bg-emerald-950/60 px-2.5 py-1 text-[11px] font-bold text-emerald-800 dark:text-emerald-300"
              >
                <Upload className="h-3 w-3" /> {scanningQr ? 'Scanning...' : 'Scan QR Image'}
              </button>
              <input
                ref={qrFileInputRef}
                type="file"
                accept="image/*"
                onChange={handleQrFileChange}
                className="hidden"
              />
            </div>

            {qrResultMsg && (
              <div className="rounded-xl border border-emerald-300 bg-emerald-50 dark:bg-emerald-950/50 p-3 text-xs text-emerald-900 dark:text-emerald-200 space-y-2.5">
                <p className="font-semibold">
                  <CheckCircle2 className="mr-1.5 inline h-4 w-4 text-emerald-700" />
                  {qrResultMsg}
                </p>
                {scannedVenuePass && (
                  <div className="rounded-lg border border-emerald-200 dark:border-emerald-800 bg-white dark:bg-slate-900 p-3 space-y-2 text-[11px]">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-black/8 dark:border-white/10 pb-2">
                      <span className="font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                        {scannedVenuePass.bookingType} • {scannedVenuePass.bookingCode}
                      </span>
                      <span className="rounded-full bg-emerald-700 px-2.5 py-0.5 font-bold uppercase text-white">
                        {scannedVenuePass.status}
                      </span>
                    </div>
                    <div className="grid grid-cols-2 gap-x-3 gap-y-1.5 text-slate-700 dark:text-slate-300">
                      <div>
                        <span className="text-[#717889]">Venue &amp; Zone:</span>
                        <p className="font-bold">{scannedVenuePass.venueName} ({scannedVenuePass.zoneLabel})</p>
                      </div>
                      <div>
                        <span className="text-[#717889]">Reserved Bay / PIN:</span>
                        <p className="font-mono-tabular font-bold">Bay {scannedVenuePass.slotId} • PIN {scannedVenuePass.bookingPin}</p>
                      </div>
                      <div>
                        <span className="text-[#717889]">Driver &amp; Vehicle:</span>
                        <p className="font-bold">{scannedVenuePass.driverName} • <span className="font-mono-tabular">{scannedVenuePass.vehicleNumber}</span></p>
                      </div>
                      <div>
                        <span className="text-[#717889]">Date &amp; Slot:</span>
                        <p className="font-bold">{scannedVenuePass.bookingDate} • {scannedVenuePass.timeSlot}</p>
                      </div>
                      <div>
                        <span className="text-[#717889]">Prepaid / Rate:</span>
                        <p className="font-mono-tabular font-bold text-emerald-700 dark:text-emerald-400">
                          ₹{scannedVenuePass.amountPaid} ({scannedVenuePass.durationHours}h) • OT ₹{scannedVenuePass.overtimeRate}/hr
                        </p>
                      </div>
                      <div>
                        <span className="text-[#717889]">Payment &amp; Policy:</span>
                        <p className="font-bold">
                          {scannedVenuePass.paymentMethod} • {scannedVenuePass.nonCancellable ? 'Non-Cancellable' : 'Standard'}
                        </p>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )}

            <div>
              <label className="text-xs font-semibold text-[#4B5262] dark:text-slate-300">
                QR Token or 6-Digit Booking PIN
              </label>
              <div className="mt-1 flex gap-2">
                <input
                  type="text"
                  value={bookingPin}
                  onChange={(e) => setBookingPin(e.target.value)}
                  placeholder="PARKVIEW:PV-KOL-001:... or 482190"
                  className="flex-1 rounded-xl border border-black/15 dark:border-white/15 bg-transparent px-3 py-2 text-sm font-mono-tabular"
                />
                <button
                  type="button"
                  disabled={scanningQr || !bookingPin.trim()}
                  onClick={() => void handleScanQrTokenOrImage({ qr_payload: bookingPin.trim() })}
                  className="inline-flex items-center gap-1 rounded-xl bg-slate-900 dark:bg-emerald-700 px-3 py-2 text-xs font-bold text-white disabled:opacity-50"
                >
                  <Camera className="h-3.5 w-3.5" /> Verify &amp; Check In
                </button>
              </div>
            </div>
            <div>
              <label className="text-xs font-semibold text-[#4B5262] dark:text-slate-300">
                Vehicle Registration Number (for walk-in entry)
              </label>
              <input
                type="text"
                value={vehicleReg}
                onChange={(e) => setVehicleReg(e.target.value)}
                placeholder="WB-02-AB-1234"
                className="mt-1 w-full rounded-xl border border-black/15 dark:border-white/15 bg-transparent px-3 py-2 text-sm uppercase font-mono-tabular"
              />
            </div>
            <div>
              <label className="text-xs font-semibold text-[#4B5262] dark:text-slate-300">
                Allocate Parking Bay
              </label>
              <select
                value={slotId}
                onChange={(e) => setSlotId(e.target.value)}
                className="mt-1 w-full rounded-xl border border-black/15 dark:border-white/15 bg-transparent px-3 py-2 text-sm"
              >
                <option value="">Auto-assign open bay</option>
                {slots
                  .filter((s) => s.status === 'available')
                  .map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.id}
                    </option>
                  ))}
              </select>
            </div>
            <div>
              <label className="text-xs font-semibold text-[#4B5262] dark:text-slate-300">
                Gate Notes
              </label>
              <input
                type="text"
                value={entryNotes}
                onChange={(e) => setEntryNotes(e.target.value)}
                placeholder="Condition check or helmet/pass note"
                className="mt-1 w-full rounded-xl border border-black/15 dark:border-white/15 bg-transparent px-3 py-2 text-sm"
              />
            </div>
            <button
              type="submit"
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-700 py-2.5 text-xs font-bold text-white hover:bg-emerald-800"
            >
              <LogIn className="h-4 w-4" /> Confirm Vehicle Entry
            </button>
          </form>

          {/* Live Slot Board + Active Sessions */}
          <div className="space-y-5 lg:col-span-7">
            <div className="rounded-2xl border border-black/10 dark:border-white/10 bg-white dark:bg-slate-900 p-5">
              <h2 className="flex items-center gap-2 font-display text-base font-bold">
                <CarFront className="h-4 w-4 text-emerald-700" /> Live Parking Bays
              </h2>
              <div className="mt-3 grid grid-cols-4 gap-2 sm:grid-cols-6">
                {slots.map((s) => (
                  <div
                    key={s.id}
                    className={`rounded-xl border p-2 text-center font-mono-tabular text-xs font-bold ${
                      s.monthlyReserved
                        ? 'border-indigo-200 bg-indigo-50 text-indigo-800 dark:border-indigo-800 dark:bg-indigo-950/50 dark:text-indigo-300'
                        : s.status === 'available'
                        ? 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300'
                        : 'border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-800 dark:bg-rose-950/50 dark:text-rose-300'
                    }`}
                  >
                    {s.id.split('-').pop()}
                    <div className="text-[10px] font-normal">
                      {s.monthlyReserved ? 'Monthly' : s.status}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="rounded-2xl border border-black/10 dark:border-white/10 bg-white dark:bg-slate-900 p-5">
              <h2 className="flex items-center gap-2 font-display text-base font-bold">
                <ClipboardList className="h-4 w-4 text-emerald-700" /> Active &amp; Recent Gate Sessions
              </h2>
              <div className="mt-3 space-y-2.5 max-h-72 overflow-y-auto">
                {sessions.length === 0 ? (
                  <p className="text-xs text-[#717889]">No vehicle movements logged yet for this property.</p>
                ) : (
                  sessions.map((sess) => (
                    <div
                      key={sess.id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-black/8 dark:border-white/8 p-3 text-xs"
                    >
                      <div>
                        <p className="font-mono-tabular font-bold text-sm">
                          {sess.vehicleReg} • Bay {sess.slotId.split('-').pop()}
                        </p>
                        <p className="text-[#717889]">
                          In: {new Date(sess.entryTime).toLocaleTimeString()}
                          {sess.exitTime ? ` • Out: ${new Date(sess.exitTime).toLocaleTimeString()}` : ''}
                        </p>
                      </div>
                      {sess.status === 'active' ? (
                        <button
                          type="button"
                          onClick={() => void handleExit(sess.id)}
                          className="inline-flex items-center gap-1 rounded-xl bg-slate-900 dark:bg-emerald-700 px-3 py-1.5 font-bold text-white"
                        >
                          <LogOut className="h-3.5 w-3.5" /> Record Exit
                        </button>
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 dark:bg-emerald-950/50 px-2.5 py-1 font-bold text-emerald-700 dark:text-emerald-300">
                          <CheckCircle2 className="h-3.5 w-3.5" /> Completed
                        </span>
                      )}
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Report Incident */}
        <form
          onSubmit={handleIncident}
          className="rounded-2xl border border-amber-200 dark:border-amber-800/40 bg-white dark:bg-slate-900 p-5"
        >
          <h2 className="flex items-center gap-2 font-display text-base font-bold text-amber-800 dark:text-amber-300">
            <AlertTriangle className="h-4 w-4" /> Report Property or Gate Incident
          </h2>
          <div className="mt-3 grid gap-3 sm:grid-cols-3">
            <select
              value={incidentSeverity}
              onChange={(e) =>
                setIncidentSeverity(e.target.value as 'low' | 'medium' | 'high' | 'critical')
              }
              className="rounded-xl border border-black/15 dark:border-white/15 bg-transparent px-3 py-2 text-xs font-semibold"
            >
              <option value="low">Low Severity</option>
              <option value="medium">Medium Severity</option>
              <option value="high">High Severity</option>
              <option value="critical">Critical Escalation</option>
            </select>
            <select
              value={incidentSessionId}
              onChange={(e) => setIncidentSessionId(e.target.value)}
              className="rounded-xl border border-black/15 dark:border-white/15 bg-transparent px-3 py-2 text-xs font-semibold"
            >
              <option value="">General Facility Incident</option>
              {sessions.map((s) => (
                <option key={s.id} value={s.id}>
                  Session {s.vehicleReg}
                </option>
              ))}
            </select>
            <div className="flex gap-2">
              <input
                type="text"
                value={incidentDesc}
                onChange={(e) => setIncidentDesc(e.target.value)}
                placeholder="Describe damage, gate jam, or violation..."
                className="flex-1 rounded-xl border border-black/15 dark:border-white/15 bg-transparent px-3 py-2 text-xs"
              />
              <button
                type="submit"
                className="rounded-xl bg-amber-600 px-4 py-2 text-xs font-bold text-white hover:bg-amber-700"
              >
                Report
              </button>
            </div>
          </div>
        </form>
      </div>
    </RolePortalShell>
  );
};
