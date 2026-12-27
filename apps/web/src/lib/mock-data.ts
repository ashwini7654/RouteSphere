export type ShipmentStatus =
  | 'CREATED'
  | 'STAGED'
  | 'IN_TRANSIT'
  | 'OUT_FOR_DELIVERY'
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


export interface CustomerMilestone {
  label: 'Created' | 'Picked Up' | 'In Transit' | 'Out for Delivery' | 'Delivered';
  timestamp: string;
  locationZone: string;
  completed: boolean;
}

export interface CustomerShipmentDetail {
  id: string;
  trackingId: string;
  customerEmail: string;
  title: string;
  status: 'IN_TRANSIT' | 'OUT_FOR_DELIVERY' | 'DELAYED' | 'DELIVERED';
  arrivingToday: boolean;
  eta: string;
  originHub: string;
  approximateZone: string;
  destinationAddress: string;
  weightKg: number;
  dimensionsCm: string;
  deliveryInstructions: string;
  podBadge?: string;
  routeProgressPct: number;
  partner: {
    name: string;
    initials: string;
    vehicleType: string;
    maskedPlate: string;
    rating: number;
    maskedPhone: string;
    status: string;
  };
  milestones: CustomerMilestone[];
}

export const CUSTOMER_SHIPMENTS: CustomerShipmentDetail[] = [
  {
    id: 'SHP-1042',
    trackingId: 'TRK-90421',
    customerEmail: 'customer@routesphere.local',
    title: 'Cold-Chain Medical Supply Crate',
    status: 'OUT_FOR_DELIVERY',
    arrivingToday: true,
    eta: 'Today, 14:25 UTC',
    originHub: 'Oakland Fulfillment Hub (WH-NORTH-01)',
    approximateZone: 'San Francisco — SOMA / Potrero Zone (Approx.)',
    destinationAddress: '1001 Potrero Ave, San Francisco, CA',
    weightKg: 48.5,
    dimensionsCm: '60 × 45 × 40 cm',
    deliveryInstructions: 'Deliver to Receiving Bay B; cold-chain seal required.',
    routeProgressPct: 78,
    partner: {
      name: 'Elena Vance',
      initials: 'EV',
      vehicleType: 'Refrigerated Sprinter',
      maskedPlate: '8RS-***9',
      rating: 4.9,
      maskedPhone: '+1 (555) ***-0142',
      status: 'En route to your delivery zone',
    },
    milestones: [
      { label: 'Created', timestamp: '10:15 UTC', locationZone: 'Oakland Hub', completed: true },
      { label: 'Picked Up', timestamp: '12:05 UTC', locationZone: 'WH-NORTH-01 Bay 02', completed: true },
      { label: 'In Transit', timestamp: '13:10 UTC', locationZone: 'Bay Bridge Corridor', completed: true },
      { label: 'Out for Delivery', timestamp: '13:55 UTC', locationZone: 'SF Potrero Zone', completed: true },
      { label: 'Delivered', timestamp: 'Est. 14:25 UTC', locationZone: '1001 Potrero Ave', completed: false },
    ],
  },
  {
    id: 'SHP-1045',
    trackingId: 'TRK-90425',
    customerEmail: 'customer@routesphere.local',
    title: 'Express Retail Replenishment',
    status: 'DELAYED',
    arrivingToday: true,
    eta: 'Today, 15:10 UTC (+25m)',
    originHub: 'Oakland Fulfillment Hub (WH-NORTH-01)',
    approximateZone: 'East Bay — SR-24 Corridor (Approx.)',
    destinationAddress: '1200 Mt Diablo Blvd, Walnut Creek, CA',
    weightKg: 112.0,
    dimensionsCm: '120 × 80 × 70 cm',
    deliveryInstructions: 'Call dock coordinator 10 minutes prior to arrival.',
    routeProgressPct: 52,
    partner: {
      name: 'Marcus Chen',
      initials: 'MC',
      vehicleType: 'Box Truck 16ft',
      maskedPlate: '8RS-***2',
      rating: 4.8,
      maskedPhone: '+1 (555) ***-0188',
      status: 'Delayed in East Bay corridor traffic',
    },
    milestones: [
      { label: 'Created', timestamp: '11:00 UTC', locationZone: 'Oakland Hub', completed: true },
      { label: 'Picked Up', timestamp: '12:15 UTC', locationZone: 'WH-NORTH-01 Bay 05', completed: true },
      { label: 'In Transit', timestamp: '12:50 UTC', locationZone: 'East Bay Corridor', completed: true },
      { label: 'Out for Delivery', timestamp: 'Pending', locationZone: 'Walnut Creek Zone', completed: false },
      { label: 'Delivered', timestamp: 'Est. 15:10 UTC', locationZone: 'Walnut Creek Hub', completed: false },
    ],
  },
  {
    id: 'SHP-1039',
    trackingId: 'TRK-90410',
    customerEmail: 'customer@routesphere.local',
    title: 'Lab Diagnostics Kit',
    status: 'DELIVERED',
    arrivingToday: false,
    eta: 'Delivered 11:40 UTC',
    originHub: 'San Jose Hub (WH-SOUTH-03)',
    approximateZone: 'Palo Alto Campus (Delivered)',
    destinationAddress: '410 Page Mill Rd, Palo Alto, CA',
    weightKg: 14.2,
    dimensionsCm: '40 × 30 × 25 cm',
    deliveryInstructions: 'Front desk signature required.',
    podBadge: 'Signed by Jordan Lee • Code SIG-4821 • Condition: INTACT',
    routeProgressPct: 100,
    partner: {
      name: 'Priya Nair',
      initials: 'PN',
      vehicleType: 'Cargo Van',
      maskedPlate: '8RS-***4',
      rating: 5.0,
      maskedPhone: '+1 (555) ***-0164',
      status: 'Delivery completed',
    },
    milestones: [
      { label: 'Created', timestamp: '08:00 UTC', locationZone: 'San Jose Hub', completed: true },
      { label: 'Picked Up', timestamp: '09:15 UTC', locationZone: 'WH-SOUTH-03', completed: true },
      { label: 'In Transit', timestamp: '10:20 UTC', locationZone: 'US-101 Northbound', completed: true },
      { label: 'Out for Delivery', timestamp: '11:05 UTC', locationZone: 'Palo Alto Zone', completed: true },
      { label: 'Delivered', timestamp: '11:40 UTC', locationZone: '410 Page Mill Rd', completed: true },
    ],
  },
];
