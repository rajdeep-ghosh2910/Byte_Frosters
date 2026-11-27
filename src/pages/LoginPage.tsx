import React, { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Building2,
  CalendarHeart,
  Camera,
  Car,
  CheckCircle2,
  KeyRound,
  Landmark,
  Mail,
  Phone,
  ScanFace,
  ShieldAlert,
  Sparkles,
  Upload,
} from 'lucide-react';
import { ParkViewLogo } from '../components/shared/ParkViewLogo';
import { UserRole } from '../types/parking';
import { useParkViewStore } from '../store/useParkViewStore';
import { CvVerificationResult, parkViewApi, setAuthToken } from '../lib/api';

interface RoleConfig {
  id: UserRole;
  title: string;
  subtitle: string;
  accentBg: string;
  accentText: string;
  accentRing: string;
  buttonBg: string;
  icon: React.ComponentType<{ className?: string }>;
  defaultName: string;
  route: string;
}

const ROLES: RoleConfig[] = [
  {
    id: 'driver',
    title: 'Driver',
    subtitle: 'Find & lock a bay in seconds',
    accentBg: 'bg-teal-50',
    accentText: 'text-[#0F766E]',
    accentRing: 'ring-[#0D9488]',
    buttonBg: 'bg-[#0D9488] hover:bg-[#0F766E]',
    icon: Car,
    defaultName: 'Aarav Sen',
    route: '/driver',
  },
  {
    id: 'organizer',
    title: 'Event Organizer',
    subtitle: 'Capture turf & launch pop-up bays',
    accentBg: 'bg-orange-50',
    accentText: 'text-[#C2410C]',
    accentRing: 'ring-[#EA580C]',
    buttonBg: 'bg-[#EA580C] hover:bg-[#C2410C]',
    icon: CalendarHeart,
    defaultName: 'Riya Chatterjee',
    route: '/organizer',
  },
  {
    id: 'mall',
    title: 'Mall / Facility',
    subtitle: 'CCTV bay mapping & live rates',
    accentBg: 'bg-blue-50',
    accentText: 'text-[#1D4ED8]',
    accentRing: 'ring-[#2563EB]',
    buttonBg: 'bg-[#2563EB] hover:bg-[#1D4ED8]',
    icon: Building2,
    defaultName: 'Quest Operations',
    route: '/mall',
  },
  {
    id: 'government',
    title: 'Traffic Authority',
    subtitle: 'Formal Govt roadside zone portal',
    accentBg: 'bg-slate-100',
    accentText: 'text-slate-900',
    accentRing: 'ring-slate-800',
    buttonBg: 'bg-slate-900 hover:bg-slate-800',
    icon: Landmark,
    defaultName: 'Inspector D. Roy (KTP)',
    route: '/government',
  },
];

type AuthMode = 'signin' | 'signup' | 'forgot';

/**
 * 2. ROLE-BASED LOGIN + OPENCV FACE AUTHENTICATION
 * Integrates FastAPI JWT/OTP auth with OpenCV Haar-cascade + sharpness/liveness verification.
 */
