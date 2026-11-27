import React from 'react';
import { ArrowDownLeft, ArrowUpRight, Plus, Wallet } from 'lucide-react';
import { DriverShell } from '../../components/shared/BottomNav';
import { useParkViewStore } from '../../store/useParkViewStore';

export const DriverWalletPage: React.FC = () => {
  const walletBalance = useParkViewStore((s) => s.walletBalance);
  const walletTxns = useParkViewStore((s) => s.walletTxns);
  const topUpWallet = useParkViewStore((s) => s.topUpWallet);

  return (
    <DriverShell>
      <div className="mx-auto max-w-3xl px-4 py-6 sm:px-6">
        <h1 className="font-display text-2xl font-extrabold text-[#111318] sm:text-3xl">
          ParkView Wallet
        </h1>
        <p className="mt-1 text-sm text-[#4B5262]">
          Instant 1-tap bay holds and automatic exit settlement.
        </p>

        {/* Balance Spatial Card */}
        <div className="mt-6 rounded-[28px] bg-[#111318] p-6 text-white shadow-xl sm:p-8">
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-400">
              <Wallet className="h-4 w-4 text-[#14B8A6]" /> Available Balance
            </span>
            <span className="rounded-full bg-white/10 px-3 py-1 font-mono-tabular text-[11px] font-semibold text-teal-300">
              UPI Auto-Settle ON
            </span>
          </div>

          <p className="mt-4 font-mono-tabular text-4xl font-bold tracking-tight">
            ₹{walletBalance}.00
          </p>

          <div className="mt-6 flex flex-wrap gap-2.5">
            {[200, 500, 1000].map((amt) => (
              <button
                key={amt}
                type="button"
                onClick={() => topUpWallet(amt)}
                className="inline-flex items-center gap-1.5 rounded-2xl bg-[#0D9488] px-4 py-2.5 text-xs font-bold text-white transition hover:bg-[#0F766E]"
              >
                <Plus className="h-3.5 w-3.5" /> Add ₹{amt}
              </button>
            ))}
          </div>
        </div>

        {/* Ledger */}
        <h2 className="mt-8 font-display text-lg font-bold text-[#111318]">
          Recent Transactions
        </h2>
        <div className="mt-3 space-y-2.5">
          {walletTxns.map((t) => (
            <div
              key={t.id}
              className="flex items-center justify-between rounded-2xl border border-black/8 bg-white px-4 py-3.5"
            >
              <div className="flex items-center gap-3">
                <div
                  className={`flex h-10 w-10 items-center justify-center rounded-xl ${
                    t.type === 'credit'
                      ? 'bg-emerald-50 text-emerald-700'
                      : 'bg-slate-100 text-slate-700'
                  }`}
                >
                  {t.type === 'credit' ? (
                    <ArrowDownLeft className="h-4 w-4" />
                  ) : (
                    <ArrowUpRight className="h-4 w-4" />
                  )}
                </div>
                <div>
                  <p className="text-sm font-bold text-[#111318]">{t.title}</p>
                  <p className="text-xs text-[#717889]">
                    {t.subtitle} • {t.timestamp}
                  </p>
                </div>
              </div>
              <span
                className={`font-mono-tabular text-sm font-bold ${
                  t.type === 'credit' ? 'text-emerald-700' : 'text-[#111318]'
                }`}
              >
                {t.type === 'credit' ? '+' : '-'}₹{t.amount}
              </span>
            </div>
          ))}
        </div>
      </div>
    </DriverShell>
  );
};
