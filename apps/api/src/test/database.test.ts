import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { UserRole } from '@routesphere/shared';
import { GpsRepository } from '../db/gps-repository';
import { KnowledgeRetrievalService } from '../services/rag/retrieval.service';

describe('RouteSphere Database & RAG Retrieval — Assessment 03', () => {
  it('defines all required PostgreSQL tables, pgvector extension, and 2-tenant seed SQL', () => {
    const rootDir = path.resolve(__dirname, '../../../../');
    const mig001 = fs.readFileSync(
      path.join(rootDir, 'infra/db/migrations/001_initial_schema.sql'),
      'utf8'
    );
    const mig002 = fs.readFileSync(
      path.join(rootDir, 'infra/db/migrations/002_ai_pgvector.sql'),
      'utf8'
    );
    const seed001 = fs.readFileSync(
      path.join(rootDir, 'infra/db/seeds/001_seed.sql'),
      'utf8'
    );

    for (const table of [
      'tenants',
      'users',
      'refresh_tokens',
      'vehicles',
      'drivers',
      'shipments',
      'shipment_stops',
      'route_plans',
      'assignments',
      'shipment_status_history',
      'gps_events',
      'vehicle_latest_positions',
      'proof_of_delivery',
      'maintenance_records',
      'ai_audit_logs',
    ]) {
      expect(mig001).toContain(`CREATE TABLE IF NOT EXISTS ${table}`);
    }

    expect(mig001).toContain('UNIQUE (tenant_id, vehicle_id, event_id)');
    expect(mig002).toContain('CREATE EXTENSION IF NOT EXISTS vector;');
    expect(mig002).toContain('embedding vector(1536) NOT NULL');
    expect(mig002).toContain('idx_knowledge_chunks_embedding_hnsw');

    expect(seed001).toContain('tenant-alpha');
    expect(seed001).toContain('tenant-beta');
    expect(seed001).toContain('WAREHOUSE_OPERATOR');
    expect(seed001).toContain('FLEET_ADMIN');
  });

  it('deduplicates GPS events and preserves out-of-order history without regressing latest position', async () => {
    const repo = new GpsRepository();

    // 1. Newer event arrives first (13:40:00Z)
    const first = await repo.ingestEvent({
      tenantId: 'tenant-alpha',
      vehicleId: 'VEH-204',
      shipmentId: 'SHP-1042',
      eventId: 'evt-002',
      lat: 37.7749,
      lng: -122.4194,
      speedKmh: 62,
      recordedAt: '2026-12-27T13:40:00.000Z',
    });
    expect(first.deduplicated).toBe(false);
    expect(first.projectionUpdated).toBe(true);
    expect(first.latestPosition.lastEventId).toBe('evt-002');

    // 2. Duplicate event_id is idempotently ignored
    const duplicate = await repo.ingestEvent({
      tenantId: 'tenant-alpha',
      vehicleId: 'VEH-204',
      shipmentId: 'SHP-1042',
      eventId: 'evt-002',
      lat: 37.7749,
      lng: -122.4194,
      speedKmh: 62,
      recordedAt: '2026-12-27T13:40:00.000Z',
    });
    expect(duplicate.deduplicated).toBe(true);
    expect(duplicate.projectionUpdated).toBe(false);

    // 3. Out-of-order older event (13:35:00Z) is stored in history but does NOT overwrite latest position
    const outOfOrder = await repo.ingestEvent({
      tenantId: 'tenant-alpha',
      vehicleId: 'VEH-204',
      shipmentId: 'SHP-1042',
      eventId: 'evt-001',
      lat: 37.781,
      lng: -122.39,
      speedKmh: 58,
      recordedAt: '2026-12-27T13:35:00.000Z',
    });
    expect(outOfOrder.deduplicated).toBe(false);
    expect(outOfOrder.projectionUpdated).toBe(false);
    expect(outOfOrder.latestPosition.lastEventId).toBe('evt-002');
    expect(repo.getHistory('tenant-alpha', 'VEH-204')).toHaveLength(2);
  });

  it('enforces tenant isolation, role filtering, re-indexing, and exclusion of deleted/revoked chunks', () => {
    const rag = new KnowledgeRetrievalService();

    rag.ingestDocument({
      tenantId: 'tenant-alpha',
      sourceRef: 'sop/cold-chain',
      title: 'Cold Chain SOP',
      content: 'Keep refrigerated medical cargo between 2C and 8C on route.',
      accessScope: [UserRole.DISPATCHER, UserRole.DRIVER],
    });

    rag.ingestDocument({
      tenantId: 'tenant-beta',
      sourceRef: 'sop/beta-secret',
      title: 'Beta Secret SOP',
      content: 'Beta tenant internal cold chain medical escalation.',
      accessScope: [UserRole.DISPATCHER, UserRole.CUSTOMER],
    });

    rag.ingestDocument({
      tenantId: 'tenant-alpha',
      sourceRef: 'sop/revoked-doc',
      title: 'Revoked SOP',
      content: 'Deprecated cold chain medical procedure.',
      accessScope: [UserRole.DISPATCHER],
    });
    rag.revokeDocument('tenant-alpha', 'sop/revoked-doc');

    rag.ingestDocument({
      tenantId: 'tenant-alpha',
      sourceRef: 'sop/deleted-doc',
      title: 'Deleted SOP',
      content: 'Deleted cold chain medical procedure.',
      accessScope: [UserRole.DISPATCHER],
    });
    rag.softDeleteDocument('tenant-alpha', 'sop/deleted-doc');

    // Dispatcher in tenant-alpha sees only active tenant-alpha SOP
    const alphaDispatcherHits = rag.retrieve({
      tenantId: 'tenant-alpha',
      userRole: UserRole.DISPATCHER,
      query: 'cold chain medical cargo',
    });
    expect(alphaDispatcherHits).toHaveLength(1);
    expect(alphaDispatcherHits[0].sourceRef).toBe('sop/cold-chain');

    // Customer in tenant-alpha cannot see DISPATCHER/DRIVER-only SOP
    const alphaCustomerHits = rag.retrieve({
      tenantId: 'tenant-alpha',
      userRole: UserRole.CUSTOMER,
      query: 'cold chain medical cargo',
    });
    expect(alphaCustomerHits).toHaveLength(0);

    // Re-indexing updates chunk text when source content changes
    const reindexResult = rag.ingestDocument({
      tenantId: 'tenant-alpha',
      sourceRef: 'sop/cold-chain',
      title: 'Cold Chain SOP',
      content: 'Updated SOP: maintain cargo between 2C and 6C with continuous telemetry.',
      accessScope: [UserRole.DISPATCHER, UserRole.DRIVER],
    });
    expect(reindexResult.reindexed).toBe(true);

    const updatedHits = rag.retrieve({
      tenantId: 'tenant-alpha',
      userRole: UserRole.DISPATCHER,
      query: 'continuous telemetry 6C',
    });
    expect(updatedHits[0].chunkText).toContain('continuous telemetry');
  });
});
