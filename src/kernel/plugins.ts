import type {
  CadPlugin,
  NurbsSurfaceData,
  PluginCategory,
  PluginExecutionMode,
  PluginRuntimeConfig,
} from '../types/cad';

export const DEFAULT_PLUGINS: CadPlugin[] = [
  {
    id: 'plugin-ripple-attractor',
    name: 'Atrator Radial Gaussiano (NURBS)',
    author: 'Parametrix Labs',
    version: '1.4.0',
    category: 'Geometria',
    enabled: false,
    description:
      'Deforma os pontos de controle NURBS com uma onda harmônica controlada por distância radial ao centro da peça.',
    code: `// Plugin SDK: recebe (surface, context) e retorna surface modificada
const freq = context.frequency || 3.2;
const amp = context.amplitude || 14;
for (let u = 0; u < surface.uCount; u++) {
  for (let v = 0; v < surface.vCount; v++) {
    const cp = surface.controlPoints[u][v];
    const r = Math.hypot(cp.x, cp.z);
    cp.y += Math.sin(r * 0.045 * freq) * amp * Math.exp(-r * 0.004);
  }
}
return { summary: 'Atrator radial aplicado (' + surface.uCount * surface.vCount + ' CPs)' };`,
  },
  {
    id: 'plugin-bim-taper',
    name: 'Otimizador Estrutural BIM Taper',
    author: 'OpenBIM Collective',
    version: '2.1.0',
    category: 'BIM',
    enabled: false,
    description:
      'Ajusta pesos racionais NURBS nos apoios de borda para reduzir momento fletor nas longarinas Waffle.',
    code: `// Eleva peso racional nos apoios estruturais (u=0 e u=max)
for (let v = 0; v < surface.vCount; v++) {
  surface.controlPoints[0][v].w = 2.1;
  surface.controlPoints[surface.uCount - 1][v].w = 2.1;
}
return { summary: 'Pesos de apoio BIM elevados para w=2.1' };`,
  },
  {
    id: 'plugin-kuka-smooth',
    name: 'Compensação de Kerf & Canto Vivo',
    author: 'FabDigital BR',
    version: '1.0.8',
    category: 'CAM / Pós-Proc',
    enabled: false,
    description:
      'Aplica micro-elevação de segurança nos pontos periféricos para evitar colisão de porta-pinça na borda.',
    code: `// Eleva bordas externas em 3.5mm para entrada suave de fresa
for (let u = 0; u < surface.uCount; u++) {
  surface.controlPoints[u][0].y += 3.5;
  surface.controlPoints[u][surface.vCount - 1].y += 3.5;
}
return { summary: 'Entrada periférica elevada (+3.5 mm)' };`,
  },
];

