import crypto from 'node:crypto';
import { UserRole } from '@routesphere/shared';
import { getPool } from './pool';

export interface PgVectorSearchResult {
  chunkId: string;
  documentId: string;
  sourceRef: string;
  chunkText: string;
  score: number;
  embeddingVersion: string;
}

/**
 * PostgreSQL + pgvector repository for tenant- and role-scoped knowledge retrieval.
 * Enforces is_deleted = FALSE, revoked_at IS NULL, retention_until, and access_scope
 * in SQL so unauthorized or revoked chunks are never returned.
 */
export class RagPgRepository {
  public async upsertDocumentWithChunks(input: {
    tenantId: string;
    sourceRef: string;
    title: string;
    content: string;
    contentHash: string;
    accessScope: UserRole[];
    embeddingVersion: string;
    retentionUntil: string | null;
    chunks: Array<{ chunkIndex: number; chunkText: string; embedding: number[] }>;
  }): Promise<string | null> {
    const pool = getPool();
    if (!pool) return null;

    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const docId = crypto.randomUUID();

      const docRes = await client.query(
        `INSERT INTO knowledge_documents
          (id, tenant_id, source_ref, title, content, content_hash, access_scope, embedding_version, retention_until)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
         ON CONFLICT (tenant_id, source_ref) DO UPDATE
         SET title = EXCLUDED.title,
             content = EXCLUDED.content,
             content_hash = EXCLUDED.content_hash,
             access_scope = EXCLUDED.access_scope,
             embedding_version = EXCLUDED.embedding_version,
             retention_until = EXCLUDED.retention_until,
             is_deleted = FALSE,
             revoked_at = NULL,
             updated_at = NOW()
         RETURNING id`,
        [
          docId,
          input.tenantId,
          input.sourceRef,
          input.title,
          input.content,
          input.contentHash,
          input.accessScope,
          input.embeddingVersion,
          input.retentionUntil,
        ]
      );

      const resolvedDocId = String(docRes.rows[0].id);
      await client.query(`DELETE FROM knowledge_chunks WHERE document_id = $1`, [resolvedDocId]);

      for (const chunk of input.chunks) {
        const vectorLiteral = `[${chunk.embedding.join(',')}]`;
        await client.query(
          `INSERT INTO knowledge_chunks
            (id, document_id, tenant_id, chunk_index, chunk_text, access_scope, embedding_version, source_ref, retention_until, embedding)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10::vector)`,
          [
            crypto.randomUUID(),
            resolvedDocId,
            input.tenantId,
            chunk.chunkIndex,
            chunk.chunkText,
            input.accessScope,
            input.embeddingVersion,
            input.sourceRef,
            input.retentionUntil,
            vectorLiteral,
          ]
        );
      }

      await client.query('COMMIT');
      return resolvedDocId;
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  }

  public async searchSimilar(params: {
    tenantId: string;
    role: UserRole;
    queryEmbedding: number[];
    topK: number;
  }): Promise<PgVectorSearchResult[] | null> {
    const pool = getPool();
    if (!pool) return null;

    const vectorLiteral = `[${params.queryEmbedding.join(',')}]`;
    const res = await pool.query(
      `SELECT id, document_id, source_ref, chunk_text, embedding_version,
              1 - (embedding <=> $1::vector) AS score
       FROM knowledge_chunks
       WHERE tenant_id::text = $2
         AND is_deleted = FALSE
         AND revoked_at IS NULL
         AND (retention_until IS NULL OR retention_until > NOW())
         AND access_scope @> ARRAY[$3]::text[]
       ORDER BY embedding <=> $1::vector ASC
       LIMIT $4`,
      [vectorLiteral, params.tenantId, params.role, params.topK]
    );

    return res.rows.map((r) => ({
      chunkId: String(r.id),
      documentId: String(r.document_id),
      sourceRef: String(r.source_ref),
      chunkText: String(r.chunk_text),
      score: Number(r.score),
      embeddingVersion: String(r.embedding_version),
    }));
  }
}

export const ragPgRepository = new RagPgRepository();
