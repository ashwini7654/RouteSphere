export type ShipmentStatus =
  | 'CREATED'
  | 'STAGED'
  | 'IN_TRANSIT'
  | 'DELAYED'
  | 'DELIVERED';

export interface GpsMarker {
  vehicleId: string;
  driverName: string;
  shipmentId: string;
  lat: number;
  lng: number;
  speedKmh: number;
  heading: string;
  lastPing: string;
  status: 'ON_TIME' | 'DELAYED' | 'IDLE';
  mapX: number; // percentage 0-100 for simulated map canvas
  mapY: number; // percentage 0-100 for simulated map canvas
}

export interface DispatchShipment {
  id: string;
  trackingId: string;
  customer: string;
  origin: string;
  destination: string;
  assignedDriver: string;
  vehicleId: string;
  routeCode: string;
  status: ShipmentStatus;
  eta: string;
  priority: 'STANDARD' | 'EXPRESS' | 'COLD_CHAIN';
}

export interface DriverStop {
  id: string;
  sequence: number;
  shipmentId: string;
  trackingId: string;
  facilityOrCustomer: string;
  address: string;
  window: string;
  status: 'PENDING' | 'ARRIVED' | 'DELIVERED';
  packages: number;
}

export interface WarehouseQueueItem {
  id: string;
  shipmentId: string;
  trackingId: string;
  direction: 'INBOUND' | 'OUTBOUND';
  dockBay: string;
  carrierOrVehicle: string;
  stagingStatus: 'AWAITING_CHECK' | 'INSPECTED' | 'STAGED' | 'DISPATCHED';
  weightKg: number;
  scheduledAt: string;
}

export interface TrackingTimelineEvent {
  id: string;
  timestamp: string;
  location: string;
  status: string;
  detail: string;
  completed: boolean;
}

export interface TrackedShipment {
  trackingId: string;
  shipmentId: string;
  status: ShipmentStatus;
  eta: string;
  origin: string;
  destination: string;
  currentLocation: string;
  carrierVehicle: string;
  timeline: TrackingTimelineEvent[];
}

export interface FleetVehicle {
  id: string;
  plateNumber: string;
  type: 'VAN' | 'BOX_TRUCK' | 'REFRIGERATED';
  assignedDriver: string;
  capacityKg: number;
  currentLoadKg: number;
  maintenanceStatus: 'HEALTHY' | 'DUE_SOON' | 'IN_SERVICE';
  nextServiceDate: string;
  telemetryState: 'ONLINE' | 'OFFLINE';
}

export const SIMULATED_GPS_MARKERS: GpsMarker[] = [
  {
    vehicleId: 'VEH-204',
    driverName: 'Elena Vance',
    shipmentId: 'SHP-1042',
    lat: 37.7749,
    lng: -122.4194,
    speedKmh: 62,
    heading: 'NE',
    lastPing: '12s ago',
    status: 'ON_TIME',
    mapX: 28,
    mapY: 36,
  },
  {
    vehicleId: 'VEH-311',
    driverName: 'Marcus Chen',
    shipmentId: 'SHP-1045',
    lat: 37.8044,
    lng: -122.2712,
    speedKmh: 18,
    heading: 'E',
    lastPing: '24s ago',
    status: 'DELAYED',
    mapX: 64,
    mapY: 28,
  },
  {
    vehicleId: 'VEH-109',
    driverName: 'Priya Nair',
    shipmentId: 'SHP-1048',
    lat: 37.6879,
    lng: -122.4702,
    speedKmh: 54,
    heading: 'S',
    lastPing: '8s ago',
    status: 'ON_TIME',
    mapX: 42,
    mapY: 70,
  },
  {
    vehicleId: 'VEH-402',
    driverName: 'Unassigned',
    shipmentId: '—',
    lat: 37.7599,
    lng: -122.4148,
    speedKmh: 0,
    heading: '—',
    lastPing: '3m ago',
    status: 'IDLE',
    mapX: 78,
    mapY: 62,
  },
];

