import { getAuthToken } from './api';

export interface PrivatePropertyItem {
  id: string;
  propertyCode: string | null;
  ownerId: string;
  ownerUserId: string | null;
  linkedLocationId: string | null;
  propertyName: string;
  fullAddress: string;
  neighborhood: string;
  lat: number;
  lng: number;
  propertyType: string;
  approxAreaSqft: number;
  estimatedCapacity: number;
  verifiedCapacity: number | null;
  vehicleTypes: string[];
  facilities: Record<string, boolean>;
  legalDeclaration: boolean;
  status: string;
  hourlyRate: number;
  dailyRate: number;
  verificationNotes: string | null;
  createdAt: number;
  updatedAt: number;
  availableSlots?: number;
  totalSlots?: number;
  distanceKm?: number;
  compensationRate?: number | null;
  documentCount?: number;
  owner?: {
    id: string;
    fullName: string;
    mobile: string;
    email: string;
    address: string;
    identityType: string;
    identityRef: string;
    verified: boolean;
  } | null;
}

export interface VenuePassDetails {
  bookingType: string;
  bookingId: string;
  bookingCode: string;
  bookingPin: string;
  venueName: string;
  venueAddress: string;
  neighborhood: string;
  zoneLabel: string;
  slotId: string;
  driverName: string;
  driverContact: string;
  vehicleNumber: string;
  vehicleType: string;
  bookingDate: string;
  timeSlot: string;
  durationHours: number;
  amountPaid: number;
  overtimeRate: number;
  paymentMethod: string;
  nonCancellable: boolean;
  status: string;
  entryTimestamp?: number | null;
  qrPayload: string;
}

export interface PrivateBookingItem {
  id: string;
  propertyId: string;
  locationId: string;
  slotId: string;
  customerUserId: string;
  vehicleReg: string;
  vehicleType: string;
  bookingMode: 'hourly' | 'daily' | 'monthly';
  startTime: number;
  endTime: number;
  amountPaid: number;
  paymentStatus: string;
  paymentRef: string;
  bookingPin: string;
  qrPayload: string;
  status: string;
  createdAt: number;
}

export interface SubscriptionPlanItem {
  id: string;
  propertyId: string | null;
  name: string;
  durationMonths: number;
  price: number;
  vehicleType: string;
  active: boolean;
}

export interface MonthlySubscriptionItem {
  id: string;
  planId: string;
  propertyId: string;
  customerUserId: string;
  reservedSlotId: string;
  vehicleReg: string;
  startDate: string;
  endDate: string;
  amountPaid: number;
  status: string;
  autoRenew: boolean;
  createdAt: number;
}

export interface AutoCareServiceItem {
  id: string;
  tier: string;
  name: string;
  description: string;
  washesPerMonth: number;
  interiorCleansPerMonth: number;
  price: number;
  active: boolean;
}

export interface AutoCareBookingItem {
  id: string;
  serviceId: string;
  propertyId: string;
  customerUserId: string;
  subscriptionId: string | null;
  providerId: string | null;
  vehicleReg: string;
  scheduledDate: string;
  amountPaid: number;
  status: string;
  rating: number | null;
  feedback: string | null;
  createdAt: number;
}

export interface AttendantItem {
  id: string;
  fullName: string;
  mobile: string;
  email: string;
  idProofRef: string;
  verified: boolean;
  assignedPropertyId: string | null;
  status: string;
  monthlySalary: number;
  shifts?: Array<{
    id: string;
    propertyId: string;
    shiftDate: string;
    shiftWindow: string;
    attendanceStatus: string;
  }>;
}

export interface ParkingSessionItem {
  id: string;
  bookingId: string | null;
  propertyId: string;
  slotId: string;
  attendantUserId: string;
  vehicleReg: string;
  entryTime: number;
  exitTime: number | null;
  status: string;
  notes: string;
}

export interface OwnerSettlementItem {
  id: string;
  settlementCode: string;
  propertyId: string;
  ownerId: string;
  periodMonth: string;
  verifiedCapacity: number;
  operatingDays: number;
  billableOccupiedSlotDays: number;
  occupancyPct: number;
  ratePerSlotDay: number;
  grossPayout: number;
  adjustments: number;
  netPayout: number;
  status: string;
  approvedBy: string | null;
  paidAt: number | null;
  notes: string;
  createdAt: number;
}

async function privFetch<T>(path: string, options: RequestInit = {}): Promise<T> {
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
    let detail = `Request failed (${res.status})`;
    try {
      const body = await res.json();
      if (body?.detail) detail = String(body.detail);
    } catch {
      // ignore
    }
    throw new Error(detail);
  }
  return res.json() as Promise<T>;
}

