import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  BarChart3,
  Building2,
  CalendarCheck,
  CheckCircle2,
  ClipboardCheck,
  Droplets,
  FileCheck2,
  FileText,
  IndianRupee,
  LayoutDashboard,
  MapPin,
  Receipt,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Users,
  Wallet,
  Zap,
} from 'lucide-react';
import { RolePortalShell } from '../../components/shared/RolePortalShell';
import { StatusBadge } from '../../components/shared/StatusBadge';
import { getAuthToken, parkViewApi, setAuthToken } from '../../lib/api';
import {
  AttendantItem,
  AutoCareServiceItem,
  MonthlySubscriptionItem,
  OwnerSettlementItem,
  PrivateBookingItem,
  PrivatePropertyItem,
  SubscriptionPlanItem,
  privateNetworkApi,
} from '../../lib/privateApi';
import { useParkViewStore } from '../../store/useParkViewStore';
import { ConcertOperationsPanel } from './ConcertOperationsPanel';

type AdminSection =
  | 'overview'
  | 'applications'
  | 'properties'
  | 'slots_occupancy'
  | 'bookings'
  | 'attendants'
  | 'monthly'
  | 'autocare'
  | 'compensation'
  | 'settlements'
  | 'expenses'
  | 'contracts'
  | 'incidents'
  | 'reports'
  | 'concerts';

const SIDEBAR_SECTIONS: Array<{
  id: AdminSection;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'applications', label: 'Property Applications', icon: ClipboardCheck },
  { id: 'properties', label: 'Property Management', icon: Building2 },
  { id: 'slots_occupancy', label: 'Parking Slots & Live Occupancy', icon: Activity },
  { id: 'bookings', label: 'Bookings', icon: CalendarCheck },
  { id: 'attendants', label: 'Attendant Management', icon: Users },
  { id: 'monthly', label: 'Monthly Subscriptions', icon: ShieldCheck },
  { id: 'autocare', label: 'AutoCare', icon: Droplets },
  { id: 'compensation', label: 'Owner Compensation', icon: Wallet },
  { id: 'settlements', label: 'Monthly Settlements', icon: IndianRupee },
  { id: 'expenses', label: 'Operating Expenses', icon: Receipt },
  { id: 'contracts', label: 'Contracts', icon: FileCheck2 },
  { id: 'incidents', label: 'Incidents & Complaints', icon: AlertTriangle },
  { id: 'reports', label: 'Analytics & Reports', icon: BarChart3 },
  { id: 'concerts', label: 'Concert Operations', icon: CalendarCheck },
];

const ADMIN_SHELL_NAV = [
  { to: '/admin/private-network', label: 'Private Network Admin', icon: Building2, end: true },
  { to: '/attendant', label: 'Attendant Console', icon: Users, end: true },
  { to: '/driver/monthly', label: 'Monthly & AutoCare', icon: Droplets, end: true },
];

