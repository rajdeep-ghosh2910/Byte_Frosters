import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  ArrowRight,
  Building2,
  CalendarCheck,
  CarFront,
  Compass,
  Download,
  FileText,
  IndianRupee,
  LayoutDashboard,
  LifeBuoy,
  Lock,
  MapPin,
  Plus,
  RefreshCw,
  ShieldCheck,
  Users,
} from 'lucide-react';
import { RolePortalShell } from '../../components/shared/RolePortalShell';
import { StatusBadge } from '../../components/shared/StatusBadge';
import { getAuthToken, parkViewApi, setAuthToken } from '../../lib/api';
import {
  AttendantItem,
  OwnerSettlementItem,
  PrivateBookingItem,
  PrivatePropertyItem,
  privateNetworkApi,
} from '../../lib/privateApi';
import { useParkViewStore } from '../../store/useParkViewStore';

const PARTNER_NAV = [
  { to: '/partner/dashboard', label: 'Overview & Watch', icon: LayoutDashboard, end: true },
  { to: '/partner/dashboard?tab=settlements', label: 'Monthly Earnings', icon: IndianRupee, end: true },
  { to: '/partner/dashboard?tab=support', label: 'Support Requests', icon: LifeBuoy, end: true },
  { to: '/partner/apply', label: 'Register Property', icon: Plus, end: true },
  { to: '/driver', label: 'Customer Garage Map', icon: Compass, end: false },
];

