/**
 * uberH3Algorithm.ts — Uber H3 Hierarchical Hexagonal Spatial Index Algorithm.
 *
 * Implements Uber's spatial indexing and dispatch algorithm:
 * 1. Discretizes geographic space into regular hexagonal bins (H3 Resolution 8, ~461m radius / ~920m diameter).
 * 2. Maps driver coordinates and parking locations to discrete H3 cell indices.
 * 3. Uses concentric hexagonal ring expansion (k-rings) to find the nearest parking locations:
 *    - Ring 0 (k=0): User's immediate hexagon cell (<500m).
 *    - Ring 1 (k=1): The 6 adjacent hexagons forming the <= 1.0 km Tatkal zone (gridDisk k=1, 7 cells).
 *    - Ring 2+ (k>=2): Outer concentric rings for Advance Booking.
 * 4. Computes the Uber Dispatch Cost function to find the optimal shortest match:
 *    Cost = (k_ring * 1000) + (distanceKm * 500) - min(availableSpots, 15) * 10
 */
import {
  cellToBoundary,
  gridDisk,
  gridDistance,
  latLngToCell,
} from 'h3-js';
import { ParkingLocation } from '../types/parking';
import {
  LatLng,
  estimateDrivingMinutes,
  formatDistanceKm,
  haversineKm,
} from './geo';

/**
 * Standard Uber H3 resolution for urban neighborhood vehicle/parking dispatch:
 * Resolution 8: Average hexagon edge length ~461m, diameter ~922m, area ~0.73 km2.
 * Ideal for matching within 1.0 km vicinity (Ring 0 & Ring 1).
 */
export const UBER_H3_RESOLUTION = 8;

export interface UberH3Match {
  location: ParkingLocation;
  h3Cell: string;
  h3Ring: number; // 0 = same cell, 1 = direct neighbor, 2 = 2nd ring, etc.
  h3RingLabel: string;
  haversineKm: number;
  distanceText: string;
  drivingMinutes: number;
  isTatkalEligible: boolean; // strictly within Ring 0 or Ring 1 and <= 1.0 km
  uberDispatchScore: number;
  h3Boundary: [number, number][]; // 6 lat,lng vertex coordinates of the hexagon
}

export interface UberH3AlgorithmResult {
  driverH3Cell: string;
  driverH3Boundary: [number, number][];
  tatkalVicinityCells: string[]; // 7 cells: Ring 0 (1 cell) + Ring 1 (6 cells)
  rankedLocations: UberH3Match[];
  nearestOverall: UberH3Match | null;
  nearestTatkal: UberH3Match | null;
  resolution: number;
}

/**
 * Returns the H3 hexagon cell index for a coordinate at the standard Uber resolution.
 */
export function getH3Cell(coords: LatLng, resolution = UBER_H3_RESOLUTION): string {
  return latLngToCell(coords.lat, coords.lng, resolution);
}

/**
 * Returns the 6 polygon vertex coordinates [lat, lng] for an H3 cell.
 */
export function getH3BoundaryCoords(cell: string): [number, number][] {
  try {
    return cellToBoundary(cell);
  } catch {
    return [];
  }
}

/**
 * Returns the topological hex distance (number of cell hops) between two H3 cells.
 */
export function getH3Distance(cellA: string, cellB: string): number {
  if (cellA === cellB) return 0;
  try {
    const d = gridDistance(cellA, cellB);
    return d >= 0 ? d : 99;
  } catch {
    return 99;
  }
}

/**
 * Runs the complete Uber H3 Hexagonal Shortest-Match Algorithm.
 *
 * @param userCoords - Current GPS coordinates of the driver.
 * @param locations - List of available parking zones.
 * @param bookingMode - 'tatkal' (restricted to Ring 0 & 1 <= 1km) or 'advance' / 'all'.
 */
export function runUberH3ShortestMatchAlgorithm(
  userCoords: LatLng,
  locations: ParkingLocation[],
  bookingMode: 'all' | 'tatkal' | 'advance' = 'all',
  resolution = UBER_H3_RESOLUTION
): UberH3AlgorithmResult {
  const driverCell = getH3Cell(userCoords, resolution);
  const driverBoundary = getH3BoundaryCoords(driverCell);

  // Concentric k-ring 1 (7 cells: driver's cell + 6 surrounding neighbors)
  let tatkalCells: string[] = [];
  try {
    tatkalCells = gridDisk(driverCell, 1);
  } catch {
    tatkalCells = [driverCell];
  }
  const tatkalCellSet = new Set(tatkalCells);

  const nonGovtLocations = locations.filter((l) => l.category !== 'govt');

  const matches: UberH3Match[] = nonGovtLocations.map((loc) => {
    const locCell = getH3Cell(loc.coordinates, resolution);
    const ringDist = getH3Distance(driverCell, locCell);
    const distKm = haversineKm(userCoords, loc.coordinates);
    const etaMin = estimateDrivingMinutes(distKm);
    const boundary = getH3BoundaryCoords(locCell);

    // Tatkal criteria: topological hex distance <= 1 AND ground distance <= 1.0 km
    const isTatkalEligible = (ringDist <= 1 || tatkalCellSet.has(locCell)) && distKm <= 1.0;

    let ringLabel: string;
    if (ringDist === 0) {
      ringLabel = 'Ring 0 • Same Hex Cell';
    } else if (ringDist === 1) {
      ringLabel = 'Ring 1 • 1st Hex Tier (≤1km)';
    } else if (ringDist === 2) {
      ringLabel = 'Ring 2 • 2nd Hex Tier (~1.8km)';
    } else {
      ringLabel = `Ring ${ringDist} • Outer Hex Tier`;
    }

    // Uber Dispatch Cost Function:
    // Minimizes topological hex rings, minimizes road distance, rewards open spots
    const supplyFactor = Math.min(loc.availableSpots, 15) * 12;
    const uberDispatchScore = ringDist * 1000 + distKm * 500 - supplyFactor;

    return {
      location: loc,
      h3Cell: locCell,
      h3Ring: ringDist,
      h3RingLabel: ringLabel,
      haversineKm: distKm,
      distanceText: formatDistanceKm(distKm),
      drivingMinutes: etaMin,
      isTatkalEligible,
      uberDispatchScore,
      h3Boundary: boundary,
    };
  });

  // Sort by Uber Dispatch Score (lowest cost = shortest optimal match)
  const ranked = [...matches].sort((a, b) => a.uberDispatchScore - b.uberDispatchScore);

  const nearestOverall = ranked[0] ?? null;

  // Nearest eligible Tatkal match (must have available spots and ring <= 1)
  const tatkalCandidates = ranked.filter(
    (m) => m.isTatkalEligible && m.location.availableSpots > 0
  );
  const nearestTatkal = tatkalCandidates[0] ?? null;

  // If filtered by tatkal mode, return only tatkal-eligible matches
  const filteredRanked =
    bookingMode === 'tatkal'
      ? ranked.filter((m) => m.isTatkalEligible)
      : ranked;

  return {
    driverH3Cell: driverCell,
    driverH3Boundary: driverBoundary,
    tatkalVicinityCells: tatkalCells,
    rankedLocations: filteredRanked,
    nearestOverall,
    nearestTatkal,
    resolution,
  };
}
