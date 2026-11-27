import React from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { AlertTriangle, CheckCircle2, Info, X, XCircle } from 'lucide-react';
import { useParkViewStore } from '../../store/useParkViewStore';

export const ToastViewport: React.FC = () => {
  const toasts = useParkViewStore((s) => s.toasts);
  const dismissToast = useParkViewStore((s) => s.dismissToast);

  return (
    <div
      className="pointer-events-none fixed inset-x-0 top-4 z-50 flex flex-col items-center gap-2 px-4"
      aria-live="polite"
    >
      <AnimatePresence>
        {toasts.map((t) => {
          const Icon =
            t.tone === 'success'
              ? CheckCircle2
              : t.tone === 'warning'
              ? AlertTriangle
              : t.tone === 'error'
              ? XCircle
              : Info;

          const iconColor =
            t.tone === 'success'
              ? 'text-emerald-600'
              : t.tone === 'warning'
              ? 'text-amber-600'
              : t.tone === 'error'
              ? 'text-rose-600'
              : 'text-[#0D9488]';

          return (
            <motion.div
              key={t.id}
              initial={{ opacity: 0, y: -16, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -12, scale: 0.96 }}
              className="pointer-events-auto liquid-glass flex w-full max-w-md items-start gap-3 rounded-2xl px-4 py-3 shadow-lg"
            >
              <Icon className={`mt-0.5 h-5 w-5 shrink-0 ${iconColor}`} />
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold text-[#111318]">{t.title}</p>
                {t.description && (
                  <p className="mt-0.5 text-xs text-[#4B5262]">{t.description}</p>
                )}
              </div>
              <button
                type="button"
                onClick={() => dismissToast(t.id)}
                className="rounded-lg p-1 text-[#717889] hover:bg-black/5 hover:text-[#111318]"
                aria-label="Dismiss notification"
              >
                <X className="h-4 w-4" />
              </button>
            </motion.div>
          );
        })}
      </AnimatePresence>
    </div>
  );
};
