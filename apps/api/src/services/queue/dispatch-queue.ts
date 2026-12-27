import { Queue, Worker, Job } from 'bullmq';
import IORedis from 'ioredis';
import { AuthenticatedUser } from '../../middleware/auth';
import {
  DispatchEventRecord,
  FailedJobRecord,
  processDispatchEvent,
} from '../dispatch/engine';

export const DISPATCH_QUEUE_NAME = 'routesphere-dispatch-events';

export interface DispatchJobPayload {
  user: AuthenticatedUser;
  idempotencyKey: string;
  eventType: DispatchEventRecord['eventType'];
  shipmentId: string;
  payload: Record<string, unknown>;
  simulateFailure?: boolean;
}

export class DispatchQueueService {
  private connection: IORedis | null = null;
  private queue: Queue<DispatchJobPayload> | null = null;

  public isRedisConfigured(): boolean {
    return Boolean(process.env.REDIS_URL);
  }

  private getConnection(): IORedis | null {
    const redisUrl = process.env.REDIS_URL;
    if (!redisUrl) return null;

    if (!this.connection) {
      this.connection = new IORedis(redisUrl, {
        maxRetriesPerRequest: null,
        lazyConnect: true,
        enableOfflineQueue: false,
      });
    }
    return this.connection;
  }

  public async enqueueDispatchEvent(
    input: DispatchJobPayload
  ): Promise<
    | { transport: 'bullmq'; jobId: string }
    | {
        transport: 'in-memory-fallback';
        deduplicated: boolean;
        status: 'PROCESSED' | 'DEAD_LETTERED';
        event?: DispatchEventRecord;
        failedJob?: FailedJobRecord;
      }
  > {
    const conn = this.getConnection();
    if (conn) {
      try {
        if (conn.status === 'wait') {
          await conn.connect();
        }
        if (!this.queue) {
          this.queue = new Queue<DispatchJobPayload>(DISPATCH_QUEUE_NAME, {
            connection: conn as unknown as never,
            defaultJobOptions: {
              attempts: 3,
              backoff: { type: 'exponential', delay: 500 },
              removeOnComplete: 100,
              removeOnFail: false,
            },
          });
        }
        const safeJobId = `${input.user.tenantId}__${input.idempotencyKey}`.replace(/:/g, '_');
        const job = await this.queue.add(input.eventType, input, { jobId: safeJobId });
        return { transport: 'bullmq', jobId: String(job.id ?? safeJobId) };
      } catch {
        // Fall back cleanly to synchronous retry engine when Redis is unreachable
      }
    }

    const result = await processDispatchEvent(input.user, {
      idempotencyKey: input.idempotencyKey,
      eventType: input.eventType,
      shipmentId: input.shipmentId,
      payload: input.payload,
      simulateFailure: input.simulateFailure,
    });
    return { transport: 'in-memory-fallback', ...result };
  }

  public createWorker(
    processor?: (job: Job<DispatchJobPayload>) => Promise<unknown>
  ): Worker<DispatchJobPayload> | null {
    const conn = this.getConnection();
    if (!conn) return null;

    const handler =
      processor ??
      (async (job: Job<DispatchJobPayload>) => {
        const result = await processDispatchEvent(job.data.user, {
          idempotencyKey: job.data.idempotencyKey,
          eventType: job.data.eventType,
          shipmentId: job.data.shipmentId,
          payload: job.data.payload,
          simulateFailure: job.data.simulateFailure,
        });
        if (result.failedJob) {
          throw new Error(result.failedJob.lastError);
        }
        return result;
      });

    return new Worker<DispatchJobPayload>(DISPATCH_QUEUE_NAME, handler, {
      connection: conn as unknown as never,
      concurrency: 5,
    });
  }

  public async close(): Promise<void> {
    if (this.queue) {
      await this.queue.close();
      this.queue = null;
    }
    if (this.connection) {
      await this.connection.quit();
      this.connection = null;
    }
  }
}

export const dispatchQueueService = new DispatchQueueService();
