import { create } from 'zustand';
import {
  ActiveBooking,
  LocationCategory,
  ParkingLocation,
  ParkingZoneFloor,
  ToastMessage,
  UserRole,
} from '../types/parking';
import { KOLKATA_LOCATIONS } from '../mock/kolkataLocations';
import {
  AppNotification,
  INITIAL_MALL_CAMERAS,
  INITIAL_NOTIFICATIONS,
  INITIAL_ORGANIZER_EVENTS,
  INITIAL_TRAFFIC_CAMS,
  INITIAL_WALLET_TXNS,
  MallCamera,
  OrganizerEvent,
  TrafficSignalCam,
  WalletTransaction,
} from '../mock/operationsData';

interface ParkViewState {
  // Navigation & Auth simulation
  hasSeenSplash: boolean;
  setHasSeenSplash: (seen: boolean) => void;
  role: UserRole | null;
  userName: string;
  setSession: (role: UserRole, userName: string) => void;
  logout: () => void;

  // Driver Discover state
  locations: ParkingLocation[];
  userLocation: { lat: number; lng: number };
  locationSource: 'gps' | 'default';
  setUserLocation: (coords: { lat: number; lng: number }, source: 'gps' | 'default') => void;
  searchQuery: string;
  setSearchQuery: (q: string) => void;
  activeCategory: LocationCategory | 'all';
  setActiveCategory: (c: LocationCategory | 'all') => void;

  // Slot Selection state
  selectedLocationId: string | null;
  selectedZoneId: string | null;
  selectedSlotId: string | null;
  selectSlot: (locationId: string, zoneId: string, slotId: string | null) => void;

  // Booking & Hold Countdown simulation
  activeBooking: ActiveBooking | null;
  bookingHistory: ActiveBooking[];
  /** Dev toggle: 1x (real 15:00) or 30x (fast demo expiry in ~30s) */
  holdSpeedMultiplier: 1 | 30;
  setHoldSpeedMultiplier: (m: 1 | 30) => void;

  startBookingPayment: (locationId: string, zoneId: string, slotId: string) => void;
  confirmMockPayment: (method: 'upi' | 'card') => void;
  markDriverArrived: () => void;
  expireCurrentHold: () => void;
  completeParkingSession: () => void;
  clearActiveBooking: () => void;

  // Live slot status simulation (makes map feel alive)
  tickSimulatedLotActivity: () => void;

  // Driver Wallet & Alerts
  walletBalance: number;
  walletTxns: WalletTransaction[];
  topUpWallet: (amount: number) => void;
  notifications: AppNotification[];
  markAllNotificationsRead: () => void;

  // Organizer Operations
  organizerEvents: OrganizerEvent[];
  createOrganizerEvent: (input: {
    name: string;
    date: string;
    time: string;
    locationName: string;
    pricePerHour: number;
  }) => string;
  saveCapturedZoneToEvent: (locationId: string, zone: ParkingZoneFloor) => void;
  toggleSlotBlocked: (locationId: string, zoneId: string, slotId: string) => void;

  // Mall Operations
  mallCameras: MallCamera[];
  addMallCamera: (cam: Omit<MallCamera, 'id' | 'lastPing' | 'detectedCars'>) => void;
  updateMallPricing: (locationId: string, pricePerHour: number, peakMultiplier: number) => void;

  // Government Operations (Driver-only visibility rule)
  trafficCams: TrafficSignalCam[];
  publishGovtZone: (input: {
    name: string;
    neighborhood: string;
    capacity: number;
    pricePerHour: number;
    openHours: string;
    coordinates: { x: number; y: number; lat: number; lng: number };
  }) => void;

  // Toasts
  toasts: ToastMessage[];
  pushToast: (toast: Omit<ToastMessage, 'id'>) => void;
  dismissToast: (id: string) => void;
}

const HOLD_DURATION_MS = 15 * 60 * 1000; // 15 minutes default

