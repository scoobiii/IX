import React, { useMemo, useRef, useState } from 'react';
import {
  Activity,
  AlertCircle,
  CheckCircle2,
  Cloud,
  Code2,
  Cpu,
  Download,
  Flame,
  LogIn,
  Play,
  Plus,
  Puzzle,
  RotateCcw,
  Search,
  Server,
  ShieldCheck,
  Trash2,
  Upload,
} from 'lucide-react';
import { triggerBlobDownload } from '../kernel/cadFormats';
import {
  PLUGIN_CATEGORIES,
  PLUGIN_STARTER_TEMPLATES,
  createCustomPlugin,
  parsePluginManifestJson,
} from '../kernel/plugins';
import {
  FIRESTORE_TARGET_INFO,
  probeFirestoreConnectivity,
} from '../services/userWorkspaceStore';
import type {
  CadPlugin,
  PluginCategory,
  PluginExecutionMode,
  PluginRuntimeConfig,
} from '../types/cad';

interface PluginsSdkPanelProps {
  plugins: CadPlugin[];
  pluginLogs: { pluginId: string; status: 'ok' | 'error'; ms: number; message: string }[];
  onTogglePlugin: (id: string) => void;
  onUpdatePluginCode: (id: string, code: string) => void;
  onUpdatePluginRuntime?: (id: string, runtimeConfig: PluginRuntimeConfig) => void;
  onAddPlugin: (plugin: CadPlugin) => void;
  onDeletePlugin: (id: string) => void;
  googleUserEmail?: string | null;
  googleAccessToken?: string | null;
  isAuthenticatedSession?: boolean;
  onConnectGoogleDrive?: () => Promise<string | null | void>;
  onOpenLoginModal?: () => void;
  serverEnvCatalog?: Record<string, boolean>;
}

const DEFAULT_RUNTIME: PluginRuntimeConfig = {
  provider: 'nurbs-sandbox',
  executionMode: 'local',
  endpointUrl: 'http://127.0.0.1:8080/v1',
  modelOrTarget: 'qwen2.5-0.5b-instruct',
  serverEnvVar: '',
  useGpu: false,
};

const MODE_LABELS: Record<PluginExecutionMode, string> = {
  local: 'Local',
  'gemini-native': 'Gemini Nativo',
  'server-api': 'Outra API (.env)',
};

