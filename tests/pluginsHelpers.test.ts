import { describe, expect, it, vi } from 'vitest';
import {
  ALL_INITIAL_PLUGINS,
  DEFAULT_PLUGINS,
  INTEGRATION_PLUGIN_CATALOG,
  PLUGIN_CATEGORIES,
  PLUGIN_STARTER_TEMPLATES,
  PLUGINS_STORAGE_KEY,
  createCustomPlugin,
  loadPersistedPlugins,
  mergeOfficialIntegrationPlugins,
  normalizeExecutionMode,
  normalizePluginCategory,
  parsePluginManifestJson,
  savePersistedPlugins,
} from '../src/kernel/plugins';
import type { CadPlugin } from '../src/types/cad';

function memoryStorage(initial: Record<string, string> = {}) {
  const values = new Map(Object.entries(initial));
  return {
    values,
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => values.set(key, value),
  };
}

describe('plugin catalog and manifest helpers', () => {
  it('normalizes categories and execution modes, including invalid inputs', () => {
    for (const category of PLUGIN_CATEGORIES) {
      expect(normalizePluginCategory(category)).toBe(category);
    }
    expect(normalizePluginCategory('  BIM  ')).toBe('BIM');
    expect(normalizePluginCategory('unknown')).toBe('Geometria');
    expect(normalizePluginCategory(null)).toBe('Geometria');

    expect(normalizeExecutionMode('local')).toBe('local');
    expect(normalizeExecutionMode('gemini-native')).toBe('gemini-native');
    expect(normalizeExecutionMode('server-api')).toBe('server-api');
    expect(normalizeExecutionMode('remote')).toBe('local');
    expect(normalizeExecutionMode(undefined)).toBe('local');
  });

  it('creates plugins from explicit, category, and default templates', () => {
    const explicit = createCustomPlugin({
      name: '  Hélice Especial  ',
      templateId: 'bim-perimeter-weight',
      category: 'Análise',
      customCode: ' return 42; ',
      executionMode: 'gemini-native',
      endpointUrl: '  https://example.invalid/run  ',
      modelOrTarget: '  model-x  ',
      serverEnvVar: '  TOKEN_X  ',
      useGpu: true,
      enabled: false,
      author: '  Equipe  ',
      description: '  Descrição  ',
    });
    expect(explicit.ok).toBe(true);
    if (explicit.ok) {
      expect(explicit.plugin.id).toMatch(/^plugin-helice-especial-/);
      expect(explicit.plugin.category).toBe('Análise');
      expect(explicit.plugin.code).toBe('return 42;');
      expect(explicit.plugin.runtimeConfig).toMatchObject({
        provider: 'gemini-native',
        executionMode: 'gemini-native',
        endpointUrl: 'https://example.invalid/run',
        modelOrTarget: 'model-x',
        serverEnvVar: 'TOKEN_X',
        useGpu: true,
      });
      expect(explicit.plugin.enabled).toBe(false);
      expect(explicit.plugin.author).toBe('Equipe');
      expect(explicit.plugin.description).toBe('Descrição');
    }

    const byCategory = createCustomPlugin({ name: 'Plugin BIM', category: 'BIM' });
    expect(byCategory.ok).toBe(true);
    if (byCategory.ok) {
      expect(byCategory.plugin.code).toBe(PLUGIN_STARTER_TEMPLATES.find((t) => t.category === 'BIM')?.code.trim());
      expect(byCategory.plugin.runtimeConfig?.endpointUrl).toBe('http://127.0.0.1:8080/v1');
    }

    const fallback = createCustomPlugin({ name: '!!!', category: 'invalid' as never });
    expect(fallback.ok).toBe(true);
    if (fallback.ok) {
      expect(fallback.plugin.id).toMatch(/^plugin-custom-/);
      expect(fallback.plugin.category).toBe('Geometria');
      expect(fallback.plugin.code).toBe(PLUGIN_STARTER_TEMPLATES[0].code.trim());
      expect(fallback.plugin.runtimeConfig?.provider).toBe('nurbs-sandbox');
    }
  });


  it('uses mode-specific defaults when the selected template has no runtime configuration', () => {
    const gemini = createCustomPlugin({
      name: 'Gemini sem template',
      category: 'BIM',
      executionMode: 'gemini-native',
    });
    expect(gemini.ok).toBe(true);
    if (gemini.ok) {
      expect(gemini.plugin.runtimeConfig).toMatchObject({
        provider: 'gemini-native',
        executionMode: 'gemini-native',
        endpointUrl: '/api/harness/run',
        modelOrTarget: 'gemini-4-hydrogen',
        serverEnvVar: 'GEMINI_API_KEY',
        useGpu: false,
      });
    }

    const serverApi = createCustomPlugin({
      name: 'API sem template',
      category: 'BIM',
      executionMode: 'server-api',
    });
    expect(serverApi.ok).toBe(true);
    if (serverApi.ok) {
      expect(serverApi.plugin.runtimeConfig).toMatchObject({
        provider: 'custom-api',
        executionMode: 'server-api',
        endpointUrl: '/api/harness/run',
        modelOrTarget: 'qwen2.5-0.5b-instruct',
        serverEnvVar: 'CUSTOM_LLM_API_KEY',
      });
    }
  });

  it('rejects short names and empty custom code', () => {
    expect(createCustomPlugin({ name: ' x ' })).toMatchObject({
      ok: false,
      error: expect.stringContaining('pelo menos 2 caracteres'),
    });
    expect(createCustomPlugin({ name: 'Plugin válido', customCode: '  ' })).toMatchObject({
      ok: false,
      error: expect.stringContaining('não pode ficar vazio'),
    });
  });

  it('uses collision-safe IDs when the generated identifier already exists', () => {
    const now = 123456789;
    const suffix = now.toString(36).slice(-4);
    vi.spyOn(Date, 'now').mockReturnValue(now);
    try {
      const first = createCustomPlugin({ name: 'Mesmo Nome' });
      expect(first.ok).toBe(true);
      const candidate = `plugin-mesmo-nome-${suffix}`;
      const second = createCustomPlugin({ name: 'Mesmo Nome', existingIds: [candidate] });
      expect(second.ok).toBe(true);
      if (second.ok) expect(second.plugin.id).toBe('plugin-mesmo-nome-1');
    } finally {
      vi.restoreAllMocks();
    }
  });

  it('parses malformed, non-object, incomplete, and valid manifests', () => {
    expect(parsePluginManifestJson('{broken')).toMatchObject({ ok: false });
    expect(parsePluginManifestJson('null')).toMatchObject({ ok: false });
    expect(parsePluginManifestJson('[]')).toMatchObject({ ok: false });
    expect(parsePluginManifestJson(JSON.stringify({ name: 'A' }))).toMatchObject({ ok: false });
    expect(parsePluginManifestJson(JSON.stringify({ name: 'Plugin', code: ' ' }))).toMatchObject({
      ok: false,
    });

    const imported = parsePluginManifestJson(
      JSON.stringify({
        name: '  Plugin Importado  ',
        code: ' return { summary: "importado" }; ',
        category: 'invalid',
        author: '  ',
        description: '  ',
        version: '  ',
        enabled: 'yes',
        runtimeConfig: {
          executionMode: 'invalid',
          endpointUrl: '  ',
          modelOrTarget: '  ',
          serverEnvVar: '  ',
          useGpu: false,
        },
      })
    );
    expect(imported.ok).toBe(true);
    if (imported.ok) {
      expect(imported.plugin.name).toBe('Plugin Importado');
      expect(imported.plugin.category).toBe('Geometria');
      expect(imported.plugin.author).toBe('Desenvolvedor Local');
      expect(imported.plugin.description).toBe('Plugin importado via manifesto JSON.');
      expect(imported.plugin.version).toBe('1.0.0');
      expect(imported.plugin.enabled).toBe(true);
      expect(imported.plugin.runtimeConfig).toMatchObject({
        executionMode: 'local',
        endpointUrl: 'http://127.0.0.1:8080/v1',
        modelOrTarget: 'qwen2.5-0.5b-instruct',
        serverEnvVar: '',
        useGpu: false,
      });
    }


    const thirdParty = parsePluginManifestJson(
      JSON.stringify({ name: 'Plugin terceiro', code: 'return true;', author: 7 })
    );
    expect(thirdParty.ok).toBe(true);
    if (thirdParty.ok) {
      expect(thirdParty.plugin.author).toBe('Terceiro');
      expect(thirdParty.plugin.description).toBe('Plugin importado via manifesto JSON.');
      expect(thirdParty.plugin.runtimeConfig?.executionMode).toBe('local');
    }
\n    const versioned = parsePluginManifestJson(
      JSON.stringify({
        name: 'Versão customizada',
        code: 'return true;',
        version: ' 2.4.0 ',
        category: 'BIM',
        enabled: false,
        runtimeConfig: { executionMode: 'server-api', serverEnvVar: 'API_KEY' },
      })
    );
    expect(versioned.ok).toBe(true);
    if (versioned.ok) {
      expect(versioned.plugin.version).toBe('2.4.0');
      expect(versioned.plugin.enabled).toBe(false);
      expect(versioned.plugin.runtimeConfig?.executionMode).toBe('server-api');
      expect(versioned.plugin.runtimeConfig?.serverEnvVar).toBe('API_KEY');
    }
  });

  it('merges official integrations without duplicating existing IDs', () => {
    const current = [INTEGRATION_PLUGIN_CATALOG[0], DEFAULT_PLUGINS[0]];
    const merged = mergeOfficialIntegrationPlugins(current);
    expect(merged).toHaveLength(current.length + INTEGRATION_PLUGIN_CATALOG.length - 1);
    expect(merged.filter((p) => p.id === current[0].id)).toHaveLength(1);
    expect(merged).toContain(current[1]);
    expect(merged.some((p) => p.id === 'plugin-google-colab-gpu')).toBe(true);
  });
});

