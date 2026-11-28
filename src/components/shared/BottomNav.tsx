import React from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import {
  Bell,
  CalendarCheck,
  Compass,
  History,
  LogOut,
  User,
  Wallet,
} from 'lucide-react';
import { ParkViewLogo } from './ParkViewLogo';
import { ThemeToggle } from './ThemeToggle';
import { useParkViewStore } from '../../store/useParkViewStore';

const DRIVER_NAV = [
  { to: '/driver', label: 'Discover', icon: Compass, end: true },
  { to: '/driver/monthly', label: 'Monthly', icon: CalendarCheck, end: false },
  { to: '/driver/history', label: 'Trips', icon: History, end: false },
  { to: '/driver/wallet', label: 'Wallet', icon: Wallet, end: false },
  { to: '/driver/notifications', label: 'Alerts', icon: Bell, end: false },
  { to: '/driver/profile', label: 'Profile', icon: User, end: false },
];

interface DriverShellProps {
  children: React.ReactNode;
  hideBottomNav?: boolean;
}

/**
 * Responsive shell: thumb-reachable BottomNav on mobile, clean sidebar rail on desktop.
 */
export const DriverShell: React.FC<DriverShellProps> = ({
  children,
  hideBottomNav = false,
}) => {
  const navigate = useNavigate();
  const userName = useParkViewStore((s) => s.userName);
  const activeBooking = useParkViewStore((s) => s.activeBooking);
  const logout = useParkViewStore((s) => s.logout);

  return (
    <div className="min-h-screen bg-[#F7FAF8] text-slate-900 lg:flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:justify-between lg:border-r lg:border-emerald-900/10 lg:bg-white lg:px-5 lg:py-6">
        <div>
          <div className="flex items-center justify-between px-2">
            <ParkViewLogo size="md" />
            <ThemeToggle compact />
          </div>

          <nav className="mt-8 space-y-1.5" aria-label="Driver Navigation">
            {DRIVER_NAV.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) =>
                  `flex items-center gap-3 rounded-2xl px-3.5 py-2.5 text-sm font-semibold transition-colors ${
                    isActive
                      ? 'bg-emerald-50 text-emerald-800 shadow-2xs ring-1 ring-emerald-200/80'
                      : 'text-slate-600 hover:bg-[#F3F8F5] hover:text-emerald-900'
                  }`
                }
              >
                <item.icon className="h-4.5 w-4.5" />
                {item.label}
              </NavLink>
            ))}
          </nav>

          {activeBooking &&
            (activeBooking.phase === 'confirmed' ||
              activeBooking.phase === 'holding' ||
              activeBooking.phase === 'active') && (
              <button
                type="button"
                onClick={() => navigate(`/driver/hold/${activeBooking.id}`)}
                className="mt-6 w-full rounded-2xl border border-emerald-200 bg-emerald-50 p-3.5 text-left transition hover:bg-emerald-100"
              >
                <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-emerald-700">
                  <span className="h-2 w-2 animate-pulse rounded-full bg-emerald-500" />
                  {activeBooking.phase === 'active'
                    ? 'Parked Now'
                    : '🎟️ Confirmed Ticket'}
                </span>
                <p className="mt-1 font-display text-sm font-bold text-[#111318]">
                  Bay {activeBooking.slotId}
                </p>
                <p className="truncate text-xs text-[#4B5262]">
                  {activeBooking.locationName}
                </p>
              </button>
            )}
        </div>

        <div className="border-t border-black/8 pt-4">
          <div className="flex items-center justify-between px-2">
            <div>
              <p className="text-xs font-semibold text-[#111318]">{userName}</p>
              <p className="text-[11px] text-[#717889]">Driver • Kolkata</p>
            </div>
            <button
              type="button"
              onClick={() => {
                logout();
                navigate('/login');
              }}
              className="rounded-xl p-2 text-[#717889] hover:bg-[#F6F5F1] hover:text-[#111318]"
              title="Switch Role / Sign Out"
              aria-label="Switch Role or Sign Out"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <main className={`flex-1 ${hideBottomNav ? '' : 'pb-24 lg:pb-8'}`}>
        {/* Mobile Top Bar */}
        <div className="flex items-center justify-between border-b border-emerald-900/10 bg-white/90 px-4 py-2.5 backdrop-blur-md dark:border-emerald-500/20 dark:bg-[#111B16]/95 lg:hidden">
          <ParkViewLogo size="sm" />
          <ThemeToggle compact />
        </div>
        {children}
      </main>

      {/* Mobile Bottom Nav */}
      {!hideBottomNav && (
        <nav
          className="fixed inset-x-0 bottom-0 z-40 border-t border-black/10 bg-white/90 px-2 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl lg:hidden"
          aria-label="Mobile Navigation"
        >
          <div className="mx-auto flex max-w-md items-center justify-around py-2">
            {DRIVER_NAV.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) =>
                  `flex flex-col items-center gap-1 rounded-xl px-3 py-1.5 text-[11px] font-semibold transition-colors ${
                    isActive ? 'text-emerald-700' : 'text-[#717889]'
                  }`
                }
              >
                <item.icon className="h-5 w-5" />
                <span>{item.label}</span>
              </NavLink>
            ))}
          </div>
        </nav>
      )}
    </div>
  );
};