export const PrivateNetworkAdminPage: React.FC = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const queryTab = searchParams.get('tab') as AdminSection | null;
  const queryPropId = searchParams.get('propertyId') || '';

  const pushToast = useParkViewStore((s) => s.pushToast);
  const currentRole = useParkViewStore((s) => s.role);
  const setSession = useParkViewStore((s) => s.setSession);

  const [section, setSection] = useState<AdminSection>(queryTab || 'overview');
  const [loading, setLoading] = useState(true);
  const [authRequired, setAuthRequired] = useState(false);

  const hasAdminRole = ['super_admin', 'operations_manager', 'finance_manager'].includes(currentRole ?? '');

  const [kpis, setKpis] = useState<Record<string, number>>({});
  const [properties, setProperties] = useState<PrivatePropertyItem[]>([]);
  const [selectedPropId, setSelectedPropId] = useState<string>(queryPropId);
  const [selectedDetail, setSelectedDetail] = useState<Record<string, unknown> | null>(null);
  const [bookings, setBookings] = useState<PrivateBookingItem[]>([]);
  const [subscriptions, setSubscriptions] = useState<MonthlySubscriptionItem[]>([]);
  const [plans, setPlans] = useState<SubscriptionPlanItem[]>([]);
  const [careServices, setCareServices] = useState<AutoCareServiceItem[]>([]);
  const [attendants, setAttendants] = useState<AttendantItem[]>([]);
  const [settlements, setSettlements] = useState<OwnerSettlementItem[]>([]);
  const [expenses, setExpenses] = useState<Array<Record<string, unknown>>>([]);
  const [agreements, setAgreements] = useState<Array<Record<string, unknown>>>([]);
  const [incidents, setIncidents] = useState<Array<Record<string, unknown>>>([]);
  const [auditLogs, setAuditLogs] = useState<Array<Record<string, unknown>>>([]);

  // Application review & inspection form
  const [inspDate, setInspDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [inspResult, setInspResult] = useState<'scheduled' | 'passed' | 'failed' | 'info_required'>('passed');
  const [verifiedCap, setVerifiedCap] = useState('12');
  const [compRate, setCompRate] = useState('60');
  const [hourlyRate, setHourlyRate] = useState('50');
  const [dailyRate, setDailyRate] = useState('300');
  const [reviewNotes, setReviewNotes] = useState('');

  // Attendant form
  const [attName, setAttName] = useState('');
  const [attMobile, setAttMobile] = useState('');
  const [attEmail, setAttEmail] = useState('');
  const [attIdRef, setAttIdRef] = useState('AADHAAR-9901');
  const [shiftDate, setShiftDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [shiftWindow, setShiftWindow] = useState('08:00-16:00');

  // Settlement calculation form
  const [periodMonth, setPeriodMonth] = useState(() => new Date().toISOString().slice(0, 7));
  const [operatingDays, setOperatingDays] = useState('30');
  const [adjustments, setAdjustments] = useState('0');

  // Expense form
  const [expCategory, setExpCategory] = useState('attendant_salary');
  const [expDesc, setExpDesc] = useState('');
  const [expAmount, setExpAmount] = useState('4500');

  const loadAll = useCallback(async (force = false) => {
    if (!force && (!getAuthToken() || !hasAdminRole)) {
      setAuthRequired(true);
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const [ov, propsRes, attRes, plansRes, svcRes] = await Promise.all([
        privateNetworkApi.getAdminOverview(),
        privateNetworkApi.listProperties(),
        privateNetworkApi.listAttendants(),
        privateNetworkApi.listMonthlyPlans(),
        privateNetworkApi.listAutoCareServices(),
      ]);
      setKpis(ov.kpis);
      setBookings(ov.bookings);
      setSubscriptions(ov.subscriptions);
      setSettlements(ov.settlements);
      setExpenses(ov.expenses);
      setAgreements(ov.agreements);
      setIncidents(ov.incidents);
      setAuditLogs(ov.auditLogs);
      setProperties(propsRes.properties);
      setAttendants(attRes.attendants);
      setPlans(plansRes.plans);
      setCareServices(svcRes.services);

      const firstId = selectedPropId || propsRes.properties[0]?.id || '';
      setSelectedPropId(firstId);
      setAuthRequired(false);
      if (firstId) {
        const d = await privateNetworkApi.getPropertyDetail(firstId);
        setSelectedDetail(d);
      }
    } catch {
      setAuthRequired(true);
    } finally {
      setLoading(false);
    }
  }, [hasAdminRole, selectedPropId]);

  const handleQuickAdminLogin = async () => {
    try {
      const res = await parkViewApi.login({
        role: 'super_admin',
        identifier: 'admin@parkview.in',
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
      await loadAll(true);
    } catch (err) {
      pushToast({
        title: 'Demo login failed',
        description: err instanceof Error ? err.message : 'Ensure backend is running.',
        tone: 'error',
      });
    }
  };

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const selectedProp = properties.find((p) => p.id === selectedPropId) ?? properties[0] ?? null;

  const selectProperty = async (id: string) => {
    setSelectedPropId(id);
    try {
      const d = await privateNetworkApi.getPropertyDetail(id);
      setSelectedDetail(d);
    } catch {
      // ignore
    }
  };

  const handleInspection = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedProp) return;
    try {
      await privateNetworkApi.recordInspection(selectedProp.id, {
        scheduled_date: inspDate,
        result: inspResult,
        verified_capacity: Number(verifiedCap) || selectedProp.estimatedCapacity,
        notes: reviewNotes || 'Physical site verification completed',
      });
      pushToast({ title: 'Inspection recorded', tone: 'success' });
      await loadAll();
    } catch (err) {
      pushToast({
        title: 'Inspection failed',
        description: err instanceof Error ? err.message : 'Retry.',
        tone: 'error',
      });
    }
  };

  const handleStatusChange = async (status: string) => {
    if (!selectedProp) return;
    try {
      const res = await privateNetworkApi.updatePropertyStatus(selectedProp.id, {
        status,
        verified_capacity: Number(verifiedCap) || selectedProp.estimatedCapacity,
        compensation_rate_per_slot_day: Number(compRate) || 60,
        hourly_rate: Number(hourlyRate) || 50,
        daily_rate: Number(dailyRate) || 300,
        verification_notes: reviewNotes || `Status updated to ${status}`,
      });
      await useParkViewStore.getState().refreshLocationsFromBackend();
      pushToast({
        title: `Property ${res.property.propertyCode || ''} → ${status}`,
        description:
          status === 'Active'
            ? 'Property is now live in ParkView customer search & maps.'
            : 'Application workflow updated.',
        tone: 'success',
      });
      await loadAll(true);
    } catch (err) {
      pushToast({
        title: 'Status update failed',
        description: err instanceof Error ? err.message : 'Check role permissions.',
        tone: 'error',
      });
    }
  };

  const handleFastTrackActivate = async () => {
    if (!selectedProp) return;
    const cap = Number(verifiedCap) || selectedProp.estimatedCapacity || 6;
    try {
      await privateNetworkApi.recordInspection(selectedProp.id, {
        scheduled_date: inspDate,
        result: 'passed',
        verified_capacity: cap,
        notes: reviewNotes || 'Fast-track site verification & agreement passed.',
      });
      const res = await privateNetworkApi.updatePropertyStatus(selectedProp.id, {
        status: 'Active',
        verified_capacity: cap,
        compensation_rate_per_slot_day: Number(compRate) || 60,
        hourly_rate: Number(hourlyRate) || 50,
        daily_rate: Number(dailyRate) || 300,
        verification_notes:
          reviewNotes || 'Inspection verified, agreement configured & property activated.',
      });
      await useParkViewStore.getState().refreshLocationsFromBackend();
      pushToast({
        title: `${res.property.propertyCode || 'Property'} Activated & Live!`,
        description: `${res.property.propertyName} now has ${cap} open bays ready for customer booking.`,
        tone: 'success',
      });
      await loadAll(true);
    } catch (err) {
      pushToast({
        title: 'Fast-track approval failed',
        description: err instanceof Error ? err.message : 'Verify admin session.',
        tone: 'error',
      });
    }
  };

  const handleCreateAttendant = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await privateNetworkApi.createAttendant({
        full_name: attName,
        mobile: attMobile,
        email: attEmail,
        id_proof_ref: attIdRef,
        assigned_property_id: selectedProp?.id || null,
        monthly_salary: 14000,
      });
      pushToast({ title: 'Attendant registered & verified', tone: 'success' });
      setAttName('');
      setAttMobile('');
      setAttEmail('');
      await loadAll();
    } catch (err) {
      pushToast({
        title: 'Could not register attendant',
        description: err instanceof Error ? err.message : 'Retry.',
        tone: 'error',
      });
    }
  };

  const handleCalculateSettlement = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedProp) return;
    try {
      const res = await privateNetworkApi.calculateSettlement({
        property_id: selectedProp.id,
        period_month: periodMonth,
        operating_days: Number(operatingDays) || 30,
        adjustments: Number(adjustments) || 0,
        notes: 'Calculated from verified occupancy & active monthly slots',
      });
      pushToast({
        title: `Settlement ${res.settlement.settlementCode} Calculated`,
        description: `Net Payout: ₹${res.settlement.netPayout.toLocaleString('en-IN')}`,
        tone: 'success',
      });
      await loadAll();
    } catch (err) {
      pushToast({
        title: 'Calculation failed',
        description: err instanceof Error ? err.message : 'Ensure compensation rate is configured.',
        tone: 'error',
      });
    }
  };

  const handleRecordExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedProp || !expDesc.trim()) return;
    try {
      await privateNetworkApi.recordExpense({
        property_id: selectedProp.id,
        period_month: periodMonth,
        category: expCategory,
        description: expDesc.trim(),
        amount: Number(expAmount) || 0,
      });
      pushToast({ title: 'Operating expense recorded', tone: 'success' });
      setExpDesc('');
      await loadAll();
    } catch (err) {
      pushToast({
        title: 'Could not record expense',
        description: err instanceof Error ? err.message : 'Retry.',
        tone: 'error',
      });
    }
  };

  const docs = (selectedDetail?.documents as Array<Record<string, unknown>> | undefined) ?? [];
  const slots = (selectedDetail?.slots as Array<{ id: string; status: string }> | undefined) ?? [];

  return (
    <RolePortalShell
      roleLabel="ParkView Command Admin"
      accentClass="bg-emerald-800 text-white"
      navItems={ADMIN_SHELL_NAV}
    >
      <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8 space-y-6">
        <header className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 dark:bg-emerald-950/60 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-emerald-800 dark:text-emerald-300">
              PRIVATE PARKING NETWORK • CONTROL CENTER
            </span>
            <h1 className="mt-2 font-display text-2xl font-extrabold sm:text-3xl">
              Private Network Operations &amp; Finance
            </h1>
          </div>
          <button
            type="button"
            onClick={() => void loadAll()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-black/10 dark:border-white/10 bg-white dark:bg-slate-900 px-3.5 py-2 text-xs font-bold"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} /> Refresh Telemetry
          </button>
        </header>

        {authRequired && (
          <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-emerald-400/50 bg-white dark:bg-slate-900 p-5 shadow-sm">
            <div>
              <h2 className="font-display text-base font-bold">
                Sign in with ParkView Admin credentials to manage applications &amp; settlements
              </h2>
              <p className="mt-0.5 text-xs text-[#717889]">
                Pitch Demo Account: <span className="font-mono-tabular font-semibold">admin@parkview.in</span> • OTP <span className="font-mono-tabular font-semibold">482910</span>
              </p>
            </div>
            <button
              type="button"
              onClick={() => void handleQuickAdminLogin()}
              className="inline-flex items-center gap-2 rounded-xl bg-emerald-700 px-5 py-2.5 text-xs font-bold text-white shadow-sm hover:bg-emerald-800"
            >
              One-Click Admin Demo Sign-In →
            </button>
          </div>
        )}

        <div className="grid gap-6 lg:grid-cols-12">
          {/* Dedicated PRIVATE PARKING NETWORK Sidebar */}
          <aside className="rounded-2xl border border-black/10 dark:border-white/10 bg-white dark:bg-slate-900 p-3 lg:col-span-3 h-fit">
            <p className="px-3 py-2 text-[11px] font-bold uppercase tracking-wider text-[#717889]">
              PRIVATE PARKING NETWORK
            </p>
            <nav className="space-y-1">
              {SIDEBAR_SECTIONS.map((item) => {
                const Icon = item.icon;
                const active = section === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setSection(item.id)}
                    className={`flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-semibold transition ${
                      active
                        ? 'bg-emerald-700 text-white shadow-sm'
                        : 'text-[#4B5262] dark:text-slate-300 hover:bg-black/5 dark:hover:bg-white/5'
                    }`}
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>
          </aside>

          {/* Main Section Canvas */}
          <div className="space-y-5 lg:col-span-9">
            {section === 'concerts' && (
              <ConcertOperationsPanel role={currentRole} />
            )}

            {/* OVERVIEW */}
            {section === 'overview' && (
              <>
                <div className="grid gap-4 sm:grid-cols-4">
                  {[
                    {
                      label: 'Gross Parking Revenue',
                      value: `₹${(kpis.totalParkingRevenue ?? 0).toLocaleString('en-IN')}`,
                      sub: `Hourly ₹${(kpis.hourlyParkingRevenue ?? 0).toLocaleString('en-IN')} • Monthly ₹${(kpis.monthlySubscriptionRevenue ?? 0).toLocaleString('en-IN')}`,
                    },
                    {
                      label: 'AutoCare Revenue',
                      value: `₹${(kpis.autoCareRevenue ?? 0).toLocaleString('en-IN')}`,
                      sub: 'Recorded separately from parking',
                    },
                    {
                      label: 'Owner Payouts',
                      value: `₹${(kpis.totalOwnerCompensation ?? 0).toLocaleString('en-IN')}`,
                      sub: `${settlements.length} settlement cycle(s)`,
                    },
                    {
                      label: 'Operating Contribution',
                      value: `₹${(kpis.netOperatingContribution ?? 0).toLocaleString('en-IN')}`,
                      sub: `Expenses: ₹${((kpis.attendantOperatingExpenses ?? 0) + (kpis.otherOperatingExpenses ?? 0)).toLocaleString('en-IN')}`,
                    },
                  ].map((card) => (
                    <div
                      key={card.label}
                      className="rounded-2xl border border-black/10 dark:border-white/10 bg-white dark:bg-slate-900 p-4 shadow-sm"
                    >
                      <p className="text-[11px] font-bold uppercase tracking-wider text-[#717889]">
                        {card.label}
                      </p>
                      <p className="mt-1 font-mono-tabular text-2xl font-extrabold text-emerald-700 dark:text-emerald-400">
                        {card.value}
                      </p>
                      <p className="mt-1 text-[11px] text-[#717889]">{card.sub}</p>
                    </div>
                  ))}
                </div>

                <div className="grid gap-4 sm:grid-cols-4">
                  <div className="rounded-2xl border border-black/10 dark:border-white/10 bg-white dark:bg-slate-900 p-4">
                    <p className="text-xs text-[#717889]">Total Applications</p>
                    <p className="font-mono-tabular text-xl font-bold">{kpis.totalPrivateProperties ?? properties.length}</p>
                  </div>
                  <div className="rounded-2xl border border-black/10 dark:border-white/10 bg-white dark:bg-slate-900 p-4">
                    <p className="text-xs text-[#717889]">Active Properties</p>
                    <p className="font-mono-tabular text-xl font-bold text-emerald-700">
                      {kpis.activeProperties ?? 0}
                    </p>
                  </div>
                  <div className="rounded-2xl border border-black/10 dark:border-white/10 bg-white dark:bg-slate-900 p-4">
                    <p className="text-xs text-[#717889]">Active Attendants</p>
                    <p className="font-mono-tabular text-xl font-bold">{attendants.filter((a) => a.status === 'active').length}</p>
                  </div>
                  <div className="rounded-2xl border border-black/10 dark:border-white/10 bg-white dark:bg-slate-900 p-4">
                    <p className="text-xs text-[#717889]">Open Incidents</p>
                    <p className="font-mono-tabular text-xl font-bold text-amber-600">
                      {incidents.filter((i) => String(i.status) !== 'resolved').length}
                    </p>
                  </div>
                </div>
              </>
            )}

            {/* PROPERTY APPLICATIONS & MANAGEMENT */}
            {(section === 'applications' || section === 'properties') && (
              <div className="grid gap-5 lg:grid-cols-12">
                <div className="space-y-2.5 lg:col-span-5">
                  <h2 className="font-display text-base font-bold">
                    {section === 'applications' ? 'Onboarding Queue' : 'Managed Properties'} ({properties.length})
                  </h2>
                  {properties.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => void selectProperty(p.id)}
                      className={`w-full rounded-2xl border p-3.5 text-left text-xs transition ${
                        selectedProp?.id === p.id
                          ? 'border-emerald-600 bg-emerald-50/60 dark:bg-emerald-950/30'
                          : 'border-black/10 dark:border-white/10 bg-white dark:bg-slate-900'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono-tabular font-bold text-emerald-700 dark:text-emerald-400">
                          {p.propertyCode || 'UNASSIGNED'}
                        </span>
                        <StatusBadge
                          variant={p.status === 'Active' ? 'live' : 'held'}
                          label={p.status}
                        />
                      </div>
                      <p className="mt-1 font-display text-sm font-bold">{p.propertyName}</p>
                      <p className="text-[#717889]">
                        {p.owner?.fullName} • Est {p.estimatedCapacity} / Ver{' '}
                        {p.verifiedCapacity ?? '—'} slots
                      </p>
                    </button>
                  ))}
                </div>

                {selectedProp && (
                  <div className="space-y-4 rounded-2xl border border-black/10 dark:border-white/10 bg-white dark:bg-slate-900 p-5 lg:col-span-7 text-xs">
                    <div className="flex flex-wrap items-start justify-between gap-2 border-b border-black/8 dark:border-white/10 pb-3">
                      <div>
                        <h3 className="font-display text-lg font-bold">{selectedProp.propertyName}</h3>
                        <p className="text-[#717889]">
                          {selectedProp.propertyCode || 'Property ID generated on approval'} •{' '}
                          {selectedProp.fullAddress}
                        </p>
                        <p className="mt-1 flex items-center gap-1 text-emerald-700 dark:text-emerald-400">
                          <MapPin className="h-3.5 w-3.5" /> GPS: {selectedProp.lat.toFixed(4)},{' '}
                          {selectedProp.lng.toFixed(4)}
                        </p>
                      </div>
                      <span className="rounded-full bg-emerald-50 dark:bg-emerald-950/60 px-3 py-1 font-bold text-emerald-800 dark:text-emerald-300">
                        {selectedProp.status}
                      </span>
                    </div>

                    {selectedProp.owner && (
                      <div className="rounded-xl bg-[#F6F5F1] dark:bg-slate-800/70 p-3">
                        <p className="font-bold">Owner Details</p>
                        <p className="mt-0.5 text-[#4B5262] dark:text-slate-300">
                          {selectedProp.owner.fullName} • {selectedProp.owner.mobile} •{' '}
                          {selectedProp.owner.email}
                        </p>
                        <p className="text-[#717889]">
                          ID ({selectedProp.owner.identityType}): {selectedProp.owner.identityRef}
                        </p>
                      </div>
                    )}

                    <div>
                      <p className="font-bold">Submitted Documents &amp; Photos ({docs.length})</p>
                      <div className="mt-1.5 flex flex-wrap gap-2">
                        {docs.map((d) => (
                          <span
                            key={String(d.id)}
                            className="inline-flex items-center gap-1 rounded-lg border border-black/10 dark:border-white/10 px-2.5 py-1"
                          >
                            <FileText className="h-3 w-3 text-emerald-700" />
                            {String(d.docType)}: {String(d.fileName)}
                          </span>
                        ))}
                      </div>
                      {selectedProp.status === 'Active' && (
                        <div className="flex flex-wrap gap-2 pt-2 border-t border-emerald-200/60 dark:border-emerald-800/40">
                          <button
                            type="button"
                            onClick={() =>
                              navigate(
                                selectedProp.linkedLocationId
                                  ? `/driver/location/${selectedProp.linkedLocationId}`
                                  : '/driver'
                              )
                            }
                            className="inline-flex items-center gap-1 rounded-xl bg-slate-900 dark:bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white"
                          >
                            Book / Test Parking Here <ArrowRight className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => navigate('/partner/dashboard')}
                            className="inline-flex items-center gap-1 rounded-xl border border-emerald-700/30 bg-emerald-50 dark:bg-emerald-950/60 px-3 py-1.5 text-xs font-bold text-emerald-800 dark:text-emerald-200"
                          >
                            Watch Live in Partner Portal <ArrowRight className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      )}
                    </div>

                    {/* Inspection Form */}
                    <form onSubmit={handleInspection} className="rounded-xl border border-black/10 dark:border-white/10 p-3.5 space-y-2.5">
                      <p className="font-bold">Record Site Inspection</p>
                      <div className="grid gap-2 sm:grid-cols-3">
                        <input
                          type="date"
                          value={inspDate}
                          onChange={(e) => setInspDate(e.target.value)}
                          className="rounded-lg border border-black/15 dark:border-white/15 bg-transparent px-2.5 py-1.5"
                        />
                        <select
                          value={inspResult}
                          onChange={(e) =>
                            setInspResult(e.target.value as 'scheduled' | 'passed' | 'failed' | 'info_required')
                          }
                          className="rounded-lg border border-black/15 dark:border-white/15 bg-transparent px-2.5 py-1.5"
                        >
                          <option value="scheduled">Inspection Scheduled</option>
                          <option value="passed">Inspection Passed</option>
                          <option value="info_required">More Info Required</option>
                          <option value="failed">Failed Inspection</option>
                        </select>
                        <input
                          type="number"
                          value={verifiedCap}
                          onChange={(e) => setVerifiedCap(e.target.value)}
                          placeholder="Verified slots"
                          className="rounded-lg border border-black/15 dark:border-white/15 bg-transparent px-2.5 py-1.5"
                        />
                      </div>
                      <button
                        type="submit"
                        className="rounded-lg bg-slate-900 dark:bg-emerald-700 px-3 py-1.5 font-bold text-white"
                      >
                        Save Inspection Result
                      </button>
                    </form>

                    {/* Commercial & Status Workflow */}
                    <div className="rounded-xl border border-emerald-200 dark:border-emerald-800/50 p-3.5 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="font-bold">Verification Notes, Rates &amp; Activation</p>
                        {selectedProp.status !== 'Active' && (
                          <button
                            type="button"
                            onClick={() => void handleFastTrackActivate()}
                            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-700 px-3.5 py-2 text-xs font-bold text-white shadow-sm hover:bg-emerald-800"
                          >
                            <Zap className="h-3.5 w-3.5" /> 1-Click Fast-Track Inspect &amp; Activate →
                          </button>
                        )}
                      </div>
                      <div className="grid gap-2 sm:grid-cols-3">
                        <div>
                          <label className="text-[11px] text-[#717889]">Owner Rate (₹/slot-day)</label>
                          <input
                            type="number"
                            value={compRate}
                            onChange={(e) => setCompRate(e.target.value)}
                            className="mt-0.5 w-full rounded-lg border border-black/15 dark:border-white/15 bg-transparent px-2.5 py-1"
                          />
                        </div>
                        <div>
                          <label className="text-[11px] text-[#717889]">Customer Hourly (₹)</label>
                          <input
                            type="number"
                            value={hourlyRate}
                            onChange={(e) => setHourlyRate(e.target.value)}
                            className="mt-0.5 w-full rounded-lg border border-black/15 dark:border-white/15 bg-transparent px-2.5 py-1"
                          />
                        </div>
                        <div>
                          <label className="text-[11px] text-[#717889]">Customer Daily (₹)</label>
                          <input
                            type="number"
                            value={dailyRate}
                            onChange={(e) => setDailyRate(e.target.value)}
                            className="mt-0.5 w-full rounded-lg border border-black/15 dark:border-white/15 bg-transparent px-2.5 py-1"
                          />
                        </div>
                      </div>
                      <input
                        type="text"
                        value={reviewNotes}
                        onChange={(e) => setReviewNotes(e.target.value)}
                        placeholder="Verification / Agreement notes..."
                        className="w-full rounded-lg border border-black/15 dark:border-white/15 bg-transparent px-2.5 py-1.5"
                      />
                      <div className="flex flex-wrap gap-2">
                        {[
                          'Under Review',
                          'More Information Required',
                          'Approved',
                          'Agreement Pending',
                          'Active',
                          'Rejected',
                          'Suspended',
                        ].map((st) => (
                          <button
                            key={st}
                            type="button"
                            onClick={() => void handleStatusChange(st)}
                            className={`rounded-lg px-2.5 py-1.5 font-bold ${
                              st === 'Active' || st === 'Approved'
                                ? 'bg-emerald-700 text-white'
                                : st === 'Rejected' || st === 'Suspended'
                                ? 'bg-rose-600 text-white'
                                : 'border border-black/15 dark:border-white/15'
                            }`}
                          >
                            {st}
                          </button>
                        ))}
                      </div>
                      {selectedProp.status === 'Active' && (
                        <div className="flex flex-wrap gap-2 pt-2 border-t border-emerald-200/60 dark:border-emerald-800/40">
                          <button
                            type="button"
                            onClick={() =>
                              navigate(
                                selectedProp.linkedLocationId
                                  ? `/driver/location/${selectedProp.linkedLocationId}`
                                  : '/driver'
                              )
                            }
                            className="inline-flex items-center gap-1 rounded-xl bg-slate-900 dark:bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white"
                          >
                            Book / Test Parking Here <ArrowRight className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => navigate('/partner/dashboard')}
                            className="inline-flex items-center gap-1 rounded-xl border border-emerald-700/30 bg-emerald-50 dark:bg-emerald-950/60 px-3 py-1.5 text-xs font-bold text-emerald-800 dark:text-emerald-200"
                          >
                            Watch Live in Partner Portal <ArrowRight className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* SLOTS & LIVE OCCUPANCY */}
            {section === 'slots_occupancy' && (
              <div className="rounded-2xl border border-black/10 dark:border-white/10 bg-white dark:bg-slate-900 p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="font-display text-lg font-bold">
                    Parking Slots &amp; Live Occupancy — {selectedProp?.propertyName || 'Select Property'}
                  </h2>
                  <select
                    value={selectedPropId}
                    onChange={(e) => void selectProperty(e.target.value)}
                    className="rounded-xl border border-black/15 dark:border-white/15 bg-transparent px-3 py-1.5 text-xs font-bold"
                  >
                    {properties.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.propertyCode || 'Pending'} — {p.propertyName}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="grid grid-cols-4 gap-2 sm:grid-cols-6">
                  {slots.map((s) => (
                    <div
                      key={s.id}
                      className={`rounded-xl border p-2.5 text-center font-mono-tabular text-xs font-bold ${
                        s.status === 'available'
                          ? 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300'
                          : 'border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-800 dark:bg-amber-950/50 dark:text-amber-300'
                      }`}
                    >
                      {s.id.split('-').pop()}
                      <div className="text-[10px] font-normal capitalize">{s.status}</div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* BOOKINGS */}
            {section === 'bookings' && (
              <div className="rounded-2xl border border-black/10 dark:border-white/10 bg-white dark:bg-slate-900 p-5">
                <h2 className="font-display text-lg font-bold">Private Property Bookings ({bookings.length})</h2>
                <div className="mt-3 overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-black/10 dark:border-white/10 text-[#717889]">
                      <tr>
                        <th className="py-2 pr-3">Booking PIN</th>
                        <th className="py-2 pr-3">Vehicle</th>
                        <th className="py-2 pr-3">Slot</th>
                        <th className="py-2 pr-3">Mode</th>
                        <th className="py-2 pr-3">Amount</th>
                        <th className="py-2">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-black/6 dark:divide-white/8">
                      {bookings.map((b) => (
                        <tr key={b.id}>
                          <td className="py-2.5 pr-3 font-mono-tabular font-bold">{b.bookingPin}</td>
                          <td className="py-2.5 pr-3">{b.vehicleReg}</td>
                          <td className="py-2.5 pr-3 font-mono-tabular">{b.slotId}</td>
                          <td className="py-2.5 pr-3 capitalize">{b.bookingMode}</td>
                          <td className="py-2.5 pr-3 font-mono-tabular">₹{b.amountPaid}</td>
                          <td className="py-2.5 capitalize">{b.status}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* ATTENDANT MANAGEMENT */}
            {section === 'attendants' && (
              <div className="grid gap-5 lg:grid-cols-12">
                <form
                  onSubmit={handleCreateAttendant}
                  className="rounded-2xl border border-black/10 dark:border-white/10 bg-white dark:bg-slate-900 p-5 space-y-3 lg:col-span-5 text-xs"
                >
                  <h2 className="font-display text-base font-bold">Register &amp; Verify Attendant</h2>
                  <input
                    type="text"
                    required
                    value={attName}
                    onChange={(e) => setAttName(e.target.value)}
                    placeholder="Full Name"
                    className="w-full rounded-xl border border-black/15 dark:border-white/15 bg-transparent px-3 py-2"
                  />
                  <input
                    type="text"
                    required
                    value={attMobile}
                    onChange={(e) => setAttMobile(e.target.value)}
                    placeholder="Mobile Number"
                    className="w-full rounded-xl border border-black/15 dark:border-white/15 bg-transparent px-3 py-2"
                  />
                  <input
                    type="email"
                    required
                    value={attEmail}
                    onChange={(e) => setAttEmail(e.target.value)}
                    placeholder="Work Email"
                    className="w-full rounded-xl border border-black/15 dark:border-white/15 bg-transparent px-3 py-2"
                  />
                  <input
                    type="text"
                    required
                    value={attIdRef}
                    onChange={(e) => setAttIdRef(e.target.value)}
                    placeholder="Verified ID Reference"
                    className="w-full rounded-xl border border-black/15 dark:border-white/15 bg-transparent px-3 py-2"
                  />
                  <button
                    type="submit"
                    className="w-full rounded-xl bg-emerald-700 py-2.5 font-bold text-white"
                  >
                    Register Attendant
                  </button>
                </form>

                <div className="rounded-2xl border border-black/10 dark:border-white/10 bg-white dark:bg-slate-900 p-5 lg:col-span-7 space-y-3 text-xs">
                  <h2 className="font-display text-base font-bold">Field Roster &amp; Shift Assignment</h2>
                  {attendants.map((a) => (
                    <div
                      key={a.id}
                      className="rounded-xl border border-black/8 dark:border-white/10 p-3 flex flex-wrap items-center justify-between gap-2"
                    >
                      <div>
                        <p className="font-bold text-sm">{a.fullName}</p>
                        <p className="text-[#717889]">
                          {a.mobile} • {a.email} • Shifts: {a.shifts?.length ?? 0}
                        </p>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        {selectedProp && (
                          <button
                            type="button"
                            onClick={() =>
                              void privateNetworkApi
                                .assignAttendant(a.id, selectedProp.id)
                                .then(() => loadAll())
                            }
                            className="rounded-lg border border-emerald-600 px-2.5 py-1 font-bold text-emerald-700"
                          >
                            Assign {selectedProp.propertyCode || 'Prop'}
                          </button>
                        )}
                        {selectedProp && (
                          <button
                            type="button"
                            onClick={() =>
                              void privateNetworkApi
                                .createShift(a.id, {
                                  property_id: selectedProp.id,
                                  shift_date: shiftDate,
                                  shift_window: shiftWindow,
                                  attendance_status: 'scheduled',
                                })
                                .then(() => {
                                  pushToast({ title: 'Shift scheduled', tone: 'success' });
                                  return loadAll();
                                })
                            }
                            className="rounded-lg bg-slate-900 dark:bg-emerald-700 px-2.5 py-1 font-bold text-white"
                          >
                            + Add Shift ({shiftWindow})
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                  <div className="grid grid-cols-2 gap-2 pt-2">
                    <input
                      type="date"
                      value={shiftDate}
                      onChange={(e) => setShiftDate(e.target.value)}
                      className="rounded-lg border border-black/15 dark:border-white/15 bg-transparent px-2.5 py-1.5"
                    />
                    <input
                      type="text"
                      value={shiftWindow}
                      onChange={(e) => setShiftWindow(e.target.value)}
                      className="rounded-lg border border-black/15 dark:border-white/15 bg-transparent px-2.5 py-1.5"
                    />
                  </div>
                </div>
              </div>
            )}

            {/* MONTHLY SUBSCRIPTIONS */}
            {section === 'monthly' && (
              <div className="rounded-2xl border border-black/10 dark:border-white/10 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs">
                <h2 className="font-display text-lg font-bold">
                  ParkView Monthly Plans ({plans.length}) &amp; Subscribers ({subscriptions.length})
                </h2>
                <div className="grid gap-3 sm:grid-cols-2">
                  {plans.map((pl) => (
                    <div key={pl.id} className="rounded-xl border border-black/8 dark:border-white/10 p-3">
                      <p className="font-bold">{pl.name}</p>
                      <p className="text-[#717889]">
                        {pl.durationMonths} Month(s) • ₹{pl.price} • {pl.vehicleType}
                      </p>
                    </div>
                  ))}
                </div>
                <div className="space-y-2">
                  {subscriptions.map((s) => (
                    <div key={s.id} className="rounded-xl bg-[#F6F5F1] dark:bg-slate-800/70 p-3 flex justify-between">
                      <span>
                        Slot <strong>{s.reservedSlotId}</strong> • {s.vehicleReg} ({s.startDate} → {s.endDate})
                      </span>
                      <span className="font-bold capitalize text-emerald-700">{s.status}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* AUTOCARE */}
            {section === 'autocare' && (
              <div className="rounded-2xl border border-black/10 dark:border-white/10 bg-white dark:bg-slate-900 p-5 space-y-3 text-xs">
                <h2 className="font-display text-lg font-bold">ParkView AutoCare Catalog ({careServices.length})</h2>
                <div className="grid gap-3 sm:grid-cols-3">
                  {careServices.map((c) => (
                    <div key={c.id} className="rounded-xl border border-black/8 dark:border-white/10 p-3.5">
                      <p className="font-bold text-emerald-700">{c.tier}</p>
                      <p className="mt-1 font-display text-sm font-bold">{c.name}</p>
                      <p className="mt-1 text-[#717889]">{c.description}</p>
                      <p className="mt-2 font-mono-tabular text-base font-extrabold">₹{c.price}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* COMPENSATION & SETTLEMENTS */}
            {(section === 'compensation' || section === 'settlements') && (
              <div className="space-y-4">
                <form
                  onSubmit={handleCalculateSettlement}
                  className="rounded-2xl border border-black/10 dark:border-white/10 bg-white dark:bg-slate-900 p-5 space-y-3 text-xs"
                >
                  <h2 className="font-display text-base font-bold">
                    Automated Occupancy Settlement Engine
                  </h2>
                  <p className="text-[#717889]">
                    Formula: Owner Payout = Billable Occupied Slot-Days × Contractual Rate per Occupied Slot-Day
                  </p>
                  <div className="grid gap-3 sm:grid-cols-4">
                    <select
                      value={selectedPropId}
                      onChange={(e) => setSelectedPropId(e.target.value)}
                      className="rounded-xl border border-black/15 dark:border-white/15 bg-transparent px-3 py-2"
                    >
                      {properties.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.propertyCode || 'Prop'} — {p.propertyName}
                        </option>
                      ))}
                    </select>
                    <input
                      type="text"
                      value={periodMonth}
                      onChange={(e) => setPeriodMonth(e.target.value)}
                      placeholder="YYYY-MM"
                      className="rounded-xl border border-black/15 dark:border-white/15 bg-transparent px-3 py-2"
                    />
                    <input
                      type="number"
                      value={operatingDays}
                      onChange={(e) => setOperatingDays(e.target.value)}
                      placeholder="Operating days"
                      className="rounded-xl border border-black/15 dark:border-white/15 bg-transparent px-3 py-2"
                    />
                    <input
                      type="number"
                      value={adjustments}
                      onChange={(e) => setAdjustments(e.target.value)}
                      placeholder="Adjustments ₹"
                      className="rounded-xl border border-black/15 dark:border-white/15 bg-transparent px-3 py-2"
                    />
                  </div>
                  <button
                    type="submit"
                    className="rounded-xl bg-emerald-700 px-4 py-2 font-bold text-white"
                  >
                    Calculate Monthly Settlement
                  </button>
                </form>

                <div className="rounded-2xl border border-black/10 dark:border-white/10 bg-white dark:bg-slate-900 p-5 text-xs">
                  <h3 className="font-display text-base font-bold">Settlements &amp; Finance Approval</h3>
                  <div className="mt-3 space-y-2.5">
                    {settlements.map((s) => (
                      <div
                        key={s.id}
                        className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-black/8 dark:border-white/10 p-3"
                      >
                        <div>
                          <p className="font-mono-tabular font-bold text-sm">
                            {s.settlementCode} • {s.periodMonth}
                          </p>
                          <p className="text-[#717889]">
                            {s.billableOccupiedSlotDays} billable slot-days × ₹{s.ratePerSlotDay} ={' '}
                            <strong>₹{s.netPayout.toLocaleString('en-IN')}</strong> ({s.occupancyPct}% occ)
                          </p>
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="rounded-full bg-slate-100 dark:bg-slate-800 px-2.5 py-1 font-bold capitalize">
                            {s.status}
                          </span>
                          {s.status === 'calculated' && (
                            <button
                              type="button"
                              onClick={() =>
                                void privateNetworkApi
                                  .approveSettlement(s.id)
                                  .then(() => {
                                    pushToast({ title: 'Approved by Finance', tone: 'success' });
                                    return loadAll();
                                  })
                                  .catch((e) =>
                                    pushToast({
                                      title: 'Approval blocked',
                                      description: e.message,
                                      tone: 'error',
                                    })
                                  )
                              }
                              className="rounded-lg bg-emerald-700 px-3 py-1 font-bold text-white"
                            >
                              Approve (Finance)
                            </button>
                          )}
                          {(s.status === 'finance_approved' || s.status === 'approved') && (
                            <button
                              type="button"
                              onClick={() =>
                                void privateNetworkApi
                                  .paySettlement(s.id)
                                  .then(() => {
                                    pushToast({ title: 'Payout disbursed', tone: 'success' });
                                    return loadAll();
                                  })
                                  .catch((e) =>
                                    pushToast({
                                      title: 'Payout blocked',
                                      description: e.message,
                                      tone: 'error',
                                    })
                                  )
                              }
                              className="inline-flex items-center gap-1 rounded-lg bg-slate-900 dark:bg-emerald-600 px-3 py-1 font-bold text-white"
                            >
                              <CheckCircle2 className="h-3.5 w-3.5" /> Release Payout
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* OPERATING EXPENSES */}
            {section === 'expenses' && (
              <div className="space-y-4 text-xs">
                <form
                  onSubmit={handleRecordExpense}
                  className="rounded-2xl border border-black/10 dark:border-white/10 bg-white dark:bg-slate-900 p-5 space-y-3"
                >
                  <h2 className="font-display text-base font-bold">Record Property Operating Expense</h2>
                  <div className="grid gap-3 sm:grid-cols-3">
                    <select
                      value={expCategory}
                      onChange={(e) => setExpCategory(e.target.value)}
                      className="rounded-xl border border-black/15 dark:border-white/15 bg-transparent px-3 py-2"
                    >
                      <option value="attendant_salary">Attendant Salary</option>
                      <option value="maintenance">Maintenance</option>
                      <option value="utilities">Electricity &amp; Water</option>
                      <option value="payment_processing">Payment Processing</option>
                      <option value="refund">Customer Refund</option>
                      <option value="other">Other</option>
                    </select>
                    <input
                      type="text"
                      required
                      value={expDesc}
                      onChange={(e) => setExpDesc(e.target.value)}
                      placeholder="Expense description"
                      className="rounded-xl border border-black/15 dark:border-white/15 bg-transparent px-3 py-2"
                    />
                    <input
                      type="number"
                      required
                      value={expAmount}
                      onChange={(e) => setExpAmount(e.target.value)}
                      className="rounded-xl border border-black/15 dark:border-white/15 bg-transparent px-3 py-2"
                    />
                  </div>
                  <button
                    type="submit"
                    className="rounded-xl bg-emerald-700 px-4 py-2 font-bold text-white"
                  >
                    Add Expense
                  </button>
                </form>

                <div className="rounded-2xl border border-black/10 dark:border-white/10 bg-white dark:bg-slate-900 p-5 space-y-2">
                  {expenses.map((ex) => (
                    <div key={String(ex.id)} className="flex justify-between border-b border-black/6 py-2">
                      <span>
                        <strong className="capitalize">{String(ex.category).replace('_', ' ')}</strong> —{' '}
                        {String(ex.description)}
                      </span>
                      <span className="font-mono-tabular font-bold">₹{String(ex.amount)}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* CONTRACTS */}
            {section === 'contracts' && (
              <div className="rounded-2xl border border-black/10 dark:border-white/10 bg-white dark:bg-slate-900 p-5 text-xs space-y-3">
                <h2 className="font-display text-lg font-bold">Owner Partnership Agreements ({agreements.length})</h2>
                {agreements.map((ag) => (
                  <div key={String(ag.id)} className="rounded-xl border border-black/8 dark:border-white/10 p-3">
                    <p className="font-mono-tabular font-bold text-emerald-700">{String(ag.agreementNumber)}</p>
                    <p className="mt-0.5">{String(ag.termsSummary)}</p>
                    <p className="text-[#717889]">
                      Valid {String(ag.effectiveFrom)} → {String(ag.effectiveTo)} • Status:{' '}
                      <strong className="capitalize">{String(ag.status)}</strong>
                    </p>
                  </div>
                ))}
              </div>
            )}

            {/* INCIDENTS & AUDIT LOGS */}
            {(section === 'incidents' || section === 'reports') && (
              <div className="space-y-4 text-xs">
                <div className="rounded-2xl border border-black/10 dark:border-white/10 bg-white dark:bg-slate-900 p-5 space-y-2">
                  <h2 className="flex items-center gap-2 font-display text-base font-bold">
                    <ShieldAlert className="h-4 w-4 text-amber-600" /> Incidents &amp; Partner Support Queue (
                    {incidents.length})
                  </h2>
                  {incidents.map((inc) => (
                    <div key={String(inc.id)} className="rounded-xl border border-black/8 dark:border-white/10 p-3">
                      <p className="font-bold capitalize">
                        [{String(inc.severity)}] {String(inc.category)}
                      </p>
                      <p className="mt-0.5 text-[#4B5262] dark:text-slate-300">{String(inc.description)}</p>
                    </div>
                  ))}
                </div>

                <div className="rounded-2xl border border-black/10 dark:border-white/10 bg-white dark:bg-slate-900 p-5 space-y-2">
                  <h2 className="font-display text-base font-bold">Immutable Audit Trail ({auditLogs.length})</h2>
                  {auditLogs.slice(0, 20).map((log) => (
                    <div key={String(log.id)} className="flex justify-between border-b border-black/6 py-1.5">
                      <span>
                        <strong>{String(log.action)}</strong> ({String(log.entityType)}) — {String(log.actorRole)}
                      </span>
                      <span className="font-mono-tabular text-[#717889]">
                        {new Date(Number(log.createdAt)).toLocaleString()}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </RolePortalShell>
  );
};
