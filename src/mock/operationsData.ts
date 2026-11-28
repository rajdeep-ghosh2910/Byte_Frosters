export interface OrganizerEvent {
  id: string;
  name: string;
  date: string;
  time: string;
  locationName: string;
  locationId: string;
  pricePerHour: number;
  spotsCreated: number;
  bookedCount: number;
  earningsToday: number;
  status: 'live' | 'upcoming';
}

export interface MallCamera {
  id: string;
  name: string;
  zoneLabel: string;
  rtspUrl: string;
  status: 'online' | 'syncing' | 'offline';
  detectedCars: number;
  totalBays: number;
  lastPing: string;
}

export interface TrafficSignalCam {
  id: string;
  junction: string;
  corridor: string;
  rtspRef: string;
  status: 'online' | 'maintenance';
  curbCandidateLabel: string;
  estimatedCurbCapacity: number;
  coordinates: { x: number; y: number; lat: number; lng: number };
}

export interface WalletTransaction {
  id: string;
  title: string;
  subtitle: string;
  amount: number;
  type: 'debit' | 'credit';
  timestamp: string;
}

export interface AppNotification {
  id: string;
  title: string;
  body: string;
  time: string;
  unread: boolean;
  category: 'hold' | 'receipt' | 'system';
}

/**
 * Isolated mock operational data for Organizer, Mall, Government, and Driver tabs.
 * // BACKEND LATER: Replace with role-scoped API endpoints.
 */
export const INITIAL_ORGANIZER_EVENTS: OrganizerEvent[] = [
  {
    id: 'evt-navratri',
    name: 'Milan Mela Dandiya & Navratri',
    date: 'Tonight',
    time: '06:30 PM – 01:30 AM',
    locationName: 'Biswa Bangla Mela Prangan, EM Bypass',
    locationId: 'navratri-milan-mela',
    pricePerHour: 80,
    spotsCreated: 36,
    bookedCount: 22,
    earningsToday: 14240,
    status: 'live',
  },
  {
    id: 'evt-nicco',
    name: 'Nicco Park Live Concert',
    date: 'Sat, Nov 28',
    time: '07:00 PM – 11:30 PM',
    locationName: 'Salt Lake Sector IV Grounds',
    locationId: 'nicco-park-concert',
    pricePerHour: 70,
    spotsCreated: 24,
    bookedCount: 13,
    earningsToday: 5460,
    status: 'upcoming',
  },
];

export const INITIAL_MALL_CAMERAS: MallCamera[] = [
  {
    id: 'cam-q-b1-east',
    name: 'CAM-01 • B1 Atrium East',
    zoneLabel: 'Level B1 — Luxury Atrium Wing',
    rtspUrl: 'rtsp://192.168.14.101:554/stream1',
    status: 'online',
    detectedCars: 11,
    totalBays: 24,
    lastPing: '2s ago',
  },
  {
    id: 'cam-q-b2-cine',
    name: 'CAM-02 • B2 Cineplex Ramp',
    zoneLabel: 'Level B2 — Cineplex & Dining',
    rtspUrl: 'rtsp://192.168.14.102:554/stream1',
    status: 'online',
    detectedCars: 8,
    totalBays: 24,
    lastPing: '4s ago',
  },
  {
    id: 'cam-q-gate',
    name: 'CAM-03 • Syed Amir Ali Gate',
    zoneLabel: 'Entry Boom Barrier',
    rtspUrl: 'rtsp://192.168.14.108:554/anpr',
    status: 'syncing',
    detectedCars: 3,
    totalBays: 6,
    lastPing: '11s ago',
  },
];

export const INITIAL_TRAFFIC_CAMS: TrafficSignalCam[] = [
  {
    id: 'ktp-cam-parkst',
    junction: 'Park Street × Camac St Signal',
    corridor: 'Park Street Corridor',
    rtspRef: 'KTP-SIG-042',
    status: 'online',
    curbCandidateLabel: 'Allen Park North Curb (110m clear)',
    estimatedCurbCapacity: 16,
    coordinates: { x: 38, y: 38, lat: 22.5527, lng: 88.3526 },
  },
  {
    id: 'ktp-cam-esplanade',
    junction: 'Esplanade Metro Crossing',
    corridor: 'J.L. Nehru Rd',
    rtspRef: 'KTP-SIG-019',
    status: 'online',
    curbCandidateLabel: 'Maidan Edge Strip A (130m clear)',
    estimatedCurbCapacity: 18,
    coordinates: { x: 26, y: 31, lat: 22.5646, lng: 88.3516 },
  },
  {
    id: 'ktp-cam-gariahat',
    junction: 'Gariahat Flyover North',
    corridor: 'Rashbehari Ave',
    rtspRef: 'KTP-SIG-088',
    status: 'online',
    curbCandidateLabel: 'Ballygunge Market Service Curb (95m clear)',
    estimatedCurbCapacity: 14,
    coordinates: { x: 56, y: 66, lat: 22.5186, lng: 88.3654 },
  },
];

export const INITIAL_WALLET_TXNS: WalletTransaction[] = [
  {
    id: 'txn-101',
    title: 'Quest Mall Multi-Level',
    subtitle: 'Slot A04 • 1h 35m stay (1h min + 35m)',
    amount: 95,
    type: 'debit',
    timestamp: 'Yesterday • 8:42 PM',
  },
  {
    id: 'txn-102',
    title: 'UPI Wallet Top-up',
    subtitle: 'aarav.sen@okaxis • Instant',
    amount: 500,
    type: 'credit',
    timestamp: 'Nov 24 • 11:15 AM',
  },
  {
    id: 'txn-103',
    title: 'Park Street — KMC Smart Bay',
    subtitle: 'Slot K-A03 • 1h 00m minimum',
    amount: 40,
    type: 'debit',
    timestamp: 'Nov 22 • 6:10 PM',
  },
];

export const INITIAL_NOTIFICATIONS: AppNotification[] = [
  {
    id: 'noti-1',
    title: 'Navratri Event Surge Notice',
    body: 'Milan Mela Gate 3 has 14 bays remaining tonight. Book ahead to lock your 15-min arrival window.',
    time: '12m ago',
    unread: true,
    category: 'system',
  },
  {
    id: 'noti-2',
    title: 'Exit Receipt • Quest Mall',
    body: 'Paid ₹95.00 total (₹60 minimum + ₹35 extra time). Bay A04 released.',
    time: 'Yesterday',
    unread: false,
    category: 'receipt',
  },
  {
    id: 'noti-3',
    title: 'Park Street Govt Zone Active',
    body: 'Flat ₹40/hr municipal rate available until 11:00 PM.',
    time: 'Nov 22',
    unread: false,
    category: 'hold',
  },
];