function recomputeAvailability(loc: ParkingLocation): ParkingLocation {
  let total = 0;
  let available = 0;
  for (const z of loc.zones) {
    total += z.slots.length;
    available += z.slots.filter((s) => s.status === 'available').length;
  }
  return { ...loc, totalSpots: total, availableSpots: available };
}

export const useParkViewStore = create<ParkViewState>((set, get) => ({
  hasSeenSplash: false,
  setHasSeenSplash: (seen) => set({ hasSeenSplash: seen }),

  role: null,
  userName: 'Aarav Sen',
  setSession: (role, userName) => set({ role, userName }),
  logout: () =>
    set({
      role: null,
      selectedSlotId: null,
      activeBooking: null,
    }),

  locations: KOLKATA_LOCATIONS.map(recomputeAvailability),
  userLocation: { lat: 22.5515, lng: 88.3532 },
  locationSource: 'default',
  setUserLocation: (userLocation, locationSource) =>
    set({ userLocation, locationSource }),
  searchQuery: '',
  setSearchQuery: (searchQuery) => set({ searchQuery }),
  activeCategory: 'all',
  setActiveCategory: (activeCategory) => set({ activeCategory }),

  selectedLocationId: null,
  selectedZoneId: null,
  selectedSlotId: null,
  selectSlot: (locationId, zoneId, slotId) =>
    set({
      selectedLocationId: locationId,
      selectedZoneId: zoneId,
      selectedSlotId: slotId,
    }),

  activeBooking: null,
  bookingHistory: [],
  holdSpeedMultiplier: 1,
  setHoldSpeedMultiplier: (holdSpeedMultiplier) => set({ holdSpeedMultiplier }),

  startBookingPayment: (locationId, zoneId, slotId) => {
    const loc = get().locations.find((l) => l.id === locationId);
    const zone = loc?.zones.find((z) => z.id === zoneId);
    if (!loc || !zone) return;

    const slot = zone.slots.find((s) => s.id === slotId);
    const rate = slot?.pricePerHour ?? loc.pricePerHour;

    const booking: ActiveBooking = {
      id: `PV-${Math.floor(100000 + Math.random() * 900000)}`,
      locationId: loc.id,
      locationName: loc.name,
      zoneId: zone.id,
      zoneLabel: zone.label,
      slotId,
      ratePerHour: rate,
      minPrepaidAmount: rate * loc.minHours,
      paymentMethod: 'upi',
      phase: 'payment',
      createdAt: Date.now(),
      holdExpiresAt: Date.now() + HOLD_DURATION_MS,
    };

    set({ activeBooking: booking });
  },

  confirmMockPayment: (method) => {
    const { activeBooking, locations, holdSpeedMultiplier, pushToast } = get();
    if (!activeBooking) return;

    const now = Date.now();
    const effectiveDuration =
      holdSpeedMultiplier === 30 ? 30 * 1000 : HOLD_DURATION_MS;

    // Mark slot as held in mock state until driver arrives or hold expires
    const updatedLocations = locations.map((loc) => {
      if (loc.id !== activeBooking.locationId) return loc;
      const zones = loc.zones.map((z) => {
        if (z.id !== activeBooking.zoneId) return z;
        return {
          ...z,
          slots: z.slots.map((s) =>
            s.id === activeBooking.slotId ? { ...s, status: 'held' as const } : s
          ),
        };
      });
      return recomputeAvailability({ ...loc, zones });
    });

    set({
      locations: updatedLocations,
      activeBooking: {
        ...activeBooking,
        paymentMethod: method,
        phase: 'holding',
        createdAt: now,
        holdExpiresAt: now + effectiveDuration,
      },
    });

    pushToast({
      title: `Slot ${activeBooking.slotId} held for you`,
      description: `Arrive within ${holdSpeedMultiplier === 30 ? '30s (demo)' : '15:00'} to lock in your bay.`,
      tone: 'success',
    });
  },

  markDriverArrived: () => {
    const { activeBooking, locations, pushToast } = get();
    if (!activeBooking) return;

    const updatedLocations = locations.map((loc) => {
      if (loc.id !== activeBooking.locationId) return loc;
      const zones = loc.zones.map((z) => {
        if (z.id !== activeBooking.zoneId) return z;
        return {
          ...z,
          slots: z.slots.map((s) =>
            s.id === activeBooking.slotId ? { ...s, status: 'taken' as const } : s
          ),
        };
      });
      return recomputeAvailability({ ...loc, zones });
    });

    set({
      locations: updatedLocations,
      activeBooking: {
        ...activeBooking,
        phase: 'active',
        arrivedAt: Date.now(),
      },
    });

    pushToast({
      title: 'Check-in confirmed',
      description: `Barrier raised for ${activeBooking.slotId}. Minimum 1 hr already covered.`,
      tone: 'info',
    });
  },

  expireCurrentHold: () => {
    const { activeBooking, locations, pushToast } = get();
    if (!activeBooking || activeBooking.phase !== 'holding') return;

    const updatedLocations = locations.map((loc) => {
      if (loc.id !== activeBooking.locationId) return loc;
      const zones = loc.zones.map((z) => {
        if (z.id !== activeBooking.zoneId) return z;
        return {
          ...z,
          slots: z.slots.map((s) =>
            s.id === activeBooking.slotId ? { ...s, status: 'available' as const } : s
          ),
        };
      });
      return recomputeAvailability({ ...loc, zones });
    });

    set({
      locations: updatedLocations,
      activeBooking: {
        ...activeBooking,
        phase: 'expired',
      },
    });

    pushToast({
      title: `Hold expired for ${activeBooking.slotId}`,
      description: 'The spot has been released back to nearby drivers.',
      tone: 'warning',
    });
  },

  completeParkingSession: () => {
    const { activeBooking, locations, bookingHistory, pushToast } = get();
    if (!activeBooking) return;

    const updatedLocations = locations.map((loc) => {
      if (loc.id !== activeBooking.locationId) return loc;
      const zones = loc.zones.map((z) => {
        if (z.id !== activeBooking.zoneId) return z;
        return {
          ...z,
          slots: z.slots.map((s) =>
            s.id === activeBooking.slotId ? { ...s, status: 'available' as const } : s
          ),
        };
      });
      return recomputeAvailability({ ...loc, zones });
    });

    const completed: ActiveBooking = {
      ...activeBooking,
      phase: 'completed',
      exitedAt: Date.now(),
    };

    set({
      locations: updatedLocations,
      activeBooking: completed,
      bookingHistory: [completed, ...bookingHistory],
    });

    pushToast({
      title: 'Exit complete — Spot released',
      description: `Thank you for parking at ${activeBooking.locationName}.`,
      tone: 'success',
    });
  },

  clearActiveBooking: () => set({ activeBooking: null, selectedSlotId: null }),

  tickSimulatedLotActivity: () => {
    const { locations, activeBooking } = get();
    // Pick 1 random location and toggle 1 non-user slot to keep the map alive
    const locIdx = Math.floor(Math.random() * locations.length);
    const updated = locations.map((loc, idx) => {
      if (idx !== locIdx) return loc;
      const zoneIdx = Math.floor(Math.random() * loc.zones.length);
      const zones = loc.zones.map((z, zIdx) => {
        if (zIdx !== zoneIdx) return z;
        const candidates = z.slots.filter(
          (s) =>
            s.status !== 'blocked' &&
            !(
              activeBooking &&
              activeBooking.locationId === loc.id &&
              activeBooking.slotId === s.id
            )
        );
        if (candidates.length === 0) return z;
        const pick = candidates[Math.floor(Math.random() * candidates.length)];
        const nextStatus: 'available' | 'held' | 'taken' =
          pick.status === 'available'
            ? Math.random() > 0.4
              ? 'held'
              : 'taken'
            : 'available';

        return {
          ...z,
          slots: z.slots.map((s) =>
            s.id === pick.id ? { ...s, status: nextStatus } : s
          ),
        };
      });
      return recomputeAvailability({ ...loc, zones });
    });

    set({ locations: updated });
  },

  walletBalance: 840,
  walletTxns: INITIAL_WALLET_TXNS,
  topUpWallet: (amount) => {
    const { pushToast } = get();
    set((s) => ({
      walletBalance: s.walletBalance + amount,
      walletTxns: [
        {
          id: `txn-${Date.now()}`,
          title: 'UPI Wallet Top-up',
          subtitle: 'Instant Simulated Credit',
          amount,
          type: 'credit',
          timestamp: 'Just now',
        },
        ...s.walletTxns,
      ],
    }));
    pushToast({
      title: `Added ₹${amount} to Wallet`,
      tone: 'success',
    });
  },

  notifications: INITIAL_NOTIFICATIONS,
  markAllNotificationsRead: () =>
    set((s) => ({
      notifications: s.notifications.map((n) => ({ ...n, unread: false })),
    })),

  organizerEvents: INITIAL_ORGANIZER_EVENTS,
  createOrganizerEvent: ({ name, date, time, locationName, pricePerHour }) => {
    const locId = `evt-loc-${Date.now().toString().slice(-5)}`;
    const newLoc: ParkingLocation = recomputeAvailability({
      id: locId,
      name,
      subtitle: 'Organizer Pop-up Event Lot',
      category: 'event',
      neighborhood: locationName,
      address: `${locationName}, Kolkata`,
      distanceKm: 3.1,
      walkMinutes: 3,
      walkDestination: `${name} Main Gate`,
      pricePerHour,
      minHours: 1,
      rating: 4.7,
      totalSpots: 24,
      availableSpots: 24,
      visibleTo: 'all',
      coordinates: { x: 64, y: 62, lat: 22.5419, lng: 88.3672 },
      openHours: time,
      eventDate: `${date} • ${time}`,
      features: ['Pop-up Event Grid', 'Marshals On-Site'],
      imageGradient: 'from-orange-950 via-amber-900 to-stone-900',
      zones: [
        {
          id: `${locId}-z1`,
          label: 'Captured Turf — Zone A',
          shortLabel: 'Zone A',
          rows: 4,
          cols: 6,
          aisleAfterRows: [1],
          entryLabel: 'Event Gate 1 IN',
          exitLabel: 'Service Exit OUT',
          slots: Array.from({ length: 24 }, (_, idx) => {
            const r = Math.floor(idx / 6);
            const c = idx % 6;
            return {
              id: `${String.fromCharCode(65 + r)}${(c + 1).toString().padStart(2, '0')}`,
              zoneId: `${locId}-z1`,
              row: r,
              col: c,
              status: 'available' as const,
              size: 'standard' as const,
            };
          }),
        },
      ],
    });

    const newEvent: OrganizerEvent = {
      id: `evt-${Date.now().toString().slice(-5)}`,
      name,
      date,
      time,
      locationName,
      locationId: locId,
      pricePerHour,
      spotsCreated: 24,
      bookedCount: 0,
      earningsToday: 0,
      status: 'upcoming',
    };

    set((s) => ({
      locations: [newLoc, ...s.locations],
      organizerEvents: [newEvent, ...s.organizerEvents],
    }));

    get().pushToast({
      title: `Event "${name}" created`,
      description: 'Now capture your parking area to customize the slot grid.',
      tone: 'success',
    });

    return locId;
  },

  saveCapturedZoneToEvent: (locationId, zone) => {
    set((s) => ({
      locations: s.locations.map((loc) =>
        loc.id === locationId
          ? recomputeAvailability({ ...loc, zones: [zone] })
          : loc
      ),
      organizerEvents: s.organizerEvents.map((ev) =>
        ev.locationId === locationId
          ? { ...ev, spotsCreated: zone.slots.length }
          : ev
      ),
    }));
    get().pushToast({
      title: 'Space Capture Layout Saved',
      description: `${zone.slots.length} bays published to the Driver SlotMap.`,
      tone: 'success',
    });
  },

  toggleSlotBlocked: (locationId, zoneId, slotId) => {
    set((s) => ({
      locations: s.locations.map((loc) => {
        if (loc.id !== locationId) return loc;
        const zones = loc.zones.map((z) => {
          if (z.id !== zoneId) return z;
          return {
            ...z,
            slots: z.slots.map((slot) =>
              slot.id === slotId
                ? {
                    ...slot,
                    status:
                      slot.status === 'blocked'
                        ? ('available' as const)
                        : ('blocked' as const),
                  }
                : slot
            ),
          };
        });
        return recomputeAvailability({ ...loc, zones });
      }),
    }));
  },

  mallCameras: INITIAL_MALL_CAMERAS,
  addMallCamera: (cam) => {
    set((s) => ({
      mallCameras: [
        {
          ...cam,
          id: `cam-${Date.now().toString().slice(-4)}`,
          detectedCars: Math.floor(Math.random() * cam.totalBays * 0.6),
          lastPing: 'Just connected',
        },
        ...s.mallCameras,
      ],
    }));
    get().pushToast({
      title: `Camera "${cam.name}" connected`,
      description: 'Simulated RTSP stream active with bay detection.',
      tone: 'success',
    });
  },

  updateMallPricing: (locationId, pricePerHour, peakMultiplier) => {
    set((s) => ({
      locations: s.locations.map((l) =>
        l.id === locationId ? { ...l, pricePerHour, peakMultiplier } : l
      ),
    }));
    get().pushToast({
      title: 'Mall pricing updated',
      description: `Base ₹${pricePerHour}/hr • Peak ${peakMultiplier}x applied.`,
      tone: 'success',
    });
  },

  trafficCams: INITIAL_TRAFFIC_CAMS,
  publishGovtZone: ({
    name,
    neighborhood,
    capacity,
    pricePerHour,
    openHours,
    coordinates,
  }) => {
    const id = `govt-${Date.now().toString().slice(-5)}`;
    const cols = Math.min(8, Math.max(4, Math.ceil(capacity / 2)));
    const rows = Math.ceil(capacity / cols);
    const slots = Array.from({ length: capacity }, (_, idx) => {
      const r = Math.floor(idx / cols);
      const c = idx % cols;
      return {
        id: `G-${String.fromCharCode(65 + r)}${(c + 1).toString().padStart(2, '0')}`,
        zoneId: `${id}-z1`,
        row: r,
        col: c,
        status: 'available' as const,
        size: 'standard' as const,
      };
    });

    const newGovtLoc: ParkingLocation = recomputeAvailability({
      id,
      name,
      subtitle: 'Kolkata Traffic Authority Regulated Zone',
      category: 'govt',
      neighborhood,
      address: `${neighborhood}, Kolkata`,
      distanceKm: 1.5,
      walkMinutes: 2,
      walkDestination: neighborhood,
      pricePerHour,
      minHours: 1,
      rating: 4.5,
      totalSpots: capacity,
      availableSpots: capacity,
      visibleTo: 'drivers_only',
      coordinates,
      openHours,
      features: ['Traffic Authority Verified', 'Signal CCTV Monitored', 'Drivers Only'],
      imageGradient: 'from-slate-900 via-slate-800 to-amber-950',
      zones: [
        {
          id: `${id}-z1`,
          label: `${neighborhood} — Roadside Curb Strip`,
          shortLabel: 'Curb A',
          rows,
          cols,
          aisleAfterRows: [0],
          entryLabel: 'Main Approach',
          exitLabel: 'Signal Exit',
          slots,
        },
      ],
    });

    set((s) => ({
      locations: [newGovtLoc, ...s.locations],
    }));

    get().pushToast({
      title: `Published Govt Zone: ${name}`,
      description: 'Rule enforced: Visible to Drivers only.',
      tone: 'success',
    });
  },

  toasts: [],
  pushToast: (toast) => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    set((s) => ({ toasts: [...s.toasts, { ...toast, id }] }));
    setTimeout(() => {
      get().dismissToast(id);
    }, 4200);
  },
  dismissToast: (id) =>
    set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),
}));
