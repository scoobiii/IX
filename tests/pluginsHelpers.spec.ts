import assert from 'node:assert/strict';
import test from 'node:test';
import {
  ALL_INITIAL_PLUGINS,
  DEFAULT_PLUGINS,
  INTEGRATION_PLUGIN_CATALOG,
  PLUGIN_STARTER_TEMPLATES,
  createCustomPlugin,
  loadPersistedPlugins,
  normalizeExecutionMode,
  normalizePluginCategory,
  parsePluginManifestJson,
  savePersistedPlugins,
} from '../src/kernel/plugins';

test('INTEGRATION_PLUGIN_CATALOG provides Google SQL, gcloud, Colab GPU, Harness, DeepSeek, Gemini Native, and GitHub', () => {
  const ids = INTEGRATION_PLUGIN_CATALOG.map((p) => p.id);
  for (const requiredId of [
    'plugin-google-firebase',
    'plugin-google-sql',
    'plugin-google-gcloud',
    'plugin-google-colab-gpu',
    'plugin-harness-qwen',
    'plugin-harness-deepseek',
    'plugin-gemini-nativo',
    'plugin-github-sync',
  ]) {
    assert.ok(ids.includes(requiredId), `Missing official plugin ${requiredId}`);
  }
  const colab = INTEGRATION_PLUGIN_CATALOG.find((p) => p.id === 'plugin-google-colab-gpu');
  assert.equal(colab?.runtimeConfig?.useGpu, true);
  const gemini = INTEGRATION_PLUGIN_CATALOG.find((p) => p.id === 'plugin-gemini-nativo');
  assert.equal(gemini?.runtimeConfig?.executionMode, 'gemini-native');
  assert.equal(gemini?.runtimeConfig?.serverEnvVar, 'GEMINI_API_KEY');
});

test('createCustomPlugin validates required name and applies chosen template and runtimeConfig', () => {
  const invalid = createCustomPlugin({ name: ' ' });
  assert.equal(invalid.ok, false);

  const valid = createCustomPlugin({
    name: 'Reforço Aerodinâmico',
    category: 'BIM',
    author: 'Equipe Estrutural',
    templateId: 'bim-perimeter-weight',
    executionMode: 'server-api',
    endpointUrl: 'http://127.0.0.1:11434/v1',
    modelOrTarget: 'deepseek-r1:7b',
    serverEnvVar: 'DEEPSEEK_API_KEY',
  });
  assert.equal(valid.ok, true);
  if (valid.ok) {
    assert.equal(valid.plugin.name, 'Reforço Aerodinâmico');
    assert.equal(valid.plugin.category, 'BIM');
    assert.equal(valid.plugin.author, 'Equipe Estrutural');
    assert.equal(valid.plugin.enabled, true);
    assert.match(valid.plugin.id, /^plugin-reforco-aerodinamico-/);
    assert.equal(valid.plugin.code, PLUGIN_STARTER_TEMPLATES[1].code.trim());
    assert.equal(valid.plugin.runtimeConfig?.executionMode, 'server-api');
    assert.equal(valid.plugin.runtimeConfig?.modelOrTarget, 'deepseek-r1:7b');
  }
});

test('parsePluginManifestJson handles invalid JSON, missing fields, and valid manifest', () => {
  const malformed = parsePluginManifestJson('{broken');
  assert.equal(malformed.ok, false);

  const missingCode = parsePluginManifestJson(JSON.stringify({ name: 'Sem Codigo' }));
  assert.equal(missingCode.ok, false);

  const ok = parsePluginManifestJson(
    JSON.stringify({
      name: 'Filtro Z-Axis',
      category: 'IA & Harness',
      version: '2.4.0',
      author: 'Studio Lab',
      code: 'return { summary: "OK" };',
      runtimeConfig: {
        executionMode: 'local',
        endpointUrl: 'http://127.0.0.1:8080/v1',
        modelOrTarget: 'qwen2.5-0.5b',
        serverEnvVar: '',
      },
    })
  );
  assert.equal(ok.ok, true);
  if (ok.ok) {
    assert.equal(ok.plugin.name, 'Filtro Z-Axis');
    assert.equal(ok.plugin.category, 'IA & Harness');
    assert.equal(ok.plugin.version, '2.4.0');
    assert.equal(ok.plugin.runtimeConfig?.executionMode, 'local');
  }
});

test('normalize helpers and localStorage persistence merge official integrations safely', () => {
  assert.equal(normalizePluginCategory('Invalid'), 'Geometria');
  assert.equal(normalizePluginCategory('Google & Cloud'), 'Google & Cloud');
  assert.equal(normalizeExecutionMode('unknown'), 'local');
  assert.equal(normalizeExecutionMode('gemini-native'), 'gemini-native');

  const store = new Map<string, string>();
  const mockStorage = {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => {
      store.set(k, v);
    },
  };

  assert.deepEqual(loadPersistedPlugins(mockStorage), ALL_INITIAL_PLUGINS);
  const customList = [
    ...DEFAULT_PLUGINS,
    {
      ...DEFAULT_PLUGINS[0],
      id: 'plugin-persisted-1',
      name: 'Plugin Persistido',
    },
  ];
  savePersistedPlugins(mockStorage, customList);
  const loaded = loadPersistedPlugins(mockStorage);
  assert.equal(loaded.length, DEFAULT_PLUGINS.length + 1 + INTEGRATION_PLUGIN_CATALOG.length);
  assert.ok(loaded.some((p) => p.id === 'plugin-persisted-1'));
  assert.ok(loaded.some((p) => p.id === 'plugin-google-colab-gpu'));

  store.set('parametrix.custom_plugins.v1', '{invalid-json');
  assert.deepEqual(loadPersistedPlugins(mockStorage), ALL_INITIAL_PLUGINS);
});
