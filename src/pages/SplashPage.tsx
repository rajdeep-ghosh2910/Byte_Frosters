import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { ArrowRight, ShieldCheck } from 'lucide-react';
import { useParkViewStore } from '../store/useParkViewStore';

const GRID_CELLS = [
  { id: 0, fill: '#059669', delay: 0.1 },
  { id: 1, fill: '#059669', delay: 0.18 },
  { id: 2, fill: '#10B981', delay: 0.26 },
  { id: 3, fill: '#059669', delay: 0.34 },
  { id: 4, fill: '#ECFDF5', delay: 0.42 },
  { id: 5, fill: '#059669', delay: 0.5 },
  { id: 6, fill: '#047857', delay: 0.58 },
  { id: 7, fill: '#D1FAE5', delay: 0.66 },
  { id: 8, fill: '#34D399', delay: 0.74 },
];

/**
 * 1. EXECUTIVE WHITE & EMERALD SPLASH SCREEN
 */
export const SplashPage: React.FC = () => {
  const navigate = useNavigate();
  const setHasSeenSplash = useParkViewStore((s) => s.setHasSeenSplash);
  const [resolved, setResolved] = useState(false);

  useEffect(() => {
    const resolveTimer = setTimeout(() => setResolved(true), 1050);
    const navTimer = setTimeout(() => {
      setHasSeenSplash(true);
      navigate('/login', { replace: true });
    }, 2200);

    return () => {
      clearTimeout(resolveTimer);
      clearTimeout(navTimer);
    };
  }, [navigate, setHasSeenSplash]);

  const handleSkip = () => {
    setHasSeenSplash(true);
    navigate('/login', { replace: true });
  };

  return (
    <div className="relative flex min-h-screen flex-col items-center justify-center overflow-hidden bg-gradient-to-b from-white via-[#F6FBF8] to-[#ECF7F0] px-6 text-slate-900 dark:from-[#080E0B] dark:via-[#0B130F] dark:to-[#0F1B15] dark:text-white">
      {/* Soft emerald ambient glows */}
      <div
        className="pointer-events-none absolute -top-24 left-1/2 h-96 w-96 -translate-x-1/2 rounded-full bg-emerald-200/45 blur-[110px] dark:bg-emerald-600/20"
        aria-hidden="true"
      />
      <div
        className="pointer-events-none absolute bottom-0 right-1/4 h-72 w-72 rounded-full bg-emerald-100/70 blur-[100px] dark:bg-emerald-800/20"
        aria-hidden="true"
      />

      {/* Elevated Center Capsule */}
      <motion.div
        initial={{ opacity: 0, scale: 0.94, y: 12 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
        className="relative flex flex-col items-center rounded-[36px] border border-emerald-900/10 bg-white px-10 py-12 text-center shadow-[0_24px_60px_-18px_rgba(6,78,59,0.16)] dark:border-emerald-500/25 dark:bg-[#111B16]"
      >
        {/* Animated 3x3 Parking-Slot Grid */}
        <div
          className="grid h-24 w-24 grid-cols-3 grid-rows-3 gap-2 rounded-2xl border border-emerald-900/10 bg-emerald-50/70 p-3 shadow-inner"
          aria-hidden="true"
        >
          {GRID_CELLS.map((cell) => (
            <motion.div
              key={cell.id}
              initial={{ opacity: 0.2, scale: 0.72 }}
              animate={{
                opacity: 1,
                scale: 1,
                backgroundColor: cell.fill,
              }}
              transition={{
                delay: cell.delay,
                duration: 0.32,
                ease: 'easeOut',
              }}
              className="rounded-md border border-emerald-900/10"
            />
          ))}
        </div>

        {/* Wordmark resolves */}
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: resolved ? 1 : 0.45, y: resolved ? 0 : 8 }}
          transition={{ duration: 0.4 }}
          className="mt-7"
        >
          <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-emerald-800">
            <ShieldCheck className="h-3.5 w-3.5 text-emerald-700" />
            Smart Bay Platform
          </span>
          <h1 className="mt-3 font-display text-4xl font-extrabold tracking-tight text-slate-900">
            Park<span className="text-emerald-700">View</span>
          </h1>
          <p className="mt-2 font-mono-tabular text-xs uppercase tracking-[0.2em] text-slate-500">
            Kolkata Smart Bay Grid
          </p>
        </motion.div>

        {/* Emerald progress bar */}
        <div className="mt-8 h-1.5 w-44 overflow-hidden rounded-full bg-emerald-100">
          <motion.div
            initial={{ x: '-100%' }}
            animate={{ x: '0%' }}
            transition={{ duration: 2.0, ease: 'easeInOut' }}
            className="h-full w-full rounded-full bg-gradient-to-r from-emerald-500 to-emerald-700"
          />
        </div>
      </motion.div>

      <button
        type="button"
        onClick={handleSkip}
        className="mt-8 inline-flex items-center gap-1.5 rounded-full border border-emerald-900/15 bg-white px-5 py-2 text-xs font-semibold text-slate-700 shadow-xs transition hover:border-emerald-700/30 hover:bg-emerald-50 hover:text-emerald-800"
      >
        Continue to Sign In <ArrowRight className="h-3.5 w-3.5" />
      </button>
    </div>
  );
};
