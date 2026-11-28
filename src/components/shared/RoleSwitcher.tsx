import React from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeftRight } from 'lucide-react';
import { useParkViewStore } from '../../store/useParkViewStore';
import { parkViewApi, setAuthToken } from '../../lib/api';
import { UserRole } from '../../types/parking';

const ROLE_OPTIONS: { id: UserRole; label: string; route: string; ident: string }[] = [
  { id: 'driver', label: 'Driver', route: '/driver', ident: '+91 98300 41290' },
  { id: 'organizer', label: 'Organizer', route: '/organizer', ident: 'riya@milanmela.in' },
  { id: 'mall', label: 'Mall', route: '/mall', ident: 'ops@questmall.in' },
  { id: 'government', label: 'Govt', route: '/government', ident: 'inspector.roy@ktp.gov.in' },
];

/**
 * Shared RoleSwitcher pill for jumping between simulated personas during demo/testing.
 */
export const RoleSwitcher: React.FC<{ dark?: boolean }> = ({ dark = false }) => {
  const navigate = useNavigate();
  const role = useParkViewStore((s) => s.role);
  const setSession = useParkViewStore((s) => s.setSession);

  return (
    <div
      className={`flex flex-wrap items-center gap-1 rounded-2xl border p-1 ${
        dark
          ? 'border-white/15 bg-white/5 text-white'
          : 'border-emerald-900/12 bg-white text-slate-900 shadow-2xs dark:border-emerald-500/20 dark:bg-[#111B16] dark:text-slate-200'
      }`}
      aria-label="Switch Role"
    >
      <ArrowLeftRight className="mx-1.5 h-3.5 w-3.5 text-emerald-700 opacity-80" />
      {ROLE_OPTIONS.map((opt) => {
        const active = role === opt.id;
        return (
          <button
            key={opt.id}
            type="button"
            onClick={() => {
              void parkViewApi
                .login({
                  role: opt.id,
                  identifier: opt.ident,
                  secret: '482910',
                  use_otp: true,
                })
                .then((res) => {
                  setAuthToken(res.access_token);
                  setSession(
                    res.user.role,
                    res.user.full_name,
                    res.user.id,
                    res.user.identifier,
                    res.user.face_enrolled
                  );
                })
                .catch(() => {
                  setSession(opt.id, `${opt.label} Demo`);
                })
                .finally(() => {
                  navigate(opt.route);
                });
            }}
            className={`rounded-xl px-2.5 py-1 text-[11px] font-bold transition ${
              active
                ? dark
                  ? 'bg-white text-slate-900'
                  : 'bg-emerald-700 text-white shadow-2xs'
                : 'text-slate-600 hover:bg-emerald-50 hover:text-emerald-800'
            }`}
          >
            {opt.label}
          </button>
        );
      })}
    </div>
  );
};