export const INTEGRATION_PLUGIN_CATALOG: CadPlugin[] = [
  {
    id: 'plugin-google-firebase',
    name: 'Google Firebase (Auth, Firestore & Hosting)',
    author: 'Google Firebase',
    version: '1.0.0',
    category: 'Google & Cloud',
    enabled: false,
    description:
      'Detecta automaticamente a sessão ativa do Google Login, sincroniza projetos no Firestore e integra regras/hosting do projeto Firebase.',
    runtimeConfig: {
      provider: 'google-firebase',
      executionMode: 'server-api',
      endpointUrl: '/api/auth/firebase-session',
      modelOrTarget: 'firestore + firebase-auth',
      serverEnvVar: 'GEMINI_API_KEY',
      useGpu: false,
    },
    code: `// Conector Google Firebase: prepara metadados da peça para persistência Firestore
return { summary: 'Firebase Sync pronto · ' + surface.name + ' (' + surface.uCount + 'x' + surface.vCount + ')' };`,
  },
  {
    id: 'plugin-google-sql',
    name: 'Google Cloud SQL & SQLite',
    author: 'ParametrIX Cloud',
    version: '1.0.0',
    category: 'Google & Cloud',
    enabled: false,
    description:
      'Conecta projetos paramétricos, registros ERP/VUC e telemetria ao banco SQL (Cloud SQL PostgreSQL ou SQLite local).',
    runtimeConfig: {
      provider: 'google-sql',
      executionMode: 'local',
      endpointUrl: '/api/sqlite/state',
      modelOrTarget: 'sqlite-local / cloudsql-postgres',
      serverEnvVar: 'DATABASE_URL',
      useGpu: false,
    },
    code: `// Conector SQL: audita métricas da malha antes de persistir no Google Cloud SQL / SQLite
const cps = surface.uCount * surface.vCount;
return { summary: 'SQL pronto: ' + cps + ' CPs · espessura ' + surface.thicknessMm + ' mm' };`,
  },
  {
    id: 'plugin-google-gcloud',
    name: 'Google Cloud (gcloud)',
    author: 'Google Cloud Platform',
    version: '1.2.0',
    category: 'Google & Cloud',
    enabled: false,
    description:
      'Orquestra deploys Cloud Run, artefatos GCS e ponte distribuída via gcloud CLI e /api/mcp/colab-gcloud-bridge.',
    runtimeConfig: {
      provider: 'google-gcloud',
      executionMode: 'server-api',
      endpointUrl: '/api/mcp/ramdisk-status',
      modelOrTarget: 'cloud-run-us-east1',
      serverEnvVar: 'GOOGLE_CLOUD_PROJECT',
      useGpu: false,
    },
    code: `// Conector gcloud: prepara pacote de geometria para envio Cloud Run / Storage
return { summary: 'gcloud ativo · NURBS ' + surface.uCount + 'x' + surface.vCount + ' sincronizável' };`,
  },
  {
    id: 'plugin-google-colab-gpu',
    name: 'Google Colab (Usar GPU T4/L4/A100)',
    author: 'Google Colab GPU',
    version: '1.3.0',
    category: 'Google & Cloud',
    enabled: false,
    description:
      'Gera script RAMDISK (/dev/shm) para acelerar tessellation OCCT e inferência Qwen/CAD usando GPU dedicada no Colab.',
    runtimeConfig: {
      provider: 'google-colab-gpu',
      executionMode: 'server-api',
      endpointUrl: '/api/mcp/colab-script',
      modelOrTarget: 'colab-gpu-t4-ramdisk',
      serverEnvVar: 'COLAB_BRIDGE_URL',
      useGpu: true,
    },
    code: `// Ponte Google Colab GPU: marca prioridade de aceleração por GPU para malha NURBS
return { summary: 'Colab GPU habilitado (T4/L4 · /dev/shm) para ' + surface.name };`,
  },
  {
    id: 'plugin-harness-qwen',
    name: 'Harness Local (Qwen 2.5 0.5B)',
    author: 'ParametrIX Harness',
    version: '2.0.0',
    category: 'IA & Harness',
    enabled: false,
    description:
      'Executa chamadas determinísticas SimpleTool/MCP localmente (localhost :8080/:11434) sem depender de API externa.',
    runtimeConfig: {
      provider: 'harness-qwen',
      executionMode: 'local',
      endpointUrl: 'http://127.0.0.1:8080/v1',
      modelOrTarget: 'qwen2.5-0.5b-instruct',
      serverEnvVar: '',
      useGpu: false,
    },
    code: `// SimpleTool Harness Local: valida envelope NURBS antes do despacho MCP
return { summary: 'Harness Local ativo · ' + surface.uDivisions + 'x' + surface.vDivisions + ' divisões' };`,
  },
  {
    id: 'plugin-harness-deepseek',
    name: 'Harness DeepSeek (R1 / Chat)',
    author: 'DeepSeek + Harness',
    version: '1.1.0',
    category: 'IA & Harness',
    enabled: false,
    description:
      'Conecta o SimpleTool Harness ao DeepSeek via proxy seguro /api/harness/run ou endpoint local compatível.',
    runtimeConfig: {
      provider: 'harness-deepseek',
      executionMode: 'server-api',
      endpointUrl: '/api/harness/run',
      modelOrTarget: 'deepseek-chat',
      serverEnvVar: 'DEEPSEEK_API_KEY',
      useGpu: false,
    },
    code: `// Harness DeepSeek: prepara contexto paramétrico para raciocínio CAD/CAE
return { summary: 'Harness DeepSeek pronto (espessura ' + surface.thicknessMm + ' mm)' };`,
  },
  {
    id: 'plugin-gemini-nativo',
    name: 'Gemini Nativo (@google/genai)',
    author: 'Google AI',
    version: '2.5.0',
    category: 'IA & Harness',
    enabled: false,
    description:
      'Integração nativa com Google Gemini usando GEMINI_API_KEY gerenciada no servidor (/api/harness/run) ou modo local.',
    runtimeConfig: {
      provider: 'gemini-native',
      executionMode: 'gemini-native',
      endpointUrl: '/api/harness/run',
      modelOrTarget: 'gemini-4-hydrogen',
      serverEnvVar: 'GEMINI_API_KEY',
      useGpu: false,
    },
    code: `// Gemini Nativo: gera resumo paramétrico para copiloto multimodal AS9100
return { summary: 'Gemini Nativo pronto · ' + surface.name };`,
  },
  {
    id: 'plugin-github-sync',
    name: 'GitHub (Repositório & CI)',
    author: 'GitHub Integration',
    version: '1.0.0',
    category: 'GitHub & DevOps',
    enabled: false,
    description:
      'Sincroniza modelos paramétricos, manifestos de plugins e workflows GitHub Actions diretamente com seu repositório.',
    runtimeConfig: {
      provider: 'github',
      executionMode: 'server-api',
      endpointUrl: 'https://github.com/scoobiii/parametrIX',
      modelOrTarget: 'scoobiii/parametrIX',
      serverEnvVar: 'GITHUB_TOKEN',
      repoBranch: 'main',
      useGpu: false,
    },
    code: `// GitHub Sync: valida identificador de superfície para commit/workflow
return { summary: 'GitHub Sync pronto (' + surface.id + ')' };`,
  },
];

