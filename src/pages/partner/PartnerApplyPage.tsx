import React, { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  ArrowLeft,
  CheckCircle2,
  FileText,
  MapPin,
  ShieldCheck,
  Upload,
  Warehouse,
} from 'lucide-react';
import { ParkViewLogo } from '../../components/shared/ParkViewLogo';
import { ThemeToggle } from '../../components/shared/ThemeToggle';
import { getAuthToken, parkViewApi, setAuthToken } from '../../lib/api';
import { privateNetworkApi, PrivatePropertyItem } from '../../lib/privateApi';
import { useParkViewStore } from '../../store/useParkViewStore';

const PROPERTY_TYPES = [
  'Private garage',
  'Residential driveway',
  'Open plot',
  'Commercial property',
  'Apartment parking',
  'Other',
] as const;

const VEHICLE_OPTIONS = ['Two-wheelers', 'Cars', 'SUVs'];

const FACILITY_ITEMS: Array<{ key: string; label: string }> = [
  { key: 'covered', label: 'Covered Parking' },
  { key: 'gated', label: 'Boundary / Gated Access' },
  { key: 'cctv', label: 'CCTV Availability' },
  { key: 'lighting', label: 'Night Lighting' },
  { key: 'electricity', label: 'Electricity Supply' },
  { key: 'water', label: 'Water Availability (AutoCare ready)' },
  { key: 'roadAccess', label: 'Direct Road Accessibility' },
  { key: 'security', label: 'Existing Security Arrangements' },
];

const APPLICATION_LIFECYCLE = [
  'Submitted',
  'Under Review',
  'Inspection Scheduled',
  'More Information Required',
  'Approved',
  'Agreement Pending',
  'Active',
];

