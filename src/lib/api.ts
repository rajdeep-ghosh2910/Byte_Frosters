import {
  ActiveBooking,
  B2BContract,
  B2BEventPass,
  B2BIncidentAlert,
  B2BQuoteResponse,
  B2BVenue,
  Concert,
  ConcertBookingAnalytics,
  ConcertCoordinationPayment,
  ConcertInvoice,
  ConcertWorkflowRequest,
  ParkingLocation,
  ParkingZoneFloor,
  UserRole,
} from '../types/parking';
import {
  MallCamera,
  OrganizerEvent,
  TrafficSignalCam,
  WalletTransaction,
} from '../mock/operationsData';

const TOKEN_STORAGE_KEY = 'parkview_access_token';

export interface AuthUser {
  id: string;
  role: UserRole;
  identifier: string;
  full_name: string;
  face_enrolled: boolean;
}

export interface CvVerificationResult {
  face_detected: boolean;
  face_count?: number;
  bbox?: { x: number; y: number; w: number; h: number };
  eyes_detected?: number;
  sharpness?: number;
  brightness?: number;
  liveness_passed?: boolean;
  similarity?: number;
  match_status?: string;
  annotated_preview_b64?: string;
  reason?: string;
}

export interface AuthResponse {
  access_token: string;
  token_type: string;
  expires_in: number;
  user: AuthUser;
  cv_verification?: CvVerificationResult | null;
}

export interface SlotLockRecord {
  lockId: string;
  locationId: string;
  zoneId: string;
  slotId: string;
  holderId: string;
  lockType: 'checkout' | 'hold';
  acquiredAt: number;
  expiresAt: number;
  ttlSeconds: number;
}

export interface VisionDetectionResult {
  source: string;
  total_bays: number;
  occupied_bays: number;
  available_bays: number;
  boxes: Array<{
    id: string;
    label: string;
    x: number;
    y: number;
    w: number;
    h: number;
    status: 'free' | 'occupied';
    confidence: number;
  }>;
  annotated_frame_b64: string;
}

