-- ============================================================================
-- RouteSphere AI-Ready Data Model & pgvector Retrieval (002_ai_pgvector.sql)
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS vector;

CREATE TABLE IF NOT EXISTS knowledge_documents (
  id UUID PRIMARY KEY,
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  source_ref VARCHAR(255) NOT NULL,
  title VARCHAR(255) NOT NULL,
  content TEXT NOT NULL,
  content_hash VARCHAR(64) NOT NULL,
  access_scope TEXT[] NOT NULL CHECK (cardinality(access_scope) > 0),
  embedding_version VARCHAR(64) NOT NULL,
  retention_until TIMESTAMPTZ,
  is_deleted BOOLEAN NOT NULL DEFAULT FALSE,
  revoked_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (tenant_id, source_ref)
);

CREATE INDEX IF NOT EXISTS idx_knowledge_docs_active
  ON knowledge_documents(tenant_id, is_deleted, revoked_at, retention_until);

CREATE TRIGGER trg_knowledge_documents_updated_at
  BEFORE UPDATE ON knowledge_documents
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TABLE IF NOT EXISTS knowledge_chunks (
  id UUID PRIMARY KEY,
  document_id UUID NOT NULL REFERENCES knowledge_documents(id) ON DELETE CASCADE,
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  chunk_index INT NOT NULL CHECK (chunk_index >= 0),
  chunk_text TEXT NOT NULL,
  access_scope TEXT[] NOT NULL CHECK (cardinality(access_scope) > 0),
  embedding_version VARCHAR(64) NOT NULL,
  source_ref VARCHAR(255) NOT NULL,
  retention_until TIMESTAMPTZ,
  is_deleted BOOLEAN NOT NULL DEFAULT FALSE,
  revoked_at TIMESTAMPTZ,
  embedding vector(1536) NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (document_id, chunk_index)
);

CREATE INDEX IF NOT EXISTS idx_knowledge_chunks_tenant_active
  ON knowledge_chunks(tenant_id, is_deleted, revoked_at, retention_until);

CREATE INDEX IF NOT EXISTS idx_knowledge_chunks_scope_gin
  ON knowledge_chunks USING GIN (access_scope);

-- HNSW index for fast approximate cosine similarity search
CREATE INDEX IF NOT EXISTS idx_knowledge_chunks_embedding_hnsw
  ON knowledge_chunks USING hnsw (embedding vector_cosine_ops);

CREATE TRIGGER trg_knowledge_chunks_updated_at
  BEFORE UPDATE ON knowledge_chunks
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();
