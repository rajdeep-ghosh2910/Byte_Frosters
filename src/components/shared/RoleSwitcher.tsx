import React from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeftRight } from 'lucide-react';
import { useParkViewStore } from '../../store/useParkViewStore';
import { UserRole } from '../../types/parking';

const ROLE_OPTIONS: { id: UserRole; label: string; route: string }[] = [
  { id: 'driver', label: 'Driver', route: '/driver' },
  { id: 'organizer', label: 'Organizer', route: '/organizer' },
  { id: 'mall', label: 'Mall', route: '/mall' },
  { id: 'government', label: 'Govt', route: '/government' },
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
      className={`inline-flex items-center gap-1 rounded-2xl border p-1 ${
        dark
          ? 'border-white/15 bg-white/5 text-white'
          : 'border-black/10 bg-white text-[#111318]'
      }`}
      aria-label="Switch Role"
    >
      <ArrowLeftRight className="mx-1.5 h-3.5 w-3.5 opacity-60" />
      {ROLE_OPTIONS.map((opt) => {
        const active = role === opt.id;
        return (
          <button
            key={opt.id}
            type="button"
            onClick={() => {
              setSession(opt.id, `${opt.label} Demo`);
              navigate(opt.route);
            }}
            className={`rounded-xl px-2.5 py-1 text-[11px] font-bold transition ${
              active
                ? dark
                  ? 'bg-white text-[#111318]'
                  : 'bg-[#111318] text-white'
                : 'opacity-70 hover:opacity-100'
            }`}
          >
            {opt.label}
          </button>
        );
      })}
    </div>
  );
};