export const PluginsSdkPanel: React.FC<PluginsSdkPanelProps> = ({
  plugins,
  pluginLogs,
  onTogglePlugin,
  onUpdatePluginCode,
  onUpdatePluginRuntime,
  onAddPlugin,
  onDeletePlugin,
  googleUserEmail = null,
  googleAccessToken = null,
  isAuthenticatedSession = false,
  onConnectGoogleDrive,
  onOpenLoginModal,
  serverEnvCatalog = {},
}) => {
  const [selectedId, setSelectedId] = useState<string>(plugins[0]?.id ?? '');
  const [mobilePane, setMobilePane] = useState<'list' | 'editor'>('list');

  // Filter & Search
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<'Todas' | PluginCategory>('Todas');

  // Add Plugin Form State
  const [showNewForm, setShowNewForm] = useState(false);
  const [draftName, setDraftName] = useState('');
  const [draftCategory, setDraftCategory] = useState<PluginCategory>('Geometria');
  const [draftAuthor, setDraftAuthor] = useState('');
  const [draftDescription, setDraftDescription] = useState('');
  const [draftTemplateId, setDraftTemplateId] = useState<string>(PLUGIN_STARTER_TEMPLATES[0].id);
  const [draftExecutionMode, setDraftExecutionMode] = useState<PluginExecutionMode>('local');
  const [draftEndpointUrl, setDraftEndpointUrl] = useState('http://127.0.0.1:8080/v1');
  const [draftModelOrTarget, setDraftModelOrTarget] = useState('qwen2.5-0.5b-instruct');
  const [draftServerEnvVar, setDraftServerEnvVar] = useState('');
  const [draftUseGpu, setDraftUseGpu] = useState(false);

  // User feedback & connection probe
  const [formError, setFormError] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [probeBusy, setProbeBusy] = useState(false);
  const [colabScriptPreview, setColabScriptPreview] = useState<string | null>(null);
  const importInputRef = useRef<HTMLInputElement | null>(null);

  const filteredPlugins = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return plugins.filter((p) => {
      if (categoryFilter !== 'Todas' && p.category !== categoryFilter) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.description.toLowerCase().includes(q) ||
        p.author.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q) ||
        (p.runtimeConfig?.modelOrTarget?.toLowerCase().includes(q) ?? false)
      );
    });
  }, [plugins, searchQuery, categoryFilter]);

  const selected = plugins.find((p) => p.id === selectedId) ?? plugins[0] ?? null;
  const activeLog = selected ? pluginLogs.find((l) => l.pluginId === selected.id) : undefined;
  const activeCount = plugins.filter((p) => p.enabled).length;
  const selectedRuntime: PluginRuntimeConfig = selected?.runtimeConfig ?? DEFAULT_RUNTIME;
  const envVarNameClean = selectedRuntime.serverEnvVar.trim();
  const isEnvConfiguredOnServer = envVarNameClean
    ? Boolean(serverEnvCatalog[envVarNameClean])
    : false;

  const updateSelectedRuntime = (patch: Partial<PluginRuntimeConfig>) => {
    if (!selected || !onUpdatePluginRuntime) return;
    onUpdatePluginRuntime(selected.id, {
      ...selectedRuntime,
      ...patch,
    });
  };

  const handleModeSwitchInEditor = (mode: PluginExecutionMode) => {
    if (mode === 'local') {
      updateSelectedRuntime({
        executionMode: 'local',
        endpointUrl:
          selectedRuntime.provider === 'google-sql'
            ? '/api/sqlite/state'
            : selectedRuntime.endpointUrl.startsWith('/api/harness')
              ? 'http://127.0.0.1:8080/v1'
              : selectedRuntime.endpointUrl,
        modelOrTarget:
          selectedRuntime.modelOrTarget === 'gemini-4-hydrogen'
            ? 'qwen2.5-0.5b-instruct'
            : selectedRuntime.modelOrTarget,
      });
    } else if (mode === 'gemini-native') {
      updateSelectedRuntime({
        executionMode: 'gemini-native',
        endpointUrl: '/api/harness/run',
        modelOrTarget: 'gemini-4-hydrogen',
        serverEnvVar: 'GEMINI_API_KEY',
      });
    } else {
      updateSelectedRuntime({
        executionMode: 'server-api',
        endpointUrl:
          selectedRuntime.endpointUrl.startsWith('http://127.0.0.1')
            ? '/api/harness/run'
            : selectedRuntime.endpointUrl,
        serverEnvVar: selectedRuntime.serverEnvVar || 'DEEPSEEK_API_KEY',
      });
    }
    setStatusMessage(`Modo alterado para "${MODE_LABELS[mode]}".`);
  };

  const handleCreatePlugin = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setStatusMessage(null);

    const res = createCustomPlugin({
      name: draftName,
      category: draftCategory,
      author: draftAuthor,
      description: draftDescription,
      templateId: draftTemplateId,
      executionMode: draftExecutionMode,
      endpointUrl: draftEndpointUrl,
      modelOrTarget: draftModelOrTarget,
      serverEnvVar: draftServerEnvVar,
      useGpu: draftUseGpu,
      enabled: true,
      existingIds: plugins.map((p) => p.id),
    });

    if (!res.ok) {
      setFormError(res.error);
      return;
    }

    onAddPlugin(res.plugin);
    setSelectedId(res.plugin.id);
    setDraftName('');
    setDraftAuthor('');
    setDraftDescription('');
    setShowNewForm(false);
    setMobilePane('editor');
    setStatusMessage(`Plugin "${res.plugin.name}" adicionado e ativado.`);
  };

  const handleExportManifest = () => {
    if (!selected) return;
    const blob = new Blob([JSON.stringify(selected, null, 2)], {
      type: 'application/json',
    });
    triggerBlobDownload(blob, `${selected.id}.plugin.json`);
    setStatusMessage(`Manifesto "${selected.id}.plugin.json" exportado.`);
  };

  const handleImportManifest = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setFormError(null);
    setStatusMessage(null);

    try {
      const text = await file.text();
      const res = parsePluginManifestJson(
        text,
        plugins.map((p) => p.id)
      );
      if (!res.ok) {
        setFormError(res.error);
        return;
      }
      onAddPlugin(res.plugin);
      setSelectedId(res.plugin.id);
      setMobilePane('editor');
      setStatusMessage(`Plugin "${res.plugin.name}" importado via JSON e ativado.`);
    } catch {
      setFormError('Não foi possível ler o arquivo selecionado.');
    }
  };

  const handleApplyStarterTemplate = (templateId: string) => {
    if (!selected) return;
    const tpl = PLUGIN_STARTER_TEMPLATES.find((t) => t.id === templateId);
    if (!tpl) return;
    onUpdatePluginCode(selected.id, tpl.code);
    if (tpl.runtimeConfig && onUpdatePluginRuntime) {
      onUpdatePluginRuntime(selected.id, tpl.runtimeConfig);
    }
    setStatusMessage(`Template "${tpl.label}" aplicado ao editor.`);
  };

  const handleTestIntegration = async () => {
    if (!selected) return;
    setProbeBusy(true);
    setFormError(null);
    setStatusMessage(null);
    setColabScriptPreview(null);

    try {
      const provider = selectedRuntime.provider;
      if (provider === 'google-firebase') {
        const probe = await probeFirestoreConnectivity();
        const authLabel = googleUserEmail
          ? `Sessão Google ativa (${googleUserEmail})`
          : isAuthenticatedSession
            ? 'Sessão local ativa'
            : 'Visitante (conecte Google para gravar na nuvem)';
        const driveLabel = googleAccessToken ? 'Drive OAuth ativo' : 'Drive sob demanda';
        if (probe.reachable) {
          setStatusMessage(
            `Firebase conectado · Projeto ${FIRESTORE_TARGET_INFO.projectId} · DB ${FIRESTORE_TARGET_INFO.databaseId} · ${authLabel} · ${driveLabel}.`
          );
        } else {
          setFormError(
            probe.detail ||
              `Firestore inacessível no momento (${FIRESTORE_TARGET_INFO.projectId}).`
          );
        }
      } else if (provider === 'google-sql') {
        const resp = await fetch('/api/sqlite/state');
        if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
        const data = (await resp.json()) as { projects?: unknown[]; erpRecords?: unknown[] };
        setStatusMessage(
          `Google/SQL conectado: ${data.projects?.length ?? 0} projetos e ${data.erpRecords?.length ?? 0} registros ERP ativos${
            serverEnvCatalog.DATABASE_URL ? ' · DATABASE_URL detectada no .env.' : ' · SQLite local ativo.'
          }`
        );
      } else if (provider === 'google-colab-gpu') {
        const resp = await fetch('/api/mcp/colab-script');
        if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
        const payload = (await resp.json()) as { script?: string };
        setColabScriptPreview(payload.script ?? null);
        setStatusMessage(
          `Script Google Colab GPU (/dev/shm + OCCT + Qwen · GPU=${selectedRuntime.useGpu ? 'ATIVA' : 'CPU'}) gerado${
            googleUserEmail ? ` para ${googleUserEmail}` : ''
          }.`
        );
      } else if (provider === 'google-gcloud') {
        const resp = await fetch('/api/mcp/ramdisk-status');
        if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
        const st = (await resp.json()) as { mountPath?: string; freeMb?: number; workerActive?: boolean };
        setStatusMessage(
          `gcloud / RAMDISK ${st.mountPath ?? '/dev/shm'} verificado (${st.freeMb ?? 0} MB livres · worker ${st.workerActive ? 'ativo' : 'pronto'}).`
        );
      } else if (provider === 'github') {
        const repoUrl = selectedRuntime.endpointUrl.trim();
        if (!repoUrl.includes('github.com')) {
          throw new Error('Informe uma URL GitHub válida (ex.: https://github.com/usuario/repo).');
        }
        const envKey = selectedRuntime.serverEnvVar || 'GITHUB_TOKEN';
        setStatusMessage(
          `GitHub configurado: ${repoUrl} (branch ${selectedRuntime.repoBranch || 'main'} · ${
            serverEnvCatalog[envKey] ? `${envKey} detectada no servidor (.env)` : `${envKey} opcional no .env`
          }).`
        );
      } else {
        const resp = await fetch('/api/harness/status');
        if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
        const st = (await resp.json()) as {
          providers?: { id: string; envKeyConfigured?: boolean }[];
          envCatalog?: Record<string, boolean>;
        };
        const targetId =
          selectedRuntime.executionMode === 'gemini-native'
            ? 'gemini'
            : provider === 'harness-deepseek'
              ? 'deepseek'
              : 'local-llm';
        const match = st.providers?.find((p) => p.id === targetId);
        const serverHasVar =
          match?.envKeyConfigured ||
          (envVarNameClean ? Boolean(st.envCatalog?.[envVarNameClean]) : false);
        setStatusMessage(
          `Harness (${MODE_LABELS[selectedRuntime.executionMode]} · ${selectedRuntime.modelOrTarget}) pronto${
            serverHasVar
              ? ` · variável ${envVarNameClean || 'GEMINI_API_KEY'} detectada no .env do servidor.`
              : selectedRuntime.executionMode === 'local'
                ? ` · endpoint ${selectedRuntime.endpointUrl}.`
                : ` · defina ${envVarNameClean || 'a variável'} no .env do servidor.`
          }`
        );
      }
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Falha ao testar integração.');
    } finally {
      setProbeBusy(false);
    }
  };

  return (
    <section
      aria-label="Gerenciador de Plugins SDK"
      className="w-full h-full flex flex-col md:flex-row bg-[#090d14] text-slate-100 overflow-hidden"
    >
      <input
        ref={importInputRef}
        type="file"
        accept=".json,application/json"
        onChange={handleImportManifest}
        aria-label="Selecionar arquivo JSON de plugin"
        className="sr-only"
      />

      {/* Mobile View Switcher */}
      <div
        role="tablist"
        aria-label="Alternar entre lista de plugins e editor de código"
        className="md:hidden grid grid-cols-2 gap-1.5 p-2 bg-[#0d131d] border-b border-white/10 shrink-0"
      >
        <button
          type="button"
          role="tab"
          aria-selected={mobilePane === 'list'}
          onClick={() => setMobilePane('list')}
          className={`min-h-[44px] px-3 text-xs font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
            mobilePane === 'list'
              ? 'bg-sky-500 text-slate-950'
              : 'bg-[#141b27] text-slate-300 hover:text-white border border-white/10'
          }`}
        >
          Plugins ({plugins.length})
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={mobilePane === 'editor'}
          onClick={() => setMobilePane('editor')}
          className={`min-h-[44px] px-3 text-xs font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
            mobilePane === 'editor'
              ? 'bg-sky-500 text-slate-950'
              : 'bg-[#141b27] text-slate-300 hover:text-white border border-white/10'
          }`}
        >
          Editor &amp; API
        </button>
      </div>

      {/* Left Pane: Plugin Registry */}
      <div
        className={`${
          mobilePane === 'list' ? 'flex' : 'hidden md:flex'
        } w-full md:w-[360px] lg:w-[410px] flex-1 md:flex-none md:h-full border-r border-white/10 bg-[#0d131d] flex-col shrink-0 min-h-0`}
      >
        <div className="px-4 py-3.5 border-b border-white/10 flex flex-wrap items-center justify-between gap-2.5">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <Puzzle className="w-4 h-4 text-sky-400 shrink-0" aria-hidden="true" />
              <h2 className="font-display text-sm font-bold text-white truncate">
                Plugins SDK
              </h2>
            </div>
            <p className="text-[11px] text-slate-400 font-mono-tabular mt-0.5 whitespace-nowrap">
              {activeCount} ativo{activeCount === 1 ? '' : 's'} · {plugins.length} total
            </p>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => importInputRef.current?.click()}
              aria-label="Importar plugin em JSON"
              title="Importar plugin (.json)"
              className="min-h-[44px] min-w-[44px] px-2.5 inline-flex items-center justify-center gap-1.5 rounded-lg border border-white/15 bg-[#141b27] text-slate-200 hover:border-sky-400/60 hover:text-white text-xs font-medium cursor-pointer transition-colors"
            >
              <Upload className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span className="hidden xl:inline">Importar</span>
            </button>
            <button
              type="button"
              aria-expanded={showNewForm}
              onClick={() => {
                setShowNewForm((v) => !v);
                setFormError(null);
              }}
              className="min-h-[44px] px-3 inline-flex items-center gap-1.5 text-xs font-semibold bg-sky-500 hover:bg-sky-400 text-slate-950 rounded-lg cursor-pointer transition-colors whitespace-nowrap"
            >
              <Plus className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Adicionar Plugin</span>
            </button>
          </div>
        </div>

        {/* Feedback Alerts */}
        {formError && (
          <div
            role="alert"
            className="mx-3 mt-3 p-3 rounded-lg bg-rose-500/12 border border-rose-400/35 text-xs text-rose-200 flex items-start gap-2"
          >
            <AlertCircle className="w-4 h-4 shrink-0 text-rose-400 mt-0.5" aria-hidden="true" />
            <span>{formError}</span>
          </div>
        )}
        {statusMessage && (
          <div
            role="status"
            className="mx-3 mt-3 p-3 rounded-lg bg-emerald-500/12 border border-emerald-400/35 text-xs text-emerald-200 flex items-start gap-2"
          >
            <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-400 mt-0.5" aria-hidden="true" />
            <span>{statusMessage}</span>
          </div>
        )}

        {/* Create New Plugin Form */}
        {showNewForm && (
          <form
            onSubmit={handleCreatePlugin}
            aria-label="Formulário de novo plugin"
            className="p-4 border-b border-white/10 bg-[#111722] space-y-3 overflow-y-auto max-h-[65vh]"
          >
            <div className="space-y-1">
              <label htmlFor="plugin-name-input" className="block text-xs font-semibold text-slate-200">
                Nome do plugin *
              </label>
              <input
                id="plugin-name-input"
                type="text"
                value={draftName}
                onChange={(e) => {
                  setDraftName(e.target.value);
                  if (formError) setFormError(null);
                }}
                placeholder="Ex.: Conector Colab GPU / DeepSeek"
                required
                className="w-full min-h-[44px] px-3 py-2 text-xs bg-[#06090e] border border-white/15 rounded-lg text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-sky-400"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div className="space-y-1">
                <label htmlFor="plugin-category-select" className="block text-xs font-semibold text-slate-200">
                  Categoria
                </label>
                <select
                  id="plugin-category-select"
                  value={draftCategory}
                  onChange={(e) => {
                    const nextCat = e.target.value as PluginCategory;
                    setDraftCategory(nextCat);
                    const matchingTpl = PLUGIN_STARTER_TEMPLATES.find((t) => t.category === nextCat);
                    if (matchingTpl) {
                      setDraftTemplateId(matchingTpl.id);
                      if (matchingTpl.runtimeConfig) {
                        setDraftExecutionMode(matchingTpl.runtimeConfig.executionMode);
                        setDraftEndpointUrl(matchingTpl.runtimeConfig.endpointUrl);
                        setDraftModelOrTarget(matchingTpl.runtimeConfig.modelOrTarget);
                        setDraftServerEnvVar(matchingTpl.runtimeConfig.serverEnvVar);
                        setDraftUseGpu(Boolean(matchingTpl.runtimeConfig.useGpu));
                      }
                    }
                  }}
                  className="w-full min-h-[44px] px-2.5 text-xs bg-[#06090e] border border-white/15 rounded-lg text-slate-100"
                >
                  {PLUGIN_CATEGORIES.map((cat) => (
                    <option key={cat} value={cat} className="bg-[#0b1018]">
                      {cat}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1">
                <label htmlFor="plugin-template-select" className="block text-xs font-semibold text-slate-200">
                  Template inicial
                </label>
                <select
                  id="plugin-template-select"
                  value={draftTemplateId}
                  onChange={(e) => setDraftTemplateId(e.target.value)}
                  className="w-full min-h-[44px] px-2.5 text-xs bg-[#06090e] border border-white/15 rounded-lg text-slate-100"
                >
                  {PLUGIN_STARTER_TEMPLATES.map((tpl) => (
                    <option key={tpl.id} value={tpl.id} className="bg-[#0b1018]">
                      {tpl.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Execution mode selector: Local vs Gemini Nativo vs Outra API (.env) */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div className="space-y-1">
                <label htmlFor="plugin-mode-select" className="block text-xs font-semibold text-slate-200">
                  Modo de execução
                </label>
                <select
                  id="plugin-mode-select"
                  value={draftExecutionMode}
                  onChange={(e) => {
                    const mode = e.target.value as PluginExecutionMode;
                    setDraftExecutionMode(mode);
                    if (mode === 'gemini-native') {
                      setDraftEndpointUrl('/api/harness/run');
                      setDraftModelOrTarget('gemini-4-hydrogen');
                      setDraftServerEnvVar('GEMINI_API_KEY');
                    } else if (mode === 'local') {
                      setDraftEndpointUrl('http://127.0.0.1:8080/v1');
                      setDraftModelOrTarget('qwen2.5-0.5b-instruct');
                      setDraftServerEnvVar('');
                    } else {
                      setDraftEndpointUrl('/api/harness/run');
                      setDraftServerEnvVar('DEEPSEEK_API_KEY');
                    }
                  }}
                  className="w-full min-h-[44px] px-2.5 text-xs bg-[#06090e] border border-white/15 rounded-lg text-slate-100"
                >
                  <option value="local" className="bg-[#0b1018]">Local (Kernel / Localhost)</option>
                  <option value="gemini-native" className="bg-[#0b1018]">Gemini Nativo (Proxy Servidor)</option>
                  <option value="server-api" className="bg-[#0b1018]">Outra API (Variável .env Servidor)</option>
                </select>
              </div>

              <div className="space-y-1">
                <label htmlFor="plugin-model-input" className="block text-xs font-semibold text-slate-200">
                  Modelo / Alvo
                </label>
                <input
                  id="plugin-model-input"
                  type="text"
                  value={draftModelOrTarget}
                  onChange={(e) => setDraftModelOrTarget(e.target.value)}
                  placeholder="gemini-4-hydrogen / deepseek-chat"
                  className="w-full min-h-[44px] px-3 py-2 text-xs bg-[#06090e] border border-white/15 rounded-lg text-slate-100 placeholder:text-slate-500"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div className="space-y-1">
                <label htmlFor="plugin-endpoint-input" className="block text-xs font-semibold text-slate-200">
                  Endpoint / Repositório
                </label>
                <input
                  id="plugin-endpoint-input"
                  type="text"
                  value={draftEndpointUrl}
                  onChange={(e) => setDraftEndpointUrl(e.target.value)}
                  placeholder="http://127.0.0.1:8080/v1"
                  className="w-full min-h-[44px] px-3 py-2 text-xs bg-[#06090e] border border-white/15 rounded-lg text-slate-100 font-mono-tabular placeholder:text-slate-500"
                />
              </div>

              <div className="space-y-1">
                <label htmlFor="plugin-envvar-input" className="block text-xs font-semibold text-slate-200">
                  Variável API no servidor (.env)
                </label>
                <input
                  id="plugin-envvar-input"
                  type="text"
                  value={draftServerEnvVar}
                  onChange={(e) => setDraftServerEnvVar(e.target.value.toUpperCase())}
                  placeholder="Ex.: DEEPSEEK_API_KEY"
                  className="w-full min-h-[44px] px-3 py-2 text-xs bg-[#06090e] border border-white/15 rounded-lg text-slate-100 font-mono-tabular placeholder:text-slate-500"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div className="space-y-1">
                <label htmlFor="plugin-author-input" className="block text-xs font-semibold text-slate-200">
                  Autor
                </label>
                <input
                  id="plugin-author-input"
                  type="text"
                  value={draftAuthor}
                  onChange={(e) => setDraftAuthor(e.target.value)}
                  placeholder="Desenvolvedor Local"
                  className="w-full min-h-[44px] px-3 py-2 text-xs bg-[#06090e] border border-white/15 rounded-lg text-slate-100 placeholder:text-slate-500"
                />
              </div>

              <div className="space-y-1">
                <label htmlFor="plugin-desc-input" className="block text-xs font-semibold text-slate-200">
                  Descrição curta
                </label>
                <input
                  id="plugin-desc-input"
                  type="text"
                  value={draftDescription}
                  onChange={(e) => setDraftDescription(e.target.value)}
                  placeholder="Opcional"
                  className="w-full min-h-[44px] px-3 py-2 text-xs bg-[#06090e] border border-white/15 rounded-lg text-slate-100 placeholder:text-slate-500"
                />
              </div>
            </div>

            <label className="flex items-center gap-2 text-xs font-medium text-slate-200 cursor-pointer min-h-[36px]">
              <input
                type="checkbox"
                checked={draftUseGpu}
                onChange={(e) => setDraftUseGpu(e.target.checked)}
                className="w-4 h-4 accent-sky-400"
              />
              <span>Usar GPU (Colab T4/L4/A100 ou CUDA local)</span>
            </label>

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => {
                  setShowNewForm(false);
                  setFormError(null);
                }}
                className="min-h-[44px] px-3.5 text-xs font-medium text-slate-400 hover:text-white rounded-lg cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="min-h-[44px] px-4 text-xs font-semibold bg-emerald-500 hover:bg-emerald-400 text-slate-950 rounded-lg cursor-pointer transition-colors"
              >
                Criar e Ativar
              </button>
            </div>
          </form>
        )}

        {/* Search & Category Filter */}
        <div className="px-3 py-2.5 border-b border-white/10 space-y-2 bg-[#0d131d]">
          <div className="relative">
            <Search
              className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="search"
              aria-label="Buscar plugins instalados"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Buscar Firebase, SQL, Colab, DeepSeek, Gemini, GitHub..."
              className="w-full min-h-[44px] pl-9 pr-3 text-xs bg-[#06090e] border border-white/15 rounded-lg text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-sky-400"
            />
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {(['Todas', ...PLUGIN_CATEGORIES] as const).map((cat) => {
              const active = categoryFilter === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setCategoryFilter(cat)}
                  className={`min-h-[34px] px-2.5 text-[11px] font-medium rounded-md border whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                    active
                      ? 'bg-sky-500 border-sky-400 text-slate-950 font-semibold'
                      : 'bg-[#141b27] border-white/10 text-slate-300 hover:border-white/25 hover:text-white'
                  }`}
                >
                  {cat}
                </button>
              );
            })}
          </div>
        </div>

        {/* Plugin List */}
        <div className="flex-1 overflow-y-auto p-3 space-y-2.5">
          {filteredPlugins.length === 0 ? (
            <div className="p-6 text-center border border-dashed border-white/15 rounded-xl space-y-2">
              <p className="text-xs font-medium text-slate-300">
                Nenhum plugin encontrado para "{searchQuery || categoryFilter}".
              </p>
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setCategoryFilter('Todas');
                }}
                className="min-h-[40px] px-3 text-xs font-semibold text-sky-400 hover:underline cursor-pointer"
              >
                Limpar filtros
              </button>
            </div>
          ) : (
            filteredPlugins.map((plugin) => {
              const isSel = selected?.id === plugin.id;
              const log = pluginLogs.find((l) => l.pluginId === plugin.id);
              const rt = plugin.runtimeConfig;
              const envConfigured = rt?.serverEnvVar ? Boolean(serverEnvCatalog[rt.serverEnvVar]) : false;

              return (
                <article
                  key={plugin.id}
                  className={`rounded-xl border transition-colors ${
                    isSel
                      ? 'border-sky-400/70 bg-sky-500/10'
                      : 'border-white/10 bg-[#111722] hover:border-white/25'
                  }`}
                >
                  <div className="p-3 flex items-start justify-between gap-2">
                    <button
                      type="button"
                      aria-pressed={isSel}
                      onClick={() => {
                        setSelectedId(plugin.id);
                        setMobilePane('editor');
                        setColabScriptPreview(null);
                      }}
                      className="flex-1 min-w-0 text-left cursor-pointer space-y-1"
                    >
                      <h3 className="text-xs font-bold text-white leading-snug">
                        {plugin.name}
                      </h3>
                      <p className="text-[11px] text-slate-400 font-mono-tabular">
                        {plugin.category}
                        {rt ? ` · ${MODE_LABELS[rt.executionMode]}` : ''}
                        {rt?.useGpu ? ' · GPU' : ''}
                        {envConfigured ? ' · .env OK' : ''}
                      </p>
                      <p className="text-[11px] text-slate-400 leading-relaxed line-clamp-2 pt-0.5">
                        {plugin.description}
                      </p>
                    </button>

                    <button
                      type="button"
                      aria-pressed={plugin.enabled}
                      aria-label={`${plugin.enabled ? 'Desativar' : 'Ativar'} plugin ${plugin.name}`}
                      onClick={() => onTogglePlugin(plugin.id)}
                      className={`min-h-[40px] px-3 py-1.5 text-[11px] font-semibold rounded-lg border shrink-0 cursor-pointer transition-colors whitespace-nowrap ${
                        plugin.enabled
                          ? 'border-emerald-400/60 bg-emerald-500/20 text-emerald-200 hover:bg-emerald-500/30'
                          : 'border-white/15 bg-[#161f2e] text-slate-300 hover:border-sky-400/60 hover:text-white'
                      }`}
                    >
                      {plugin.enabled ? 'Ativo' : 'Ativar'}
                    </button>
                  </div>

                  {log && (
                    <div
                      className={`px-3 pb-2.5 text-[11px] font-mono-tabular ${
                        log.status === 'ok' ? 'text-emerald-300' : 'text-rose-300'
                      }`}
                    >
                      {log.status === 'ok' ? 'OK' : 'Erro'} ({log.ms} ms) — {log.message}
                    </div>
                  )}
                </article>
              );
            })
          )}
        </div>
      </div>

      {/* Right Pane: Google/Firebase Session + Runtime Mode Editor (.env Server) + Code Editor */}
      <div
        className={`${
          mobilePane === 'editor' ? 'flex' : 'hidden md:flex'
        } flex-1 min-h-0 h-full flex-col overflow-y-auto bg-[#090d14]`}
      >
        {selected ? (
          <>
            {/* Top Action Bar */}
            <div className="px-4 sm:px-6 py-3.5 border-b border-white/10 bg-[#0d131d] flex flex-wrap items-center justify-between gap-3 shrink-0">
              <div className="flex items-center gap-2.5 min-w-0">
                <Code2 className="w-5 h-5 text-sky-400 shrink-0" aria-hidden="true" />
                <div className="min-w-0">
                  <h3 className="font-display text-sm font-bold text-white truncate">
                    {selected.name}
                  </h3>
                  <p className="text-[11px] text-slate-400 font-mono-tabular truncate">
                    {selected.category} · v{selected.version} · {selected.author}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={probeBusy}
                  onClick={() => void handleTestIntegration()}
                  className="min-h-[42px] inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-100 bg-[#141b27] border border-white/15 rounded-lg hover:border-sky-400/60 cursor-pointer whitespace-nowrap disabled:opacity-60"
                >
                  <Activity className="w-3.5 h-3.5 text-sky-400 shrink-0" aria-hidden="true" />
                  <span>{probeBusy ? 'Verificando...' : 'Testar Integração'}</span>
                </button>

                <button
                  type="button"
                  aria-pressed={selected.enabled}
                  onClick={() => onTogglePlugin(selected.id)}
                  className={`min-h-[42px] flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg border transition-colors cursor-pointer whitespace-nowrap ${
                    selected.enabled
                      ? 'border-emerald-400/60 bg-emerald-500/20 text-emerald-200 hover:bg-emerald-500/30'
                      : 'border-sky-400 bg-sky-500 text-slate-950 hover:bg-sky-400'
                  }`}
                >
                  <Play className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>{selected.enabled ? 'Ativo no 3D' : 'Ativar e Executar'}</span>
                </button>

                <button
                  type="button"
                  onClick={handleExportManifest}
                  aria-label={`Exportar JSON do plugin ${selected.name}`}
                  className="min-h-[42px] inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-200 bg-[#141b27] border border-white/15 rounded-lg hover:border-white/30 cursor-pointer whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>Exportar JSON</span>
                </button>

                {plugins.length > 1 && (
                  <button
                    type="button"
                    onClick={() => {
                      const nextCandidate = plugins.find((p) => p.id !== selected.id);
                      onDeletePlugin(selected.id);
                      if (nextCandidate) setSelectedId(nextCandidate.id);
                      setStatusMessage(`Plugin "${selected.name}" removido.`);
                    }}
                    aria-label={`Remover plugin ${selected.name}`}
                    title="Remover plugin"
                    className="min-h-[42px] min-w-[42px] inline-flex items-center justify-center text-slate-400 hover:text-rose-300 hover:border-rose-400/40 bg-[#141b27] border border-white/15 rounded-lg cursor-pointer transition-colors"
                  >
                    <Trash2 className="w-4 h-4" aria-hidden="true" />
                  </button>
                )}
              </div>
            </div>

            <div className="flex-1 p-4 sm:p-6 flex flex-col gap-4 min-h-0">
              {/* Auto-detected Google / Firebase Active Session & Server .env Strip */}
              <div className="p-3.5 bg-[#111722] border border-white/10 rounded-xl flex flex-wrap items-center justify-between gap-3 text-xs">
                <div className="flex flex-wrap items-center gap-2.5">
                  <span className="inline-flex items-center gap-1.5 text-amber-300 font-semibold">
                    <Flame className="w-4 h-4 shrink-0" aria-hidden="true" />
                    Sessão Google &amp; Firebase:
                  </span>
                  {googleUserEmail ? (
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-emerald-500/15 border border-emerald-400/35 text-emerald-200 font-mono-tabular text-[11px]">
                      <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
                      {googleUserEmail} · Projeto {FIRESTORE_TARGET_INFO.projectId}
                    </span>
                  ) : (
                    <span className="text-[11px] text-slate-400">
                      Conecte sua conta Google para autenticar Drive, Firebase, SQL e Colab automaticamente.
                    </span>
                  )}

                  {googleUserEmail && (
                    <span className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-[#0b1018] border border-white/10 text-[11px] font-mono-tabular text-sky-300">
                      <Cloud className="w-3 h-3" aria-hidden="true" />
                      {googleAccessToken ? 'Drive OAuth OK' : 'Drive disponível'}
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  {!googleUserEmail && onOpenLoginModal && (
                    <button
                      type="button"
                      onClick={onOpenLoginModal}
                      className="min-h-[36px] px-3 py-1 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 font-semibold text-[11px] inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                    >
                      <LogIn className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Entrar com Google</span>
                    </button>
                  )}
                  {googleUserEmail && !googleAccessToken && onConnectGoogleDrive && (
                    <button
                      type="button"
                      onClick={() => void onConnectGoogleDrive()}
                      className="min-h-[36px] px-3 py-1 rounded-lg bg-[#161f2e] hover:bg-[#1e293d] border border-sky-400/40 text-sky-200 font-medium text-[11px] cursor-pointer whitespace-nowrap"
                    >
                      Ativar Google Drive
                    </button>
                  )}
                </div>
              </div>

              {/* Runtime Editing Card: Local vs Gemini Native vs Other Server API (.env) */}
              <div className="p-4 bg-[#111722] border border-white/10 rounded-xl space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Server className="w-4 h-4 text-sky-400 shrink-0" aria-hidden="true" />
                    <h4 className="text-xs font-bold text-white">
                      Execução Integrada: Local, Gemini Nativo ou Variável no Servidor (.env)
                    </h4>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Selecionar modo de execução">
                    {(['local', 'gemini-native', 'server-api'] as const).map((mode) => {
                      const active = selectedRuntime.executionMode === mode;
                      return (
                        <button
                          key={mode}
                          type="button"
                          aria-pressed={active}
                          onClick={() => handleModeSwitchInEditor(mode)}
                          className={`min-h-[36px] px-3 py-1 text-[11px] font-semibold rounded-lg border cursor-pointer transition-colors whitespace-nowrap ${
                            active
                              ? 'bg-sky-500 border-sky-400 text-slate-950'
                              : 'bg-[#161f2e] border-white/15 text-slate-300 hover:border-white/30 hover:text-white'
                          }`}
                        >
                          {MODE_LABELS[mode]}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <div className="space-y-1">
                    <label htmlFor="rt-endpoint" className="block text-[11px] font-semibold text-slate-300">
                      Endpoint / Localhost / URL
                    </label>
                    <input
                      id="rt-endpoint"
                      type="text"
                      value={selectedRuntime.endpointUrl}
                      onChange={(e) => updateSelectedRuntime({ endpointUrl: e.target.value })}
                      className="w-full min-h-[40px] px-3 text-xs bg-[#06090e] border border-white/15 rounded-lg text-slate-100 font-mono-tabular focus:outline-none focus:border-sky-400"
                    />
                  </div>

                  <div className="space-y-1">
                    <label htmlFor="rt-model" className="block text-[11px] font-semibold text-slate-300">
                      Modelo / Instância / Branch
                    </label>
                    <input
                      id="rt-model"
                      type="text"
                      value={selectedRuntime.modelOrTarget}
                      onChange={(e) => updateSelectedRuntime({ modelOrTarget: e.target.value })}
                      className="w-full min-h-[40px] px-3 text-xs bg-[#06090e] border border-white/15 rounded-lg text-slate-100 font-mono-tabular focus:outline-none focus:border-sky-400"
                    />
                  </div>

                  <div className="space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <label htmlFor="rt-envvar" className="block text-[11px] font-semibold text-slate-300">
                        Variável de API no servidor (.env)
                      </label>
                      {envVarNameClean && (
                        <span
                          className={`text-[10px] font-mono-tabular px-1.5 py-0.5 rounded ${
                            isEnvConfiguredOnServer
                              ? 'bg-emerald-500/20 text-emerald-300'
                              : 'bg-white/5 text-slate-400'
                          }`}
                        >
                          {isEnvConfiguredOnServer ? 'Detectada (.env)' : 'Não definida'}
                        </span>
                      )}
                    </div>
                    <input
                      id="rt-envvar"
                      type="text"
                      value={selectedRuntime.serverEnvVar}
                      onChange={(e) =>
                        updateSelectedRuntime({ serverEnvVar: e.target.value.toUpperCase() })
                      }
                      placeholder="Ex.: GEMINI_API_KEY, DEEPSEEK_API_KEY"
                      className="w-full min-h-[40px] px-3 text-xs bg-[#06090e] border border-white/15 rounded-lg text-slate-100 font-mono-tabular focus:outline-none focus:border-sky-400"
                    />
                  </div>
                </div>

                {/* Server .env quick auto-detect pills */}
                {Object.keys(serverEnvCatalog).length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5 pt-0.5 text-[10px] font-mono-tabular">
                    <span className="text-slate-400 mr-1">Variáveis .env no servidor:</span>
                    {Object.entries(serverEnvCatalog).map(([envName, present]) => (
                      <button
                        key={envName}
                        type="button"
                        onClick={() => updateSelectedRuntime({ serverEnvVar: envName })}
                        className={`px-2 py-0.5 rounded border cursor-pointer transition-colors ${
                          selectedRuntime.serverEnvVar === envName
                            ? 'border-sky-400 bg-sky-500/20 text-sky-200'
                            : present
                              ? 'border-emerald-400/35 bg-emerald-500/10 text-emerald-300'
                              : 'border-white/10 bg-[#0b1018] text-slate-400 hover:text-slate-200'
                        }`}
                      >
                        {present ? '● ' : '○ '}
                        {envName}
                      </button>
                    ))}
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs">
                  <label className="inline-flex items-center gap-2 text-slate-200 font-medium cursor-pointer min-h-[36px]">
                    <input
                      type="checkbox"
                      checked={Boolean(selectedRuntime.useGpu)}
                      onChange={(e) => updateSelectedRuntime({ useGpu: e.target.checked })}
                      className="w-4 h-4 accent-sky-400"
                    />
                    <Cpu className="w-3.5 h-3.5 text-sky-400" aria-hidden="true" />
                    <span>Acelerar com GPU (Google Colab T4/L4 / CUDA)</span>
                  </label>
                  <span className="text-[11px] text-slate-400">
                    Somente o nome da variável <code className="text-slate-300">.env</code> é referenciado; segredos nunca saem do servidor.
                  </span>
                </div>
              </div>

              {colabScriptPreview && (
                <div className="p-4 bg-[#06090e] border border-sky-400/30 rounded-xl space-y-2">
                  <div className="flex items-center justify-between gap-2 text-xs text-sky-200">
                    <span className="font-semibold">
                      Script Google Colab GPU (/dev/shm + FastAPI + OCCT + Qwen)
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        const blob = new Blob([colabScriptPreview], { type: 'text/x-python' });
                        triggerBlobDownload(blob, 'parametrix_colab_gpu.py');
                      }}
                      className="px-3 py-1.5 rounded-lg bg-sky-500 text-slate-950 font-semibold text-[11px] cursor-pointer"
                    >
                      Baixar .py GPU
                    </button>
                  </div>
                  <pre className="text-[11px] font-mono-tabular text-slate-200 overflow-x-auto max-h-40 leading-relaxed">
                    {colabScriptPreview}
                  </pre>
                </div>
              )}

              {/* Starter Template Quick Loader */}
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <label htmlFor="plugin-code-editor" className="font-semibold text-slate-200">
                  Código JavaScript em Tempo Real
                </label>
                <div className="flex items-center gap-2">
                  <RotateCcw className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
                  <select
                    aria-label="Inserir template inicial no editor"
                    defaultValue=""
                    onChange={(e) => {
                      if (e.target.value) {
                        handleApplyStarterTemplate(e.target.value);
                        e.target.value = '';
                      }
                    }}
                    className="min-h-[38px] px-2.5 text-xs bg-[#111722] border border-white/15 rounded-lg text-slate-200"
                  >
                    <option value="" disabled className="bg-[#0b1018]">
                      Aplicar exemplo no código...
                    </option>
                    {PLUGIN_STARTER_TEMPLATES.map((tpl) => (
                      <option key={tpl.id} value={tpl.id} className="bg-[#0b1018]">
                        {tpl.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <textarea
                id="plugin-code-editor"
                aria-label={`Código JavaScript do plugin ${selected.name}`}
                value={selected.code}
                onChange={(e) => onUpdatePluginCode(selected.id, e.target.value)}
                spellCheck={false}
                rows={10}
                className="flex-1 min-h-[200px] w-full p-4 bg-[#06090e] border border-white/15 rounded-xl font-mono-tabular text-xs text-slate-100 leading-relaxed focus:outline-none focus:border-sky-400"
              />

              <div className="p-4 bg-[#111722] border border-white/10 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                <div className="text-slate-400">
                  Objetos expostos:{' '}
                  <code className="font-mono-tabular text-sky-300 font-semibold">
                    surface.controlPoints[u][v]
                  </code>{' '}
                  (<code className="font-mono-tabular text-slate-300">x, y, z, w</code>) ·{' '}
                  <code className="font-mono-tabular text-sky-300 font-semibold">
                    surface.thicknessMm
                  </code>
                </div>
                <div
                  className={`font-mono-tabular font-semibold ${
                    activeLog?.status === 'error'
                      ? 'text-rose-300'
                      : activeLog?.status === 'ok'
                        ? 'text-emerald-300'
                        : 'text-slate-400'
                  }`}
                >
                  {activeLog
                    ? `${activeLog.status.toUpperCase()} · ${activeLog.ms} ms · ${activeLog.message}`
                    : selected.enabled
                      ? 'Pronto para execução'
                      : 'Inativo'}
                </div>
              </div>
            </div>
          </>
        ) : (
          <div className="flex-1 flex flex-col items-center justify-center p-6 text-center gap-3">
            <p className="text-sm text-slate-400">
              Selecione um plugin à esquerda ou crie uma nova extensão paramétrica.
            </p>
            <button
              type="button"
              onClick={() => {
                setMobilePane('list');
                setShowNewForm(true);
              }}
              className="min-h-[44px] px-4 py-2 text-xs font-semibold bg-sky-500 text-slate-950 rounded-lg cursor-pointer"
            >
              Adicionar Primeiro Plugin
            </button>
          </div>
        )}
      </div>
    </section>
  );
};