export const INITIAL_DISPATCH_SHIPMENTS: DispatchShipment[] = [
  {
    id: 'SHP-1042',
    trackingId: 'TRK-90421',
    customer: 'Northstar Medical',
    origin: 'WH-NORTH-01 (Oakland)',
    destination: 'SF General Depot',
    assignedDriver: 'Elena Vance',
    vehicleId: 'VEH-204',
    routeCode: 'RT-BAY-04',
    status: 'IN_TRANSIT',
    eta: '14:25 UTC',
    priority: 'COLD_CHAIN',
  },
  {
    id: 'SHP-1045',
    trackingId: 'TRK-90425',
    customer: 'Pacific Retail Group',
    origin: 'WH-NORTH-01 (Oakland)',
    destination: 'Walnut Creek Hub',
    assignedDriver: 'Marcus Chen',
    vehicleId: 'VEH-311',
    routeCode: 'RT-EAST-02',
    status: 'DELAYED',
    eta: '15:10 UTC (+25m)',
    priority: 'EXPRESS',
  },
  {
    id: 'SHP-1048',
    trackingId: 'TRK-90430',
    customer: 'Apex Hardware',
    origin: 'WH-SOUTH-03 (San Jose)',
    destination: 'Daly City Annex',
    assignedDriver: 'Priya Nair',
    vehicleId: 'VEH-109',
    routeCode: 'RT-PEN-01',
    status: 'IN_TRANSIT',
    eta: '14:50 UTC',
    priority: 'STANDARD',
  },
  {
    id: 'SHP-1051',
    trackingId: 'TRK-90438',
    customer: 'Verde Organics',
    origin: 'WH-NORTH-01 (Oakland)',
    destination: 'Berkeley Market',
    assignedDriver: 'Unassigned',
    vehicleId: '—',
    routeCode: 'PENDING',
    status: 'STAGED',
    eta: '16:30 UTC',
    priority: 'COLD_CHAIN',
  },
  {
    id: 'SHP-1039',
    trackingId: 'TRK-90410',
    customer: 'Civic Labs',
    origin: 'WH-SOUTH-03 (San Jose)',
    destination: 'Palo Alto Campus',
    assignedDriver: 'Elena Vance',
    vehicleId: 'VEH-204',
    routeCode: 'RT-PEN-03',
    status: 'DELIVERED',
    eta: 'Delivered 11:40 UTC',
    priority: 'STANDARD',
  },
];

export const INITIAL_DRIVER_STOPS: DriverStop[] = [
  {
    id: 'STP-01',
    sequence: 1,
    shipmentId: 'SHP-1039',
    trackingId: 'TRK-90410',
    facilityOrCustomer: 'Civic Labs — Receiving Bay B',
    address: '410 Page Mill Rd, Palo Alto, CA',
    window: '11:00 – 12:00 UTC',
    status: 'DELIVERED',
    packages: 6,
  },
  {
    id: 'STP-02',
    sequence: 2,
    shipmentId: 'SHP-1042',
    trackingId: 'TRK-90421',
    facilityOrCustomer: 'Northstar Medical — Cold Dock',
    address: '1001 Potrero Ave, San Francisco, CA',
    window: '14:00 – 14:45 UTC',
    status: 'ARRIVED',
    packages: 12,
  },
  {
    id: 'STP-03',
    sequence: 3,
    shipmentId: 'SHP-1049',
    trackingId: 'TRK-90433',
    facilityOrCustomer: 'Bayfront Pharmacy',
    address: '240 Embarcadero, San Francisco, CA',
    window: '15:15 – 16:00 UTC',
    status: 'PENDING',
    packages: 4,
  },
];

export const INITIAL_WAREHOUSE_QUEUE: WarehouseQueueItem[] = [
  {
    id: 'WHQ-01',
    shipmentId: 'SHP-1051',
    trackingId: 'TRK-90438',
    direction: 'OUTBOUND',
    dockBay: 'BAY-04',
    carrierOrVehicle: 'VEH-402 (Pending)',
    stagingStatus: 'STAGED',
    weightKg: 420,
    scheduledAt: '15:30 UTC',
  },
  {
    id: 'WHQ-02',
    shipmentId: 'SHP-1054',
    trackingId: 'TRK-90444',
    direction: 'INBOUND',
    dockBay: 'BAY-01',
    carrierOrVehicle: 'Linehaul-77',
    stagingStatus: 'AWAITING_CHECK',
    weightKg: 1180,
    scheduledAt: '14:40 UTC',
  },
  {
    id: 'WHQ-03',
    shipmentId: 'SHP-1056',
    trackingId: 'TRK-90449',
    direction: 'OUTBOUND',
    dockBay: 'BAY-07',
    carrierOrVehicle: 'VEH-109',
    stagingStatus: 'INSPECTED',
    weightKg: 310,
    scheduledAt: '16:00 UTC',
  },
];

