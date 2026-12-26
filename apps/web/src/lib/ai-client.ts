import { UserRole } from '@routesphere/shared';

export interface AiSourceReference {
  id: string;
  entityType: 'Shipment' | 'Vehicle' | 'Warehouse' | 'Route';
  label: string;
  detail: string;
}

export interface AiMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  sources?: AiSourceReference[];
  mode?: 'live' | 'mock-fallback';
  feedback?: 'up' | 'down' | null;
  timestamp: string;
}

export interface StreamAssistantParams {
  prompt: string;
  userRole: UserRole;
  signal?: AbortSignal;
  onChunk: (partialText: string) => void;
}

export interface StreamAssistantResult {
  content: string;
  sources: AiSourceReference[];
  mode: 'live' | 'mock-fallback';
}

interface MockFixture {
  keywords: string[];
  content: string;
  sources: AiSourceReference[];
}

const MOCK_FIXTURES: MockFixture[] = [
  {
    keywords: ['delay', 'delayed', 'late', '1045', '90425'],
    content:
      'Shipment SHP-1045 (Tracking TRK-90425) is currently delayed on SR-24 Eastbound. Vehicle VEH-311 (Marcus Chen) dropped to 18 km/h, shifting the Walnut Creek Hub ETA to 15:10 UTC (+25m). Recommend notifying Pacific Retail Group or staging backup unit VEH-109 if priority escalates.',
    sources: [
      {
        id: 'SHP-1045',
        entityType: 'Shipment',
        label: 'SHP-1045 / TRK-90425',
        detail: 'Status: DELAYED • ETA 15:10 UTC (+25m)',
      },
      {
        id: 'VEH-311',
        entityType: 'Vehicle',
        label: 'VEH-311 (Marcus Chen)',
        detail: 'GPS Ping 24s ago • 18 km/h Eastbound',
      },
    ],
  },
  {
    keywords: ['fleet', 'maintenance', 'capacity', 'vehicle', 'veh'],
    content:
      'Fleet utilization is at 3 of 4 vehicles active. VEH-402 is currently IN_SERVICE (telemetry offline, scheduled until 2026-12-29), and VEH-311 is DUE_SOON for maintenance on 2027-01-05 at 87% load capacity (3,900 / 4,500 kg).',
    sources: [
      {
        id: 'VEH-402',
        entityType: 'Vehicle',
        label: 'VEH-402 (Box Truck)',
        detail: 'Status: IN_SERVICE • Telemetry OFFLINE',
      },
      {
        id: 'VEH-311',
        entityType: 'Vehicle',
        label: 'VEH-311 (Box Truck)',
        detail: 'Status: DUE_SOON • Load 3,900 / 4,500 kg',
      },
    ],
  },
  {
    keywords: ['warehouse', 'bay', 'inbound', 'outbound', 'staged'],
    content:
      'Warehouse queue has 3 active items: SHP-1051 (TRK-90438) is STAGED at BAY-04 awaiting vehicle assignment, SHP-1054 is AWAITING_CHECK at BAY-01 (Inbound 1,180 kg), and SHP-1056 is INSPECTED at BAY-07 for VEH-109.',
    sources: [
      {
        id: 'WHQ-01',
        entityType: 'Warehouse',
        label: 'BAY-04 • SHP-1051',
        detail: 'Outbound • STAGED • 420 kg',
      },
      {
        id: 'WHQ-02',
        entityType: 'Warehouse',
        label: 'BAY-01 • SHP-1054',
        detail: 'Inbound • AWAITING_CHECK • 1,180 kg',
      },
    ],
  },
];

function selectMockFixture(prompt: string, userRole: UserRole): MockFixture {
  const lower = prompt.toLowerCase();
  const matched = MOCK_FIXTURES.find((fixture) =>
    fixture.keywords.some((kw) => lower.includes(kw))
  );
  if (matched) return matched;

  return {
    keywords: [],
    content: `[${userRole} Summary] Active operations show 2 shipments in transit (SHP-1042, SHP-1048), 1 delayed shipment (SHP-1045, +25m), and 1 staged outbound order (SHP-1051) at WH-NORTH-01. All core dispatch and tracking workflows remain operational.`,
    sources: [
      {
        id: 'SHP-1042',
        entityType: 'Shipment',
        label: 'SHP-1042 / TRK-90421',
        detail: 'In Transit • VEH-204 • ETA 14:25 UTC',
      },
      {
        id: 'SHP-1045',
        entityType: 'Shipment',
        label: 'SHP-1045 / TRK-90425',
        detail: 'Delayed • VEH-311 • ETA 15:10 UTC (+25m)',
      },
    ],
  };
}

function sleep(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(new DOMException('Aborted', 'AbortError'));
      return;
    }
    const timer = setTimeout(resolve, ms);
    signal?.addEventListener(
      'abort',
      () => {
        clearTimeout(timer);
        reject(new DOMException('Aborted', 'AbortError'));
      },
      { once: true }
    );
  });
}

async function streamTextProgressively(
  fullText: string,
  onChunk: (partialText: string) => void,
  signal?: AbortSignal
): Promise<void> {
  const words = fullText.split(' ');
  let accumulated = '';
  for (let i = 0; i < words.length; i += 3) {
    if (signal?.aborted) {
      throw new DOMException('Aborted', 'AbortError');
    }
    const slice = words.slice(i, i + 3).join(' ');
    accumulated = accumulated ? `${accumulated} ${slice}` : slice;
    onChunk(accumulated);
    await sleep(18, signal);
  }
}

export function isAiEnabledInEnv(): boolean {
  return process.env.NEXT_PUBLIC_AI_ENABLED !== 'false';
}

export async function streamAssistantResponse({
  prompt,
  userRole,
  signal,
  onChunk,
}: StreamAssistantParams): Promise<StreamAssistantResult> {
  const aiEnabled = isAiEnabledInEnv();

  if (aiEnabled) {
    const apiBase = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000';
    try {
      const response = await fetch(`${apiBase}/api/v1/ai/assistant`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt, role: userRole }),
        signal,
      });

      if (response.ok) {
        const payload = (await response.json()) as {
          data?: { content?: string; sources?: AiSourceReference[] };
        };
        if (payload?.data?.content) {
          await streamTextProgressively(payload.data.content, onChunk, signal);
          return {
            content: payload.data.content,
            sources: payload.data.sources ?? [],
            mode: 'live',
          };
        }
      }
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') {
        throw error;
      }
      // Provider/API unavailable: fall through to deterministic mock fixture
    }
  }

  const fixture = selectMockFixture(prompt, userRole);
  await streamTextProgressively(fixture.content, onChunk, signal);
  return {
    content: fixture.content,
    sources: fixture.sources,
    mode: 'mock-fallback',
  };
}