export const PartnerDashboardPage: React.FC = () => {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const pushToast = useParkViewStore((s) => s.pushToast);
  const currentRole = useParkViewStore((s) => s.role);
  const setSession = useParkViewStore((s) => s.setSession);

  const initialTab = (searchParams.get('tab') as 'overview' | 'settlements' | 'support' | null) || 'overview';
  const [tab, setTab] = useState<'overview' | 'settlements' | 'support'>(initialTab);

  useEffect(() => {
    const t = searchParams.get('tab') as 'overview' | 'settlements' | 'support' | null;
    if (t && (t === 'overview' || t === 'settlements' || t === 'support')) {
      setTab(t);
    } else if (!t) {
      setTab('overview');
    }
  }, [searchParams]);
  const [properties, setProperties] = useState<PrivatePropertyItem[]>([]);
  const [selectedPropId, setSelectedPropId] = useState<string | null>(null);
  const [detail, setDetail] = useState<Record<string, unknown> | null>(null);
  const [settlements, setSettlements] = useState<OwnerSettlementItem[]>([]);
  const [payouts, setPayouts] = useState<Array<Record<string, unknown>>>([]);
  const [loading, setLoading] = useState(true);
  const [authRequired, setAuthRequired] = useState(false);
  const [signingIn, setSigningIn] = useState(false);

  const hasPartnerRole = ['property_owner', 'super_admin', 'operations_manager', 'finance_manager'].includes(currentRole ?? '');

  // Support / Change Request state
  const [reqCategory, setReqCategory] = useState('partnership_inquiry');
  const [reqDescription, setReqDescription] = useState('');
  const [submittingReq, setSubmittingReq] = useState(false);

  const loadData = useCallback(async (preferredId?: string | null, force = false) => {
    if (!force && (!getAuthToken() || !hasPartnerRole)) {
      setAuthRequired(true);
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const [propsRes, payRes] = await Promise.all([
        privateNetworkApi.getMyProperties(),
        privateNetworkApi.listPayouts(),
      ]);
      setAuthRequired(false);
      setProperties(propsRes.properties);
      setSettlements(payRes.settlements);
      setPayouts(payRes.payouts);
      const firstId = preferredId ?? propsRes.properties[0]?.id ?? null;
      setSelectedPropId(firstId);
      if (firstId) {
        const d = await privateNetworkApi.getPropertyDetail(firstId);
        setDetail(d);
      }
    } catch {
      setAuthRequired(true);
    } finally {
      setLoading(false);
    }
  }, [hasPartnerRole]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleQuickPartnerSignIn = async () => {
    setSigningIn(true);
    try {
      const res = await parkViewApi.login({
        role: 'property_owner',
        identifier: 'partner@parkview.in',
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
      pushToast({
        title: 'Signed in as Debashis Ghosh (Partner)',
        description: 'Loaded Ballygunge Heritage Courtyard (PV-KOL-001).',
        tone: 'success',
      });
      await loadData(null, true);
    } catch (err) {
      pushToast({
        title: 'Demo login failed',
        description: err instanceof Error ? err.message : 'Ensure backend is running.',
        tone: 'error',
      });
    } finally {
      setSigningIn(false);
    }
  };

  const selectedProperty = properties.find((p) => p.id === selectedPropId) ?? properties[0] ?? null;
  const totalNetPaid = settlements
    .filter((s) => s.status === 'paid')
    .reduce((acc, s) => acc + s.netPayout, 0);
  const pendingSettlements = settlements
    .filter((s) => s.status !== 'paid')
    .reduce((acc, s) => acc + s.netPayout, 0);

  const downloadStatement = (s: OwnerSettlementItem) => {
    const propName =
      properties.find((p) => p.id === s.propertyId)?.propertyName ||
      properties.find((p) => p.id === s.propertyId)?.propertyCode ||
      s.propertyId;
    const lines = [
      'PARKVIEW PRIVATE PARKING NETWORK — MONTHLY OWNER SETTLEMENT STATEMENT',
      'Tagline: Your Space. Our Management. Shared Growth.',
      '----------------------------------------------------------------------',
      `Settlement Code : ${s.settlementCode}`,
      `Period Month    : ${s.periodMonth}`,
      `Property        : ${propName}`,
      `Verified Slots  : ${s.verifiedCapacity}`,
      `Operating Days  : ${s.operatingDays}`,
      `Billable Slot-Days : ${s.billableOccupiedSlotDays} (${s.occupancyPct}% avg occupancy)`,
      `Contract Rate   : INR ${s.ratePerSlotDay} per occupied slot-day`,
      `Gross Payout    : INR ${s.grossPayout}`,
      `Adjustments     : INR ${s.adjustments}`,
      `Net Payout      : INR ${s.netPayout}`,
      `Status          : ${s.status.toUpperCase()}`,
      `Notes           : ${s.notes || 'Standard automated occupancy settlement'}`,
      '----------------------------------------------------------------------',
      'Operated centrally by ParkView. Occupancy & payout records are audit-locked.',
    ].join('\n');

    const blob = new Blob([lines], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${s.settlementCode}-${s.periodMonth}.txt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleRaiseSupport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedProperty || !reqDescription.trim()) return;
    setSubmittingReq(true);
    try {
      await privateNetworkApi.raiseSupportRequest({
        property_id: selectedProperty.id,
        category: reqCategory,
        description: reqDescription.trim(),
      });
      pushToast({
        title: 'Request sent to ParkView Operations',
        description: 'Our operations desk will respond shortly.',
        tone: 'success',
      });
      setReqDescription('');
      const refreshed = await privateNetworkApi.getPropertyDetail(selectedProperty.id);
      setDetail(refreshed);
    } catch (err) {
      pushToast({
        title: 'Could not submit request',
        description: err instanceof Error ? err.message : 'Please try again.',
        tone: 'error',
      });
    } finally {
      setSubmittingReq(false);
    }
  };

  const slots = (detail?.slots as Array<{ id: string; status: string }> | undefined) ?? [];
  const agreement = (detail?.agreement as Record<string, unknown> | undefined) ?? null;
  const propertyBookings = (detail?.bookings as PrivateBookingItem[] | undefined) ?? [];
  const assignedAttendants = (detail?.attendants as AttendantItem[] | undefined) ?? [];
  const propertyDocs = (detail?.documents as Array<Record<string, unknown>> | undefined) ?? [];
  const propertyIncidents = (detail?.incidents as Array<Record<string, unknown>> | undefined) ?? [];
  const freeSlotsCount = slots.filter((s) => s.status === 'available').length;
  const totalSlotsCount = slots.length || selectedProperty?.verifiedCapacity || selectedProperty?.estimatedCapacity || 0;
  const procedureSteps = [
    'Submitted',
    'Under Review',
    'Inspection Scheduled',
    'More Information Required',
    'Approved',
    'Agreement Pending',
    'Active',
  ];

  useEffect(() => {
    if (authRequired || !selectedPropId) return;
    const timer = setInterval(() => {
      void privateNetworkApi.getPropertyDetail(selectedPropId).then(setDetail).catch(() => {});
    }, 8000);
    return () => clearInterval(timer);
  }, [authRequired, selectedPropId]);

  return (
    <RolePortalShell roleLabel="Parking Partner" accentClass="bg-emerald-700 text-white" navItems={PARTNER_NAV}>
      <div className="mx-auto max-w-6xl px-4 py-6 sm:px-6 lg:px-8 space-y-6">
        <header className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 dark:bg-emerald-950/60 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-300">
              <Building2 className="h-3.5 w-3.5" /> ParkView Private Parking Network
            </span>
            <h1 className="mt-2 font-display text-2xl font-extrabold tracking-tight sm:text-3xl">
              Partner Property &amp; Earnings Portal
            </h1>
            <p className="mt-0.5 text-sm text-[#4B5262] dark:text-slate-400">
              Your Space. Our Management. Shared Growth.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void loadData()}
              className="inline-flex items-center gap-1.5 rounded-xl border border-black/10 dark:border-white/10 bg-white dark:bg-slate-800 px-3.5 py-2 text-xs font-bold"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
              Refresh
            </button>
            <button
              type="button"
              onClick={() => navigate('/partner/apply')}
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-700 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-800"
            >
              <Plus className="h-3.5 w-3.5" /> Add Property
            </button>
          </div>
        </header>

        {/* Centralized Control Notice */}
        <div className="flex items-start gap-3 rounded-2xl border border-emerald-200 dark:border-emerald-800/60 bg-emerald-50/70 dark:bg-emerald-950/40 px-4 py-3 text-xs text-emerald-900 dark:text-emerald-200">
          <Lock className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700 dark:text-emerald-400" />
          <div>
            <span className="font-bold">Centralized ParkView Management:</span> Pricing, customer bookings,
            attendant staffing, and occupancy logs are centrally managed and audit-locked by ParkView.
            Monthly payouts follow <span className="font-semibold">Billable Occupied Slot-Days × Contractual Rate</span>.
          </div>
        </div>

        {authRequired && (
          <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-emerald-400/50 bg-white dark:bg-slate-900 p-5 shadow-sm">
            <div>
              <h2 className="font-display text-base font-bold">
                Sign in with Property Partner credentials to load live earnings
              </h2>
              <p className="mt-0.5 text-xs text-[#717889]">
                Pitch Demo Account: <span className="font-mono-tabular font-semibold">partner@parkview.in</span> • OTP <span className="font-mono-tabular font-semibold">482910</span>
              </p>
            </div>
            <button
              type="button"
              onClick={() => void handleQuickPartnerSignIn()}
              disabled={signingIn}
              className="inline-flex items-center gap-2 rounded-xl bg-emerald-700 px-5 py-2.5 text-xs font-bold text-white shadow-sm hover:bg-emerald-800 disabled:opacity-60"
            >
              {signingIn ? 'Signing in...' : 'One-Click Partner Demo Sign-In →'}
            </button>
          </div>
        )}

        {/* Summary KPI Cards */}
        <div className="grid gap-4 sm:grid-cols-3">
          <div className="rounded-2xl border border-black/8 dark:border-white/10 bg-white dark:bg-slate-900 p-5 shadow-sm">
            <p className="text-xs font-semibold uppercase tracking-wider text-[#717889]">
              Registered Properties
            </p>
            <p className="mt-1 font-mono-tabular text-3xl font-extrabold">{properties.length}</p>
            <p className="mt-1 text-xs text-emerald-700 dark:text-emerald-400">
              {properties.filter((p) => p.status === 'Active').length} active in network
            </p>
          </div>
          <div className="rounded-2xl border border-black/8 dark:border-white/10 bg-white dark:bg-slate-900 p-5 shadow-sm">
            <p className="text-xs font-semibold uppercase tracking-wider text-[#717889]">
              Settled Payouts (Paid)
            </p>
            <p className="mt-1 font-mono-tabular text-3xl font-extrabold text-emerald-700 dark:text-emerald-400">
              ₹{totalNetPaid.toLocaleString('en-IN')}
            </p>
            <p className="mt-1 text-xs text-[#717889]">
              {payouts.length} disbursement record(s)
            </p>
          </div>
          <div className="rounded-2xl border border-black/8 dark:border-white/10 bg-white dark:bg-slate-900 p-5 shadow-sm">
            <p className="text-xs font-semibold uppercase tracking-wider text-[#717889]">
              Pending Approval / Settlement
            </p>
            <p className="mt-1 font-mono-tabular text-3xl font-extrabold">
              ₹{pendingSettlements.toLocaleString('en-IN')}
            </p>
            <p className="mt-1 text-xs text-[#717889]">Calculated by occupancy engine</p>
          </div>
        </div>

        {/* Section Tabs */}
        <div className="flex flex-wrap gap-2">
          {[
            { id: 'overview', label: 'Approved Properties & Occupancy' },
            { id: 'settlements', label: 'Monthly Earnings & Statements' },
            { id: 'support', label: 'Raise Support / Change Request' },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => {
                const nextTab = t.id as 'overview' | 'settlements' | 'support';
                setTab(nextTab);
                setSearchParams(nextTab === 'overview' ? {} : { tab: nextTab });
              }}
              className={`rounded-xl px-4 py-2 text-xs font-bold transition ${
                tab === t.id
                  ? 'bg-emerald-700 text-white shadow-sm'
                  : 'border border-black/10 dark:border-white/10 bg-white dark:bg-slate-900 text-[#4B5262] dark:text-slate-300'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {properties.length === 0 && !loading ? (
          <div className="rounded-3xl border border-dashed border-black/15 dark:border-white/15 bg-white dark:bg-slate-900 p-10 text-center">
            <h2 className="font-display text-lg font-bold">No properties linked to your account yet</h2>
            <p className="mt-1 text-xs text-[#717889]">
              Submit a new property application to join the ParkView Private Parking Network.
            </p>
            <button
              type="button"
              onClick={() => navigate('/partner/apply')}
              className="mt-4 rounded-xl bg-emerald-700 px-5 py-2.5 text-xs font-bold text-white"
            >
              Register Your Property
            </button>
          </div>
        ) : null}

        {tab === 'overview' && properties.length > 0 && (
          <div className="grid gap-6 lg:grid-cols-12">
            <div className="space-y-3 lg:col-span-5">
              {properties.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => {
                    setSelectedPropId(p.id);
                    void privateNetworkApi.getPropertyDetail(p.id).then(setDetail);
                  }}
                  className={`w-full rounded-2xl border p-4 text-left transition ${
                    selectedProperty?.id === p.id
                      ? 'border-emerald-600 bg-emerald-50/50 dark:bg-emerald-950/30'
                      : 'border-black/10 dark:border-white/10 bg-white dark:bg-slate-900'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono-tabular text-xs font-bold text-emerald-700 dark:text-emerald-400">
                      {p.propertyCode || 'Verification Pending'}
                    </span>
                    <StatusBadge
                      variant={p.status === 'Active' ? 'live' : 'held'}
                      label={p.status}
                    />
                  </div>
                  <p className="mt-1.5 font-display text-base font-bold">{p.propertyName}</p>
                  <p className="mt-0.5 text-xs text-[#717889]">{p.fullAddress}</p>
                  <div className="mt-3 flex flex-wrap gap-2.5 text-xs text-[#4B5262] dark:text-slate-300">
                    <span>Type: {p.propertyType}</span>
                    <span>• Area: {p.approxAreaSqft.toLocaleString('en-IN')} sq ft</span>
                    <span>• Capacity: {p.verifiedCapacity ?? p.estimatedCapacity} slots</span>
                    <span>• Rate: ₹{p.compensationRate ?? 'TBD'}/slot-day</span>
                  </div>
                </button>
              ))}
            </div>

            {selectedProperty && (
              <div className="space-y-5 rounded-2xl border border-black/10 dark:border-white/10 bg-white dark:bg-slate-900 p-6 lg:col-span-7">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-black/8 dark:border-white/10 pb-4">
                  <div>
                    <h2 className="font-display text-xl font-bold">{selectedProperty.propertyName}</h2>
                    <p className="mt-0.5 flex items-center gap-1 text-xs text-[#717889]">
                      <MapPin className="h-3.5 w-3.5 text-emerald-700" />
                      {selectedProperty.propertyCode || 'Property ID pending approval'} • {selectedProperty.fullAddress}
                    </p>
                  </div>
                  <StatusBadge
                    variant={selectedProperty.status === 'Active' ? 'live' : 'PRIVATE_PROPERTY'}
                    label={selectedProperty.status}
                  />
                </div>

                {/* Live Watch Metrics: Area, Slots Free, New Bookings, Attendants */}
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 text-xs">
                  <div className="rounded-xl bg-[#F6F5F1] dark:bg-slate-800/70 p-3">
                    <p className="font-semibold text-[#717889]">Property Area</p>
                    <p className="mt-1 font-mono-tabular text-base font-extrabold">
                      {selectedProperty.approxAreaSqft.toLocaleString('en-IN')} <span className="text-[11px] font-normal">sq ft</span>
                    </p>
                  </div>
                  <div className="rounded-xl bg-emerald-50/70 dark:bg-emerald-950/40 p-3">
                    <p className="font-semibold text-emerald-800 dark:text-emerald-300">Slots Free Now</p>
                    <p className="mt-1 font-mono-tabular text-base font-extrabold text-emerald-700 dark:text-emerald-400">
                      {selectedProperty.status === 'Active' ? `${freeSlotsCount} / ${totalSlotsCount}` : `Est ${selectedProperty.estimatedCapacity}`}
                    </p>
                  </div>
                  <div className="rounded-xl bg-[#F6F5F1] dark:bg-slate-800/70 p-3">
                    <p className="font-semibold text-[#717889]">Live Bookings</p>
                    <p className="mt-1 font-mono-tabular text-base font-extrabold">
                      {propertyBookings.length}
                    </p>
                  </div>
                  <div className="rounded-xl bg-[#F6F5F1] dark:bg-slate-800/70 p-3">
                    <p className="font-semibold text-[#717889]">Attendants</p>
                    <p className="mt-1 font-mono-tabular text-base font-extrabold">
                      {assignedAttendants.length}
                    </p>
                  </div>
                </div>

                {/* Onboarding & Operations Procedure Tracker */}
                <div className="rounded-xl border border-emerald-200 dark:border-emerald-800/50 bg-emerald-50/40 dark:bg-emerald-950/20 p-4 text-xs space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="font-bold text-emerald-900 dark:text-emerald-200">
                      Approval &amp; Live Operations Procedure
                    </p>
                    {selectedProperty.status === 'More Information Required' ? (
                      <button
                        type="button"
                        onClick={() => navigate(`/partner/apply?propertyId=${encodeURIComponent(selectedProperty.id)}`)}
                        className="inline-flex items-center gap-1 rounded-lg bg-emerald-700 px-3 py-1.5 font-bold text-white hover:bg-emerald-800"
                      >
                        <FileText className="h-3.5 w-3.5" /> Provide Requested Information →
                      </button>
                    ) : selectedProperty.status !== 'Active' ? (
                      <span className="text-[11px] font-semibold text-[#717889]">
                        ParkView review is in progress. Refresh the dashboard for status updates.
                      </span>
                    ) : (
                      selectedProperty.linkedLocationId && (
                        <button
                          type="button"
                          onClick={() =>
                            navigate(`/driver/location/${selectedProperty.linkedLocationId}`)
                          }
                          className="inline-flex items-center gap-1 rounded-lg bg-slate-900 dark:bg-emerald-700 px-3 py-1.5 font-bold text-white"
                        >
                          <CalendarCheck className="h-3.5 w-3.5" /> New Booking / Test Customer View →
                        </button>
                      )
                    )}
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {procedureSteps.map((st, idx) => {
                      const activeIdx = procedureSteps.indexOf(selectedProperty.status);
                      const completed = activeIdx >= idx;
                      return (
                        <span
                          key={st}
                          className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold ${
                            selectedProperty.status === st
                              ? 'bg-emerald-700 text-white'
                              : completed
                              ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/50 dark:text-emerald-200'
                              : 'bg-white text-slate-500 dark:bg-slate-800 dark:text-slate-400'
                          }`}
                        >
                          {idx + 1}. {st}
                        </span>
                      );
                    })}
                  </div>
                </div>

                <div className="grid gap-3 sm:grid-cols-2 text-xs">
                  <div className="rounded-xl bg-[#F6F5F1] dark:bg-slate-800/70 p-3.5">
                    <p className="font-semibold text-[#717889]">Contractual Owner Rate</p>
                    <p className="mt-1 font-mono-tabular text-lg font-extrabold text-emerald-700 dark:text-emerald-400">
                      ₹{selectedProperty.compensationRate ?? 'Pending Agreement'} / occupied slot-day
                    </p>
                  </div>
                  <div className="rounded-xl bg-[#F6F5F1] dark:bg-slate-800/70 p-3.5">
                    <p className="font-semibold text-[#717889]">ParkView Customer Tariff (Managed)</p>
                    <p className="mt-1 font-mono-tabular text-lg font-extrabold">
                      ₹{selectedProperty.hourlyRate}/hr • ₹{selectedProperty.dailyRate}/day
                    </p>
                  </div>
                </div>

                {agreement && (
                  <div className="rounded-xl border border-emerald-200 dark:border-emerald-800/50 bg-emerald-50/40 dark:bg-emerald-950/20 p-3.5 text-xs">
                    <p className="flex items-center gap-1.5 font-bold text-emerald-800 dark:text-emerald-300">
                      <ShieldCheck className="h-4 w-4" /> Agreement {String(agreement.agreementCode || agreement.agreementNumber || 'Active')}
                    </p>
                    <p className="mt-1 text-[#4B5262] dark:text-slate-300">
                      {String(agreement.termsSummary || '')} • Valid{' '}
                      {String(agreement.effectiveFrom || '')} to {String(agreement.effectiveTo || '')}
                    </p>
                  </div>
                )}

                {/* Facilities, Vehicle Types, Uploaded Docs & Verification Notes */}
                <div className="grid gap-3 sm:grid-cols-2 text-xs">
                  <div className="rounded-xl border border-black/8 dark:border-white/10 p-3.5 space-y-2">
                    <p className="font-bold text-[#4B5262] dark:text-slate-300">
                      Facilities &amp; Supported Vehicles
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {selectedProperty.vehicleTypes.map((vt) => (
                        <span
                          key={vt}
                          className="rounded-md bg-emerald-700/10 px-2 py-0.5 font-semibold text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-200"
                        >
                          {vt}
                        </span>
                      ))}
                      {Object.entries(selectedProperty.facilities || {})
                        .filter(([, enabled]) => Boolean(enabled))
                        .map(([k]) => (
                          <span
                            key={k}
                            className="rounded-md bg-[#F6F5F1] px-2 py-0.5 capitalize text-[#4B5262] dark:bg-slate-800 dark:text-slate-300"
                          >
                            {k.replace(/([A-Z])/g, ' $1')}
                          </span>
                        ))}
                    </div>
                  </div>

                  <div className="rounded-xl border border-black/8 dark:border-white/10 p-3.5 space-y-2">
                    <p className="font-bold text-[#4B5262] dark:text-slate-300">
                      Verification Docs ({propertyDocs.length}) &amp; Notes
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {propertyDocs.length === 0 ? (
                        <span className="text-[#717889]">No documents attached.</span>
                      ) : (
                        propertyDocs.map((d) => (
                          <span
                            key={String(d.id)}
                            className="inline-flex items-center gap-1 rounded-md border border-black/10 dark:border-white/10 px-2 py-0.5"
                          >
                            <FileText className="h-3 w-3 text-emerald-700" />
                            {String(d.fileName)}
                          </span>
                        ))
                      )}
                    </div>
                    {selectedProperty.verificationNotes && (
                      <p className="text-[11px] text-[#717889]">
                        Admin Note: {selectedProperty.verificationNotes}
                      </p>
                    )}
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between">
                    <p className="text-xs font-bold uppercase tracking-wider text-[#717889]">
                      Live Managed Slot Map ({freeSlotsCount} free of {slots.length} bays)
                    </p>
                    <span className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                      Auto-syncing live
                    </span>
                  </div>
                  {slots.length === 0 ? (
                    <p className="mt-2 text-xs text-[#717889]">
                      Parking slots will appear after ParkView completes verification and activation.
                    </p>
                  ) : (
                    <div className="mt-3 grid grid-cols-4 gap-2 sm:grid-cols-6">
                      {slots.map((slot) => (
                        <div
                          key={slot.id}
                          className={`rounded-xl border px-2 py-2 text-center font-mono-tabular text-xs font-bold ${
                            slot.status === 'available'
                              ? 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300'
                              : 'border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-800 dark:bg-amber-950/50 dark:text-amber-300'
                          }`}
                        >
                          {slot.id.split('-').pop()}
                          <div className="text-[10px] font-normal capitalize">{slot.status}</div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Live Parking Bookings & Assigned Attendants Watch (Read-Only) */}
                <div className="grid gap-4 sm:grid-cols-12 pt-2 border-t border-black/8 dark:border-white/10">
                  <div className="sm:col-span-8 space-y-2">
                    <div className="flex items-center justify-between">
                      <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#717889]">
                        <CarFront className="h-3.5 w-3.5 text-emerald-700" /> Live Parking Bookings Watch ({propertyBookings.length})
                      </p>
                      {selectedProperty.linkedLocationId && (
                        <button
                          type="button"
                          onClick={() => navigate(`/driver/location/${selectedProperty.linkedLocationId}`)}
                          className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700 hover:underline dark:text-emerald-400"
                        >
                          Create Test Booking <ArrowRight className="h-3 w-3" />
                        </button>
                      )}
                    </div>
                    {propertyBookings.length === 0 ? (
                      <p className="rounded-xl bg-[#F6F5F1] dark:bg-slate-800/60 p-3 text-xs text-[#717889]">
                        No customer bookings recorded yet for this property.
                      </p>
                    ) : (
                      <div className="space-y-1.5 max-h-48 overflow-y-auto">
                        {propertyBookings.map((b) => (
                          <div
                            key={b.id}
                            className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[#F6F5F1] dark:bg-slate-800/60 px-3 py-2 text-xs"
                          >
                            <div>
                              <p className="font-mono-tabular font-bold">
                                {b.vehicleReg} • Bay {b.slotId} • PIN {b.bookingPin}
                              </p>
                              <p className="text-[11px] text-[#717889]">
                                {b.bookingMode} • Paid ₹{b.amountPaid} • {new Date(b.createdAt).toLocaleTimeString()}
                              </p>
                            </div>
                            <span className="rounded-full bg-emerald-100 dark:bg-emerald-950/60 px-2.5 py-0.5 font-bold capitalize text-emerald-800 dark:text-emerald-300">
                              {b.status}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="sm:col-span-4 space-y-2">
                    <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#717889]">
                      <Users className="h-3.5 w-3.5 text-emerald-700" /> Assigned Staff
                    </p>
                    {assignedAttendants.length === 0 ? (
                      <p className="rounded-xl bg-[#F6F5F1] dark:bg-slate-800/60 p-3 text-xs text-[#717889]">
                        Awaiting attendant shift assignment.
                      </p>
                    ) : (
                      <div className="space-y-1.5">
                        {assignedAttendants.map((a) => (
                          <div
                            key={a.id}
                            className="rounded-xl bg-[#F6F5F1] dark:bg-slate-800/60 px-3 py-2 text-xs"
                          >
                            <p className="font-bold">{a.fullName}</p>
                            <p className="text-[11px] text-[#717889]">{a.mobile}</p>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {tab === 'settlements' && (
          <div className="rounded-2xl border border-black/10 dark:border-white/10 bg-white dark:bg-slate-900 p-6">
            <h2 className="flex items-center gap-2 font-display text-lg font-bold">
              <IndianRupee className="h-5 w-5 text-emerald-700" /> Monthly Occupancy Settlements
            </h2>
            {settlements.length === 0 ? (
              <p className="mt-4 text-xs text-[#717889]">
                No monthly settlement statements generated yet. Settlements appear at cycle close after
                occupancy verification and Finance approval.
              </p>
            ) : (
              <div className="mt-4 overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-black/10 dark:border-white/10 text-[#717889]">
                    <tr>
                      <th className="py-2.5 pr-4">Code</th>
                      <th className="py-2.5 pr-4">Month</th>
                      <th className="py-2.5 pr-4">Billable Slot-Days</th>
                      <th className="py-2.5 pr-4">Occupancy</th>
                      <th className="py-2.5 pr-4">Rate</th>
                      <th className="py-2.5 pr-4">Net Payout</th>
                      <th className="py-2.5 pr-4">Status</th>
                      <th className="py-2.5">Statement</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-black/6 dark:divide-white/8">
                    {settlements.map((s) => (
                      <tr key={s.id}>
                        <td className="py-3 pr-4 font-mono-tabular font-bold">{s.settlementCode}</td>
                        <td className="py-3 pr-4">{s.periodMonth}</td>
                        <td className="py-3 pr-4 font-mono-tabular">{s.billableOccupiedSlotDays}</td>
                        <td className="py-3 pr-4 font-mono-tabular">{s.occupancyPct}%</td>
                        <td className="py-3 pr-4 font-mono-tabular">₹{s.ratePerSlotDay}</td>
                        <td className="py-3 pr-4 font-mono-tabular font-bold text-emerald-700 dark:text-emerald-400">
                          ₹{s.netPayout.toLocaleString('en-IN')}
                        </td>
                        <td className="py-3 pr-4 capitalize">{s.status}</td>
                        <td className="py-3">
                          <button
                            type="button"
                            onClick={() => downloadStatement(s)}
                            className="inline-flex items-center gap-1 rounded-lg bg-emerald-50 dark:bg-emerald-950/60 px-2.5 py-1 font-bold text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100"
                          >
                            <Download className="h-3.5 w-3.5" /> Statement
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {tab === 'support' && (
          <div className="grid gap-6 lg:grid-cols-12">
            <form
              onSubmit={handleRaiseSupport}
              className="rounded-2xl border border-black/10 dark:border-white/10 bg-white dark:bg-slate-900 p-6 space-y-4 lg:col-span-6"
            >
              <h2 className="flex items-center gap-2 font-display text-lg font-bold">
                <LifeBuoy className="h-5 w-5 text-emerald-700" /> Raise Support or Partnership Request
              </h2>
              <div>
                <label className="text-xs font-semibold text-[#4B5262] dark:text-slate-300">
                  Property
                </label>
                <select
                  value={selectedProperty?.id ?? ''}
                  onChange={(e) => setSelectedPropId(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-black/15 dark:border-white/15 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
                >
                  {properties.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.propertyCode || 'Pending'} — {p.propertyName}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-xs font-semibold text-[#4B5262] dark:text-slate-300">
                  Request Category
                </label>
                <select
                  value={reqCategory}
                  onChange={(e) => setReqCategory(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-black/15 dark:border-white/15 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
                >
                  <option value="partnership_inquiry">Partnership Status / Pause Inquiry</option>
                  <option value="property_change">Property Capacity or Facility Update</option>
                  <option value="settlement_query">Settlement Statement Clarification</option>
                  <option value="maintenance_issue">Site Infrastructure / Security Support</option>
                </select>
              </div>
              <div>
                <label className="text-xs font-semibold text-[#4B5262] dark:text-slate-300">
                  Details
                </label>
                <textarea
                  rows={4}
                  required
                  value={reqDescription}
                  onChange={(e) => setReqDescription(e.target.value)}
                  placeholder="Describe your maintenance, agreement, or property status request..."
                  className="mt-1 w-full rounded-xl border border-black/15 dark:border-white/15 bg-transparent px-3 py-2 text-sm"
                />
              </div>
              <button
                type="submit"
                disabled={submittingReq || !selectedProperty}
                className="inline-flex items-center gap-2 rounded-xl bg-emerald-700 px-5 py-2.5 text-xs font-bold text-white hover:bg-emerald-800 disabled:opacity-50"
              >
                <FileText className="h-4 w-4" />
                {submittingReq ? 'Sending...' : 'Submit to ParkView Operations'}
              </button>
            </form>

            <div className="rounded-2xl border border-black/10 dark:border-white/10 bg-white dark:bg-slate-900 p-6 space-y-3 lg:col-span-6">
              <h2 className="font-display text-lg font-bold">
                Submitted Support &amp; Change Requests ({propertyIncidents.length})
              </h2>
              {propertyIncidents.length === 0 ? (
                <p className="text-xs text-[#717889]">
                  No support or change requests raised yet for {selectedProperty?.propertyName || 'this property'}.
                </p>
              ) : (
                <div className="space-y-2.5">
                  {propertyIncidents.map((inc) => (
                    <div
                      key={String(inc.id)}
                      className="rounded-xl border border-black/8 dark:border-white/10 bg-[#F6F5F1] dark:bg-slate-800/60 p-3.5 text-xs"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold capitalize">
                          {String(inc.category).replace(/_/g, ' ')}
                        </span>
                        <span className="rounded-full bg-emerald-100 dark:bg-emerald-950/60 px-2.5 py-0.5 text-[11px] font-bold capitalize text-emerald-800 dark:text-emerald-300">
                          {String(inc.status || 'open')}
                        </span>
                      </div>
                      <p className="mt-1 text-[#4B5262] dark:text-slate-300">
                        {String(inc.description)}
                      </p>
                      <p className="mt-1 text-[11px] text-[#717889]">
                        {new Date(Number(inc.createdAt || Date.now())).toLocaleString()}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </RolePortalShell>
  );
};
