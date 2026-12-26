import bcrypt from 'bcryptjs';
import { UserRole } from '@routesphere/shared';

export interface UserRecord {
  id: string;
  name: string;
  email: string;
  passwordHash: string;
  role: UserRole;
  createdAt: string;
}

export type ShipmentStatus =
  | 'CREATED'
  | 'STAGED'
  | 'IN_TRANSIT'
  | 'DELAYED'
  | 'DELIVERED'
  | 'CANCELLED';

export interface ShipmentRecord {
  id: string;
  trackingId: string;
  customerName: string;
  origin: string;
  destination: string;
  status: ShipmentStatus;
  priority: 'STANDARD' | 'EXPRESS' | 'COLD_CHAIN';
  weightKg: number;
  eta: string;
  createdAt: string;
  updatedAt: string;
}

export interface VehicleRecord {
  id: string;
  plateNumber: string;
  type: 'VAN' | 'BOX_TRUCK' | 'REFRIGERATED';
  capacityKg: number;
  status: 'AVAILABLE' | 'ON_ROUTE' | 'IN_SERVICE';
}

export interface DriverRecord {
  id: string;
  name: string;
  licenseNumber: string;
  phone: string;
  status: 'AVAILABLE' | 'ON_DUTY' | 'OFF_DUTY';
  assignedVehicleId: string | null;
}

export interface AssignmentRecord {
  id: string;
  shipmentId: string;
  driverId: string;
  vehicleId: string;
  status: 'ASSIGNED' | 'ACTIVE' | 'COMPLETED' | 'CANCELLED';
  assignedAt: string;
}

export interface RouteRecord {
  id: string;
  code: string;
  vehicleId: string;
  driverId: string;
  stops: string[];
  estimatedMinutes: number;
  status: 'PLANNED' | 'ACTIVE' | 'COMPLETED';
}

export interface TrackingEventRecord {
  id: string;
  shipmentId: string;
  vehicleId: string;
  lat: number;
  lng: number;
  speedKmh: number;
  recordedAt: string;
  statusNote: string;
}

export interface DeliveryProofRecord {
  id: string;
  shipmentId: string;
  driverId: string;
  recipientName: string;
  signatureCode: string;
  condition: 'INTACT' | 'MINOR_DAMAGE' | 'REFUSED';
  notes?: string;
  capturedAt: string;
}

export interface MaintenanceRecord {
  id: string;
  vehicleId: string;
  type: 'ROUTINE' | 'REPAIR' | 'INSPECTION';
  description: string;
  status: 'SCHEDULED' | 'IN_PROGRESS' | 'COMPLETED';
  scheduledDate: string;
}

export interface AiAuditMetadata {
  requestId: string;
  promptVersion: string;
  provider: string;
  model: string;
  mode: 'live' | 'mock-fallback';
  outcome: 'success' | 'fallback' | 'error';
  latencyMs: number;
  tokenEstimate: number;
  userRole: UserRole;
  timestamp: string;
}

export interface DataStore {
  users: UserRecord[];
  revokedRefreshTokens: Set<string>;
  shipments: ShipmentRecord[];
  vehicles: VehicleRecord[];
  drivers: DriverRecord[];
  assignments: AssignmentRecord[];
  routes: RouteRecord[];
  trackingEvents: TrackingEventRecord[];
  deliveryProofs: DeliveryProofRecord[];
  maintenanceRecords: MaintenanceRecord[];
  aiAuditLogs: AiAuditMetadata[];
}

const DEFAULT_DEMO_PASSWORD_HASH = bcrypt.hashSync('Password123!', 8);