export const PartnerApplyPage: React.FC = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const pushToast = useParkViewStore((s) => s.pushToast);
  const currentRole = useParkViewStore((s) => s.role);
  const setSession = useParkViewStore((s) => s.setSession);

  // Personal details
  const [fullName, setFullName] = useState('');
  const [mobile, setMobile] = useState('');
  const [email, setEmail] = useState('');
  const [ownerAddress, setOwnerAddress] = useState('');
  const [identityType, setIdentityType] = useState('Aadhaar / PAN');
  const [identityRef, setIdentityRef] = useState('');

  // Property details
  const [propertyName, setPropertyName] = useState('');
  const [fullAddress, setFullAddress] = useState('');
  const [neighborhood, setNeighborhood] = useState('Gariahat / Ballygunge');
  const [lat, setLat] = useState(22.5194);
  const [lng, setLng] = useState(88.3629);
  const [propertyType, setPropertyType] = useState<(typeof PROPERTY_TYPES)[number]>('Private garage');
  const [approxAreaSqft, setApproxAreaSqft] = useState(1200);
  const [estimatedCapacity, setEstimatedCapacity] = useState(6);
  const [vehicleTypes, setVehicleTypes] = useState<string[]>(['Two-wheelers', 'Cars']);

  // Facilities
  const [facilities, setFacilities] = useState<Record<string, boolean>>({
    covered: true,
    gated: true,
    cctv: false,
    lighting: true,
    electricity: true,
    water: true,
    roadAccess: true,
    security: false,
  });

  // Document uploads
  const [documents, setDocuments] = useState<
    Array<{
      doc_type: 'ownership_proof' | 'id_proof' | 'photo' | 'other';
      file_name: string;
      mime_type: string;
      content_data: string;
    }>
  >([]);

  const [legalDeclaration, setLegalDeclaration] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submittedProp, setSubmittedProp] = useState<PrivatePropertyItem | null>(null);
  const [submittedMsg, setSubmittedMsg] = useState('');
  const [refreshingStatus, setRefreshingStatus] = useState(false);
  const [editingPropertyId, setEditingPropertyId] = useState<string | null>(null);
  const [existingDocuments, setExistingDocuments] = useState<
    Array<{ fileName: string; docType: string }>
  >([]);
  const [loadingApplication, setLoadingApplication] = useState(false);

  const populateApplicationForm = (detail: Record<string, unknown>) => {
    const property = detail.property as PrivatePropertyItem | undefined;
    if (!property) {
      throw new Error('Application details were not returned by the server.');
    }
    const owner = detail.owner as
      | {
          fullName?: string;
          mobile?: string;
          email?: string;
          address?: string;
          identityType?: string;
          identityRef?: string;
        }
      | null;
    const propertyTypeValue = PROPERTY_TYPES.find(
      (value) => value === property.propertyType
    );
    setFullName(owner?.fullName ?? '');
    setMobile(owner?.mobile ?? '');
    setEmail(owner?.email ?? '');
    setOwnerAddress(owner?.address ?? '');
    setIdentityType(owner?.identityType ?? 'Aadhaar / PAN');
    setIdentityRef(owner?.identityRef ?? '');
    setPropertyName(property.propertyName);
    setFullAddress(property.fullAddress);
    setNeighborhood(property.neighborhood);
    setLat(property.lat);
    setLng(property.lng);
    setPropertyType(propertyTypeValue ?? 'Other');
    setApproxAreaSqft(property.approxAreaSqft);
    setEstimatedCapacity(property.estimatedCapacity);
    setVehicleTypes(property.vehicleTypes);
    setFacilities(property.facilities);
    setLegalDeclaration(true);
    setDocuments([]);
    setExistingDocuments(
      Array.isArray(detail.documents)
        ? (detail.documents as Array<{ fileName: string; docType: string }>).map(
            (document) => ({
              fileName: document.fileName,
              docType: document.docType,
            })
          )
        : []
    );
    setEditingPropertyId(property.id);
    setSubmittedProp(property);
    setSubmittedMsg(
      property.verificationNotes ??
        'ParkView requested additional information before continuing its review.'
    );
  };

  useEffect(() => {
    const propertyId = searchParams.get('propertyId');
    if (!propertyId || !getAuthToken()) return;
    let active = true;
    setLoadingApplication(true);
    void privateNetworkApi
      .getPropertyDetail(propertyId)
      .then((detail) => {
        if (active) populateApplicationForm(detail);
      })
      .catch((err: unknown) => {
        if (!active) return;
        pushToast({
          title: 'Could not load application',
          description:
            err instanceof Error ? err.message : 'Please sign in and try again.',
          tone: 'error',
        });
      })
      .finally(() => {
        if (active) setLoadingApplication(false);
      });
    return () => {
      active = false;
    };
  }, [pushToast, searchParams]);

  const handleFillDemoApplication = () => {
    setFullName('Debashis Ghosh');
    setMobile('+91 98311 22001');
    setEmail('partner@parkview.in');
    setOwnerAddress('42 Ballygunge Circular Rd, Kolkata 700019');
    setIdentityType('Aadhaar');
    setIdentityRef('XXXX-XXXX-4419');
    setPropertyName('Alipore Courtyard Garage');
    setFullAddress('14 Judges Court Rd, Alipore, Kolkata 700027');
    setNeighborhood('Alipore');
    setLat(22.5322);
    setLng(88.3324);
    setPropertyType('Private garage');
    setApproxAreaSqft(1850);
    setEstimatedCapacity(8);
    setVehicleTypes(['Two-wheelers', 'Cars', 'SUVs']);
    setFacilities({
      covered: true,
      gated: true,
      cctv: true,
      lighting: true,
      electricity: true,
      water: true,
      roadAccess: true,
      security: true,
    });
    setDocuments([
      {
        doc_type: 'ownership_proof',
        file_name: 'alipore-deed-scan.pdf',
        mime_type: 'application/pdf',
        content_data: 'demo-deed-reference',
      },
      {
        doc_type: 'photo',
        file_name: 'alipore-courtyard-bay.jpg',
        mime_type: 'image/jpeg',
        content_data: 'demo-photo-reference',
      },
    ]);
    setLegalDeclaration(true);
    pushToast({ title: 'Demo property details filled', tone: 'info' });
  };

  const handleRefreshSubmittedStatus = async () => {
    if (!submittedProp) return;
    setRefreshingStatus(true);
    try {
      const detail = await privateNetworkApi.getPropertyDetail(submittedProp.id);
      if (detail?.property) {
        setSubmittedProp(detail.property as PrivatePropertyItem);
        const property = detail.property as PrivatePropertyItem;
        setSubmittedMsg(
          property.verificationNotes ?? 'Your application status is up to date.'
        );
        setExistingDocuments(
          Array.isArray(detail.documents)
            ? (detail.documents as Array<{ fileName: string; docType: string }>).map(
                (document) => ({
                  fileName: document.fileName,
                  docType: document.docType,
                })
              )
            : []
        );
      }
    } catch (err) {
      pushToast({
        title: 'Could not refresh application status',
        description: err instanceof Error ? err.message : 'Please try again.',
        tone: 'error',
      });
    } finally {
      setRefreshingStatus(false);
    }
  };

  const handleProvideRequestedInformation = async () => {
    if (!submittedProp) return;
    setRefreshingStatus(true);
    try {
      const detail = await privateNetworkApi.getPropertyDetail(submittedProp.id);
      populateApplicationForm(detail);
      setSubmittedProp(null);
    } catch (err) {
      pushToast({
        title: 'Could not open application for updates',
        description: err instanceof Error ? err.message : 'Please try again.',
        tone: 'error',
      });
    } finally {
      setRefreshingStatus(false);
    }
  };

  const handleUseCurrentGps = () => {
    if (!('geolocation' in navigator)) return;
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLat(Number(pos.coords.latitude.toFixed(6)));
        setLng(Number(pos.coords.longitude.toFixed(6)));
        pushToast({ title: 'GPS coordinates locked', tone: 'success' });
      },
      () => {
        pushToast({
          title: 'Using Kolkata default coordinates',
          tone: 'info',
        });
      }
    );
  };

  const handleFileAttach = (
    docType: 'ownership_proof' | 'id_proof' | 'photo' | 'other',
    file: File | null
  ) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const content = typeof reader.result === 'string' ? reader.result.slice(0, 60000) : '';
      setDocuments((prev) => [
        ...prev,
        {
          doc_type: docType,
          file_name: file.name,
          mime_type: file.type || 'application/octet-stream',
          content_data: content,
        },
      ]);
      pushToast({ title: `Attached ${file.name}`, tone: 'success' });
    };
    reader.readAsDataURL(file);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!legalDeclaration) {
      pushToast({
        title: 'Legal declaration required',
        description: 'Confirm you have legal authority to offer this property.',
        tone: 'warning',
      });
      return;
    }

    setSubmitting(true);
    try {
      // Ensure applicant has an authenticated Property Owner session tied to their email
      if (!getAuthToken() || currentRole !== 'property_owner') {
        const authRes = await parkViewApi.login({
          role: 'property_owner',
          identifier: email.trim(),
          secret: '482910',
          use_otp: true,
          full_name: fullName.trim() || undefined,
        });
        setAuthToken(authRes.access_token);
        setSession(
          authRes.user.role,
          authRes.user.full_name,
          authRes.user.id,
          authRes.user.identifier,
          authRes.user.face_enrolled
        );
      }

      const payload = {
        full_name: fullName,
        mobile,
        email,
        owner_address: ownerAddress,
        identity_type: identityType,
        identity_ref: identityRef,
        property_name: propertyName || undefined,
        full_address: fullAddress,
        neighborhood,
        lat,
        lng,
        property_type: propertyType,
        approx_area_sqft: approxAreaSqft,
        estimated_capacity: estimatedCapacity,
        vehicle_types: vehicleTypes,
        facilities,
        documents,
        legal_declaration: legalDeclaration,
      };
      const res = editingPropertyId
        ? await privateNetworkApi.updatePropertyApplication(
            editingPropertyId,
            payload
          )
        : await privateNetworkApi.applyProperty(payload);
      setSubmittedProp(res.property);
      setSubmittedMsg(res.message);
      setEditingPropertyId(null);
      setDocuments([]);
      setExistingDocuments([]);
      pushToast({
        title: editingPropertyId ? 'Additional information submitted' : 'Application submitted',
        tone: 'success',
      });
    } catch (err) {
      pushToast({
        title: 'Submission failed',
        description: err instanceof Error ? err.message : 'Check required fields',
        tone: 'error',
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F7FAF8] px-4 py-8 text-slate-900 dark:bg-[#090F0C] dark:text-white sm:px-6 lg:px-8">
      <div className="mx-auto max-w-4xl">
        <header className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => navigate('/login')}
              className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-900/15 bg-white px-3 py-2 text-xs font-bold text-slate-700 hover:bg-emerald-50 dark:border-emerald-500/20 dark:bg-[#111B16] dark:text-slate-200"
            >
              <ArrowLeft className="h-4 w-4" /> Back
            </button>
            <ParkViewLogo size="md" />
          </div>
          <ThemeToggle />
        </header>

        {loadingApplication ? (
          <div className="clay-card mt-8 p-8 text-center text-sm text-slate-600 dark:text-slate-300">
            Loading your application...
          </div>
        ) : submittedProp ? (
          <div className="clay-card mt-8 p-8 text-center">
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-emerald-100 text-emerald-700">
              <CheckCircle2 className="h-9 w-9" />
            </div>
            <h1 className="mt-4 font-display text-2xl font-extrabold text-slate-900 dark:text-white">
              {submittedProp.status === 'More Information Required'
                ? 'Additional Information Requested'
                : 'Application Status'}
            </h1>
            <p className="mx-auto mt-2 max-w-xl text-sm leading-relaxed text-slate-600 dark:text-slate-300">
              {submittedMsg}
            </p>
            <div className="mt-6 rounded-2xl border border-emerald-200 bg-emerald-50/70 p-4 text-left text-xs dark:border-emerald-500/30 dark:bg-emerald-950/40">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-bold text-emerald-900 dark:text-emerald-200">
                  {submittedProp.propertyName}
                </span>
                <span className="rounded-full bg-emerald-700 px-3 py-0.5 font-mono-tabular text-[11px] font-bold text-white">
                  Status: {submittedProp.status}
                </span>
              </div>
              <p className="mt-1 text-slate-600 dark:text-slate-300">
                Application Ref: <span className="font-mono-tabular font-bold">{submittedProp.id}</span> • Area:{' '}
                <span className="font-mono-tabular font-bold">{submittedProp.approxAreaSqft} sq ft</span> • Capacity est.{' '}
                {submittedProp.estimatedCapacity} bays
                {submittedProp.propertyCode ? (
                  <> • Property ID: <strong className="text-emerald-700 dark:text-emerald-300">{submittedProp.propertyCode}</strong></>
                ) : null}
              </p>
              <div className="mt-4 flex flex-wrap gap-2">
                {APPLICATION_LIFECYCLE.map((st) => (
                  <span
                    key={st}
                    className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold ${
                      st === submittedProp.status
                        ? 'bg-emerald-700 text-white'
                        : 'bg-white text-slate-500 dark:bg-[#111B16] dark:text-slate-400'
                    }`}
                  >
                    {st}
                  </span>
                ))}
              </div>
              {submittedProp.status === 'More Information Required' &&
                submittedProp.verificationNotes && (
                  <p className="mt-4 rounded-xl border border-amber-300 bg-amber-50 p-3 text-left text-xs text-amber-950">
                    <strong>Requested by ParkView:</strong>{' '}
                    {submittedProp.verificationNotes}
                  </p>
                )}
              <div className="mt-4 rounded-xl border border-emerald-200/70 bg-white/80 p-3 dark:border-emerald-500/20 dark:bg-[#0B120E]">
                <p className="font-bold text-slate-800 dark:text-slate-100">
                  Procedure Further (How Your Space Goes Live):
                </p>
                <ol className="mt-1.5 list-decimal space-y-1 pl-4 text-[11px] text-slate-600 dark:text-slate-300">
                  <li>ParkView Admin inspects the site, verifies capacity &amp; generates your unique Property ID (`PV-KOL-XXX`).</li>
                  <li>Contractual owner compensation rate (₹/occupied slot-day) is agreed &amp; your property turns <strong>Active</strong> on the Driver map.</li>
                  <li>Drivers book Hourly/Daily/Monthly bays online while you watch live free slots, new bookings &amp; monthly payouts in the Partner Portal.</li>
                </ol>
              </div>
            </div>
            <div className="mt-6 flex flex-wrap justify-center gap-3">
              {submittedProp.status === 'More Information Required' && (
                <button
                  type="button"
                  onClick={() => void handleProvideRequestedInformation()}
                  disabled={refreshingStatus}
                  className="rounded-2xl bg-emerald-700 px-6 py-3 text-sm font-bold text-white shadow-md hover:bg-emerald-800 disabled:opacity-60"
                >
                  {refreshingStatus ? 'Loading...' : 'Provide Requested Information'}
                </button>
              )}
              <button
                type="button"
                onClick={() => navigate('/partner/dashboard')}
                className="rounded-2xl border border-emerald-700/30 bg-emerald-50 px-5 py-3 text-sm font-bold text-emerald-800 hover:bg-emerald-100 dark:border-emerald-500/30 dark:bg-emerald-950/50 dark:text-emerald-200"
              >
                Watch in Partner Portal
              </button>
              {submittedProp.linkedLocationId && (
                <button
                  type="button"
                  onClick={() => navigate(`/driver/location/${submittedProp.linkedLocationId}`)}
                  className="rounded-2xl bg-slate-900 px-5 py-3 text-sm font-bold text-white"
                >
                  Open Live Booking Page →
                </button>
              )}
              <button
                type="button"
                onClick={() => void handleRefreshSubmittedStatus()}
                disabled={refreshingStatus}
                className="rounded-2xl border border-emerald-900/15 bg-white px-5 py-3 text-sm font-bold text-slate-800 dark:border-emerald-500/20 dark:bg-[#111B16] dark:text-white"
              >
                {refreshingStatus ? 'Checking...' : 'Refresh Status'}
              </button>
            </div>
          </div>
        ) : (
          <>
            <div className="mt-8 flex flex-wrap items-end justify-between gap-4">
              <div>
                <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-bold text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-950/60 dark:text-emerald-300">
                  <Warehouse className="h-3.5 w-3.5" /> ParkView Private Parking Network
                </span>
                <h1 className="mt-3 font-display text-3xl font-extrabold tracking-tight text-slate-900 dark:text-white sm:text-4xl">
                  Become a ParkView Parking Partner
                </h1>
                <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
                  Turn your unused property into a professionally managed parking facility. Your Space. Our Management. Shared Growth.
                </p>
              </div>
              <button
                type="button"
                onClick={handleFillDemoApplication}
                className="rounded-xl border border-emerald-700/30 bg-emerald-50 px-4 py-2 text-xs font-bold text-emerald-800 hover:bg-emerald-100 dark:border-emerald-500/30 dark:bg-emerald-950/60 dark:text-emerald-200"
              >
                Fill Demo Property Details
              </button>
            </div>

            <form onSubmit={handleSubmit} className="mt-6 space-y-6">
              {/* Personal Details */}
              <section className="clay-card p-6">
                <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                  1. Personal Details
                </h2>
                <div className="mt-4 grid gap-4 sm:grid-cols-2">
                  <div>
                    <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">Full Name *</label>
                    <input
                      required
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="Debashis Ghosh"
                      className="mt-1 w-full rounded-xl border border-emerald-900/15 bg-[#F7FAF8] px-3.5 py-2.5 text-sm dark:border-emerald-500/25 dark:bg-[#0B120E]"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">Mobile Number *</label>
                    <input
                      required
                      value={mobile}
                      onChange={(e) => setMobile(e.target.value)}
                      placeholder="+91 98300 55110"
                      className="mt-1 w-full rounded-xl border border-emerald-900/15 bg-[#F7FAF8] px-3.5 py-2.5 text-sm dark:border-emerald-500/25 dark:bg-[#0B120E]"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">Email Address *</label>
                    <input
                      required
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="partner@parkview.in"
                      className="mt-1 w-full rounded-xl border border-emerald-900/15 bg-[#F7FAF8] px-3.5 py-2.5 text-sm dark:border-emerald-500/25 dark:bg-[#0B120E]"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">Identity Verification ({identityType}) *</label>
                    <div className="mt-1 flex gap-2">
                      <select
                        value={identityType}
                        onChange={(e) => setIdentityType(e.target.value)}
                        className="rounded-xl border border-emerald-900/15 bg-[#F7FAF8] px-2.5 py-2.5 text-xs font-semibold dark:border-emerald-500/25 dark:bg-[#0B120E]"
                      >
                        <option>Aadhaar</option>
                        <option>PAN</option>
                        <option>Passport</option>
                      </select>
                      <input
                        required
                        value={identityRef}
                        onChange={(e) => setIdentityRef(e.target.value)}
                        placeholder="ID Reference Number"
                        className="w-full rounded-xl border border-emerald-900/15 bg-[#F7FAF8] px-3.5 py-2.5 text-sm dark:border-emerald-500/25 dark:bg-[#0B120E]"
                      />
                    </div>
                  </div>
                  <div className="sm:col-span-2">
                    <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">Residential / Correspondence Address *</label>
                    <input
                      required
                      value={ownerAddress}
                      onChange={(e) => setOwnerAddress(e.target.value)}
                      placeholder="18 Hindustan Park, Kolkata 700029"
                      className="mt-1 w-full rounded-xl border border-emerald-900/15 bg-[#F7FAF8] px-3.5 py-2.5 text-sm dark:border-emerald-500/25 dark:bg-[#0B120E]"
                    />
                  </div>
                </div>
              </section>

              {/* Property Details */}
              <section className="clay-card p-6">
                <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                  2. Property Details &amp; Location
                </h2>
                <div className="mt-4 grid gap-4 sm:grid-cols-2">
                  <div>
                    <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">Property Name (Optional)</label>
                    <input
                      value={propertyName}
                      onChange={(e) => setPropertyName(e.target.value)}
                      placeholder="Hindustan Park Courtyard"
                      className="mt-1 w-full rounded-xl border border-emerald-900/15 bg-[#F7FAF8] px-3.5 py-2.5 text-sm dark:border-emerald-500/25 dark:bg-[#0B120E]"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">Property Type *</label>
                    <select
                      value={propertyType}
                      onChange={(e) => setPropertyType(e.target.value as (typeof PROPERTY_TYPES)[number])}
                      className="mt-1 w-full rounded-xl border border-emerald-900/15 bg-[#F7FAF8] px-3.5 py-2.5 text-sm dark:border-emerald-500/25 dark:bg-[#0B120E]"
                    >
                      {PROPERTY_TYPES.map((t) => (
                        <option key={t} value={t}>{t}</option>
                      ))}
                    </select>
                  </div>
                  <div className="sm:col-span-2">
                    <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">Full Property Address *</label>
                    <input
                      required
                      value={fullAddress}
                      onChange={(e) => setFullAddress(e.target.value)}
                      placeholder="Plot 18, Gariahat Road, Kolkata 700029"
                      className="mt-1 w-full rounded-xl border border-emerald-900/15 bg-[#F7FAF8] px-3.5 py-2.5 text-sm dark:border-emerald-500/25 dark:bg-[#0B120E]"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">Neighborhood / Locality</label>
                    <input
                      value={neighborhood}
                      onChange={(e) => setNeighborhood(e.target.value)}
                      className="mt-1 w-full rounded-xl border border-emerald-900/15 bg-[#F7FAF8] px-3.5 py-2.5 text-sm dark:border-emerald-500/25 dark:bg-[#0B120E]"
                    />
                  </div>
                  <div>
                    <div className="flex items-center justify-between">
                      <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">GPS Coordinates</label>
                      <button
                        type="button"
                        onClick={handleUseCurrentGps}
                        className="inline-flex items-center gap-1 text-xs font-bold text-emerald-700 hover:underline dark:text-emerald-400"
                      >
                        <MapPin className="h-3.5 w-3.5" /> Detect GPS
                      </button>
                    </div>
                    <div className="mt-1 grid grid-cols-2 gap-2">
                      <input
                        type="number"
                        step="0.0001"
                        value={lat}
                        onChange={(e) => setLat(Number(e.target.value))}
                        className="font-mono-tabular w-full rounded-xl border border-emerald-900/15 bg-[#F7FAF8] px-3 py-2.5 text-xs dark:border-emerald-500/25 dark:bg-[#0B120E]"
                      />
                      <input
                        type="number"
                        step="0.0001"
                        value={lng}
                        onChange={(e) => setLng(Number(e.target.value))}
                        className="font-mono-tabular w-full rounded-xl border border-emerald-900/15 bg-[#F7FAF8] px-3 py-2.5 text-xs dark:border-emerald-500/25 dark:bg-[#0B120E]"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">Approximate Area (sq. ft.)</label>
                    <input
                      type="number"
                      min={50}
                      value={approxAreaSqft}
                      onChange={(e) => setApproxAreaSqft(Number(e.target.value))}
                      className="font-mono-tabular mt-1 w-full rounded-xl border border-emerald-900/15 bg-[#F7FAF8] px-3.5 py-2.5 text-sm dark:border-emerald-500/25 dark:bg-[#0B120E]"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">Estimated Parking Capacity (slots)</label>
                    <input
                      type="number"
                      min={1}
                      max={500}
                      value={estimatedCapacity}
                      onChange={(e) => setEstimatedCapacity(Number(e.target.value))}
                      className="font-mono-tabular mt-1 w-full rounded-xl border border-emerald-900/15 bg-[#F7FAF8] px-3.5 py-2.5 text-sm dark:border-emerald-500/25 dark:bg-[#0B120E]"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">Vehicle Types Supported</label>
                    <div className="mt-2 flex flex-wrap gap-2">
                      {VEHICLE_OPTIONS.map((v) => {
                        const checked = vehicleTypes.includes(v);
                        return (
                          <button
                            key={v}
                            type="button"
                            onClick={() =>
                              setVehicleTypes((prev) =>
                                checked ? prev.filter((x) => x !== v) : [...prev, v]
                              )
                            }
                            className={`rounded-xl border px-3.5 py-2 text-xs font-bold transition ${
                              checked
                                ? 'border-emerald-600 bg-emerald-700 text-white'
                                : 'border-emerald-900/15 bg-white text-slate-700 dark:border-emerald-500/20 dark:bg-[#0B120E] dark:text-slate-300'
                            }`}
                          >
                            {v}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </section>

              {/* Facilities */}
              <section className="clay-card p-6">
                <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                  3. Property Facilities
                </h2>
                <div className="mt-4 grid gap-3 sm:grid-cols-2">
                  {FACILITY_ITEMS.map((item) => (
                    <label
                      key={item.key}
                      className="flex cursor-pointer items-center gap-3 rounded-xl border border-emerald-900/10 bg-[#F7FAF8] p-3 text-xs font-semibold dark:border-emerald-500/20 dark:bg-[#0B120E]"
                    >
                      <input
                        type="checkbox"
                        checked={Boolean(facilities[item.key])}
                        onChange={(e) =>
                          setFacilities((prev) => ({
                            ...prev,
                            [item.key]: e.target.checked,
                          }))
                        }
                        className="h-4 w-4 accent-emerald-700"
                      />
                      <span>{item.label}</span>
                    </label>
                  ))}
                </div>
              </section>

              {/* Documents & Declaration */}
              <section className="clay-card p-6">
                <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                  4. Verification Documents &amp; Legal Declaration
                </h2>
                <div className="mt-4 grid gap-3 sm:grid-cols-2">
                  {(
                    [
                      ['ownership_proof', 'Ownership Proof / Lease Authority'],
                      ['id_proof', 'Identity Verification Copy'],
                      ['photo', 'Property Photographs'],
                      ['other', 'Other Supporting Documents'],
                    ] as const
                  ).map(([docType, label]) => (
                    <label
                      key={docType}
                      className="flex cursor-pointer items-center justify-between gap-2 rounded-xl border border-dashed border-emerald-600/40 bg-[#F4FBF7] px-4 py-3 text-xs font-bold text-emerald-900 hover:bg-emerald-50 dark:border-emerald-500/30 dark:bg-[#0B130F] dark:text-emerald-200"
                    >
                      <span className="inline-flex items-center gap-2">
                        <Upload className="h-4 w-4 text-emerald-700" />
                        {label}
                      </span>
                      <input
                        type="file"
                        className="hidden"
                        onChange={(e) =>
                          handleFileAttach(docType, e.target.files?.[0] ?? null)
                        }
                      />
                    </label>
                  ))}
                </div>

                {documents.length > 0 && (
                  <div className="mt-3 flex flex-wrap gap-2">
                    {documents.map((d, idx) => (
                      <span
                        key={`${d.file_name}-${idx}`}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-white px-2.5 py-1 text-xs font-semibold text-emerald-800 dark:bg-[#0B120E] dark:text-emerald-300"
                      >
                        <FileText className="h-3.5 w-3.5" /> {d.file_name}
                      </span>
                    ))}
                  </div>
                )}
                {existingDocuments.length > 0 && (
                  <p className="mt-3 text-xs text-slate-600 dark:text-slate-300">
                    Previously submitted: {existingDocuments.map((document) => document.fileName).join(', ')}
                  </p>
                )}

                <label className="mt-5 flex items-start gap-3 rounded-2xl border border-emerald-300 bg-emerald-50/70 p-4 text-xs leading-relaxed text-emerald-950 dark:border-emerald-500/30 dark:bg-emerald-950/40 dark:text-emerald-100">
                  <input
                    type="checkbox"
                    checked={legalDeclaration}
                    onChange={(e) => setLegalDeclaration(e.target.checked)}
                    className="mt-0.5 h-4 w-4 accent-emerald-700"
                  />
                  <span>
                    <strong>Legal Authority Declaration:</strong> I confirm that I am the lawful owner or hold legally recognised authority to offer this property to ParkView for managed parking operations, and I understand ParkView centrally manages pricing, bookings, attendants, and monthly occupancy-based compensation.
                  </span>
                </label>

                <button
                  type="submit"
                  disabled={submitting}
                  className="mt-6 inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-emerald-700 py-3.5 text-sm font-bold text-white shadow-lg transition hover:bg-emerald-800 disabled:opacity-60"
                >
                  <ShieldCheck className="h-4 w-4" />
                  {submitting
                    ? 'Submitting Application...'
                    : editingPropertyId
                    ? 'Resubmit Application for Review'
                    : 'Submit Partner Application'}
                </button>
              </section>
            </form>
          </>
        )}
      </div>
    </div>
  );
};
