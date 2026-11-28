import React, { useState } from 'react';
import { Cctv, Plus, Wifi } from 'lucide-react';
import { PortalNavItem, RolePortalShell } from '../../components/shared/RolePortalShell';
import { CameraOverlay, HudBox } from '../../components/shared/CameraOverlay';
import { MALL_NAV } from './MallDashboardPage';
import { useParkViewStore } from '../../store/useParkViewStore';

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

  const [selectedCamId, setSelectedCamId] = useState(
    mallCameras[0]?.id ?? ''
  );
  const [boxes, setBoxes] = useState<HudBox[]>(INITIAL_MALL_HUD_BOXES);
  const [showAdd, setShowAdd] = useState(false);

  const [camName, setCamName] = useState('CAM-04 • B2 West Pillar');
  const [zoneLabel, setZoneLabel] = useState('Level B2 — Cineplex & Dining');
  const [rtspUrl, setRtspUrl] = useState('rtsp://192.168.14.115:554/stream1');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);

const [prediction, setPrediction] = useState<{
  prediction?: string;
  confidence?: number;
  error?: string;
} | null>(null);

const [isAnalyzing, setIsAnalyzing] = useState(false);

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
  const handleAnalyzeImage = async () => {
  if (!selectedFile) {
    alert('Please select a parking image first.');
    return;
  }

  setIsAnalyzing(true);
  setPrediction(null);

  try {
    const formData = new FormData();
    formData.append('file', selectedFile);

    const response = await fetch(
      'http://127.0.0.1:8000/predict',
      {
        method: 'POST',
        body: formData,
      }
    );

    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.detail || 'Prediction failed');
    }

    setPrediction(data);
  } catch (error) {
    setPrediction({
      error: error instanceof Error
        ? error.message
        : 'Could not connect to AI server',
    });
  } finally {
    setIsAnalyzing(false);
  }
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
          <button
            type="button"
            onClick={() => setShowAdd((v) => !v)}
            className="inline-flex items-center gap-2 rounded-2xl bg-[#2563EB] px-4 py-2.5 text-xs font-bold text-white shadow-sm hover:bg-[#1D4ED8]"
          >
            <Plus className="h-4 w-4" /> Add RTSP / IP Camera
          </button>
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
<div className="mb-5 rounded-2xl border border-blue-200 bg-white p-5">
  <h2 className="text-lg font-bold text-[#111318]">
    ParkView AI Detection
  </h2>

  <p className="mt-1 text-xs text-[#717889]">
    Upload a parking-slot image for AI occupancy detection.
  </p>

  <input
    type="file"
    accept="image/*"
    onChange={(e) => {
      setSelectedFile(e.target.files?.[0] ?? null);
      setPrediction(null);
    }}
    className="mt-4 block w-full text-sm"
  />

  <button
    type="button"
    onClick={handleAnalyzeImage}
    disabled={!selectedFile || isAnalyzing}
    className="mt-4 rounded-xl bg-[#2563EB] px-5 py-2.5 text-sm font-bold text-white disabled:opacity-50"
  >
    {isAnalyzing ? 'Analyzing...' : 'Analyze Parking Image'}
  </button>

  {prediction && (
    <div className="mt-4 rounded-xl bg-[#F6F5F1] p-4">
      {prediction.error ? (
        <p className="text-sm font-semibold text-red-600">
          {prediction.error}
        </p>
      ) : (
        <>
          <p className="text-sm font-bold text-[#111318]">
            Prediction: {prediction.prediction}
          </p>
          <p className="mt-1 text-sm text-[#4B5262]">
            Confidence: {prediction.confidence}%
          </p>
        </>
      )}
    </div>
  )}
</div>
          {/* Neo-Brutalist HUD Feed Viewer & Slot Mapper */}
          <div className="lg:col-span-8">
            <CameraOverlay
              cameraLabel={activeCam?.name ?? 'CAM-01'}
              timestamp={`DETECTION SIM • ${activeCam?.lastPing ?? 'LIVE'}`}
              boxes={boxes}
              onBoxClick={toggleMappedBox}
              footerText="Click any green/red bay polygon on the feed to calibrate slot occupancy mapping."
            />
          </div>
        </div>
      </div>
    </RolePortalShell>
  );
};