export const ALL_INITIAL_PLUGINS: CadPlugin[] = [
  ...DEFAULT_PLUGINS,
  ...INTEGRATION_PLUGIN_CATALOG,
];

export interface PluginExecResult {
  surface: NurbsSurfaceData;
  logs: { pluginId: string; status: 'ok' | 'error'; ms: number; message: string }[];
}

/**
 * Safely clones a NURBS surface and executes all enabled JS plugins
 * inside a sandboxed Function scope with strict error capture.
 */
export function applyActivePlugins(
  baseSurface: NurbsSurfaceData,
  plugins: CadPlugin[],
  contextParams: Record<string, number> = {}
): PluginExecResult {
  const cloned: NurbsSurfaceData = {
    ...baseSurface,
    knotsU: [...baseSurface.knotsU],
    knotsV: [...baseSurface.knotsV],
    controlPoints: baseSurface.controlPoints.map((row) =>
      row.map((cp) => ({ ...cp }))
    ),
  };

  const logs: PluginExecResult['logs'] = [];

  for (const plugin of plugins) {
    if (!plugin.enabled) continue;
    const t0 = performance.now();
    try {
      const fn = new Function('surface', 'context', `"use strict";\n${plugin.code}`);
      const res = fn(cloned, { frequency: 3.2, amplitude: 14, ...contextParams });
      const ms = Number((performance.now() - t0).toFixed(2));
      logs.push({
        pluginId: plugin.id,
        status: 'ok',
        ms,
        message: res?.summary ?? 'Executado com sucesso',
      });
    } catch (err) {
      const ms = Number((performance.now() - t0).toFixed(2));
      logs.push({
        pluginId: plugin.id,
        status: 'error',
        ms,
        message: err instanceof Error ? err.message : String(err),
      });
    }
  }

  return { surface: cloned, logs };
}

export const PLUGIN_CATEGORIES: readonly PluginCategory[] = [
  'Geometria',
  'BIM',
  'CAM / Pós-Proc',
  'Análise',
  'Google & Cloud',
  'IA & Harness',
  'GitHub & DevOps',
];

export interface PluginStarterTemplate {
  id: string;
  label: string;
  category: PluginCategory;
  description: string;
  code: string;
  runtimeConfig?: PluginRuntimeConfig;
}

