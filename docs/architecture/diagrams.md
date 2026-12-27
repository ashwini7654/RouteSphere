# RouteSphere — Architecture, ER & Data-Flow Diagrams

This document provides the **System Architecture**, **PostgreSQL ER**, and **End-to-End Service/Data-Flow** diagrams required by the RouteSphere submission package.

---

## 1. System Architecture Diagram

```mermaid
flowchart LR
  User["Users (Dispatcher, Driver, Warehouse, Customer, Fleet Admin)"]
  Nginx["Nginx Reverse Proxy (TLS 443 / HTTP 80)"]
  Web["apps/web (Next.js App Router, TypeScript, TanStack Query)"]
  Api["apps/api (Express REST API, Auth/RBAC, AI & MCP Orchestrator)"]
  Worker["apps/api worker (BullMQ Dispatch & Notification Retries)"]
  RouteSvc["services/route-service (FastAPI CVRPTW Optimizer & AI Pipeline)"]
  TrackSvc["services/tracking-service (FastAPI GPS/ETA & Grounded AI Retrieval)"]
  Postgres[("PostgreSQL 16 + pgvector")]
  Redis[("Redis 7 (BullMQ & Cache)")]
  Prom["Prometheus & Alertmanager"]

  User --> Nginx
  Nginx --> Web
  Nginx --> Api
  Web -->|"REST /api/v1 + JWT"| Api
  Api -->|"HTTP + X-Request-Id"| RouteSvc
  Api -->|"HTTP + X-Request-Id"| TrackSvc
  Api --> Postgres
  Api --> Redis
  Worker --> Redis
  Worker --> Postgres
  TrackSvc --> Postgres
  Prom -->|"/metrics"| Api
```

---

## 2. Database Entity-Relationship (ER) Diagram

Matches `infra/db/migrations/001_initial_schema.sql` and `002_ai_pgvector.sql`:

```mermaid
erDiagram
  tenants ||--o{ users : "has"
  tenants ||--o{ vehicles : "owns"
  tenants ||--o{ drivers : "employs"
  tenants ||--o{ shipments : "manages"
  tenants ||--o{ knowledge_documents : "scopes"
  users ||--o{ refresh_tokens : "issues"
  users ||--o| drivers : "links"
  vehicles ||--o| drivers : "assigned_to"
  vehicles ||--o{ maintenance_records : "receives"
  vehicles ||--o{ gps_events : "emits"
  vehicles ||--o| vehicle_latest_positions : "projects"
  shipments ||--o{ shipment_stops : "contains"
  shipments ||--o{ assignments : "dispatched_via"
  shipments ||--o{ shipment_status_history : "audits"
  shipments ||--o| proof_of_delivery : "confirmed_by"
  drivers ||--o{ assignments : "executes"
  vehicles ||--o{ assignments : "uses"
  drivers ||--o{ route_plans : "drives"
  vehicles ||--o{ route_plans : "routed_on"
  knowledge_documents ||--o{ knowledge_chunks : "chunks_into"

  tenants {
    uuid id PK
    varchar slug UK
    varchar name
  }
  users {
    uuid id PK
    uuid tenant_id FK
    varchar email
    varchar role
  }
  shipments {
    uuid id PK
    uuid tenant_id FK
    varchar shipment_code UK
    varchar tracking_id UK
    varchar status
    varchar priority
    numeric weight_kg
    timestamptz eta
  }
  vehicles {
    uuid id PK
    uuid tenant_id FK
    varchar code UK
    varchar plate_number UK
    varchar vehicle_type
    numeric capacity_kg
    varchar status
  }
  drivers {
    uuid id PK
    uuid tenant_id FK
    varchar license_number UK
    varchar status
    uuid assigned_vehicle_id FK
  }
  gps_events {
    uuid id PK
    uuid tenant_id FK
    uuid vehicle_id FK
    varchar event_id UK
    double lat
    double lng
    numeric speed_kmh
    timestamptz recorded_at
  }
  vehicle_latest_positions {
    uuid tenant_id PK
    uuid vehicle_id PK
    varchar last_event_id
    double lat
    double lng
    timestamptz recorded_at
  }
  knowledge_documents {
    uuid id PK
    uuid tenant_id FK
    varchar source_ref UK
    text[] access_scope
    varchar embedding_version
    boolean is_deleted
  }
  knowledge_chunks {
    uuid id PK
    uuid document_id FK
    uuid tenant_id FK
    int chunk_index
    vector embedding
    text[] access_scope
  }
```

---

## 3. End-to-End Service & Data-Flow Diagram

```mermaid
sequenceDiagram
  autonumber
  actor Dispatcher
  participant Web as apps/web (Next.js)
  participant API as apps/api (Express)
  participant Route as route-service (FastAPI)
  participant Track as tracking-service (FastAPI)
  participant DB as PostgreSQL + pgvector
  participant Queue as Redis + BullMQ Worker

  Dispatcher->>Web: Request route optimization & dispatch
  Web->>API: POST /api/v1/routes/optimize (JWT + X-Request-Id)
  API->>Route: POST /api/v1/routes/optimize (bounded timeout)
  Route-->>API: Ordered stops + distance/time estimate
  API-->>Web: 200 OK (ordered stops)

  Dispatcher->>Web: Assign vehicle & driver
  Web->>API: POST /api/v1/dispatch/assign (expectedVersion)
  API->>DB: BEGIN / UPDATE shipments + INSERT history / COMMIT
  API->>Queue: Enqueue DISPATCH_ASSIGNED notification (idempotencyKey)
  Queue-->>API: Job queued (retry-safe)
  API-->>Web: 201 Created

  Note over Track,DB: Telemetry & ETA Flow
  Track->>DB: Append gps_events (ON CONFLICT DO NOTHING) + conditional latest_position
  API->>Track: GET /api/v1/tracking/shipments/:id/eta
  Track-->>API: Live ETA + remaining distance
```
