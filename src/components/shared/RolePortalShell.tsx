import React from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import { LogOut } from 'lucide-react';
import { ParkViewLogo } from './ParkViewLogo';
import { RoleSwitcher } from './RoleSwitcher';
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

  return (
    <div
      className={`min-h-screen lg:flex ${
        formal ? 'bg-[#ECEEF2] text-slate-900' : 'bg-[#F6F5F1] text-[#111318]'
      }`}
    >
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:justify-between lg:border-r lg:border-black/10 lg:bg-white lg:px-5 lg:py-6">
        <div>
          <div className="px-2">
            <ParkViewLogo size="md" />
            <span
              className={`mt-2 inline-block rounded-md px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider ${accentClass}`}
            >
              {roleLabel}
            </span>
          </div>

          <nav className="mt-7 space-y-1.5" aria-label={`${roleLabel} Navigation`}>
            {navItems.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) =>
                  `flex items-center gap-3 rounded-2xl px-3.5 py-2.5 text-sm font-semibold transition-colors ${
                    isActive
                      ? 'bg-[#111318] text-white'
                      : 'text-[#4B5262] hover:bg-[#F6F5F1] hover:text-[#111318]'
                  }`
                }
              >
                <item.icon className="h-4.5 w-4.5" />
                {item.label}
              </NavLink>
            ))}
          </nav>
        </div>

        <div className="space-y-3 border-t border-black/8 pt-4">
          <RoleSwitcher />
          <div className="flex items-center justify-between px-1">
            <div className="min-w-0">
              <p className="truncate text-xs font-semibold">{userName}</p>
              <p className="text-[11px] text-[#717889]">{roleLabel}</p>
            </div>
            <button
              type="button"
              onClick={() => {
                logout();
                navigate('/login');
              }}
              className="rounded-xl p-2 text-[#717889] hover:bg-[#F6F5F1] hover:text-[#111318]"
              aria-label="Sign out"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 pb-24 lg:pb-10">
        {/* Mobile Top Bar */}
        <div className="flex items-center justify-between border-b border-black/8 bg-white/90 px-4 py-3 backdrop-blur-md lg:hidden">
          <ParkViewLogo size="sm" />
          <RoleSwitcher />
        </div>
        {children}
      </main>

      {/* Mobile Bottom Nav */}
      <nav
        className="fixed inset-x-0 bottom-0 z-40 border-t border-black/10 bg-white/95 px-2 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl lg:hidden"
        aria-label="Mobile Role Navigation"
      >
        <div className="mx-auto flex max-w-md items-center justify-around py-2">
          {navItems.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) =>
                `flex flex-col items-center gap-1 rounded-xl px-3 py-1.5 text-[11px] font-semibold ${
                  isActive ? 'text-[#111318]' : 'text-[#717889]'
                }`
              }
            >
              <item.icon className="h-5 w-5" />
              <span>{item.label}</span>
            </NavLink>
          ))}
        </div>
      </nav>
    </div>
  );
};
