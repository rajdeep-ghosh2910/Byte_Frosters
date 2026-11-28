/**
 * Core domain types for ParkView (Front-end simulation only).
 * Isolated from any backend implementation.
 */

export type UserRole =
  | 'driver'
  | 'organizer'
  | 'mall'
  | 'government'
  | 'super_admin'
  | 'operations_manager'
  | 'finance_manager'
  | 'property_owner'
  | 'parking_attendant'
  | 'autocare_provider'
  | 'customer';

export type LocationCategory = 'mall' | 'event' | 'govt' | 'PRIVATE_PROPERTY';

export type SlotStatus =
  | 'available'
  | 'held'
  | 'taken'
  | 'blocked'
  | 'selected';

export type SlotSize = 'standard' | 'compact' | 'ev' | 'accessible';

export interface ParkingSlot {
  id: string; // e.g., "A01"
  zoneId: string; // e.g., "Z1"
  row: number;
  col: number;
  status: Exclude<SlotStatus, 'selected'>;
  size: SlotSize;
  pricePerHour?: number; // overrides location base rate if set
  /** Used when slot is temporarily held by another simulated driver */
  heldUntil?: number;
}

export interface ParkingZoneFloor {
  id: string;
  label: string; // e.g. "Level B1 — East Wing", "Gate 2 Lawn"
  shortLabel: string; // e.g. "B1", "Zone A"
  rows: number;
  cols: number;
  aisleAfterRows: number[]; // row indices after which a driving aisle appears
  entryLabel: string;
  exitLabel: string;
  slots: ParkingSlot[];
}

export interface ParkingLocation {
  id: string;
  name: string;
  subtitle: string;
  category: LocationCategory;
  neighborhood: string;
  address: string;
  distanceKm: number;
  walkMinutes: number;
  walkDestination: string;
  pricePerHour: number;
  minHours: 1; // Minimum 1 hour prepayment rule
  peakMultiplier?: number;
  rating: number;
  totalSpots: number;
  availableSpots: number;
  /** Visible to drivers only for government zones */
  visibleTo: 'drivers_only' | 'all';
  coordinates: {
    /** Percentage coordinates on fallback vector map (0-100) */
    x: number;
    y: number;
    /** Real-world GPS coordinates for Google Maps */
    lat: number;
    lng: number;
  };
  openHours: string;
  features: string[];
  imageGradient: string;
  eventDate?: string;
  zones: ParkingZoneFloor[];
}

export type BookingPhase =
  | 'payment'
  | 'confirmed'
  | 'holding'
  | 'expired'
  | 'active'
  | 'completed';

export interface ActiveBooking {
  id: string;
  bookingCode?: string; // e.g. "BMS-PV-8421"
  locationId: string;
  locationName: string;
  locationAddress?: string;
  zoneId: string;
  zoneLabel: string;
  slotId: string;
  ratePerHour: number;
  durationHours?: number; // e.g. 2
  bookingDate?: string; // e.g. "Today, 28 Nov"
  timeSlot?: string; // e.g. "06:00 PM – 08:00 PM"
  vehicleNumber?: string; // e.g. "WB-02-AK-9142"
  totalAmount?: number;
  minPrepaidAmount: number;
  paymentMethod: 'upi' | 'card' | 'wallet';
  paymentAuthId?: string;
  qrPayload?: string;
  phase: BookingPhase;
  createdAt: number;
  /** Optional legacy arrival expiry */
  holdExpiresAt: number;
  /** Timestamp when driver clicked "I've arrived" or entered barrier */
  arrivedAt?: number;
  /** Timestamp when driver clicked "Leave and pay" */
  exitedAt?: number;
  finalExtraCharged?: number;
}

export interface ToastMessage {
  id: string;
  title: string;
  description?: string;
  tone: 'info' | 'success' | 'warning' | 'error';
}
