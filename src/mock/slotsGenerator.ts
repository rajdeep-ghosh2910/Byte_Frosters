import { ParkingZoneFloor, ParkingSlot, SlotSize } from '../types/parking';

interface GridOptions {
  zoneId: string;
  label: string;
  shortLabel: string;
  prefix: string;
  rows: number;
  cols: number;
  aisleAfterRows: number[];
  entryLabel: string;
  exitLabel: string;
  seedOffset?: number;
  occupancyBias?: number; // 0 to 1
}

/**
 * Generates a realistic BookMyShow-style parking grid with deterministic
 * initial states (available, held, taken, blocked) and EV/accessible bays.
 */
export function generateParkingFloor(opts: GridOptions): ParkingZoneFloor {
  const {
    zoneId,
    label,
    shortLabel,
    prefix,
    rows,
    cols,
    aisleAfterRows,
    entryLabel,
    exitLabel,
    seedOffset = 0,
    occupancyBias = 0.42,
  } = opts;

  const slots: ParkingSlot[] = [];

  for (let r = 0; r < rows; r++) {
    const rowLetter = String.fromCharCode(65 + r); // A, B, C...
    for (let c = 0; c < cols; c++) {
      const num = c + 1;
      const id = `${prefix}${rowLetter}${num.toString().padStart(2, '0')}`;
      const hash = ((r * 31 + c * 17 + seedOffset * 13) % 100) / 100;

      let status: ParkingSlot['status'] = 'available';
      if (hash < 0.06) {
        status = 'blocked';
      } else if (hash < 0.06 + occupancyBias * 0.72) {
        status = 'taken';
      } else if (hash < 0.06 + occupancyBias) {
        status = 'held';
      }

      let size: SlotSize = 'standard';
      if (r === 0 && c < 2) size = 'accessible';
      else if (c === cols - 1 && r < 2) size = 'ev';
      else if (r === rows - 1 && c % 3 === 0) size = 'compact';

      slots.push({
        id,
        zoneId,
        row: r,
        col: c,
        status,
        size,
      });
    }
  }

  return {
    id: zoneId,
    label,
    shortLabel,
    rows,
    cols,
    aisleAfterRows,
    entryLabel,
    exitLabel,
    slots,
  };
}
