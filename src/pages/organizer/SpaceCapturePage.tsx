import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Camera, Check, RotateCw, Sliders } from 'lucide-react';
import { RolePortalShell } from '../../components/shared/RolePortalShell';
import { CameraOverlay, HudBox } from '../../components/shared/CameraOverlay';
import { ORGANIZER_NAV } from './OrganizerDashboardPage';
import { useParkViewStore } from '../../store/useParkViewStore';
import { ParkingZoneFloor } from '../../types/parking';

/**
 * 4c. SPACE CAPTURE SCREEN
 * Design movement: Dark, technical Neo-Brutalist HUD.
 * Live camera stand-in with AR-style overlay drawing car-sized slot outlines
 * and live count ("Approx. 38 cars can park here.").
 * Adjusting sliders or clicking bays produces the SlotMap layout used by Drivers.
 */
export const SpaceCapturePage: React.FC = () => {
  const navigate = useNavigate();
  const organizerEvents = useParkViewStore((s) => s.organizerEvents);
  const saveCapturedZoneToEvent = useParkViewStore(
    (s) => s.saveCapturedZoneToEvent
  );

  const [targetLocId, setTargetLocId] = useState(
    organizerEvents[0]?.locationId ?? 'navratri-milan-mela'
  );
  const [arMode, setArMode] = useState(true);
  const [rows, setRows] = useState(4);
  const [cols, setCols] = useState(10);
  const [bayScale, setBayScale] = useState(100); // %
  const [angleDeg, setAngleDeg] = useState<0 | 30 | 45>(0);
  const [disabledIds, setDisabledIds] = useState<string[]>(['A01', 'D10']);

  const approxCars = Math.max(1, rows * cols - disabledIds.length);

  // Build interactive AR boxes for the Neo-Brutalist HUD
  const hudBoxes: HudBox[] = useMemo(() => {
    const boxes: HudBox[] = [];
    const usableW = 84;
    const usableH = 74;
    const cellW = (usableW / cols) * (bayScale / 100);
    const cellH = (usableH / rows) * (bayScale / 100);

    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const id = `${String.fromCharCode(65 + r)}${(c + 1)
          .toString()
          .padStart(2, '0')}`;
        const isDisabled = disabledIds.includes(id);
        boxes.push({
          id,
          label: id,
          x: 8 + c * (usableW / cols),
          y: 12 + r * (usableH / rows) + (r >= Math.floor(rows / 2) ? 6 : 0),
          w: Math.max(5, cellW - 1.2),
          h: Math.max(8, cellH - 2),
          status: isDisabled ? 'occupied' : 'free',
        });
      }
    }
    return boxes;
  }, [rows, cols, bayScale, disabledIds]);

  const toggleBox = (box: HudBox) => {
    setDisabledIds((prev) =>
      prev.includes(box.id) ? prev.filter((x) => x !== box.id) : [...prev, box.id]
    );
  };

  const handleConfirm = () => {
    const zoneId = `${targetLocId}-ar`;
    const slots = hudBoxes.map((b, idx) => {
      const r = Math.floor(idx / cols);
      const c = idx % cols;
      return {
        id: b.id,
        zoneId,
        row: r,
        col: c,
        status: disabledIds.includes(b.id)
          ? ('blocked' as const)
          : ('available' as const),
        size: 'standard' as const,
      };
    });

    const zone: ParkingZoneFloor = {
      id: zoneId,
      label: `AR Captured Grid (${approxCars} bays • ${angleDeg}°)`,
      shortLabel: 'AR Turf',
      rows,
      cols,
      aisleAfterRows: [Math.floor(rows / 2) - 1],
      entryLabel: 'Captured Gate IN',
      exitLabel: 'Service Road OUT',
      slots,
    };

    saveCapturedZoneToEvent(targetLocId, zone);
    navigate('/organizer/monitor');
  };

  return (
    <RolePortalShell
      roleLabel="Event Organizer"
      accentClass="bg-orange-100 text-[#C2410C]"
      navItems={ORGANIZER_NAV}
    >
      <div className="mx-auto max-w-6xl px-4 py-6 sm:px-6 lg:px-8">
        <header className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="font-mono-tabular text-xs font-bold uppercase tracking-[0.16em] text-[#EA580C]">
              Space Capture AR • Neo-Brutalist HUD
            </p>
            <h1 className="mt-1 font-display text-2xl font-extrabold text-[#111318] sm:text-3xl">
              Map Ground Into Bookable Bays
            </h1>
          </div>

          <select
            value={targetLocId}
            onChange={(e) => setTargetLocId(e.target.value)}
            aria-label="Select event venue"
            className="rounded-xl border border-black/15 bg-white px-3.5 py-2 text-xs font-bold text-[#111318]"
          >
            {organizerEvents.map((ev) => (
              <option key={ev.id} value={ev.locationId}>
                {ev.name}
              </option>
            ))}
          </select>
        </header>

        <div className="mt-6 grid gap-6 lg:grid-cols-12">
          {/* Left: Neo-Brutalist HUD Camera + AR Overlay */}
          <div className="lg:col-span-8">
            <div
              style={{
                transform: `perspective(900px) rotateZ(${angleDeg * 0.12}deg)`,
              }}
              className="transition-transform duration-300"
            >
              <CameraOverlay
                cameraLabel="DEVICE CAM • AR TURF SCANNER"
                timestamp={arMode ? 'AR OVERLAY: ACTIVE' : 'RAW VIEW'}
                boxes={hudBoxes}
                showDetections={arMode}
                onBoxClick={toggleBox}
                footerText={`Tap any bay outline to mark pillar/obstacle. Angle: ${angleDeg}° • Scale: ${bayScale}%`}
              >
                {/* Live AR Count Banner */}
                <div className="pointer-events-none absolute left-4 top-3 border-2 border-emerald-400 bg-black/85 px-3 py-1.5 font-mono-tabular text-xs font-bold text-emerald-300">
                  Approx. {approxCars} cars can park here.
                </div>
              </CameraOverlay>
            </div>
          </div>

          {/* Right: AR Sliders & Confirm */}
          <div className="space-y-4 rounded-3xl border border-black/10 bg-white p-5 lg:col-span-4">
            <div className="flex items-center justify-between border-b border-black/8 pb-3">
              <span className="inline-flex items-center gap-2 font-display text-base font-bold text-[#111318]">
                <Sliders className="h-4 w-4 text-[#EA580C]" /> Grid Controls
              </span>
              <button
                type="button"
                onClick={() => setArMode((v) => !v)}
                className={`rounded-xl px-3 py-1 font-mono-tabular text-xs font-bold ${
                  arMode
                    ? 'bg-[#111318] text-emerald-400'
                    : 'bg-slate-100 text-slate-700'
                }`}
              >
                AR {arMode ? 'ON' : 'OFF'}
              </button>
            </div>

            <div>
              <div className="flex justify-between text-xs font-semibold">
                <span>Rows</span>
                <span className="font-mono-tabular">{rows}</span>
              </div>
              <input
                type="range"
                min={2}
                max={6}
                value={rows}
                onChange={(e) => setRows(Number(e.target.value))}
                className="mt-1 w-full accent-[#EA580C]"
              />
            </div>

            <div>
              <div className="flex justify-between text-xs font-semibold">
                <span>Bays per Row</span>
                <span className="font-mono-tabular">{cols}</span>
              </div>
              <input
                type="range"
                min={4}
                max={10}
                value={cols}
                onChange={(e) => setCols(Number(e.target.value))}
                className="mt-1 w-full accent-[#EA580C]"
              />
            </div>

            <div>
              <div className="flex justify-between text-xs font-semibold">
                <span>Car Bay Size</span>
                <span className="font-mono-tabular">{bayScale}%</span>
              </div>
              <input
                type="range"
                min={80}
                max={115}
                value={bayScale}
                onChange={(e) => setBayScale(Number(e.target.value))}
                className="mt-1 w-full accent-[#EA580C]"
              />
            </div>

            <div>
              <span className="flex items-center gap-1.5 text-xs font-semibold">
                <RotateCw className="h-3.5 w-3.5" /> Orientation
              </span>
              <div className="mt-2 grid grid-cols-3 gap-2">
                {([0, 30, 45] as const).map((deg) => (
                  <button
                    key={deg}
                    type="button"
                    onClick={() => setAngleDeg(deg)}
                    className={`rounded-xl py-2 font-mono-tabular text-xs font-bold ${
                      angleDeg === deg
                        ? 'bg-[#EA580C] text-white'
                        : 'bg-[#F6F5F1] text-[#4B5262]'
                    }`}
                  >
                    {deg}°
                  </button>
                ))}
              </div>
            </div>

            <div className="rounded-2xl bg-[#F6F5F1] p-3.5 text-xs text-[#4B5262]">
              <Camera className="mb-1 h-4 w-4 text-[#EA580C]" />
              Confirming publishes this exact grid to the Driver&apos;s{' '}
              <strong>SlotMap</strong>.
            </div>

            <button
              type="button"
              onClick={handleConfirm}
              className="inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-[#111318] py-3.5 text-sm font-bold text-white shadow-md transition hover:bg-[#EA580C]"
            >
              <Check className="h-4 w-4" /> Confirm {approxCars} Bays
            </button>
          </div>
        </div>
      </div>
    </RolePortalShell>
  );
};
