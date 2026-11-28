import React from 'react';
import { Moon, Sun } from 'lucide-react';
import { useParkViewStore } from '../../store/useParkViewStore';

interface ThemeToggleProps {
  compact?: boolean;
}

export const ThemeToggle: React.FC<ThemeToggleProps> = ({ compact = false }) => {
  const theme = useParkViewStore((s) => s.theme);
  const toggleTheme = useParkViewStore((s) => s.toggleTheme);
  const isDark = theme === 'dark';

  return (
    <button
      type="button"
      onClick={toggleTheme}
      aria-label={isDark ? 'Switch to light mode' : 'Switch to night mode'}
      title={isDark ? 'Light Mode' : 'Night Mode'}
      className={`inline-flex items-center gap-1.5 rounded-full border transition-all ${
        compact ? 'px-2.5 py-1.5 text-xs' : 'px-3 py-1.5 text-xs'
      } font-semibold ${
        isDark
          ? 'border-emerald-500/30 bg-[#13201A] text-emerald-300 hover:bg-[#192B23]'
          : 'border-emerald-900/15 bg-white text-slate-700 shadow-2xs hover:border-emerald-600/40 hover:bg-emerald-50 hover:text-emerald-800'
      }`}
    >
      {isDark ? (
        <>
          <Sun className="h-3.5 w-3.5 text-amber-300" />
          {!compact && <span>Light</span>}
        </>
      ) : (
        <>
          <Moon className="h-3.5 w-3.5 text-emerald-700" />
          {!compact && <span>Night</span>}
        </>
      )}
    </button>
  );
};
