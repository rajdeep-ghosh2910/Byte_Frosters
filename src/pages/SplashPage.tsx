import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { ArrowRight } from 'lucide-react';
import { useParkViewStore } from '../store/useParkViewStore';

const GRID_CELLS = [
  { id: 0, fill: '#0D9488', delay: 0.12 },
  { id: 1, fill: '#0D9488', delay: 0.22 },
  { id: 2, fill: '#14B8A6', delay: 0.32 },
  { id: 3, fill: '#0D9488', delay: 0.42 },
  { id: 4, fill: 'rgba(255,255,255,0.12)', delay: 0.52 },
  { id: 5, fill: '#0D9488', delay: 0.62 },
  { id: 6, fill: '#0D9488', delay: 0.72 },
  { id: 7, fill: 'rgba(255,255,255,0.08)', delay: 0.82 },
  { id: 8, fill: '#F59E0B', delay: 0.92 },
];

/**
 * 1. LOADING / SPLASH SCREEN
 * Design movement: Liquid Glass + motion-driven spatial depth.
 * Animated parking-slot grid fills and resolves into the ParkView logo,
 * then transitions to /login after ~2.4 seconds.
 */
export const SplashPage: React.FC = () => {
  const navigate = useNavigate();
  const setHasSeenSplash = useParkViewStore((s) => s.setHasSeenSplash);
  const [resolved, setResolved] = useState(false);

  useEffect(() => {
    const resolveTimer = setTimeout(() => setResolved(true), 1250);
    const navTimer = setTimeout(() => {
      setHasSeenSplash(true);
      navigate('/login', { replace: true });
    }, 2550);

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
    <div className="relative flex min-h-screen flex-col items-center justify-center overflow-hidden bg-[#0B0E14] px-6 text-white">
      {/* Ambient spatial depth glows */}
      <div
        className="pointer-events-none absolute -top-24 left-1/2 h-96 w-96 -translate-x-1/2 rounded-full bg-[#0D9488]/25 blur-[110px]"
        aria-hidden="true"
      />
      <div
        className="pointer-events-none absolute bottom-0 right-1/4 h-72 w-72 rounded-full bg-amber-500/15 blur-[100px]"
        aria-hidden="true"
      />

      {/* Liquid Glass Center Capsule */}
      <motion.div
        initial={{ opacity: 0, scale: 0.92, y: 12 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
        className="liquid-glass-dark relative flex flex-col items-center rounded-[36px] px-10 py-12 text-center"
      >
        {/* Animated 3x3 Parking-Slot Grid */}
        <div
          className="grid h-24 w-24 grid-cols-3 grid-rows-3 gap-2 rounded-2xl border border-white/15 bg-black/30 p-3 shadow-inner"
          aria-hidden="true"
        >
          {GRID_CELLS.map((cell) => (
            <motion.div
              key={cell.id}
              initial={{ opacity: 0.15, scale: 0.7 }}
              animate={{
                opacity: 1,
                scale: 1,
                backgroundColor: cell.fill,
              }}
              transition={{
                delay: cell.delay,
                duration: 0.35,
                ease: 'easeOut',
              }}
              className="rounded-md border border-white/10"
            />
          ))}
        </div>

        {/* Wordmark resolves */}
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: resolved ? 1 : 0.35, y: resolved ? 0 : 8 }}
          transition={{ duration: 0.45 }}
          className="mt-7"
        >
          <h1 className="font-display text-4xl font-extrabold tracking-tight text-white">
            Park<span className="text-[#14B8A6]">View</span>
          </h1>
          <p className="mt-2 font-mono-tabular text-xs uppercase tracking-[0.22em] text-slate-300">
            Kolkata Smart Bay Grid
          </p>
        </motion.div>

        {/* Subtle progress bar */}
        <div className="mt-8 h-1 w-40 overflow-hidden rounded-full bg-white/10">
          <motion.div
            initial={{ x: '-100%' }}
            animate={{ x: '0%' }}
            transition={{ duration: 2.3, ease: 'easeInOut' }}
            className="h-full w-full rounded-full bg-gradient-to-r from-[#0D9488] to-amber-400"
          />
        </div>
      </motion.div>

      <button
        type="button"
        onClick={handleSkip}
        className="mt-8 inline-flex items-center gap-1.5 rounded-full border border-white/15 px-4 py-2 text-xs font-semibold text-slate-300 transition hover:bg-white/10 hover:text-white"
      >
        Skip intro <ArrowRight className="h-3.5 w-3.5" />
      </button>
    </div>
  );
};
