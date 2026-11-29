import React, { useState } from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import { LogOut, Menu, X } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { ParkViewLogo } from './ParkViewLogo';
import { ThemeToggle } from './ThemeToggle';
import { useParkViewStore } from '../../store/useParkViewStore';

export interface PortalNavItem {
  to: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  end?: boolean;
}

interface RolePortalShellProps {
  roleLabel: string;
  accentClass: string;
  navItems: PortalNavItem[];
  formal?: boolean;
  children: React.ReactNode;
}

/**
 * Shared responsive portal shell for Organizer, Mall, and Government roles.
 * Avoids duplicating sidebar/bottom-nav boilerplate across roles.
 */
export const RolePortalShell: React.FC<RolePortalShellProps> = ({
  roleLabel,
  accentClass,
  navItems,
  formal = false,
  children,
}) => {
  const navigate = useNavigate();
  const userName = useParkViewStore((s) => s.userName);
  const logout = useParkViewStore((s) => s.logout);
  const [drawerOpen, setDrawerOpen] = useState(false);

  const handleLogout = () => {
    logout();
    setDrawerOpen(false);
    const roleParam =
      roleLabel === 'Event Organizer'
        ? 'organizer'
        : roleLabel === 'Mall / Facility'
        ? 'mall'
        : 'driver';
    navigate(`/login?role=${roleParam}`);
  };

  const NavItems = ({ onClick }: { onClick?: () => void }) => (
    <>
      {navItems.map((item) => (
        <NavLink
          key={item.to}
          to={item.to}
          end={item.end}
          onClick={onClick}
          className={({ isActive }) =>
            `relative flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-semibold transition-all ${
              isActive
                ? 'bg-emerald-700 text-white shadow-sm'
                : 'text-slate-600 hover:bg-[#F3F8F5] hover:text-emerald-900 dark:text-slate-300 dark:hover:bg-emerald-950/50 dark:hover:text-emerald-200'
            }`
          }
        >
          <item.icon className="h-4 w-4 shrink-0" />
          <span className="truncate">{item.label}</span>
        </NavLink>
      ))}
    </>
  );

  return (
    <div
      className={`min-h-screen lg:flex ${
        formal
          ? 'bg-[#F3F7F4] text-slate-900 dark:bg-[#080E0B] dark:text-white'
          : 'bg-[#F7FAF8] text-slate-900 dark:bg-[#090F0C] dark:text-white'
      }`}
    >
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-60 lg:shrink-0 lg:flex-col lg:justify-between lg:border-r lg:border-emerald-900/10 lg:bg-white lg:px-4 lg:py-6 dark:lg:border-emerald-500/20 dark:lg:bg-[#0D1611]">
        <div>
          <div className="flex items-center justify-between px-1 pb-1">
            <ParkViewLogo size="md" />
            <ThemeToggle compact />
          </div>

          <div className="mt-3 px-1">
            <span className={`inline-flex items-center rounded-lg px-2.5 py-1 text-[11px] font-bold uppercase tracking-wider text-white ${accentClass}`}>
              {roleLabel}
            </span>
          </div>

          <nav className="mt-5 space-y-1" aria-label={`${roleLabel} Navigation`}>
            <NavItems />
          </nav>
        </div>

        <div className="space-y-2 border-t border-black/8 pt-4 dark:border-white/10">
          <div className="flex items-center justify-between px-1">
            <div className="min-w-0">
              <p className="truncate text-xs font-semibold text-[#111318] dark:text-white">{userName}</p>
              <p className="text-[11px] text-[#717889] dark:text-slate-400">{roleLabel}</p>
            </div>
            <button
              type="button"
              onClick={handleLogout}
              className="rounded-xl p-2 text-[#717889] hover:bg-[#F6F5F1] hover:text-[#111318] dark:hover:bg-slate-800 dark:hover:text-white"
              aria-label="Sign out"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <main className="min-w-0 flex-1 pb-20 lg:pb-10">
        {/* Mobile Top Bar */}
        <div className="sticky top-0 z-30 flex items-center justify-between border-b border-emerald-900/10 bg-white/95 px-4 py-3 backdrop-blur-md dark:border-emerald-500/20 dark:bg-[#111B16]/95 lg:hidden">
          <ParkViewLogo size="sm" />
          <div className="flex items-center gap-2">
            <ThemeToggle compact />
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              className="rounded-xl p-2 text-[#717889] hover:bg-[#F6F5F1] hover:text-[#111318] dark:hover:bg-slate-800 dark:hover:text-white"
              aria-label="Open navigation"
            >
              <Menu className="h-5 w-5" />
            </button>
          </div>
        </div>

        {children}
      </main>

      {/* Mobile Bottom Nav */}
      <nav
        className="fixed inset-x-0 bottom-0 z-40 border-t border-black/8 bg-white/95 px-2 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl dark:border-emerald-500/15 dark:bg-[#111B16]/95 lg:hidden"
        aria-label="Mobile Role Navigation"
      >
        <div className="mx-auto flex max-w-md items-center justify-around py-1.5">
          {navItems.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              title={item.label}
              className={({ isActive }) =>
                `flex min-w-0 flex-1 flex-col items-center gap-1 rounded-xl px-1 py-2 text-[11px] font-semibold transition-all ${
                  isActive
                    ? 'text-emerald-700 dark:text-emerald-400'
                    : 'text-[#717889] hover:text-[#111318] dark:hover:text-white'
                }`
              }
            >
              {({ isActive }) => (
                <>
                  <div className={`flex h-7 w-7 items-center justify-center rounded-lg transition-all ${isActive ? 'bg-emerald-50 dark:bg-emerald-950/60' : ''}`}>
                    <item.icon className="h-4.5 w-4.5" />
                  </div>
                  <span className="max-w-full truncate">{item.label}</span>
                </>
              )}
            </NavLink>
          ))}
        </div>
      </nav>

      {/* Mobile Drawer */}
      <AnimatePresence>
        {drawerOpen && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2 }}
              className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm lg:hidden"
              onClick={() => setDrawerOpen(false)}
            />
            <motion.div
              initial={{ x: '100%' }}
              animate={{ x: 0 }}
              exit={{ x: '100%' }}
              transition={{ type: 'spring', damping: 28, stiffness: 300 }}
              className="fixed inset-y-0 right-0 z-50 flex w-72 max-w-[calc(100vw-2rem)] flex-col bg-white px-4 py-6 shadow-2xl dark:bg-[#0D1611] lg:hidden"
            >
              <div className="flex items-center justify-between">
                <div>
                  <ParkViewLogo size="sm" />
                  <span className={`mt-2 inline-flex items-center rounded-lg px-2.5 py-1 text-[11px] font-bold uppercase tracking-wider text-white ${accentClass}`}>
                    {roleLabel}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setDrawerOpen(false)}
                  className="rounded-xl p-2 text-[#717889] hover:bg-[#F6F5F1] dark:hover:bg-slate-800"
                  aria-label="Close navigation"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              <nav className="mt-6 flex-1 space-y-1" aria-label={`${roleLabel} Navigation`}>
                <NavItems onClick={() => setDrawerOpen(false)} />
              </nav>

              <div className="border-t border-black/8 pt-4 dark:border-white/10">
                <div className="flex items-center justify-between">
                  <div className="min-w-0">
                    <p className="truncate text-xs font-semibold">{userName}</p>
                    <p className="text-[11px] text-[#717889]">{roleLabel}</p>
                  </div>
                  <button
                    type="button"
                    onClick={handleLogout}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-black/10 px-3 py-2 text-xs font-bold text-[#717889] hover:bg-[#F6F5F1] hover:text-[#111318]"
                  >
                    <LogOut className="h-3.5 w-3.5" /> Sign out
                  </button>
                </div>
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </div>
  );
};