export const TRACKED_SHIPMENTS_BY_ID: Record<string, TrackedShipment> = {
  'TRK-90421': {
    trackingId: 'TRK-90421',
    shipmentId: 'SHP-1042',
    status: 'IN_TRANSIT',
    eta: 'Today, 14:25 UTC',
    origin: 'Oakland Fulfillment Hub (WH-NORTH-01)',
    destination: 'SF General Depot, San Francisco, CA',
    currentLocation: 'I-80 Westbound near Bay Bridge',
    carrierVehicle: 'VEH-204 (Elena Vance)',
    timeline: [
      {
        id: 'TL-1',
        timestamp: '10:15 UTC',
        location: 'WH-NORTH-01 (Oakland)',
        status: 'Order Created & Manifested',
        detail: '12 cold-chain crates verified and sealed.',
        completed: true,
      },
      {
        id: 'TL-2',
        timestamp: '12:05 UTC',
        location: 'WH-NORTH-01 Bay 02',
        status: 'Staged & Loaded',
        detail: 'Loaded onto refrigerated unit VEH-204.',
        completed: true,
      },
      {
        id: 'TL-3',
        timestamp: '13:40 UTC',
        location: 'I-80 Westbound',
        status: 'In Transit',
        detail: 'GPS telemetry nominal (62 km/h, 2.4°C cargo temp).',
        completed: true,
      },
      {
        id: 'TL-4',
        timestamp: 'Est. 14:25 UTC',
        location: 'SF General Depot',
        status: 'Out for Final Delivery',
        detail: 'Awaiting proof of delivery signature.',
        completed: false,
      },
    ],
  },
  'TRK-90425': {
    trackingId: 'TRK-90425',
    shipmentId: 'SHP-1045',
    status: 'DELAYED',
    eta: 'Today, 15:10 UTC (+25m delay)',
    origin: 'Oakland Fulfillment Hub (WH-NORTH-01)',
    destination: 'Walnut Creek Hub, CA',
    currentLocation: 'SR-24 Eastbound (Caldecott Approach)',
    carrierVehicle: 'VEH-311 (Marcus Chen)',
    timeline: [
      {
        id: 'TL-1',
        timestamp: '11:00 UTC',
        location: 'WH-NORTH-01 (Oakland)',
        status: 'Order Created & Manifested',
        detail: 'Express pallet manifest confirmed.',
        completed: true,
      },
      {
        id: 'TL-2',
        timestamp: '12:50 UTC',
        location: 'SR-24 Eastbound',
        status: 'Traffic Delay Detected',
        detail: 'Speed dropped to 18 km/h; ETA recalculated (+25m).',
        completed: true,
      },
      {
        id: 'TL-3',
        timestamp: 'Est. 15:10 UTC',
        location: 'Walnut Creek Hub',
        status: 'Scheduled Arrival',
        detail: 'Dispatcher notified of revised window.',
        completed: false,
      },
    ],
  },
};

export const INITIAL_FLEET_VEHICLES: FleetVehicle[] = [
  {
    id: 'VEH-204',
    plateNumber: '8RS-2049',
    type: 'REFRIGERATED',
    assignedDriver: 'Elena Vance',
    capacityKg: 2500,
    currentLoadKg: 1850,
    maintenanceStatus: 'HEALTHY',
    nextServiceDate: '2027-02-14',
    telemetryState: 'ONLINE',
  },
  {
    id: 'VEH-311',
    plateNumber: '8RS-3112',
    type: 'BOX_TRUCK',
    assignedDriver: 'Marcus Chen',
    capacityKg: 4500,
    currentLoadKg: 3900,
    maintenanceStatus: 'DUE_SOON',
    nextServiceDate: '2027-01-05',
    telemetryState: 'ONLINE',
  },
  {
    id: 'VEH-109',
    plateNumber: '8RS-1094',
    type: 'VAN',
    assignedDriver: 'Priya Nair',
    capacityKg: 1400,
    currentLoadKg: 920,
    maintenanceStatus: 'HEALTHY',
    nextServiceDate: '2027-03-01',
    telemetryState: 'ONLINE',
  },
  {
    id: 'VEH-402',
    plateNumber: '8RS-4021',
    type: 'BOX_TRUCK',
    assignedDriver: 'Unassigned',
    capacityKg: 4500,
    currentLoadKg: 0,
    maintenanceStatus: 'IN_SERVICE',
    nextServiceDate: '2026-12-29',
    telemetryState: 'OFFLINE',
  },
];