export const LoginPage: React.FC = () => {
  const navigate = useNavigate();
  const setSession = useParkViewStore((s) => s.setSession);
  const pushToast = useParkViewStore((s) => s.pushToast);

  const [selectedRole, setSelectedRole] = useState<UserRole>('driver');
  const [authMode, setAuthMode] = useState<AuthMode>('signin');
  const [contactMode, setContactMode] = useState<'phone' | 'email'>('phone');
  const [useOtp, setUseOtp] = useState(true);

  const [identifier, setIdentifier] = useState('+91 98300 41290');
  const [secret, setSecret] = useState('482910');
  const [fullName, setFullName] = useState('');
  const [errors, setErrors] = useState<{ identifier?: string; secret?: string }>({});
  const [submitting, setSubmitting] = useState(false);

  // OpenCV Face Verification state
  const [showFacePanel, setShowFacePanel] = useState(false);
  const [cameraActive, setCameraActive] = useState(false);
  const [capturedFaceB64, setCapturedFaceB64] = useState<string | null>(null);
  const [cvCheck, setCvCheck] = useState<CvVerificationResult | null>(null);
  const [cvBusy, setCvBusy] = useState(false);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const activeConfig = ROLES.find((r) => r.id === selectedRole) ?? ROLES[0];
  const isGovt = selectedRole === 'government';

  const stopWebcam = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setCameraActive(false);
  };

  useEffect(() => {
    return () => {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
      }
    };
  }, []);

  const startWebcam = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: 480, height: 360 },
      });
      streamRef.current = stream;
      setCameraActive(true);
      requestAnimationFrame(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          void videoRef.current.play();
        }
      });
    } catch {
      pushToast({
        title: 'Webcam unavailable',
        description: 'Use "Demo Face Frame" or upload a photo for OpenCV verification.',
        tone: 'warning',
      });
    }
  };

  const runOpenCvCheck = async (imgB64: string) => {
    setCapturedFaceB64(imgB64);
    setCvBusy(true);
    try {
      const res = await parkViewApi.checkFace(imgB64);
      setCvCheck(res);
      if (res.face_detected) {
        pushToast({
          title: 'OpenCV Face Verified',
          description: `Sharpness ${res.sharpness ?? 0} • ${res.eyes_detected ?? 0} eyes detected`,
          tone: 'success',
        });
      } else {
        pushToast({
          title: 'No face detected',
          description: res.reason ?? 'Center your face and ensure good lighting.',
          tone: 'warning',
        });
      }
    } catch (err) {
      pushToast({
        title: 'OpenCV check failed',
        description: err instanceof Error ? err.message : 'Backend unavailable',
        tone: 'error',
      });
    } finally {
      setCvBusy(false);
    }
  };

  const snapWebcamFrame = () => {
    const video = videoRef.current;
    if (!video) return;
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth || 480;
    canvas.height = video.videoHeight || 360;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    const dataUrl = canvas.toDataURL('image/jpeg', 0.9);
    stopWebcam();
    void runOpenCvCheck(dataUrl);
  };

  const handleUseDemoFace = async () => {
    setCvBusy(true);
    try {
      const { face_image_b64 } = await parkViewApi.getDemoFace(
        `${selectedRole}:${identifier}`
      );
      await runOpenCvCheck(face_image_b64);
    } catch (err) {
      pushToast({
        title: 'Failed to load demo face',
        description: err instanceof Error ? err.message : 'Backend unreachable',
        tone: 'error',
      });
      setCvBusy(false);
    }
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        void runOpenCvCheck(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleFaceSignIn = async () => {
    if (!capturedFaceB64) {
      pushToast({
        title: 'Capture a face frame first',
        tone: 'warning',
      });
      return;
    }
    setSubmitting(true);
    try {
      const res = await parkViewApi.verifyFaceLogin({
        role: selectedRole,
        identifier,
        face_image_b64: capturedFaceB64,
        full_name: fullName.trim() || undefined,
      });
      setAuthToken(res.access_token);
      setSession(
        res.user.role,
        res.user.full_name,
        res.user.id,
        res.user.identifier,
        res.user.face_enrolled
      );
      pushToast({
        title: `OpenCV Face Auth Passed (${activeConfig.title})`,
        description: `Welcome, ${res.user.full_name}. Similarity: ${
          res.cv_verification?.similarity ?? 1
        }`,
        tone: 'success',
      });
      navigate(activeConfig.route);
    } catch (err) {
      pushToast({
        title: 'OpenCV Face Auth Failed',
        description: err instanceof Error ? err.message : 'Verification error',
        tone: 'error',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const validate = () => {
    const next: { identifier?: string; secret?: string } = {};
    if (!identifier.trim()) {
      next.identifier =
        contactMode === 'phone' ? 'Enter a valid mobile number' : 'Enter your email address';
    }
    if (authMode !== 'forgot' && secret.trim().length < 4) {
      next.secret = useOtp ? 'Enter the 6-digit OTP' : 'Password must be at least 4 characters';
    }
    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validate()) return;

    if (authMode === 'forgot') {
      try {
        const res = await parkViewApi.forgotPassword({
          role: selectedRole,
          identifier,
        });
        pushToast({
          title: 'Recovery dispatched',
          description: res.message,
          tone: 'info',
        });
      } catch {
        pushToast({
          title: 'Reset link prepared',
          description: `Recovery instructions prepared for ${identifier}.`,
          tone: 'info',
        });
      }
      setAuthMode('signin');
      return;
    }

    setSubmitting(true);
    try {
      const res =
        authMode === 'signup'
          ? await parkViewApi.register({
              role: selectedRole,
              identifier,
              secret,
              full_name: fullName.trim() || activeConfig.defaultName,
              face_image_b64: capturedFaceB64 ?? undefined,
            })
          : await parkViewApi.login({
              role: selectedRole,
              identifier,
              secret,
              use_otp: useOtp,
              full_name: fullName.trim() || undefined,
              face_image_b64: capturedFaceB64 ?? undefined,
            });

      setAuthToken(res.access_token);
      setSession(
        res.user.role,
        res.user.full_name,
        res.user.id,
        res.user.identifier,
        res.user.face_enrolled
      );
      pushToast({
        title: `Signed in as ${activeConfig.title}`,
        description: res.cv_verification?.face_detected
          ? `Welcome back, ${res.user.full_name} (OpenCV Verified).`
          : `Welcome back, ${res.user.full_name}.`,
        tone: 'success',
      });
      navigate(activeConfig.route);
    } catch (err) {
      pushToast({
        title: 'Authentication error',
        description:
          err instanceof Error
            ? err.message
            : 'Unable to reach FastAPI auth server',
        tone: 'error',
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className={`min-h-screen px-4 py-8 transition-colors duration-300 sm:px-6 lg:px-8 ${
        isGovt ? 'bg-[#ECEEF2]' : 'bg-[#F6F5F1]'
      }`}
    >
      <div className="mx-auto max-w-5xl">
        {/* Top Bar */}
        <header className="flex flex-wrap items-center justify-between gap-4">
          <ParkViewLogo size="md" />
          <span className="rounded-full border border-black/10 bg-white/80 px-3.5 py-1.5 font-mono-tabular text-xs font-semibold text-[#4B5262]">
            FastAPI + OpenCV Auth • Kolkata Edition
          </span>
        </header>

        <div className="mt-8 grid gap-8 lg:grid-cols-12 lg:items-start">
          {/* Left: Claymorphic Role Selector */}
          <section className="lg:col-span-7" aria-label="Select your role">
            <h1 className="font-display text-3xl font-extrabold tracking-tight text-[#111318] sm:text-4xl">
              Choose how you use <span className="text-[#0D9488]">ParkView</span>
            </h1>
            <p className="mt-2 max-w-xl text-sm text-[#4B5262]">
              One spatial parking platform across drivers, pop-up event organizers,
              mall facilities, and civic traffic authorities.
            </p>

            <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2">
              {ROLES.map((role) => {
                const Icon = role.icon;
                const active = role.id === selectedRole;
                return (
                  <motion.button
                    key={role.id}
                    type="button"
                    whileHover={{ y: -2 }}
                    whileTap={{ scale: 0.98 }}
                    onClick={() => {
                      setSelectedRole(role.id);
                      setErrors({});
                    }}
                    className={`clay-card relative flex flex-col items-start p-5 text-left transition-all focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#111318] ${
                      active
                        ? `ring-2 ${role.accentRing}`
                        : 'opacity-85 hover:opacity-100'
                    }`}
                    aria-pressed={active}
                  >
                    <div className="flex w-full items-center justify-between">
                      <div
                        className={`clay-pill flex h-12 w-12 items-center justify-center ${role.accentBg} ${role.accentText}`}
                      >
                        <Icon className="h-6 w-6" />
                      </div>
                      {active && (
                        <CheckCircle2 className={`h-5 w-5 ${role.accentText}`} />
                      )}
                    </div>

                    <h2 className="mt-4 font-display text-lg font-bold text-[#111318]">
                      {role.title}
                    </h2>
                    <p className="mt-1 text-xs leading-relaxed text-[#4B5262]">
                      {role.subtitle}
                    </p>
                  </motion.button>
                );
              })}
            </div>
          </section>

          {/* Right: Role-Specific Login Card */}
          <section className="lg:col-span-5">
            <AnimatePresence mode="wait">
              <motion.div
                key={`${selectedRole}-${authMode}`}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                transition={{ duration: 0.22 }}
                className={
                  isGovt
                    ? 'rounded-2xl border-2 border-slate-800 bg-white p-6 shadow-xl'
                    : 'clay-card p-6 sm:p-7'
                }
              >
                {/* Formal Header for Government */}
                {isGovt ? (
                  <div className="mb-5 border-b border-slate-200 pb-4">
                    <div className="inline-flex items-center gap-2 rounded-md bg-slate-900 px-2.5 py-1 text-[11px] font-bold uppercase tracking-wider text-amber-300">
                      <Landmark className="h-3.5 w-3.5" />
                      Traffic Authority Portal
                    </div>
                    <h2 className="mt-2.5 font-display text-xl font-bold text-slate-900">
                      Civic Curb &amp; Signal Access
                    </h2>
                    <p className="mt-1 text-xs text-slate-600">
                      Authorized municipal &amp; Kolkata Traffic Police officers only.
                    </p>
                  </div>
                ) : (
                  <div className="mb-5 flex items-center justify-between">
                    <div>
                      <span
                        className={`inline-block rounded-full px-3 py-1 text-xs font-bold ${activeConfig.accentBg} ${activeConfig.accentText}`}
                      >
                        {activeConfig.title}
                      </span>
                      <h2 className="mt-2 font-display text-2xl font-bold text-[#111318]">
                        {authMode === 'signin'
                          ? 'Sign in'
                          : authMode === 'signup'
                          ? 'Create account'
                          : 'Reset access'}
                      </h2>
                    </div>
                    <button
                      type="button"
                      onClick={() => setShowFacePanel((v) => !v)}
                      className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold transition ${
                        showFacePanel
                          ? 'border-emerald-600 bg-emerald-50 text-emerald-800'
                          : 'border-black/10 bg-[#F6F5F1] text-[#4B5262] hover:text-[#111318]'
                      }`}
                    >
                      <ScanFace className="h-4 w-4" />
                      OpenCV Face
                    </button>
                  </div>
                )}

                {isGovt && (
                  <div className="mb-4 flex justify-end">
                    <button
                      type="button"
                      onClick={() => setShowFacePanel((v) => !v)}
                      className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold transition ${
                        showFacePanel
                          ? 'border-slate-800 bg-slate-100 text-slate-900'
                          : 'border-slate-300 bg-white text-slate-700'
                      }`}
                    >
                      <ScanFace className="h-4 w-4" />
                      OpenCV Officer Face Auth
                    </button>
                  </div>
                )}

                {/* OpenCV Face Capture / Verification Panel */}
                {showFacePanel && authMode !== 'forgot' && (
                  <div className="mb-5 rounded-2xl border border-emerald-200 bg-emerald-50/60 p-3.5">
                    <div className="flex items-center justify-between">
                      <span className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-900">
                        <ScanFace className="h-4 w-4 text-emerald-700" />
                        OpenCV Face Liveness &amp; Match
                      </span>
                      {cvCheck?.face_detected && (
                        <span className="rounded-full bg-emerald-700 px-2 py-0.5 font-mono-tabular text-[10px] font-bold text-white">
                          FACE OK
                        </span>
                      )}
                    </div>

                    {cameraActive && (
                      <div className="mt-2.5 overflow-hidden rounded-xl border border-black/15 bg-black">
                        <video
                          ref={videoRef}
                          className="h-40 w-full object-cover"
                          muted
                          playsInline
                        />
                        <div className="flex gap-2 bg-[#111318] p-2">
                          <button
                            type="button"
                            onClick={snapWebcamFrame}
                            className="flex-1 rounded-lg bg-emerald-600 py-1.5 text-xs font-bold text-white"
                          >
                            Capture &amp; Verify
                          </button>
                          <button
                            type="button"
                            onClick={stopWebcam}
                            className="rounded-lg bg-white/15 px-3 py-1.5 text-xs font-semibold text-white"
                          >
                            Cancel
                          </button>
                        </div>
                      </div>
                    )}

                    {cvCheck?.annotated_preview_b64 && !cameraActive && (
                      <div className="mt-2.5 flex items-center gap-3 rounded-xl border border-black/10 bg-white p-2">
                        <img
                          src={cvCheck.annotated_preview_b64}
                          alt="OpenCV Face Detection Preview"
                          className="h-16 w-16 rounded-lg object-cover"
                        />
                        <div className="text-[11px] text-[#4B5262]">
                          <p className="font-bold text-[#111318]">
                            {cvCheck.face_detected
                              ? 'OpenCV Frontal Face Detected'
                              : 'No face detected'}
                          </p>
                          {cvCheck.face_detected && (
                            <p className="font-mono-tabular">
                              Eyes: {cvCheck.eyes_detected ?? 0} • Sharp:{' '}
                              {cvCheck.sharpness}
                            </p>
                          )}
                        </div>
                      </div>
                    )}

                    <div className="mt-2.5 flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => void startWebcam()}
                        disabled={cvBusy}
                        className="inline-flex items-center gap-1 rounded-xl border border-black/10 bg-white px-2.5 py-1.5 text-[11px] font-bold text-[#111318] hover:bg-[#F6F5F1]"
                      >
                        <Camera className="h-3.5 w-3.5 text-emerald-700" />
                        Webcam
                      </button>
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        disabled={cvBusy}
                        className="inline-flex items-center gap-1 rounded-xl border border-black/10 bg-white px-2.5 py-1.5 text-[11px] font-bold text-[#111318] hover:bg-[#F6F5F1]"
                      >
                        <Upload className="h-3.5 w-3.5 text-emerald-700" />
                        Upload
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleUseDemoFace()}
                        disabled={cvBusy}
                        className="inline-flex items-center gap-1 rounded-xl border border-emerald-300 bg-white px-2.5 py-1.5 text-[11px] font-bold text-emerald-800 hover:bg-emerald-100"
                      >
                        <Sparkles className="h-3.5 w-3.5" />
                        {cvBusy ? 'Scanning...' : 'Demo Face'}
                      </button>
                      <input
                        ref={fileInputRef}
                        type="file"
                        accept="image/*"
                        onChange={handleFileUpload}
                        className="hidden"
                      />
                    </div>

                    {capturedFaceB64 && cvCheck?.face_detected && (
                      <button
                        type="button"
                        disabled={submitting}
                        onClick={() => void handleFaceSignIn()}
                        className="mt-2.5 w-full rounded-xl bg-emerald-700 py-2 text-xs font-bold text-white shadow-sm hover:bg-emerald-800 disabled:opacity-60"
                      >
                        {submitting
                          ? 'Verifying with OpenCV...'
                          : `Sign in directly via OpenCV Face (${activeConfig.title})`}
                      </button>
                    )}
                  </div>
                )}

                <form onSubmit={handleSubmit} noValidate className="space-y-4">
                  {authMode === 'signup' && (
                    <div>
                      <label className="block text-xs font-semibold text-[#4B5262]">
                        Full Name
                      </label>
                      <input
                        type="text"
                        value={fullName}
                        onChange={(e) => setFullName(e.target.value)}
                        placeholder={activeConfig.defaultName}
                        className="mt-1.5 w-full rounded-xl border border-black/15 bg-[#F6F5F1] px-3.5 py-2.5 text-sm text-[#111318] focus:border-[#0D9488] focus:bg-white focus:outline-none"
                      />
                    </div>
                  )}

                  {/* Phone / Email Toggle */}
                  <div>
                    <div className="flex items-center justify-between">
                      <label className="text-xs font-semibold text-[#4B5262]">
                        {contactMode === 'phone' ? 'Mobile Number' : 'Official Email'}
                      </label>
                      <button
                        type="button"
                        onClick={() => {
                          setContactMode((m) => (m === 'phone' ? 'email' : 'phone'));
                          setIdentifier(
                            contactMode === 'phone' ? 'aarav.sen@kolkata.in' : '+91 98300 41290'
                          );
                        }}
                        className="text-xs font-semibold text-[#0D9488] hover:underline"
                      >
                        Use {contactMode === 'phone' ? 'email' : 'phone'} instead
                      </button>
                    </div>
                    <div className="relative mt-1.5">
                      {contactMode === 'phone' ? (
                        <Phone className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-[#717889]" />
                      ) : (
                        <Mail className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-[#717889]" />
                      )}
                      <input
                        type={contactMode === 'phone' ? 'tel' : 'email'}
                        value={identifier}
                        onChange={(e) => setIdentifier(e.target.value)}
                        className="w-full rounded-xl border border-black/15 bg-[#F6F5F1] py-2.5 pl-10 pr-3.5 text-sm text-[#111318] focus:border-[#0D9488] focus:bg-white focus:outline-none"
                      />
                    </div>
                    {errors.identifier && (
                      <p className="mt-1 text-xs font-medium text-rose-600">
                        {errors.identifier}
                      </p>
                    )}
                  </div>

                  {/* OTP / Password */}
                  {authMode !== 'forgot' && (
                    <div>
                      <div className="flex items-center justify-between">
                        <label className="text-xs font-semibold text-[#4B5262]">
                          {useOtp ? 'One-Time Passcode (Demo)' : 'Password'}
                        </label>
                        <button
                          type="button"
                          onClick={() => setUseOtp((v) => !v)}
                          className="text-xs font-semibold text-[#4B5262] hover:text-[#111318]"
                        >
                          {useOtp ? 'Use password' : 'Use OTP'}
                        </button>
                      </div>
                      <div className="relative mt-1.5">
                        <KeyRound className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-[#717889]" />
                        <input
                          type={useOtp ? 'text' : 'password'}
                          value={secret}
                          onChange={(e) => setSecret(e.target.value)}
                          className="font-mono-tabular w-full rounded-xl border border-black/15 bg-[#F6F5F1] py-2.5 pl-10 pr-3.5 text-sm text-[#111318] focus:border-[#0D9488] focus:bg-white focus:outline-none"
                        />
                      </div>
                      {errors.secret && (
                        <p className="mt-1 text-xs font-medium text-rose-600">
                          {errors.secret}
                        </p>
                      )}
                    </div>
                  )}

                  {isGovt && (
                    <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
                      <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
                      <span>
                        Govt roadside zones published here are{' '}
                        <strong>visible to Drivers only</strong>.
                      </span>
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={submitting}
                    className={`w-full rounded-2xl py-3 text-sm font-bold text-white shadow-md transition disabled:opacity-60 ${activeConfig.buttonBg}`}
                  >
                    {submitting
                      ? 'Authenticating...'
                      : authMode === 'signin'
                      ? `Continue as ${activeConfig.title}`
                      : authMode === 'signup'
                      ? `Register ${activeConfig.title}`
                      : 'Send Recovery Code'}
                  </button>
                </form>

                {/* Footer Links */}
                <div className="mt-5 flex items-center justify-between border-t border-black/8 pt-4 text-xs text-[#4B5262]">
                  {authMode === 'signin' ? (
                    <>
                      <button
                        type="button"
                        onClick={() => setAuthMode('signup')}
                        className="font-semibold hover:text-[#111318]"
                      >
                        New here? Sign up
                      </button>
                      <button
                        type="button"
                        onClick={() => setAuthMode('forgot')}
                        className="font-semibold hover:text-[#111318]"
                      >
                        Forgot password?
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setAuthMode('signin')}
                      className="font-semibold text-[#0D9488] hover:underline"
                    >
                      ← Back to sign in
                    </button>
                  )}
                </div>
              </motion.div>
            </AnimatePresence>
          </section>
        </div>
      </div>
    </div>
  );
};