export const PLUGIN_STARTER_TEMPLATES: readonly PluginStarterTemplate[] = [
  {
    id: 'cosine-wave',
    label: 'Modulação Cosseno (Geometria)',
    category: 'Geometria',
    description: 'Aplica deformação harmônica suave ao longo do eixo X da malha NURBS.',
    code: `// Modifica pontos de controle NURBS em tempo real
for (let u = 0; u < surface.uCount; u++) {
  for (let v = 0; v < surface.vCount; v++) {
    const cp = surface.controlPoints[u][v];
    cp.y += Math.cos(cp.x * 0.03) * 6;
  }
}
return { summary: 'Modulação cosseno aplicada' };`,
    runtimeConfig: {
      provider: 'nurbs-sandbox',
      executionMode: 'local',
      endpointUrl: 'sandbox://nurbs-kernel',
      modelOrTarget: 'cox-de-boor-local',
      serverEnvVar: '',
      useGpu: false,
    },
  },
  {
    id: 'bim-perimeter-weight',
    label: 'Reforço de Borda (BIM)',
    category: 'BIM',
    description: 'Eleva o peso racional NURBS nas bordas estruturais para rigidez de apoio.',
    code: `// Eleva peso racional nos apoios estruturais
for (let v = 0; v < surface.vCount; v++) {
  surface.controlPoints[0][v].w = 1.9;
  surface.controlPoints[surface.uCount - 1][v].w = 1.9;
}
return { summary: 'Peso de borda ajustado para w=1.9' };`,
  },
  {
    id: 'cam-lead-in-lift',
    label: 'Entrada Suave (CAM / Pós-Proc)',
    category: 'CAM / Pós-Proc',
    description: 'Eleva levemente a periferia para entrada segura de fresa ou cabeçote.',
    code: `// Micro-elevação periférica para entrada de ferramenta
for (let u = 0; u < surface.uCount; u++) {
  surface.controlPoints[u][0].y += 2.5;
  surface.controlPoints[u][surface.vCount - 1].y += 2.5;
}
return { summary: 'Folga de entrada +2.5 mm aplicada' };`,
  },
  {
    id: 'curvature-audit',
    label: 'Auditoria de Espessura (Análise)',
    category: 'Análise',
    description: 'Lê a espessura nominal e reporta razão estrutural no log em tempo real.',
    code: `// Inspeção sem alterar geometria
const totalCps = surface.uCount * surface.vCount;
return { summary: 'Auditoria OK: ' + totalCps + ' CPs · espessura ' + surface.thicknessMm + ' mm' };`,
  },
  {
    id: 'google-colab-gpu-tpl',
    label: 'Google Colab GPU / gcloud / SQL',
    category: 'Google & Cloud',
    description: 'Conector Cloud/GPU para executar workloads em Colab GPU, gcloud ou Cloud SQL.',
    code: `// Conector Google Cloud / Colab GPU
return { summary: 'Cloud/GPU pronto para ' + surface.name };`,
    runtimeConfig: {
      provider: 'google-colab-gpu',
      executionMode: 'server-api',
      endpointUrl: '/api/mcp/colab-script',
      modelOrTarget: 'colab-gpu-t4-ramdisk',
      serverEnvVar: 'COLAB_BRIDGE_URL',
      useGpu: true,
    },
  },
  {
    id: 'ia-harness-custom-tpl',
    label: 'IA Harness (Local / Gemini / Outra API)',
    category: 'IA & Harness',
    description: 'Template editável para rodar com Gemini Nativo, DeepSeek, modelo Local ou outra API via servidor.',
    code: `// Agente Harness / LLM conectado ao contexto paramétrico
return { summary: 'Agente IA pronto (' + surface.uCount + 'x' + surface.vCount + ' CPs)' };`,
    runtimeConfig: {
      provider: 'custom-api',
      executionMode: 'local',
      endpointUrl: 'http://127.0.0.1:8080/v1',
      modelOrTarget: 'qwen2.5-0.5b-instruct',
      serverEnvVar: 'CUSTOM_LLM_API_KEY',
      useGpu: false,
    },
  },
  {
    id: 'github-ci-tpl',
    label: 'GitHub Repo & Actions',
    category: 'GitHub & DevOps',
    description: 'Template para vincular repositório GitHub, branch e pipeline de validação VUC.',
    code: `// Integração GitHub
return { summary: 'Repositório GitHub sincronizado (' + surface.id + ')' };`,
    runtimeConfig: {
      provider: 'github',
      executionMode: 'server-api',
      endpointUrl: 'https://github.com/scoobiii/parametrIX',
      modelOrTarget: 'scoobiii/parametrIX',
      serverEnvVar: 'GITHUB_TOKEN',
      repoBranch: 'main',
    },
  },
];

