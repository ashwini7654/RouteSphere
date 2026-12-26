# Assessment 01 — Logistics Frontend & AI-Assisted User Experience

This document covers the setup, route architecture, design decisions, and AI fallback behavior for the RouteSphere frontend in `apps/web`.

---

## 1. Setup & Commands

From the repository root (`10_RouteSphere/`):

```bash
# Install workspace dependencies
npm install

# Start the Next.js development server (http://localhost:3000)
npm run dev:web

# Run TypeScript type-checking
npm --workspace=@routesphere/web run lint

# Run Vitest + React Testing Library tests
npm --workspace=@routesphere/web run test

# Production build
npm --workspace=@routesphere/web run build
```

---

## 2. Implemented Routes & Role Access

| Route | View | Authorized Roles | Key Capabilities |
| :--- | :--- | :--- | :--- |
| `/` | Operations Hub | All | Role workspace directory and quick navigation |
| `/login` | Sign In | Public | Email/password/role sign-in with Zod validation |
| `/signup` | Create Account | Public | Full registration with password confirmation & role selection |
| `/dispatch` | Dispatcher Console | `DISPATCHER`, `FLEET_ADMIN` | Simulated live GPS markers, unit telemetry inspector, shipment search & status filters |
| `/driver` | Driver Task Interface | `DRIVER`, `FLEET_ADMIN` | Assigned route stops, arrival/delivery status updates, Proof-of-Delivery (POD) form |
| `/warehouse` | Warehouse Operations | `WAREHOUSE_OPERATOR`, `FLEET_ADMIN` | Inbound/outbound dock queue, direction filters, staging progression |
| `/track` | Customer Tracking | All / Public | Tracking ID lookup (`TRK-90421`, `TRK-90425`), timeline, ETA, status badge |
| `/fleet` | Fleet Management | `FLEET_ADMIN`, `DISPATCHER` | Vehicle roster, driver assignment, maintenance status filter, payload capacity bars |

---

## 3. Design Decisions

- **Shared Contracts (`@routesphere/shared`):** `UserRole` is imported directly from `@routesphere/shared` so role names remain synchronized across frontend and backend.
- **Client-Side Validation with Zod:** All forms (`/login`, `/signup`, `/track`, and Driver POD) validate inputs with Zod schemas in `src/lib/schemas.ts`, exposing accessible `aria-invalid` and `role="alert"` messages.
- **Role-Boundary Enforcement (`RoleGuard`):** Each protected workspace wraps its content in `RoleGuard`, preventing unauthorized roles from viewing restricted operational screens and offering a one-click return to the user's authorized workspace.
- **Responsive Shell (`AppShell`):** Sticky top navigation bar with role switcher, AI Assistant trigger, desktop sidebar, mobile slide-over drawer, and footer.

---

## 4. AI Assistant Extension & Fallback Behavior

The `AiAssistantDrawer` (`src/components/ai-assistant-drawer.tsx`) and `streamAssistantResponse` (`src/lib/ai-client.ts`) implement the AI-assisted UX requirements:

- **Progressive / Streaming Output:** Responses stream progressively into the message thread and can be cancelled mid-stream via `AbortController` (`Stop` button).
- **Grounded Evidence & Feedback:** Assistant messages render structured `Grounded Sources` cards (e.g., `SHP-1045 / TRK-90425`, `VEH-311`) and thumbs-up/thumbs-down feedback controls.
- **Graceful Degradation:** When `NEXT_PUBLIC_AI_ENABLED=false` or the backend endpoint (`${NEXT_PUBLIC_API_URL}/api/v1/ai/assistant`) is unreachable, `streamAssistantResponse` automatically falls back to deterministic mock fixtures and labels the response with a `Deterministic Fallback Fixture` badge. Core logistics workflows (`/dispatch`, `/driver`, `/warehouse`, `/track`, `/fleet`) remain 100% functional without AI.
