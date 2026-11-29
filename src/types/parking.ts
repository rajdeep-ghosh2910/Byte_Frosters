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
  | 'completed'
  | 'cancelled';

export interface ActiveBooking {
  id: string;
  bookingCode?: string; // e.g. "BMS-PV-8421"
  locationId: string;
  locationName: string;
  eventId?: string;
  eventName?: string;
  eventVenue?: string;
  eventDate?: string;
  eventTime?: string;
  locationAddress?: string;
  zoneId: string;
  zoneLabel: string;
  slotId: string;
  ratePerHour: number;
  durationHours?: number; // e.g. 2
  vehicleCategory?: 'two_wheeler' | 'four_wheeler';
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

export interface EventBookingContext {
  id: string;
  name: string;
  venue: string;
  date: string;
  time: string;
}

export interface ToastMessage {
  id: string;
  title: string;
  description?: string;
  tone: 'info' | 'success' | 'warning' | 'error';
}

/**
 * Model 1 B2B Event-Parking Aggregator Types
 */
export interface B2BVenueGate {
  id: string;
  name: string;
  lat: number;
  lon: number;
  recommended_corridor: string;
}

export interface B2BVenue {
  id: string;
  name: string;
  lat: number;
  lon: number;
  capacity_people: number;
  gates: B2BVenueGate[];
}

export interface B2BLotQuoteBreakdown {
  location_id: string;
  location_name: string;
  address: string;
  distance_km: number;
  contracted_bays: number;
  hourly_wholesale_inr: number;
  lot_subtotal_inr: number;
  optimal_corridors: string[];
}

export interface B2BQuoteResponse {
  quote_id: string;
  venue_id: string;
  venue_name: string;
  event_name: string;
  demand_cars: number;
  event_duration_hours: number;
  ingress_buffer_mins: number;
  egress_buffer_mins: number;
  total_billable_hours: number;
  contracted_bays: number;
  safety_buffer_bays: number;
  gross_wholesale_inr: number;
  platform_margin_inr: number;
  platform_margin_percentage: number;
  gst_18_inr: number;
  total_contract_inr: number;
  per_car_bundle_cost_inr: number;
  lot_breakdown: B2BLotQuoteBreakdown[];
}

export interface B2BContractLot {
  lot_id: string;
  lot_name: string;
  address: string;
  contracted_bays: number;
  status: 'committed' | 'released';
}

export interface B2BContract {
  contract_id: string;
  quote_id: string;
  event_name: string;
  venue_name: string;
  venue_id: string;
  event_date: string;
  time_window: string;
  organizer_id: string;
  total_bays: number;
  allocated_bays: number;
  status: 'live' | 'settled' | 'contracted';
  payment_mode: string;
  active_incident?: string | null;
  lots: B2BContractLot[];
  created_at: number;
}

export interface B2BEventPass {
  pass_id: string;
  event_id: string;
  ticket_ref: string;
  attendee_name: string;
  attendee_phone: string;
  venue_name: string;
  venue_gate_id: string;
  venue_gate_name: string;
  assigned_lot_id: string;
  assigned_lot_name: string;
  assigned_lot_address: string;
  assigned_slot_id: string;
  ingress_direction: string;
  walking_distance_meters: number;
  walking_time_minutes: number;
  recommended_route: string;
  qr_payload_nonce: string;
  ed25519_signature: string;
  status: 'assigned' | 'checked_in' | 'rerouted';
  created_at: number;
}

export interface B2BIncidentAlert {
  incident_active: boolean;
  type?: string;
  blocked_corridor?: string;
  rerouted_count?: number;
  alert_message: string;
}

export type ConcertStatus =
  | 'draft'
  | 'pending_approval'
  | 'pending_allocation'
  | 'awaiting_payment'
  | 'active'
  | 'completed'
  | 'cancelled';

export type ConcertPaymentStatus =
  | 'pending'
  | 'paid'
  | 'failed'
  | 'refunded'
  | 'partially_refunded';

export interface ConcertProviderAllocation {
  id: string;
  providerId: string;
  providerName: string;
  locationId: string | null;
  address: string;
  confirmedCapacity: number;
  status: string;
}

export interface ConcertCoordinationPayment {
  id: string;
  concertId: string;
  confirmedCapacity: number;
  coordinationFeePerSpace: number;
  coordinationFeeTotal: number;
  totalPayable: number;
  paymentMethod: 'upi' | 'card' | 'netbanking';
  status: ConcertPaymentStatus;
  transactionId: string | null;
  gateway: string;
  refundedAmount: number;
  createdAt: number;
}

export interface ConcertWorkflowRequest {
  id: string;
  concertId: string;
  type: 'additional_capacity' | 'cancellation';
  additionalCapacity: number | null;
  reason: string;
  status: 'pending' | 'approved' | 'rejected';
  reviewNotes: string;
  createdAt: number;
}

export interface Concert {
  id: string;
  organizerId: string;
  name: string;
  description: string;
  venue: string;
  venueAddress: string;
  eventDate: string;
  startTime: string;
  endTime: string;
  expectedAudience: number;
  requestedCapacity: number;
  confirmedCapacity: number;
  coordinationFeePerSpace: number;
  estimatedCoordinationFee: number;
  finalCoordinationFee: number;
  coordinationAmountDue: number;
  coordinationPaidAmount: number;
  organiserPaymentStatus: ConcertPaymentStatus;
  status: ConcertStatus;
  approvalNotes: string;
  reviewedBy: string | null;
  allocations: ConcertProviderAllocation[];
  latestPayment: ConcertCoordinationPayment | null;
  requests: ConcertWorkflowRequest[];
  createdAt: number;
  updatedAt: number;
}

export interface ConcertBookingAnalytics {
  concertId: string;
  requestedCapacity: number;
  confirmedCapacity: number;
  totalBookings: number;
  remainingCapacity: number;
  utilisationPercentage: number;
  vehicleBookings: {
    two_wheeler: number;
    four_wheeler: number;
  };
  dailyBookingTrends: Array<{ date: string; bookings: number }>;
  providerDistribution: Array<{
    providerId: string;
    providerName: string;
    confirmedCapacity: number;
    bookingCount: number;
    settlementStatus: 'paid' | 'pending' | 'not_available';
  }>;
  attendeeParkingCollection: number;
  providerSettlementStatus: {
    paid: number;
    pending: number;
    notAvailable: number;
  };
  coordinationFeePaid: number;
  coordinationPaymentStatus: ConcertPaymentStatus;
  concertStatus: ConcertStatus;
  filters: {
    fromDate: string | null;
    toDate: string | null;
    vehicleCategory: 'two_wheeler' | 'four_wheeler' | null;
    providerId: string | null;
  };
}

export interface ConcertInvoice {
  invoiceNumber: string;
  transactionId: string | null;
  concertName: string;
  venue: string;
  eventDate: string;
  organizerId: string;
  confirmedCapacity: number;
  coordinationFeePerSpace: number;
  coordinationFeeTotal: number;
  totalPaid: number;
  refundedAmount: number;
  paymentStatus: ConcertPaymentStatus;
  paymentMethod: string;
  issuedAt: number;
  gateway: string;
}
