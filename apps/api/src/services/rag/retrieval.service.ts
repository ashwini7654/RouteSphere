import crypto from 'node:crypto';
import { UserRole } from '@routesphere/shared';

export interface KnowledgeDocumentInput {
  tenantId: string;
  sourceRef: string;
  title: string;
  content: string;
  accessScope: UserRole[];
  embeddingVersion?: string;
  retentionUntil?: string | null;
}

export interface KnowledgeChunkRecord {
  id: string;
  documentId: string;
  tenantId: string;
  chunkIndex: number;
  chunkText: string;
  accessScope: UserRole[];
  embeddingVersion: string;
  sourceRef: string;
  retentionUntil: string | null;
  isDeleted: boolean;
  revokedAt: string | null;
  embedding: number[];
}

interface KnowledgeDocumentRecord {
  id: string;
  tenantId: string;
  sourceRef: string;
  title: string;
  contentHash: string;
  accessScope: UserRole[];
  embeddingVersion: string;
  retentionUntil: string | null;
  isDeleted: boolean;
  revokedAt: string | null;
}

const EMBEDDING_DIM = 1536;

/**
 * Deterministic mock embedding generator (normalized 1536-dim unit vector)
 * using hashed token n-grams so similarity search behaves reproducibly in tests/CI.
 */
export function generateDeterministicEmbedding(text: string): number[] {
  const vector = new Array<number>(EMBEDDING_DIM).fill(0);
  const tokens = text
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, ' ')
    .split(/\s+/)
    .filter(Boolean);

  for (const token of tokens) {
    const hash = crypto.createHash('sha256').update(token).digest();
    const bucket = hash.readUInt16BE(0) % EMBEDDING_DIM;
    const sign = (hash[2] & 1) === 0 ? 1 : -1;
    vector[bucket] += sign;
  }

  let norm = 0;
  for (let i = 0; i < EMBEDDING_DIM; i++) {
    norm += vector[i] * vector[i];
  }
  const magnitude = Math.sqrt(norm) || 1;
  return vector.map((v) => v / magnitude);
}

export function cosineSimilarity(a: number[], b: number[]): number {
  let dot = 0;
  for (let i = 0; i < Math.min(a.length, b.length); i++) {
    dot += a[i] * b[i];
  }
  return dot;
}

export function chunkText(content: string, maxChars = 240): string[] {
  const cleaned = content.trim();
  if (!cleaned) return [];
  if (cleaned.length <= maxChars) return [cleaned];

  const sentences = cleaned.split(/(?<=[.!?])\s+/);
  const chunks: string[] = [];
  let current = '';

  for (const sentence of sentences) {
    if (current && current.length + sentence.length + 1 > maxChars) {
      chunks.push(current.trim());
      current = sentence;
    } else {
      current = current ? `${current} ${sentence}` : sentence;
    }
  }
  if (current.trim()) {
    chunks.push(current.trim());
  }
  return chunks;
}

export interface RetrievalQuery {
  tenantId: string;
  userRole: UserRole;
  query: string;
  topK?: number;
  sourceRefPrefix?: string;
}

export interface RetrievalMatch {
  chunkId: string;
  documentId: string;
  sourceRef: string;
  chunkText: string;
  embeddingVersion: string;
  score: number;
}

/**
 * Tenant- and role-aware RAG ingestion, re-indexing, and similarity retrieval service.
 */
export class KnowledgeRetrievalService {
  private readonly documents = new Map<string, KnowledgeDocumentRecord>();
  private chunks: KnowledgeChunkRecord[] = [];

  private docKey(tenantId: string, sourceRef: string): string {
    return `${tenantId}::${sourceRef}`;
  }

  public ingestDocument(input: KnowledgeDocumentInput): {
    documentId: string;
    reindexed: boolean;
    chunkCount: number;
  } {
    const key = this.docKey(input.tenantId, input.sourceRef);
    const contentHash = crypto.createHash('sha256').update(input.content).digest('hex');
    const embeddingVersion = input.embeddingVersion || 'mock-embed-v1';
    const existing = this.documents.get(key);

    if (
      existing &&
      existing.contentHash === contentHash &&
      existing.embeddingVersion === embeddingVersion &&
      !existing.isDeleted &&
      !existing.revokedAt
    ) {
      const existingChunks = this.chunks.filter((c) => c.documentId === existing.id);
      return {
        documentId: existing.id,
        reindexed: false,
        chunkCount: existingChunks.length,
      };
    }

    const documentId = existing?.id ?? crypto.randomUUID();
    const docRecord: KnowledgeDocumentRecord = {
      id: documentId,
      tenantId: input.tenantId,
      sourceRef: input.sourceRef,
      title: input.title,
      contentHash,
      accessScope: input.accessScope,
      embeddingVersion,
      retentionUntil: input.retentionUntil ?? null,
      isDeleted: false,
      revokedAt: null,
    };

    this.documents.set(key, docRecord);
    // Remove stale chunks before re-indexing
    this.chunks = this.chunks.filter((c) => c.documentId !== documentId);

    const textChunks = chunkText(input.content);
    textChunks.forEach((text, index) => {
      this.chunks.push({
        id: crypto.randomUUID(),
        documentId,
        tenantId: input.tenantId,
        chunkIndex: index,
        chunkText: text,
        accessScope: input.accessScope,
        embeddingVersion,
        sourceRef: input.sourceRef,
        retentionUntil: input.retentionUntil ?? null,
        isDeleted: false,
        revokedAt: null,
        embedding: generateDeterministicEmbedding(text),
      });
    });

    return {
      documentId,
      reindexed: Boolean(existing),
      chunkCount: textChunks.length,
    };
  }

  public softDeleteDocument(tenantId: string, sourceRef: string): void {
    const doc = this.documents.get(this.docKey(tenantId, sourceRef));
    if (!doc) return;
    doc.isDeleted = true;
    this.chunks.forEach((c) => {
      if (c.documentId === doc.id) c.isDeleted = true;
    });
  }

  public revokeDocument(tenantId: string, sourceRef: string): void {
    const doc = this.documents.get(this.docKey(tenantId, sourceRef));
    if (!doc) return;
    const now = new Date().toISOString();
    doc.revokedAt = now;
    this.chunks.forEach((c) => {
      if (c.documentId === doc.id) c.revokedAt = now;
    });
  }

  public retrieve(query: RetrievalQuery): RetrievalMatch[] {
    const nowMs = Date.now();
    const queryEmbedding = generateDeterministicEmbedding(query.query);
    const topK = query.topK ?? 5;

    const eligible = this.chunks.filter((chunk) => {
      if (chunk.tenantId !== query.tenantId) return false;
      if (chunk.isDeleted) return false;
      if (chunk.revokedAt !== null) return false;
      if (chunk.retentionUntil && Date.parse(chunk.retentionUntil) < nowMs) return false;
      if (!chunk.accessScope.includes(query.userRole)) return false;
      if (query.sourceRefPrefix && !chunk.sourceRef.startsWith(query.sourceRefPrefix)) {
        return false;
      }
      return true;
    });

    return eligible
      .map((chunk) => ({
        chunkId: chunk.id,
        documentId: chunk.documentId,
        sourceRef: chunk.sourceRef,
        chunkText: chunk.chunkText,
        embeddingVersion: chunk.embeddingVersion,
        score: cosineSimilarity(queryEmbedding, chunk.embedding),
      }))
      .sort((a, b) => b.score - a.score)
      .slice(0, topK);
  }
}
