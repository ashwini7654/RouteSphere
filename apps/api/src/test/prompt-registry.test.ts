import fs from 'node:fs';
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { resolveLogisticsPrompt } from '../services/ai/ai.service';

describe('Prompt Registry, Versioning & Rollback — Assessment 10', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('validates registry.json integrity and separation from secrets', () => {
    const registryPath = path.resolve(
      __dirname,
      '../services/ai/prompts/registry.json'
    );
    const registry = JSON.parse(fs.readFileSync(registryPath, 'utf8'));

    expect(registry.activeEnvironmentConfig.defaultPromptVersion).toBe('2.0.0');
    expect(registry.activeEnvironmentConfig.secretsSeparated).toBe(true);
    expect(Array.isArray(registry.artifacts)).toBe(true);

    for (const artifact of registry.artifacts) {
      expect(artifact.id).toBeTruthy();
      expect(artifact.version).toBeTruthy();
      expect(artifact.owner).toMatch(/^@/);
      expect(artifact.rationale).toBeTruthy();
      expect(['approved', 'deprecated']).toContain(artifact.status);

      const repoRoot = path.resolve(__dirname, '../../../../');
      expect(fs.existsSync(path.join(repoRoot, artifact.file))).toBe(true);
    }
  });

  it('resolves v2.0.0 by default and supports rollback to v1.0.0 via PROMPT_VERSION', () => {
    const defaultPrompt = resolveLogisticsPrompt();
    expect(defaultPrompt.version).toBe('2.0.0');
    expect(defaultPrompt.systemPrompt).toContain('If evidence is missing or insufficient');

    vi.stubEnv('PROMPT_VERSION', '1.0.0');
    const rolledBack = resolveLogisticsPrompt();
    expect(rolledBack.version).toBe('1.0.0');
    expect(rolledBack.systemPrompt).not.toContain('v2');
  });
});
