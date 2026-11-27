import React from 'react';
import { useNavigate } from 'react-router-dom';
import { Car, LogOut, ShieldCheck } from 'lucide-react';
import { DriverShell } from '../../components/shared/BottomNav';
import { RoleSwitcher } from '../../components/shared/RoleSwitcher';
import { useParkViewStore } from '../../store/useParkViewStore';

export const DriverProfilePage: React.FC = () => {
  const navigate = useNavigate();
  const userName = useParkViewStore((s) => s.userName);
  const logout = useParkViewStore((s) => s.logout);

  return (
    <DriverShell>
      <div className="mx-auto max-w-3xl px-4 py-6 sm:px-6">
        <h1 className="font-display text-2xl font-extrabold text-[#111318] sm:text-3xl">
          Driver Profile
        </h1>

        <div className="mt-6 rounded-3xl border border-black/8 bg-white p-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h2 className="font-display text-xl font-bold text-[#111318]">
                {userName}
              </h2>
              <p className="text-xs text-[#4B5262]">
                +91 98300 41290 • Kolkata, WB
              </p>
            </div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-teal-50 px-3 py-1 text-xs font-bold text-[#0F766E]">
              <ShieldCheck className="h-4 w-4" /> Verified Driver
            </span>
          </div>

          <div className="mt-6 border-t border-black/8 pt-5">
            <p className="text-xs font-semibold uppercase tracking-wider text-[#717889]">
              Saved Vehicles
            </p>
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              <div className="flex items-center gap-3 rounded-2xl bg-[#F6F5F1] p-4">
                <Car className="h-5 w-5 text-[#0D9488]" />
                <div>
                  <p className="font-mono-tabular text-sm font-bold text-[#111318]">
                    WB 02 AN 4821
                  </p>
                  <p className="text-xs text-[#4B5262]">Hyundai Creta • Primary</p>
                </div>
              </div>
              <div className="flex items-center gap-3 rounded-2xl bg-[#F6F5F1] p-4">
                <Car className="h-5 w-5 text-slate-500" />
                <div>
                  <p className="font-mono-tabular text-sm font-bold text-[#111318]">
                    WB 06 K 1904
                  </p>
                  <p className="text-xs text-[#4B5262]">Tata Nexon EV</p>
                </div>
              </div>
            </div>
          </div>

          <div className="mt-6 flex flex-wrap items-center justify-between gap-4 border-t border-black/8 pt-5">
            <div>
              <p className="text-xs font-semibold text-[#4B5262]">
                Quick Demo Role Switch
              </p>
              <div className="mt-2">
                <RoleSwitcher />
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                logout();
                navigate('/login');
              }}
              className="inline-flex items-center gap-2 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-bold text-rose-700 hover:bg-rose-100"
            >
              <LogOut className="h-4 w-4" /> Sign Out
            </button>
          </div>
        </div>
      </div>
    </DriverShell>
  );
};
