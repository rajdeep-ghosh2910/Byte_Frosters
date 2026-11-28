import React, { useEffect } from 'react';
import { Download, ExternalLink, Maximize2, X } from 'lucide-react';

interface QrLightboxModalProps {
  open: boolean;
  onClose: () => void;
  qrImageDataUrl: string;
  title: string;
  subtitle?: string;
  pin?: string;
  bookingCode?: string;
  qrPayload?: string;
  downloadName?: string;
}

/**
 * Full-screen expandable QR lightbox so drivers can enlarge their entry QR
 * for effortless phone camera or parking gate scanning.
 */
export const QrLightboxModal: React.FC<QrLightboxModalProps> = ({
  open,
  onClose,
  qrImageDataUrl,
  title,
  subtitle,
  pin,
  bookingCode,
  qrPayload,
  downloadName = 'parkview-entry-qr.png',
}) => {
  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, onClose]);

  if (!open) return null;

  const isHttpLink = Boolean(qrPayload && /^https?:\/\//i.test(qrPayload));

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Expanded Entry QR Code"
      onClick={onClose}
    >
      <div
        className="w-full max-w-sm overflow-hidden rounded-3xl bg-white text-[#111318] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between bg-[#111318] px-5 py-4 text-white">
          <div className="min-w-0 pr-2">
            <p className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-emerald-300">
              <Maximize2 className="h-3 w-3" /> Expanded Entry QR Pass
            </p>
            <h3 className="truncate font-display text-sm font-bold">{title}</h3>
            {subtitle && (
              <p className="truncate text-[11px] text-slate-300">{subtitle}</p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl p-1.5 text-slate-300 hover:bg-white/10 hover:text-white"
            aria-label="Close expanded QR"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="p-6 text-center">
          <div className="mx-auto flex h-72 w-72 items-center justify-center rounded-2xl border-2 border-black/10 bg-white p-3 shadow-inner sm:h-80 sm:w-80">
            <img
              src={qrImageDataUrl}
              alt="Expanded Parking Entry QR"
              style={{ imageRendering: 'pixelated' }}
              className="h-full w-full object-contain"
            />
          </div>

          {(pin || bookingCode) && (
            <p className="mt-4 font-mono-tabular text-sm font-extrabold tracking-widest text-[#111318]">
              {pin ? `PIN ${pin}` : ''}
              {pin && bookingCode ? ' • ' : ''}
              {bookingCode ?? ''}
            </p>
          )}

          {qrPayload && (
            <p className="mt-1 font-mono-tabular text-[11px] text-[#4B5262] break-all">
              {qrPayload}
            </p>
          )}

          <div className="mt-4 flex flex-wrap justify-center gap-2">
            <a
              href={qrImageDataUrl}
              download={downloadName}
              className="inline-flex items-center gap-1.5 rounded-xl border border-black/15 bg-[#FAF9F6] px-3.5 py-2 text-xs font-bold text-[#111318] hover:bg-[#ECEAE3]"
            >
              <Download className="h-3.5 w-3.5" /> Save PNG
            </a>
            {isHttpLink && qrPayload && (
              <a
                href={qrPayload}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#0D9488] px-3.5 py-2 text-xs font-bold text-white hover:bg-[#0F766E]"
              >
                <ExternalLink className="h-3.5 w-3.5" /> Open Pass Details
              </a>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