function createSeedStore(): DataStore {
  return {
    users: [
      {
        id: 'USR-001',
        name: 'Alex Morgan',
        email: 'dispatcher@routesphere.local',
        passwordHash: DEFAULT_DEMO_PASSWORD_HASH,
        role: UserRole.DISPATCHER,
        createdAt: '2026-12-20T10:00:00.000Z',
      },
      {
        id: 'USR-002',
        name: 'Elena Vance',
        email: 'driver@routesphere.local',
        passwordHash: DEFAULT_DEMO_PASSWORD_HASH,
        role: UserRole.DRIVER,
        createdAt: '2026-12-20T10:00:00.000Z',
      },
      {
        id: 'USR-003',
        name: 'Sam Patel',
        email: 'admin@routesphere.local',
        passwordHash: DEFAULT_DEMO_PASSWORD_HASH,
        role: UserRole.FLEET_ADMIN,
        createdAt: '2026-12-20T10:00:00.000Z',
      },
      {
        id: 'USR-004',
        name: 'Jordan Lee',
        email: 'customer@routesphere.local',
        passwordHash: DEFAULT_DEMO_PASSWORD_HASH,
        role: UserRole.CUSTOMER,
        createdAt: '2026-12-20T10:00:00.000Z',
      },
    ],
    revokedRefreshTokens: new Set<string>(),
    shipments: [
      {
        id: 'SHP-1042',
        trackingId: 'TRK-90421',
        customerName: 'Northstar Medical',
        origin: 'WH-NORTH-01 (Oakland)',
        destination: 'SF General Depot',
        status: 'IN_TRANSIT',
        priority: 'COLD_CHAIN',
        weightKg: 480,
        eta: '2026-12-27T14:25:00.000Z',
        createdAt: '2026-12-27T10:15:00.000Z',
        updatedAt: '2026-12-27T13:40:00.000Z',
      },
      {
        id: 'SHP-1045',
        trackingId: 'TRK-90425',
        customerName: 'Pacific Retail Group',
        origin: 'WH-NORTH-01 (Oakland)',
        destination: 'Walnut Creek Hub',
        status: 'DELAYED',
        priority: 'EXPRESS',
        weightKg: 920,
        eta: '2026-12-27T15:10:00.000Z',
        createdAt: '2026-12-27T11:00:00.000Z',
        updatedAt: '2026-12-27T12:50:00.000Z',
      },
      {
        id: 'SHP-1051',
        trackingId: 'TRK-90438',
        customerName: 'Verde Organics',
        origin: 'WH-NORTH-01 (Oakland)',
        destination: 'Berkeley Market',
        status: 'STAGED',
        priority: 'COLD_CHAIN',
        weightKg: 420,
        eta: '2026-12-27T16:30:00.000Z',
        createdAt: '2026-12-27T12:00:00.000Z',
        updatedAt: '2026-12-27T12:30:00.000Z',
      },
    ],
    vehicles: [
      {
        id: 'VEH-204',
        plateNumber: '8RS-2049',
        type: 'REFRIGERATED',
        capacityKg: 2500,
        status: 'ON_ROUTE',
      },
      {
        id: 'VEH-311',
        plateNumber: '8RS-3112',
        type: 'BOX_TRUCK',
        capacityKg: 4500,
        status: 'ON_ROUTE',
      },
      {
        id: 'VEH-109',
        plateNumber: '8RS-1094',
        type: 'VAN',
        capacityKg: 1400,
        status: 'AVAILABLE',
      },
    ],
    drivers: [
      {
        id: 'DRV-01',
        name: 'Elena Vance',
        licenseNumber: 'CA-DL-88421',
        phone: '+1-555-0142',
        status: 'ON_DUTY',
        assignedVehicleId: 'VEH-204',
      },
      {
        id: 'DRV-02',
        name: 'Marcus Chen',
        licenseNumber: 'CA-DL-99104',
        phone: '+1-555-0188',
        status: 'ON_DUTY',
        assignedVehicleId: 'VEH-311',
      },
    ],
    assignments: [
      {
        id: 'ASN-01',
        shipmentId: 'SHP-1042',
        driverId: 'DRV-01',
        vehicleId: 'VEH-204',
        status: 'ACTIVE',
        assignedAt: '2026-12-27T11:50:00.000Z',
      },
    ],
    routes: [
      {
        id: 'RT-BAY-04',
        code: 'RT-BAY-04',
        vehicleId: 'VEH-204',
        driverId: 'DRV-01',
        stops: ['WH-NORTH-01', 'SF General Depot'],
        estimatedMinutes: 48,
        status: 'ACTIVE',
      },
    ],
    trackingEvents: [
      {
        id: 'TRK-EVT-01',
        shipmentId: 'SHP-1042',
        vehicleId: 'VEH-204',
        lat: 37.7749,
        lng: -122.4194,
        speedKmh: 62,
        recordedAt: '2026-12-27T13:40:00.000Z',
        statusNote: 'I-80 Westbound nominal',
      },
    ],
    deliveryProofs: [],
    maintenanceRecords: [
      {
        id: 'MNT-01',
        vehicleId: 'VEH-311',
        type: 'INSPECTION',
        description: 'Scheduled brake and liftgate inspection',
        status: 'SCHEDULED',
        scheduledDate: '2027-01-05',
      },
    ],
    aiAuditLogs: [],
  };
}

export const store: DataStore = createSeedStore();

export function resetStore(): void {
  const fresh = createSeedStore();
  store.users = fresh.users;
  store.revokedRefreshTokens = fresh.revokedRefreshTokens;
  store.shipments = fresh.shipments;
  store.vehicles = fresh.vehicles;
  store.drivers = fresh.drivers;
  store.assignments = fresh.assignments;
  store.routes = fresh.routes;
  store.trackingEvents = fresh.trackingEvents;
  store.deliveryProofs = fresh.deliveryProofs;
  store.maintenanceRecords = fresh.maintenanceRecords;
  store.aiAuditLogs = fresh.aiAuditLogs;
}
