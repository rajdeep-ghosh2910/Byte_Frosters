import React, { useState } from 'react';
import { Cctv, Plus, ScanEye, Wifi } from 'lucide-react';
import { PortalNavItem, RolePortalShell } from '../../components/shared/RolePortalShell';
import { CameraOverlay, HudBox } from '../../components/shared/CameraOverlay';
import { MALL_NAV } from './MallDashboardPage';
import { useParkViewStore } from '../../store/useParkViewStore';
import { parkViewApi } from '../../lib/api';

const INITIAL_MALL_HUD_BOXES: HudBox[] = [
  { id: 'A01', label: 'A01 • CAR 98%', x: 8, y: 16, w: 17, h: 24, status: 'occupied' },
  { id: 'A02', label: 'A02 • OPEN', x: 28, y: 16, w: 17, h: 24, status: 'free' },
  { id: 'A03', label: 'A03 • CAR 94%', x: 48, y: 16, w: 17, h: 24, status: 'occupied' },
  { id: 'A04', label: 'A04 • OPEN', x: 68, y: 16, w: 17, h: 24, status: 'free' },
  { id: 'B01', label: 'B01 • OPEN', x: 8, y: 54, w: 17, h: 24, status: 'free' },
  { id: 'B02', label: 'B02 • CAR 96%', x: 28, y: 54, w: 17, h: 24, status: 'occupied' },
  { id: 'B03', label: 'B03 • OPEN', x: 48, y: 54, w: 17, h: 24, status: 'free' },
  { id: 'B04', label: 'B04 • OPEN', x: 68, y: 54, w: 17, h: 24, status: 'free' },
];

/**
 * 5a & 5b. MALL CCTV ONBOARDING & FEED VIEWER + SLOT MAPPING
 * Design movement: Dark Neo-Brutalist HUD for camera feeds + Clean Minimalist list.
 * // BACKEND LATER: Replace simulated RTSP check with media server / edge AI worker.
 */