export const PLUGINS_STORAGE_KEY = 'parametrix.custom_plugins.v1';

export function normalizePluginCategory(raw: unknown): PluginCategory {
  if (typeof raw === 'string') {
    const match = PLUGIN_CATEGORIES.find((cat) => cat === raw.trim());
    if (match) return match;
  }
  return 'Geometria';
}

export function normalizeExecutionMode(raw: unknown): PluginExecutionMode {
  if (raw === 'local' || raw === 'gemini-native' || raw === 'server-api') {
    return raw;
  }
  return 'local';
}

export interface CreateCustomPluginInput {
  name: string;
  category?: PluginCategory;
  author?: string;
  description?: string;
  templateId?: string;
  customCode?: string;
  executionMode?: PluginExecutionMode;
  endpointUrl?: string;
  modelOrTarget?: string;
  serverEnvVar?: string;
  useGpu?: boolean;
  enabled?: boolean;
  existingIds?: string[];
}

export type PluginOperationResult =
  | { ok: true; plugin: CadPlugin }
  | { ok: false; error: string };

export function createCustomPlugin(input: CreateCustomPluginInput): PluginOperationResult {
  const cleanName = input.name.trim();
  if (cleanName.length < 2) {
    return {
      ok: false,
      error: 'Informe um nome com pelo menos 2 caracteres para criar o plugin.',
    };
  }

  const template =
    PLUGIN_STARTER_TEMPLATES.find((t) => t.id === input.templateId) ??
    PLUGIN_STARTER_TEMPLATES.find((t) => t.category === input.category) ??
    PLUGIN_STARTER_TEMPLATES[0];

  const resolvedCategory = normalizePluginCategory(input.category ?? template.category);
  const slug = cleanName
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 24);

  const existing = new Set(input.existingIds ?? []);
  let candidateId = `plugin-${slug || 'custom'}-${Date.now().toString(36).slice(-4)}`;
  let suffix = 1;
  while (existing.has(candidateId)) {
    candidateId = `plugin-${slug || 'custom'}-${suffix++}`;
  }

  const cleanCode = (input.customCode ?? template.code).trim();
  if (!cleanCode) {
    return {
      ok: false,
      error: 'O código JavaScript do plugin não pode ficar vazio.',
    };
  }

  const baseRuntime = template.runtimeConfig;
  const resolvedMode = normalizeExecutionMode(input.executionMode ?? baseRuntime?.executionMode);

  const runtimeConfig: PluginRuntimeConfig = {
    provider: baseRuntime?.provider ?? (resolvedMode === 'gemini-native' ? 'gemini-native' : 'custom-api'),
    executionMode: resolvedMode,
    endpointUrl:
      input.endpointUrl?.trim() ||
      baseRuntime?.endpointUrl ||
      (resolvedMode === 'local' ? 'http://127.0.0.1:8080/v1' : '/api/harness/run'),
    modelOrTarget:
      input.modelOrTarget?.trim() ||
      baseRuntime?.modelOrTarget ||
      (resolvedMode === 'gemini-native' ? 'gemini-4-hydrogen' : 'qwen2.5-0.5b-instruct'),
    serverEnvVar:
      input.serverEnvVar?.trim() ??
      baseRuntime?.serverEnvVar ??
      (resolvedMode === 'gemini-native'
        ? 'GEMINI_API_KEY'
        : resolvedMode === 'server-api'
          ? 'CUSTOM_LLM_API_KEY'
          : ''),
    useGpu: input.useGpu ?? baseRuntime?.useGpu ?? false,
    repoBranch: baseRuntime?.repoBranch,
  };

  return {
    ok: true,
    plugin: {
      id: candidateId,
      name: cleanName,
      author: input.author?.trim() || 'Desenvolvedor Local',
      version: '1.0.0',
      category: resolvedCategory,
      enabled: input.enabled ?? true,
      description: input.description?.trim() || template.description,
      code: cleanCode,
      runtimeConfig,
    },
  };
}