describe('plugin persistence', () => {
  it('returns defaults for missing, empty, malformed, or entirely invalid storage', () => {
    expect(loadPersistedPlugins(null)).toBe(ALL_INITIAL_PLUGINS);
    expect(loadPersistedPlugins(undefined)).toBe(ALL_INITIAL_PLUGINS);
    expect(loadPersistedPlugins(memoryStorage())).toBe(ALL_INITIAL_PLUGINS);
    expect(
      loadPersistedPlugins(memoryStorage({ [PLUGINS_STORAGE_KEY]: '[]' }))
    ).toBe(ALL_INITIAL_PLUGINS);
    expect(
      loadPersistedPlugins(memoryStorage({ [PLUGINS_STORAGE_KEY]: '{invalid' }))
    ).toBe(ALL_INITIAL_PLUGINS);
    expect(
      loadPersistedPlugins(
        memoryStorage({ [PLUGINS_STORAGE_KEY]: JSON.stringify([null, 3, { id: 4 }, { id: 'x' }, { id: 'y', name: 'sem código' }]) })
      )
    ).toBe(ALL_INITIAL_PLUGINS);
  });

  it('normalizes valid persisted plugins and adds missing official integrations', () => {
    const valid: CadPlugin = {
      ...DEFAULT_PLUGINS[0],
      id: 'persisted-custom',
      name: 'Persistido',
      category: 'not-a-category' as never,
    };
    const loaded = loadPersistedPlugins(
      memoryStorage({ [PLUGINS_STORAGE_KEY]: JSON.stringify([valid]) })
    );
    expect(loaded.find((p) => p.id === 'persisted-custom')?.category).toBe('Geometria');
    expect(loaded.some((p) => p.id === 'plugin-google-firebase')).toBe(true);
  });

  it('fails closed when storage access throws and ignores quota errors on save', () => {
    const throwingRead = {
      getItem: () => {
        throw new Error('storage unavailable');
      },
    };
    expect(loadPersistedPlugins(throwingRead)).toBe(ALL_INITIAL_PLUGINS);

    const throwingWrite = {
      setItem: () => {
        throw new Error('quota exceeded');
      },
    };
    expect(() => savePersistedPlugins(throwingWrite, DEFAULT_PLUGINS)).not.toThrow();
    expect(() => savePersistedPlugins(null, DEFAULT_PLUGINS)).not.toThrow();
  });

  it('persists the complete plugin list under the versioned storage key', () => {
    const storage = memoryStorage();
    savePersistedPlugins(storage, DEFAULT_PLUGINS);
    expect(storage.getItem(PLUGINS_STORAGE_KEY)).toBe(JSON.stringify(DEFAULT_PLUGINS));
  });
});