export const MallCamerasPage: React.FC = () => {
  const mallCameras = useParkViewStore((s) => s.mallCameras);
  const addMallCamera = useParkViewStore((s) => s.addMallCamera);
  const pushToast = useParkViewStore((s) => s.pushToast);

  const [selectedCamId, setSelectedCamId] = useState(
    mallCameras[0]?.id ?? ''
  );
  const [boxes, setBoxes] = useState<HudBox[]>(INITIAL_MALL_HUD_BOXES);
  const [cvFrameB64, setCvFrameB64] = useState<string | null>(null);
  const [runningCv, setRunningCv] = useState(false);
  const [showAdd, setShowAdd] = useState(false);

  const [camName, setCamName] = useState('CAM-04 • B2 West Pillar');
  const [zoneLabel, setZoneLabel] = useState('Level B2 — Cineplex & Dining');
  const [rtspUrl, setRtspUrl] = useState('rtsp://192.168.14.115:554/stream1');

  const activeCam =
    mallCameras.find((c) => c.id === selectedCamId) ?? mallCameras[0];

  const handleAddCamera = (e: React.FormEvent) => {
    e.preventDefault();
    if (!camName.trim() || !rtspUrl.trim()) return;
    addMallCamera({
      name: camName,
      zoneLabel,
      rtspUrl,
      status: 'online',
      totalBays: 12,
    });
    setShowAdd(false);
  };

  const toggleMappedBox = (box: HudBox) => {
    setBoxes((prev) =>
      prev.map((b) =>
        b.id === box.id
          ? {
              ...b,
              status: b.status === 'free' ? 'occupied' : 'free',
              label:
                b.status === 'free' ? `${b.id} • MAPPED OCC` : `${b.id} • OPEN`,
            }
          : b
      )
    );
  };

  return (
    <RolePortalShell
      roleLabel="Mall / Facility"
      accentClass="bg-blue-100 text-[#1D4ED8]"
      navItems={MALL_NAV as PortalNavItem[]}
    >
      <div className="mx-auto max-w-6xl px-4 py-6 sm:px-6 lg:px-8">
        <header className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="font-mono-tabular text-xs font-bold uppercase tracking-[0.16em] text-[#2563EB]">
              CCTV Vision &amp; Bay Mapping
            </p>
            <h1 className="mt-1 font-display text-2xl font-extrabold text-[#111318] sm:text-3xl">
              Connect Your CCTV
            </h1>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={runningCv}
              onClick={async () => {
                setRunningCv(true);
                try {
                  const res = await parkViewApi.detectSlotsVision({
                    location_id: 'quest-mall',
                    zone_id: 'quest-b1',
                    rows: 2,
                    cols: 4,
                    apply_to_zone: true,
                  });
                  setBoxes(res.boxes);
                  setCvFrameB64(res.annotated_frame_b64);
                  pushToast({
                    title: 'OpenCV Bay Scan Complete',
                    description: `${res.occupied_bays} occupied, ${res.available_bays} open — synced over WebSocket.`,
                    tone: 'success',
                  });
                } catch (err) {
                  pushToast({
                    title: 'OpenCV scan failed',
                    description: err instanceof Error ? err.message : 'Backend unavailable',
                    tone: 'error',
                  });
                } finally {
                  setRunningCv(false);
                }
              }}
              className="inline-flex items-center gap-2 rounded-2xl border border-emerald-600 bg-emerald-50 px-4 py-2.5 text-xs font-bold text-emerald-800 shadow-xs hover:bg-emerald-100 disabled:opacity-60"
            >
              <ScanEye className="h-4 w-4" />
              {runningCv ? 'Running OpenCV...' : 'Run OpenCV Detection'}
            </button>
            <button
              type="button"
              onClick={() => setShowAdd((v) => !v)}
              className="inline-flex items-center gap-2 rounded-2xl bg-[#2563EB] px-4 py-2.5 text-xs font-bold text-white shadow-sm hover:bg-[#1D4ED8]"
            >
              <Plus className="h-4 w-4" /> Add RTSP / IP Camera
            </button>
          </div>
        </header>

        {showAdd && (
          <form
            onSubmit={handleAddCamera}
            className="mt-5 grid gap-4 rounded-3xl border border-blue-200 bg-white p-5 sm:grid-cols-4"
          >
            <div>
              <label className="text-xs font-semibold text-[#4B5262]">
                Camera Label
              </label>
              <input
                type="text"
                value={camName}
                onChange={(e) => setCamName(e.target.value)}
                className="mt-1 w-full rounded-xl border border-black/15 bg-[#F6F5F1] px-3 py-2 text-xs"
                required
              />
            </div>
            <div>
              <label className="text-xs font-semibold text-[#4B5262]">
                Floor / Zone
              </label>
              <input
                type="text"
                value={zoneLabel}
                onChange={(e) => setZoneLabel(e.target.value)}
                className="mt-1 w-full rounded-xl border border-black/15 bg-[#F6F5F1] px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="text-xs font-semibold text-[#4B5262]">
                RTSP / IP Stream URL
              </label>
              <input
                type="text"
                value={rtspUrl}
                onChange={(e) => setRtspUrl(e.target.value)}
                className="font-mono-tabular mt-1 w-full rounded-xl border border-black/15 bg-[#F6F5F1] px-3 py-2 text-xs"
                required
              />
            </div>
            <div className="flex items-end">
              <button
                type="submit"
                className="w-full rounded-xl bg-[#111318] py-2.5 text-xs font-bold text-white hover:bg-[#2563EB]"
              >
                Connect Stream
              </button>
            </div>
          </form>
        )}

        <div className="mt-6 grid gap-6 lg:grid-cols-12">
          {/* Camera List */}
          <div className="space-y-3 lg:col-span-4">
            {mallCameras.map((cam) => {
              const active = cam.id === activeCam?.id;
              return (
                <button
                  key={cam.id}
                  type="button"
                  onClick={() => setSelectedCamId(cam.id)}
                  className={`w-full rounded-2xl border p-4 text-left transition ${
                    active
                      ? 'border-[#2563EB] bg-white shadow-md'
                      : 'border-black/8 bg-white/80 hover:bg-white'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="inline-flex items-center gap-1.5 font-mono-tabular text-xs font-bold text-[#111318]">
                      <Cctv className="h-4 w-4 text-[#2563EB]" />
                      {cam.name}
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-mono-tabular text-[10px] font-bold uppercase ${
                        cam.status === 'online'
                          ? 'bg-emerald-50 text-emerald-700'
                          : 'bg-amber-50 text-amber-700'
                      }`}
                    >
                      <Wifi className="h-3 w-3" /> {cam.status}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-[#4B5262]">{cam.zoneLabel}</p>
                  <p className="mt-2 truncate font-mono-tabular text-[11px] text-[#717889]">
                    {cam.rtspUrl}
                  </p>
                </button>
              );
            })}
          </div>

          {/* Neo-Brutalist HUD Feed Viewer & Slot Mapper */}
          <div className="lg:col-span-8">
            <CameraOverlay
              cameraLabel={activeCam?.name ?? 'CAM-01'}
              timestamp={
                cvFrameB64
                  ? 'OPENCV CANNY+ROI LIVE'
                  : `DETECTION SIM • ${activeCam?.lastPing ?? 'LIVE'}`
              }
              boxes={cvFrameB64 ? [] : boxes}
              onBoxClick={toggleMappedBox}
              footerText="Click 'Run OpenCV Detection' to analyze bays with OpenCV and broadcast updates via WebSocket."
            >
              {cvFrameB64 && (
                <img
                  src={cvFrameB64}
                  alt="OpenCV Parking Bay Detection"
                  className="absolute inset-0 h-full w-full object-cover"
                />
              )}
            </CameraOverlay>
          </div>
        </div>
      </div>
    </RolePortalShell>
  );
};
