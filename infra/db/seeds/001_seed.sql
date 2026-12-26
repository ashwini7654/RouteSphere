-- ============================================================================
-- RouteSphere Synthetic Seed Data (001_seed.sql)
-- Includes 2 tenants for isolation testing, all 5 user roles, out-of-order GPS
-- events, and role-scoped knowledge documents/chunks.
-- ============================================================================

INSERT INTO tenants (id, slug, name) VALUES
  ('11111111-1111-1111-1111-111111111111', 'tenant-alpha', 'RouteSphere Alpha Logistics'),
  ('22222222-2222-2222-2222-222222222222', 'tenant-beta', 'RouteSphere Beta Freight')
ON CONFLICT (id) DO NOTHING;

-- Users across all 5 roles (synthetic placeholder hashes; never use real passwords)
INSERT INTO users (id, tenant_id, email, full_name, password_hash, role) VALUES
  ('aaaa0001-0000-0000-0000-000000000001', '11111111-1111-1111-1111-111111111111', 'dispatcher@alpha.local', 'Alex Morgan', '$2a$08$demoPlaceholderHashOnly000000000000000000000000000001', 'DISPATCHER'),
  ('aaaa0001-0000-0000-0000-000000000002', '11111111-1111-1111-1111-111111111111', 'driver@alpha.local', 'Elena Vance', '$2a$08$demoPlaceholderHashOnly000000000000000000000000000002', 'DRIVER'),
  ('aaaa0001-0000-0000-0000-000000000003', '11111111-1111-1111-1111-111111111111', 'warehouse@alpha.local', 'Devon Brooks', '$2a$08$demoPlaceholderHashOnly000000000000000000000000000003', 'WAREHOUSE_OPERATOR'),
  ('aaaa0001-0000-0000-0000-000000000004', '11111111-1111-1111-1111-111111111111', 'customer@alpha.local', 'Jordan Lee', '$2a$08$demoPlaceholderHashOnly000000000000000000000000000004', 'CUSTOMER'),
  ('aaaa0001-0000-0000-0000-000000000005', '11111111-1111-1111-1111-111111111111', 'admin@alpha.local', 'Sam Patel', '$2a$08$demoPlaceholderHashOnly000000000000000000000000000005', 'FLEET_ADMIN'),
  ('bbbb0001-0000-0000-0000-000000000001', '22222222-2222-2222-2222-222222222222', 'dispatcher@beta.local', 'Morgan Vega', '$2a$08$demoPlaceholderHashOnly000000000000000000000000000006', 'DISPATCHER')
ON CONFLICT (id) DO NOTHING;

-- Vehicles
INSERT INTO vehicles (id, tenant_id, code, plate_number, vehicle_type, capacity_kg, status) VALUES
  ('cccc0001-0000-0000-0000-000000000001', '11111111-1111-1111-1111-111111111111', 'VEH-204', '8RS-2049', 'REFRIGERATED', 2500.00, 'ON_ROUTE'),
  ('cccc0001-0000-0000-0000-000000000002', '11111111-1111-1111-1111-111111111111', 'VEH-311', '8RS-3112', 'BOX_TRUCK', 4500.00, 'ON_ROUTE'),
  ('cccc0002-0000-0000-0000-000000000001', '22222222-2222-2222-2222-222222222222', 'VEH-B01', '9BT-1001', 'VAN', 1400.00, 'AVAILABLE')
ON CONFLICT (id) DO NOTHING;

-- Drivers
INSERT INTO drivers (id, tenant_id, user_id, full_name, license_number, phone, status, assigned_vehicle_id) VALUES
  ('dddd0001-0000-0000-0000-000000000001', '11111111-1111-1111-1111-111111111111', 'aaaa0001-0000-0000-0000-000000000002', 'Elena Vance', 'CA-DL-88421', '+1-555-0142', 'ON_DUTY', 'cccc0001-0000-0000-0000-000000000001'),
  ('dddd0002-0000-0000-0000-000000000001', '22222222-2222-2222-2222-222222222222', NULL, 'Carlos Ruiz', 'TX-DL-55201', '+1-555-0199', 'AVAILABLE', 'cccc0002-0000-0000-0000-000000000001')
ON CONFLICT (id) DO NOTHING;

-- Shipments & Stops
INSERT INTO shipments (id, tenant_id, shipment_code, tracking_id, customer_name, origin, destination, status, priority, weight_kg, eta) VALUES
  ('eeee0001-0000-0000-0000-000000000001', '11111111-1111-1111-1111-111111111111', 'SHP-1042', 'TRK-90421', 'Northstar Medical', 'WH-NORTH-01 (Oakland)', 'SF General Depot', 'IN_TRANSIT', 'COLD_CHAIN', 480.00, '2026-12-27T14:25:00Z'),
  ('eeee0002-0000-0000-0000-000000000001', '22222222-2222-2222-2222-222222222222', 'SHP-B100', 'TRK-B9001', 'Beta Retail', 'Dallas Hub', 'Austin Annex', 'STAGED', 'STANDARD', 320.00, '2026-12-27T18:00:00Z')