export const privateNetworkApi = {
  applyProperty: (payload: Record<string, unknown>) =>
    privFetch<{ message: string; property: PrivatePropertyItem }>('/api/private-properties/apply', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updatePropertyApplication: (id: string, payload: Record<string, unknown>) =>
    privFetch<{ message: string; property: PrivatePropertyItem }>(
      `/api/private-properties/${id}/application`,
      { method: 'PATCH', body: JSON.stringify(payload) }
    ),

  getMyProperties: () =>
    privFetch<{ properties: PrivatePropertyItem[] }>('/api/private-properties/my-properties'),

  listProperties: (status?: string) =>
    privFetch<{ properties: PrivatePropertyItem[] }>(
      status ? `/api/private-properties?status=${encodeURIComponent(status)}` : '/api/private-properties'
    ),

  getPropertyDetail: (id: string) =>
    privFetch<Record<string, unknown>>(`/api/private-properties/${id}`),

  updatePropertyStatus: (id: string, payload: Record<string, unknown>) =>
    privFetch<{ property: PrivatePropertyItem }>(`/api/private-properties/${id}/status`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  recordInspection: (id: string, payload: Record<string, unknown>) =>
    privFetch<{ inspection: Record<string, unknown>; property: PrivatePropertyItem }>(
      `/api/private-properties/${id}/inspection`,
      { method: 'POST', body: JSON.stringify(payload) }
    ),

  raiseSupportRequest: (payload: { property_id: string; category: string; description: string }) =>
    privFetch<{ request: Record<string, unknown> }>('/api/private-properties/support-request', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  searchPrivateParking: (params?: Record<string, string>) => {
    const qs = params ? new URLSearchParams(params).toString() : '';
    return privFetch<{ properties: PrivatePropertyItem[] }>(
      qs ? `/api/private-parking/search?${qs}` : '/api/private-parking/search'
    );
  },

  getPropertyAvailability: (propertyId: string) =>
    privFetch<{
      property: PrivatePropertyItem;
      slots: Array<{
        id: string;
        status: string;
        monthlyReserved?: boolean;
      }>;
      availableCount: number;
      totalCount: number;
    }>(`/api/private-parking/${propertyId}/availability`),

  createPrivateBooking: (payload: Record<string, unknown>) =>
    privFetch<{ booking: PrivateBookingItem }>('/api/private-parking/bookings', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  getMyPrivateBookings: () =>
    privFetch<{ bookings: PrivateBookingItem[] }>('/api/private-parking/bookings/my'),

  cancelPrivateBooking: (id: string, reason?: string) =>
    privFetch<{ booking: PrivateBookingItem }>(`/api/private-parking/bookings/${id}/cancel`, {
      method: 'POST',
      body: JSON.stringify({ reason }),
    }),

  getQrGenerate: (payload: string) =>
    privFetch<{ payload: string; qrImageDataUrl: string }>(
      `/api/qr/generate?payload=${encodeURIComponent(payload)}`
    ),

  getPrivateBookingQr: (bookingId: string) =>
    privFetch<{
      booking: PrivateBookingItem;
      propertyCode: string | null;
      propertyName: string | null;
      bookingPin: string;
      qrPayload: string;
      qrImageDataUrl: string;
    }>(`/api/private-parking/bookings/${bookingId}/qr`),

  getStandardBookingQr: (bookingId: string) =>
    privFetch<{
      bookingId: string;
      privateBookingId?: string | null;
      locationId?: string;
      locationName?: string;
      slotId?: string;
      bookingPin: string;
      qrPayload: string;
      qrImageDataUrl: string;
    }>(`/api/v1/bookings/${bookingId}/qr`),

  scanGateQr: (payload: {
    property_id?: string;
    qr_payload?: string;
    qr_image_b64?: string;
    vehicle_reg?: string;
    check_in?: boolean;
    notes?: string;
  }) =>
    privFetch<{
      verified: boolean;
      checkedIn: boolean;
      decodedPayload: string;
      booking?: PrivateBookingItem;
      property?: PrivatePropertyItem | null;
      session?: ParkingSessionItem;
      message: string;
    }>('/api/parking-sessions/scan-qr', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  verifyVenueQr: (payload: {
    property_id?: string;
    qr_payload?: string;
    qr_image_b64?: string;
    vehicle_reg?: string;
    check_in?: boolean;
    notes?: string;
  }) =>
    privFetch<{
      verified: boolean;
      checkedIn: boolean;
      decodedPayload: string;
      booking?: PrivateBookingItem;
      property?: PrivatePropertyItem | null;
      session?: ParkingSessionItem;
      venuePass?: VenuePassDetails;
      message: string;
    }>('/api/v1/bookings/scan-qr', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  listAttendants: () => privFetch<{ attendants: AttendantItem[] }>('/api/attendants'),

  createAttendant: (payload: Record<string, unknown>) =>
    privFetch<{ attendant: AttendantItem }>('/api/attendants', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  assignAttendant: (id: string, property_id: string) =>
    privFetch<{ attendant: AttendantItem }>(`/api/attendants/${id}/assign`, {
      method: 'POST',
      body: JSON.stringify({ property_id }),
    }),

  createShift: (id: string, payload: Record<string, unknown>) =>
    privFetch<{ shift: Record<string, unknown> }>(`/api/attendants/${id}/shifts`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  listSessions: (propertyId?: string) =>
    privFetch<{ sessions: ParkingSessionItem[] }>(
      propertyId ? `/api/parking-sessions?property_id=${encodeURIComponent(propertyId)}` : '/api/parking-sessions'
    ),

  logEntry: (payload: Record<string, unknown>) =>
    privFetch<{ session: ParkingSessionItem }>('/api/parking-sessions/entry', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  logExit: (session_id: string, notes = '') =>
    privFetch<{ session: ParkingSessionItem }>('/api/parking-sessions/exit', {
      method: 'POST',
      body: JSON.stringify({ session_id, notes }),
    }),

  reportIncident: (sessionId: string, payload: Record<string, unknown>) =>
    privFetch<{ incident: Record<string, unknown> }>(`/api/parking-sessions/${sessionId}/incidents`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  listPayouts: (propertyId?: string) =>
    privFetch<{ settlements: OwnerSettlementItem[]; payouts: Array<Record<string, unknown>> }>(
      propertyId ? `/api/owner-payouts?property_id=${encodeURIComponent(propertyId)}` : '/api/owner-payouts'
    ),

  setCompensationRate: (payload: Record<string, unknown>) =>
    privFetch<{ rate: Record<string, unknown> }>('/api/owner-compensation/rates', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  calculateSettlement: (payload: Record<string, unknown>) =>
    privFetch<{ settlement: OwnerSettlementItem }>('/api/owner-settlements/calculate', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  approveSettlement: (id: string) =>
    privFetch<{ settlement: OwnerSettlementItem }>(`/api/owner-settlements/${id}/approve`, {
      method: 'POST',
    }),

  paySettlement: (id: string, payment_method = 'NEFT / IMPS') =>
    privFetch<{ settlement: OwnerSettlementItem; payout: Record<string, unknown> }>(
      `/api/owner-settlements/${id}/pay`,
      { method: 'POST', body: JSON.stringify({ payment_method }) }
    ),

  recordExpense: (payload: Record<string, unknown>) =>
    privFetch<{ expense: Record<string, unknown> }>('/api/private-network/expenses', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  listMonthlyPlans: () => privFetch<{ plans: SubscriptionPlanItem[] }>('/api/monthly-parking/plans'),

  createMonthlyPlan: (payload: Record<string, unknown>) =>
    privFetch<{ plan: SubscriptionPlanItem }>('/api/monthly-parking/plans', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  subscribeMonthly: (payload: Record<string, unknown>) =>
    privFetch<{ subscription: MonthlySubscriptionItem }>('/api/monthly-parking/subscriptions', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  listMySubscriptions: () =>
    privFetch<{ subscriptions: MonthlySubscriptionItem[] }>('/api/monthly-parking/subscriptions/my'),

  cancelSubscription: (id: string) =>
    privFetch<{ subscription: MonthlySubscriptionItem }>(`/api/monthly-parking/subscriptions/${id}/cancel`, {
      method: 'POST',
    }),

  renewSubscription: (id: string) =>
    privFetch<{ subscription: MonthlySubscriptionItem }>(`/api/monthly-parking/subscriptions/${id}/renew`, {
      method: 'POST',
    }),

  listAutoCareServices: () =>
    privFetch<{ services: AutoCareServiceItem[] }>('/api/autocare/services'),

  createAutoCareService: (payload: Record<string, unknown>) =>
    privFetch<{ service: AutoCareServiceItem }>('/api/autocare/services', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  listAutoCareProviders: () =>
    privFetch<{ providers: Array<Record<string, unknown>> }>('/api/autocare/providers'),

  bookAutoCare: (payload: Record<string, unknown>) =>
    privFetch<{ booking: AutoCareBookingItem }>('/api/autocare/bookings', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  listAutoCareBookings: () =>
    privFetch<{ bookings: AutoCareBookingItem[] }>('/api/autocare/bookings'),

  updateAutoCareStatus: (id: string, payload: Record<string, unknown>) =>
    privFetch<{ booking: AutoCareBookingItem }>(`/api/autocare/bookings/${id}/status`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  getAdminOverview: () =>
    privFetch<{
      kpis: Record<string, number>;
      bookings: PrivateBookingItem[];
      subscriptions: MonthlySubscriptionItem[];
      settlements: OwnerSettlementItem[];
      payouts: Array<Record<string, unknown>>;
      expenses: Array<Record<string, unknown>>;
      agreements: Array<Record<string, unknown>>;
      incidents: Array<Record<string, unknown>>;
      auditLogs: Array<Record<string, unknown>>;
    }>('/api/private-network/admin/overview'),

  getPublicPass: (lookupId: string) =>
    privFetch<{ venuePass: VenuePassDetails }>(
      `/api/v1/bookings/pass/${encodeURIComponent(lookupId)}`
    ),
};