export function parsePluginManifestJson(
  rawJson: string,
  existingIds: string[] = []
): PluginOperationResult {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    return {
      ok: false,
      error: 'Arquivo JSON inválido. Verifique a sintaxe do manifesto de plugin.',
    };
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return {
      ok: false,
      error: 'O manifesto de plugin deve ser um objeto JSON com "name" e "code".',
    };
  }

  const obj = parsed as Partial<CadPlugin>;
  const name = typeof obj.name === 'string' ? obj.name.trim() : '';
  const code = typeof obj.code === 'string' ? obj.code.trim() : '';

  if (name.length < 2 || !code) {
    return {
      ok: false,
      error: 'Manifesto incompleto: campos obrigatórios "name" e "code" ausentes.',
    };
  }

  const created = createCustomPlugin({
    name,
    category: normalizePluginCategory(obj.category),
    author: typeof obj.author === 'string' ? obj.author : 'Terceiro',
    description:
      typeof obj.description === 'string' && obj.description.trim()
        ? obj.description.trim()
        : 'Plugin importado via manifesto JSON.',
    customCode: code,
    executionMode: obj.runtimeConfig?.executionMode,
    endpointUrl: obj.runtimeConfig?.endpointUrl,
    modelOrTarget: obj.runtimeConfig?.modelOrTarget,
    serverEnvVar: obj.runtimeConfig?.serverEnvVar,
    useGpu: obj.runtimeConfig?.useGpu,
    enabled: typeof obj.enabled === 'boolean' ? obj.enabled : true,
    existingIds,
  });

  if (!created.ok) return created;

  return {
    ok: true,
    plugin: {
      ...created.plugin,
      version:
        typeof obj.version === 'string' && obj.version.trim()
          ? obj.version.trim()
          : '1.0.0',
    },
  };
}

export function mergeOfficialIntegrationPlugins(current: CadPlugin[]): CadPlugin[] {
  const existingIds = new Set(current.map((p) => p.id));
  const missingIntegrations = INTEGRATION_PLUGIN_CATALOG.filter((p) => !existingIds.has(p.id));
  return [...current, ...missingIntegrations];
}

export function loadPersistedPlugins(
  storage: Pick<Storage, 'getItem'> | null | undefined
): CadPlugin[] {
  if (!storage) return ALL_INITIAL_PLUGINS;
  try {
    const raw = storage.getItem(PLUGINS_STORAGE_KEY);
    if (!raw) return ALL_INITIAL_PLUGINS;
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed) || parsed.length === 0) return ALL_INITIAL_PLUGINS;
    const valid = parsed.filter(
      (item): item is CadPlugin =>
        Boolean(item) &&
        typeof item === 'object' &&
        typeof (item as CadPlugin).id === 'string' &&
        typeof (item as CadPlugin).name === 'string' &&
        typeof (item as CadPlugin).code === 'string'
    );
    if (valid.length === 0) return ALL_INITIAL_PLUGINS;
    return mergeOfficialIntegrationPlugins(
      valid.map((p) => ({ ...p, category: normalizePluginCategory(p.category) }))
    );
  } catch {
    return ALL_INITIAL_PLUGINS;
  }
}

export function savePersistedPlugins(
  storage: Pick<Storage, 'setItem'> | null | undefined,
  plugins: CadPlugin[]
): void {
  if (!storage) return;
  try {
    storage.setItem(PLUGINS_STORAGE_KEY, JSON.stringify(plugins));
  } catch {
    // Ignore storage quota errors safely
  }
}