ON CONFLICT (id) DO NOTHING;

INSERT INTO shipment_stops (id, tenant_id, shipment_id, stop_sequence, facility_name, address, window_start, window_end, status) VALUES
  ('ffff0001-0000-0000-0000-000000000001', '11111111-1111-1111-1111-111111111111', 'eeee0001-0000-0000-0000-000000000001', 1, 'SF General Depot', '1001 Potrero Ave, San Francisco, CA', '2026-12-27T14:00:00Z', '2026-12-27T14:45:00Z', 'PENDING')
ON CONFLICT (id) DO NOTHING;

INSERT INTO route_plans (id, tenant_id, route_code, vehicle_id, driver_id, ordered_stops, estimated_minutes, status) VALUES
  ('99990001-0000-0000-0000-000000000001', '11111111-1111-1111-1111-111111111111', 'RT-BAY-04', 'cccc0001-0000-0000-0000-000000000001', 'dddd0001-0000-0000-0000-000000000001', '["WH-NORTH-01", "SF General Depot"]'::jsonb, 48, 'ACTIVE')
ON CONFLICT (id) DO NOTHING;

-- GPS Events (including an out-of-order late arrival event)
-- Event 2 occurred at 13:40:00Z; Event 1 occurred earlier at 13:35:00Z but arrived later.
INSERT INTO gps_events (id, tenant_id, vehicle_id, shipment_id, event_id, source, lat, lng, speed_kmh, heading, recorded_at, received_at) VALUES
  ('77770001-0000-0000-0000-000000000002', '11111111-1111-1111-1111-111111111111', 'cccc0001-0000-0000-0000-000000000001', 'eeee0001-0000-0000-0000-000000000001', 'evt-002', 'device', 37.7749, -122.4194, 62.0, 'NE', '2026-12-27T13:40:00Z', '2026-12-27T13:40:05Z'),
  ('77770001-0000-0000-0000-000000000001', '11111111-1111-1111-1111-111111111111', 'cccc0001-0000-0000-0000-000000000001', 'eeee0001-0000-0000-0000-000000000001', 'evt-001', 'device', 37.7810, -122.3900, 58.0, 'W', '2026-12-27T13:35:00Z', '2026-12-27T13:41:00Z')
ON CONFLICT (tenant_id, vehicle_id, event_id) DO NOTHING;

INSERT INTO vehicle_latest_positions (tenant_id, vehicle_id, shipment_id, last_event_id, lat, lng, speed_kmh, recorded_at) VALUES
  ('11111111-1111-1111-1111-111111111111', 'cccc0001-0000-0000-0000-000000000001', 'eeee0001-0000-0000-0000-000000000001', 'evt-002', 37.7749, -122.4194, 62.0, '2026-12-27T13:40:00Z')
ON CONFLICT (tenant_id, vehicle_id) DO NOTHING;

-- Knowledge Documents & Chunks (with role scopes, tenant isolation, and revoked example)
INSERT INTO knowledge_documents (id, tenant_id, source_ref, title, content, content_hash, access_scope, embedding_version, is_deleted, revoked_at) VALUES
  ('88880001-0000-0000-0000-000000000001', '11111111-1111-1111-1111-111111111111', 'sop/cold-chain-v1', 'Cold Chain Handling SOP', 'Maintain refrigerated cargo between 2C and 8C during Bay Bridge transit.', 'hash-cold-chain-v1', ARRAY['DISPATCHER', 'DRIVER', 'FLEET_ADMIN'], 'mock-embed-v1', FALSE, NULL),
  ('88880001-0000-0000-0000-000000000002', '11111111-1111-1111-1111-111111111111', 'sop/legacy-revoked', 'Deprecated Route Policy', 'Old policy that must never appear in retrieval.', 'hash-legacy-revoked', ARRAY['DISPATCHER'], 'mock-embed-v1', FALSE, '2026-12-26T00:00:00Z'),
  ('88880002-0000-0000-0000-000000000001', '22222222-2222-2222-2222-222222222222', 'sop/beta-internal', 'Beta Tenant Dispatch Guide', 'Internal Beta tenant dispatch escalation rules.', 'hash-beta-v1', ARRAY['DISPATCHER', 'FLEET_ADMIN'], 'mock-embed-v1', FALSE, NULL)
ON CONFLICT (tenant_id, source_ref) DO NOTHING;
