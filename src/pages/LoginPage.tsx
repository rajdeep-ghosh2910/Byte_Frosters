import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Building2,
  CalendarHeart,
  Car,
  CheckCircle2,
  KeyRound,
  Landmark,
  Mail,
  Phone,
  ShieldAlert,
} from 'lucide-react';
import { ParkViewLogo } from '../components/shared/ParkViewLogo';
import { UserRole } from '../types/parking';
import { useParkViewStore } from '../store/useParkViewStore';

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
 * 2. ROLE-BASED LOGIN
 * Design movement: Claymorphism (soft, tactile 3D role cards) for Driver/Organizer/Mall,
 * shifting to a restrained formal portal card when Government (Traffic Authority) is selected.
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

  const activeConfig = ROLES.find((r) => r.id === selectedRole) ?? ROLES[0];
  const isGovt = selectedRole === 'government';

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

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!validate()) return;

    if (authMode === 'forgot') {
      pushToast({
        title: 'Reset link simulated',
        description: `Recovery instructions prepared for ${identifier}.`,
        tone: 'info',
      });
      setAuthMode('signin');
      return;
    }

    // BACKEND LATER: Replace with POST /api/v1/auth/login
    const displayName = fullName.trim() || activeConfig.defaultName;
    setSession(selectedRole, displayName);
    pushToast({
      title: `Signed in as ${activeConfig.title}`,
      description: `Welcome back, ${displayName}.`,
      tone: 'success',
    });
    navigate(activeConfig.route);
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
            UI Simulation • Kolkata Edition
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
                    <div className="flex items-start gap-2 rounded-xl bg-amber-50 border border-amber-200 p-3 text-xs text-amber-900">
                      <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
                      <span>
                        Govt roadside zones published here are{' '}
                        <strong>visible to Drivers only</strong>.
                      </span>
                    </div>
                  )}

                  <button
                    type="submit"
                    className={`w-full rounded-2xl py-3 text-sm font-bold text-white shadow-md transition ${activeConfig.buttonBg}`}
                  >
                    {authMode === 'signin'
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