export function getAuthToken(): string | null {
  try {
    return localStorage.getItem(TOKEN_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function setAuthToken(token: string | null): void {
  try {
    if (token) {
      localStorage.setItem(TOKEN_STORAGE_KEY, token);
    } else {
      localStorage.removeItem(TOKEN_STORAGE_KEY);
    }
  } catch {
    // ignore storage errors
  }
}

async function apiFetch<T>(
  path: string,
  options: RequestInit = {}
): Promise<T> {
  const token = getAuthToken();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string> | undefined),
  };
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  const res = await fetch(path, { ...options, headers });
  if (!res.ok) {
    let detail =
      res.status >= 500
        ? `Backend API unreachable (${res.status}). Start FastAPI server on port 8000.`
        : `Request failed (${res.status})`;
    try {
      const body = await res.json();
      if (body?.detail) detail = String(body.detail);
    } catch {
      // ignore json parse error (e.g., Vite proxy ECONNREFUSED 500 text body)
    }
    throw new Error(detail);
  }
  return res.json() as Promise<T>;
}

export const parkViewApi = {
  health: () =>
    apiFetch<{ status: string; active_locks: number; ws_clients: number }>(
      '/api/v1/health'
    ),

  login: (payload: {
    role: UserRole;
    identifier: string;
    secret: string;
    use_otp: boolean;
    full_name?: string;
    face_image_b64?: string;
  }) =>
    apiFetch<AuthResponse>('/api/v1/auth/login', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  register: (payload: {
    role: UserRole;
    identifier: string;
    secret: string;
    full_name: string;
    face_image_b64?: string;
  }) =>
    apiFetch<AuthResponse>('/api/v1/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  forgotPassword: (payload: { role: UserRole; identifier: string }) =>
    apiFetch<{ ok: boolean; message: string }>('/api/v1/auth/forgot', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  getDemoFace: (seed: string) =>
    apiFetch<{ face_image_b64: string }>(
      `/api/v1/auth/demo-face?seed=${encodeURIComponent(seed)}`
    ),

  checkFace: (face_image_b64: string) =>
    apiFetch<CvVerificationResult>('/api/v1/auth/face-check', {
      method: 'POST',
      body: JSON.stringify({ face_image_b64 }),
    }),

  verifyFaceLogin: (payload: {
    role: UserRole;
    identifier: string;
    face_image_b64: string;
    full_name?: string;
  }) =>
    apiFetch<AuthResponse>('/api/v1/auth/face-verify', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  getMe: () => apiFetch<{ user: AuthUser }>('/api/v1/auth/me'),

  enrollFace: (face_image_b64: string) =>
    apiFetch<{ ok: boolean; cv_verification: CvVerificationResult; user: AuthUser }>(
      '/api/v1/auth/face-enroll',
      {
        method: 'POST',
        body: JSON.stringify({ face_image_b64 }),
      }
    ),

  fetchAvailability: (role?: UserRole | null, locationId?: string) => {
    const params = new URLSearchParams();
    if (role) params.set('role', role);
    if (locationId) params.set('location_id', locationId);
    const qs = params.toString();
    return apiFetch<{
      source: string;
      availability: Array<{
        locationId: string;
        totalSpots: number;
        availableSpots: number;
        pricePerHour: number;
        peakMultiplier: number;
      }>;
    }>(qs ? `/api/v1/availability?${qs}` : '/api/v1/availability');
  },

  fetchLocations: (role?: UserRole | null) =>
    apiFetch<{ locations: ParkingLocation[]; activeLocks: SlotLockRecord[] }>(
      role ? `/api/v1/locations?role=${encodeURIComponent(role)}` : '/api/v1/locations'
    ),

  acquireLock: (payload: {
    location_id: string;
    zone_id: string;
    slot_id: string;
    ttl_seconds?: number;
  }) =>
    apiFetch<{ lock: SlotLockRecord }>('/api/v1/locks', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  releaseLock: (lockId: string) =>
    apiFetch<{ ok: boolean; released: boolean }>(`/api/v1/locks/${lockId}`, {
      method: 'DELETE',
    }),

  createBooking: (payload: {
    location_id: string;
    zone_id: string;
    slot_id: string;
    payment_method: 'upi' | 'card' | 'wallet';
    hold_speed_multiplier: 1 | 30;
    lock_id?: string;
    booking_date?: string;
    time_slot?: string;
    duration_hours?: number;
    vehicle_number?: string;
    vehicle_category?: 'two_wheeler' | 'four_wheeler';
    total_amount?: number;
    payment_auth_id?: string;
    event_id?: string;
    event_name?: string;
    event_venue?: string;
    event_date?: string;
    event_time?: string;
  }) =>
    apiFetch<{ booking: ActiveBooking & { lockId?: string }; lock: SlotLockRecord }>(
      '/api/v1/bookings',
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    ),

  authorisePayment: (payload: {
    location_id: string;
    zone_id: string;
    slot_id: string;
    payment_method: 'upi' | 'card' | 'wallet';
    amount: number;
    upi_id?: string;
    upi_pin?: string;
    card_last4?: string;
    card_cvv?: string;
    card_otp?: string;
    wallet_confirm?: boolean;
  }) =>
    apiFetch<{
      authorisation: {
        paymentAuthId: string;
        authCode: string;
        status: string;
        paymentMethod: 'upi' | 'card' | 'wallet';
        amount: number;
        maskedInstrument: string;
        authorizedAt: number;
      };
      walletBalance: number;
    }>('/api/v1/payments/authorise', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  arriveBooking: (bookingId: string) =>
    apiFetch<{ booking: ActiveBooking }>(`/api/v1/bookings/${bookingId}/arrive`, {
      method: 'POST',
    }),

  expireBooking: (bookingId: string) =>
    apiFetch<{ booking: ActiveBooking }>(`/api/v1/bookings/${bookingId}/expire`, {
      method: 'POST',
    }),

  exitBooking: (bookingId: string, extraDemoMinutes = 0) =>
    apiFetch<{ booking: ActiveBooking }>(
      `/api/v1/bookings/${bookingId}/exit?extra_demo_minutes=${extraDemoMinutes}`,
      { method: 'POST' }
    ),

  cancelBooking: (bookingId: string, reason?: string) =>
    apiFetch<{
      booking: ActiveBooking;
      cancellationFee: number;
      refundAmount: number;
    }>(
      `/api/v1/bookings/${bookingId}/cancel${
        reason ? `?reason=${encodeURIComponent(reason)}` : ''
      }`,
      { method: 'POST' }
    ),

  fetchActiveBooking: () =>
    apiFetch<{ booking: ActiveBooking | null }>('/api/v1/bookings/active'),

  fetchBookingHistory: () =>
    apiFetch<{ history: ActiveBooking[] }>('/api/v1/bookings/history'),

  fetchWallet: () =>
    apiFetch<{ balance: number; transactions: WalletTransaction[] }>('/api/v1/wallet'),

  fetchOrganizerEvents: () =>
    apiFetch<{ events: OrganizerEvent[] }>('/api/v1/organizer/events'),

  fetchMallCameras: () =>
    apiFetch<{ cameras: MallCamera[] }>('/api/v1/mall/cameras'),

  fetchGovtCameras: () =>
    apiFetch<{ cameras: TrafficSignalCam[] }>('/api/v1/govt/cameras'),

  detectSlotsVision: (payload: {
    image_b64?: string;
    location_id?: string;
    zone_id?: string;
    rows?: number;
    cols?: number;
    apply_to_zone?: boolean;
  }) =>
    apiFetch<VisionDetectionResult>('/api/v1/vision/detect-slots', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  createOrganizerEvent: (payload: {
    name: string;
    date: string;
    time: string;
    location_name: string;
    price_per_hour: number;
  }) =>
    apiFetch<{ location: ParkingLocation; event: Record<string, unknown> }>(
      '/api/v1/organizer/events',
      { method: 'POST', body: JSON.stringify(payload) }
    ),

  saveCapturedZone: (locationId: string, zone: ParkingZoneFloor) =>
    apiFetch<{ location: ParkingLocation }>(
      `/api/v1/organizer/events/${locationId}/zone`,
      { method: 'PUT', body: JSON.stringify({ zone }) }
    ),

  toggleSlotBlocked: (location_id: string, zone_id: string, slot_id: string) =>
    apiFetch<{ slot: unknown }>('/api/v1/organizer/slots/toggle-block', {
      method: 'POST',
      body: JSON.stringify({ location_id, zone_id, slot_id }),
    }),

  addMallCamera: (payload: {
    name: string;
    zone_label: string;
    rtsp_url: string;
    status: 'online' | 'syncing' | 'offline';
    total_bays: number;
  }) =>
    apiFetch<{ camera: unknown }>('/api/v1/mall/cameras', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateMallPricing: (payload: {
    location_id: string;
    price_per_hour: number;
    peak_multiplier: number;
  }) =>
    apiFetch<{ location: ParkingLocation }>('/api/v1/mall/pricing', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  publishGovtZone: (payload: {
    name: string;
    neighborhood: string;
    capacity: number;
    price_per_hour: number;
    open_hours: string;
    coordinates: { x: number; y: number; lat?: number; lng?: number };
  }) =>
    apiFetch<{ location: ParkingLocation }>('/api/v1/govt/zones', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  topUpWallet: (amount: number) =>
    apiFetch<{ balance: number; amount: number }>('/api/v1/wallet/topup', {
      method: 'POST',
      body: JSON.stringify({ amount }),
    }),
};

export const b2bEventsApi = {
  getVenues: () => apiFetch<{ venues: B2BVenue[] }>('/api/v1/b2b/events/venues'),

  getQuote: (payload: {
    venue_id: string;
    event_name: string;
    duration_hours: number;
    demand_cars: number;
    ingress_buffer_mins: number;
    egress_buffer_mins: number;
    margin_percentage?: number;
  }) =>
    apiFetch<B2BQuoteResponse>('/api/v1/b2b/events/quote', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  createContract: (payload: {
    quote_id: string;
    event_name: string;
    venue_id: string;
    event_date: string;
    time_window: string;
    organizer_id?: string;
    payment_mode?: string;
  }) =>
    apiFetch<{ contract: B2BContract; message: string }>('/api/v1/b2b/events/contract', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  batchAssign: (payload: {
    event_id: string;
    attendees: Array<{
      ticket_ref: string;
      attendee_name: string;
      attendee_phone: string;
      ingress_direction: string;
      venue_gate_id: string;
    }>;
  }) =>
    apiFetch<{
      event_id: string;
      assigned_count: number;
      passes: B2BEventPass[];
    }>('/api/v1/b2b/events/batch-assign', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  validatePass: (payload: { qr_nonce: string; attendant_id?: string }) =>
    apiFetch<{
      valid: boolean;
      already_checked_in?: boolean;
      offline_verified?: boolean;
      pass?: B2BEventPass;
      attendee_name?: string;
      assigned_slot?: string;
      lot_name?: string;
      venue_gate?: string;
      verification_time_ms: number;
      message: string;
    }>('/api/v1/b2b/events/passes/validate', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  simulateIncident: (payload: {
    event_id: string;
    incident_type: 'corridor_blocked' | 'reset';
    blocked_corridor?: string;
    affected_lot_id?: string;
  }) =>
    apiFetch<B2BIncidentAlert>('/api/v1/b2b/events/simulate-incident', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
};

export const concertOrganizerApi = {
  list: () => apiFetch<{ concerts: Concert[] }>('/api/v1/organizer/concerts'),
  get: (concertId: string) =>
    apiFetch<{ concert: Concert }>(`/api/v1/organizer/concerts/${concertId}`),
  create: (payload: {
    name: string;
    description: string;
    venue: string;
    venue_address: string;
    event_date: string;
    start_time: string;
    end_time: string;
    expected_audience: number;
    requested_capacity: number;
  }) =>
    apiFetch<{ concert: Concert }>('/api/v1/organizer/concerts', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  update: (
    concertId: string,
    payload: Partial<{
      name: string;
      description: string;
      venue: string;
      venue_address: string;
      event_date: string;
      start_time: string;
      end_time: string;
      expected_audience: number;
      requested_capacity: number;
    }>
  ) =>
    apiFetch<{ concert: Concert }>(`/api/v1/organizer/concerts/${concertId}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),
  submitForApproval: (concertId: string) =>
    apiFetch<{ concert: Concert }>(
      `/api/v1/organizer/concerts/${concertId}/submit`,
      { method: 'POST' }
    ),
  analytics: (
    concertId: string,
    filters: {
      fromDate?: string;
      toDate?: string;
      vehicleCategory?: 'two_wheeler' | 'four_wheeler';
      providerId?: string;
    } = {}
  ) => {
    const params = new URLSearchParams();
    if (filters.fromDate) params.set('from_date', filters.fromDate);
    if (filters.toDate) params.set('to_date', filters.toDate);
    if (filters.vehicleCategory) {
      params.set('vehicle_category', filters.vehicleCategory);
    }
    if (filters.providerId) params.set('provider_id', filters.providerId);
    const query = params.toString();
    return apiFetch<ConcertBookingAnalytics>(
      `/api/v1/organizer/concerts/${concertId}/analytics${query ? `?${query}` : ''}`
    );
  },
  initiatePayment: (
    concertId: string,
    payment_method: 'upi' | 'card' | 'netbanking'
  ) =>
    apiFetch<{
      payment: ConcertCoordinationPayment;
      concert: Concert;
      sandbox: boolean;
    }>(`/api/v1/organizer/concerts/${concertId}/payments`, {
      method: 'POST',
      body: JSON.stringify({ payment_method }),
    }),
  payments: (concertId: string) =>
    apiFetch<{ payments: ConcertCoordinationPayment[] }>(
      `/api/v1/organizer/concerts/${concertId}/payments`
    ),
  invoice: (concertId: string) =>
    apiFetch<ConcertInvoice>(
      `/api/v1/organizer/concerts/${concertId}/invoice`
    ),
  requestAdditionalCapacity: (
    concertId: string,
    additional_capacity: number,
    reason: string
  ) =>
    apiFetch<{ request: ConcertWorkflowRequest }>(
      `/api/v1/organizer/concerts/${concertId}/requests/additional-capacity`,
      {
        method: 'POST',
        body: JSON.stringify({ additional_capacity, reason }),
      }
    ),
  requestCancellation: (concertId: string, reason: string) =>
    apiFetch<{ request: ConcertWorkflowRequest }>(
      `/api/v1/organizer/concerts/${concertId}/requests/cancellation`,
      { method: 'POST', body: JSON.stringify({ reason }) }
    ),
  reviewApproval: (
    concertId: string,
    approved: boolean,
    notes: string
  ) =>
    apiFetch<{ concert: Concert }>(
      `/api/v1/organizer/concerts/admin/${concertId}/approval`,
      { method: 'POST', body: JSON.stringify({ approved, notes }) }
    ),
  updateProviderAllocation: (
    concertId: string,
    allocations: Array<{ provider_id: string; confirmed_capacity: number }>
  ) =>
    apiFetch<{ concert: Concert }>(
      `/api/v1/organizer/concerts/admin/${concertId}/allocations`,
      { method: 'PUT', body: JSON.stringify({ allocations }) }
    ),
  requestQueue: () =>
    apiFetch<{
      concerts: Concert[];
      requests: ConcertWorkflowRequest[];
    }>('/api/v1/organizer/concerts/admin/queue'),
  adminConcerts: () =>
    apiFetch<{ concerts: Concert[] }>(
      '/api/v1/organizer/concerts/admin/concerts'
    ),
  allocatableProviders: () =>
    apiFetch<{
      providers: Array<{
        id: string;
        name: string;
        address: string;
        locationId: string;
        verifiedCapacity: number;
      }>;
    }>('/api/v1/organizer/concerts/admin/providers'),
  reviewRequest: (requestId: string, approved: boolean, notes: string) =>
    apiFetch<{
      request: ConcertWorkflowRequest;
      concert: Concert;
    }>(`/api/v1/organizer/concerts/admin/requests/${requestId}/review`, {
      method: 'POST',
      body: JSON.stringify({ approved, notes }),
    }),
  refund: (concertId: string, amount: number, reason: string) =>
    apiFetch<{ payment: ConcertCoordinationPayment }>(
      `/api/v1/organizer/concerts/admin/${concertId}/refund`,
      { method: 'POST', body: JSON.stringify({ amount, reason }) }
    ),
  completeConcert: (concertId: string) =>
    apiFetch<{ concert: Concert }>(
      `/api/v1/organizer/concerts/admin/${concertId}/complete`,
      { method: 'POST' }
    ),
};
