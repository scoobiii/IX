import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  ALL_INITIAL_PLUGINS,
  INTEGRATION_PLUGIN_CATALOG,
  PLUGINS_STORAGE_KEY,
  PLUGIN_CATEGORIES,
  PLUGIN_STARTER_TEMPLATES,
  createCustomPlugin,
  loadPersistedPlugins,
  mergeOfficialIntegrationPlugins,
  normalizeExecutionMode,
  normalizePluginCategory,
  parsePluginManifestJson,
  savePersistedPlugins,
} from '../src/kernel/plugins';
import type { CadPlugin } from '../src/types/cad';

const makePlugin = (overrides: Partial<CadPlugin> = {}): CadPlugin => ({
  id: 'custom-existing',
  name: 'Existing',
  author: 'Tests',
  version: '1.0.0',
  category: 'Geometria',
  enabled: true,
  description: 'Fixture',
  code: 'return { summary: "ok" };',
  ...overrides,
});

afterEach(() => {
  vi.useRealTimers();
});

describe('plugin catalog, manifest and persistence contracts', () => {
  it('normalizes categories and execution modes without accepting unknown values', () => {
    expect(normalizePluginCategory('  Análise  ')).toBe('Análise');
    expect(normalizePluginCategory('not-a-category')).toBe('Geometria');
    expect(normalizePluginCategory(null)).toBe('Geometria');

    expect(normalizeExecutionMode('local')).toBe('local');
    expect(normalizeExecutionMode('gemini-native')).toBe('gemini-native');
    expect(normalizeExecutionMode('server-api')).toBe('server-api');
    expect(normalizeExecutionMode('remote-unsafe')).toBe('local');
  });

  it('creates a custom plugin from the selected template and resolves runtime defaults', () => {
    const result = createCustomPlugin({
      name: '  Auditoria Técnica  ',
      category: 'Análise',
      templateId: 'missing-template',
      executionMode: 'server-api',
      existingIds: [],
    });

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.plugin.name).toBe('Auditoria Técnica');
    expect(result.plugin.category).toBe('Análise');
    expect(result.plugin.code).toContain('Auditoria');
    expect(result.plugin.runtimeConfig).toMatchObject({
      provider: 'custom-api',
      executionMode: 'server-api',
      endpointUrl: '/api/harness/run',
      modelOrTarget: 'qwen2.5-0.5b-instruct',
      serverEnvVar: 'CUSTOM_LLM_API_KEY',
      useGpu: false,
    });
  });

  it('inherits a trusted runtime configuration from a selected official template', () => {
    const result = createCustomPlugin({ name: 'GitHub Runtime', templateId: 'github-ci-tpl' });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.plugin.runtimeConfig).toMatchObject({
      provider: 'github',
      executionMode: 'server-api',
      endpointUrl: 'https://github.com/scoobiii/parametrIX',
      modelOrTarget: 'scoobiii/parametrIX',
      serverEnvVar: 'GITHUB_TOKEN',
      repoBranch: 'main',
      useGpu: false,
    });
  });

  it('uses the custom ID namespace when the display name has no slug characters', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-11-30T12:00:00.000Z'));
    const initialId = `plugin-custom-${Date.now().toString(36).slice(-4)}`;
    const result = createCustomPlugin({
      name: '!!',
      existingIds: [initialId],
      customCode: 'return true;',
    });
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.plugin.id).toBe('plugin-custom-1');
  });

  it('supports explicit runtime overrides and preserves intentionally empty environment variable names', () => {
    const result = createCustomPlugin({
      name: 'Custom Runtime',
      templateId: 'curvature-audit',
      executionMode: 'gemini-native',
      endpointUrl: '  https://agent.example.test/run  ',
      modelOrTarget: '  model-v2  ',
      serverEnvVar: '  ',
      useGpu: true,
      enabled: false,
      author: '  Integrator  ',
      description: '  Runtime override  ',
      customCode: '  return { summary: "custom" };  ',
    });

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.plugin).toMatchObject({
      author: 'Integrator',
      description: 'Runtime override',
      enabled: false,
      code: 'return { summary: "custom" };',
      runtimeConfig: {
        provider: 'gemini-native',
        executionMode: 'gemini-native',
        endpointUrl: 'https://agent.example.test/run',
        modelOrTarget: 'model-v2',
        serverEnvVar: '',
        useGpu: true,
      },
    });
  });

  it('rejects short names and empty code, and creates collision-safe IDs', () => {
    expect(createCustomPlugin({ name: ' x ' })).toMatchObject({
      ok: false,
      error: expect.stringContaining('pelo menos 2 caracteres'),
    });
    expect(createCustomPlugin({ name: 'Valid Name', customCode: '   ' })).toMatchObject({
      ok: false,
      error: expect.stringContaining('não pode ficar vazio'),
    });

    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-11-30T12:00:00.000Z'));
    const baseId = `plugin-foo-${Date.now().toString(36).slice(-4)}`;
    const result = createCustomPlugin({
      name: 'Fóo',
      existingIds: [baseId, 'plugin-foo-1'],
      customCode: 'return true;',
    });
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.plugin.id).toBe('plugin-foo-2');
  });

  it('uses execution-mode-specific environment defaults when no override is supplied', () => {
    const local = createCustomPlugin({ name: 'Local Fallback', templateId: 'curvature-audit', executionMode: 'local' });
    const gemini = createCustomPlugin({ name: 'Gemini Fallback', templateId: 'curvature-audit', executionMode: 'gemini-native' });
    expect(local.ok && local.plugin.runtimeConfig?.serverEnvVar).toBe('');
    expect(gemini.ok && gemini.plugin.runtimeConfig?.serverEnvVar).toBe('GEMINI_API_KEY');
  });

  it('parses manifests and rejects malformed JSON, non-object values and missing required fields', () => {
    expect(parsePluginManifestJson('{')).toMatchObject({
      ok: false,
      error: expect.stringContaining('JSON inválido'),
    });
    expect(parsePluginManifestJson('null')).toMatchObject({
      ok: false,
      error: expect.stringContaining('objeto JSON'),
    });
    expect(parsePluginManifestJson('[]')).toMatchObject({
      ok: false,
      error: expect.stringContaining('objeto JSON'),
    });
    expect(parsePluginManifestJson(JSON.stringify({ name: 'x', code: ' ' }))).toMatchObject({
      ok: false,
      error: expect.stringContaining('incompleto'),
    });
    expect(parsePluginManifestJson(JSON.stringify({ name: 42, code: 42 }))).toMatchObject({
      ok: false,
      error: expect.stringContaining('incompleto'),
    });
  });

  it('imports a complete manifest and applies safe defaults to optional fields', () => {
    const imported = parsePluginManifestJson(JSON.stringify({
      name: '  Imported Plugin ',
      code: ' return { summary: "imported" }; ',
      author: '  External Team ',
      description: '  Imported description ',
      category: 'BIM',
      enabled: false,
      version: ' 2.4.1 ',
      runtimeConfig: {
        executionMode: 'server-api',
        endpointUrl: ' https://api.example.test ',
        modelOrTarget: ' model-x ',
        serverEnvVar: ' API_TOKEN ',
        useGpu: true,
      },
    }), ['plugin-imported-plugin-existing']);

    expect(imported.ok).toBe(true);
    if (!imported.ok) return;
    expect(imported.plugin).toMatchObject({
      name: 'Imported Plugin',
      author: 'External Team',
      description: 'Imported description',
      category: 'BIM',
      enabled: false,
      version: '2.4.1',
      code: 'return { summary: "imported" };',
      runtimeConfig: {
        executionMode: 'server-api',
        endpointUrl: 'https://api.example.test',
        modelOrTarget: 'model-x',
        serverEnvVar: 'API_TOKEN',
        useGpu: true,
      },
    });

    const minimal = parsePluginManifestJson(JSON.stringify({ name: 'Minimal', code: 'return 1;' }));
    expect(minimal.ok).toBe(true);
    if (minimal.ok) {
      expect(minimal.plugin.author).toBe('Terceiro');
      expect(minimal.plugin.description).toBe('Plugin importado via manifesto JSON.');
      expect(minimal.plugin.version).toBe('1.0.0');
      expect(minimal.plugin.enabled).toBe(true);
    }
  });

  it('merges official integrations without duplicating existing IDs', () => {
    const existing = makePlugin({ id: INTEGRATION_PLUGIN_CATALOG[0].id });
    const merged = mergeOfficialIntegrationPlugins([existing]);
    expect(merged[0]).toBe(existing);
    expect(merged.filter((plugin) => plugin.id === existing.id)).toHaveLength(1);
    expect(merged).toHaveLength(1 + INTEGRATION_PLUGIN_CATALOG.length - 1);
  });

  it('loads defaults when storage is absent, empty, invalid, or contains no valid plugins', () => {
    expect(loadPersistedPlugins(null)).toBe(ALL_INITIAL_PLUGINS);
    expect(loadPersistedPlugins(undefined)).toBe(ALL_INITIAL_PLUGINS);
    expect(loadPersistedPlugins({ getItem: () => null })).toBe(ALL_INITIAL_PLUGINS);
    expect(loadPersistedPlugins({ getItem: () => '[]' })).toBe(ALL_INITIAL_PLUGINS);
    expect(loadPersistedPlugins({ getItem: () => '{invalid' })).toBe(ALL_INITIAL_PLUGINS);
    expect(loadPersistedPlugins({ getItem: () => JSON.stringify([null, 3, { id: 4, name: 'bad', code: 'x' }]) }))
      .toBe(ALL_INITIAL_PLUGINS);
  });

  it('loads valid persisted plugins, normalizes categories and adds missing official integrations', () => {
    const persisted = makePlugin({ id: 'persisted-1', category: 'invalid-category' as CadPlugin['category'] });
    const loaded = loadPersistedPlugins({
      getItem: (key) => {
        expect(key).toBe(PLUGINS_STORAGE_KEY);
        return JSON.stringify([persisted, { id: 'bad', name: 4, code: 'x' }]);
      },
    });

    expect(loaded[0]).toMatchObject({ id: 'persisted-1', category: 'Geometria' });
    expect(loaded).toHaveLength(1 + INTEGRATION_PLUGIN_CATALOG.length);
  });

  it('persists plugins and safely handles absent storage and quota errors', () => {
    const plugins = [makePlugin()];
    const setItem = vi.fn();
    savePersistedPlugins({ setItem }, plugins);
    expect(setItem).toHaveBeenCalledWith(PLUGINS_STORAGE_KEY, JSON.stringify(plugins));
    expect(() => savePersistedPlugins(null, plugins)).not.toThrow();
    expect(() => savePersistedPlugins({ setItem: () => { throw new Error('quota'); } }, plugins)).not.toThrow();
  });

  it('keeps exported category and template catalogs internally consistent', () => {
    expect(PLUGIN_CATEGORIES).toContain('Geometria');
    expect(PLUGIN_STARTER_TEMPLATES.length).toBeGreaterThan(0);
    expect(ALL_INITIAL_PLUGINS.length).toBeGreaterThanOrEqual(INTEGRATION_PLUGIN_CATALOG.length);
  });
});
