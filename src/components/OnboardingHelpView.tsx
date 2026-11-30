import React, { useRef, useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  Briefcase,
  Cloud,
  Cpu,
  FileUp,
  FolderOpen,
  Layers,
  Leaf,
  Loader2,
  LogOut,
  MessageSquare,
  Puzzle,
  Save,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import pwcCadTeamImg from '../assets/images/pwc_cad_design_team_1795606940628.jpg';
import pwcCaeStudioImg from '../assets/images/pwc_cae_sustainable_studio_1795606941481.jpg';
import pwcCamFloorImg from '../assets/images/pwc_cam_floor_engineers_1795606942749.jpg';
import runnersCoupleImg from '../assets/images/runners_parametrix_couple_1795606941690.jpg';
import { useAuth } from '../contexts/AuthContext';
import type { OpenErpWorkspaceSnapshot } from '../kernel/openErpEngine';
import {
  ACCEPTED_CAD_EXTENSIONS,
  type FullWorkspacePreset,
} from '../kernel/workspacePresets';
import type { SavedCadProject } from '../services/userWorkspaceStore';
import type {
  EvaluatedMesh,
  NurbsSurfaceData,
  ScoobiiiVucProofReport,
  SessionDeliverable,
  WorkspaceTab,
} from '../types/cad';

interface OnboardingHelpViewProps {
  onNavigate: (tab: WorkspaceTab) => void;
  sessionSeconds: number;
  surface: NurbsSurfaceData;
  meshData: EvaluatedMesh;
  deliverables?: SessionDeliverable[];
  onRecordDeliverable?: (d: Omit<SessionDeliverable, 'id' | 'timestamp'>) => void;
  savedProjects: SavedCadProject[];
  activeProjectId: string | null;
  cloudBusy: boolean;
  onSaveCloudProject: (projectName: string) => Promise<void>;
  onLoadCloudProject: (project: SavedCadProject) => void;
  onDeleteCloudProject: (projectId: string) => Promise<void>;
  onUploadFile: (file: File) => Promise<void>;
  onApplyPreset?: (preset: FullWorkspacePreset, openEditor?: boolean) => void;
  scoobiiiProof: ScoobiiiVucProofReport;
  liveErpSnapshot?: OpenErpWorkspaceSnapshot;
  activeUserLabel?: string;
  onOpenErpEntry?: () => void;
  isAuthenticatedSession?: boolean;
  onOpenLoginModal?: () => void;
  pluginsCount?: number;
  activePluginsCount?: number;
}

function formatDuration(totalSeconds: number): string {
  const hrs = Math.floor(totalSeconds / 3600);
  const mins = Math.floor((totalSeconds % 3600) / 60);
  const secs = totalSeconds % 60;
  return [hrs, mins, secs].map((v) => String(v).padStart(2, '0')).join(':');
}

export const OnboardingHelpView: React.FC<OnboardingHelpViewProps> = ({
  onNavigate,
  sessionSeconds,
  surface,
  meshData,
  savedProjects,
  activeProjectId,
  cloudBusy,
  onSaveCloudProject,
  onLoadCloudProject,
  onDeleteCloudProject,
  onUploadFile,
  scoobiiiProof,
  liveErpSnapshot,
  activeUserLabel,
  onOpenErpEntry,
  isAuthenticatedSession = false,
  pluginsCount = 11,
  activePluginsCount = 0,
}) => {
  const { user, authBusy, authError, logout, clearAuthError } = useAuth();
  const [projectNameInput, setProjectNameInput] = useState(surface.name);
  const [uploadBusy, setUploadBusy] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const vucPassedCount = scoobiiiProof.checks.filter((c) => c.passed).length;
  const vucTotalCount = Math.max(1, scoobiiiProof.checks.length);

  return (
    <div className="w-full h-full overflow-y-auto overflow-x-hidden bg-[#090d14] text-slate-100">
      <input
        ref={fileInputRef}
        type="file"
        accept={ACCEPTED_CAD_EXTENSIONS}
        aria-label="Selecionar arquivo CAD ou imagem técnica"
        className="sr-only"
        onChange={async (e) => {
          const file = e.target.files?.[0];
          e.target.value = '';
          if (!file) return;
          setUploadError(null);
          setUploadBusy(true);
          try {
            await onUploadFile(file);
          } catch (err) {
            setUploadError(
              err instanceof Error ? err.message : 'Falha ao processar o arquivo.'
            );
          } finally {
            setUploadBusy(false);
          }
        }}
      />

      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-10 space-y-8 sm:space-y-10">
        {/* Menu Principal 1: CAD */}
        <section
          aria-labelledby="menu-cad-heading"
          className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-10 items-center"
        >
          <div className="lg:col-span-7 space-y-4">
            <p className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.14em] text-sky-400">
              <Layers className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>CAD · Editor 3D IX</span>
            </p>
            <h1
              id="menu-cad-heading"
              className="font-editorial font-semibold text-white leading-[1.12] tracking-tight"
              style={{ fontSize: 'clamp(1.85rem, 4vw, 3rem)', textWrap: 'balance' }}
            >
              Engenharia com pessoas, geometria NURBS e prova determinística
            </h1>
            <p className="text-sm sm:text-base text-slate-300 leading-relaxed max-w-2xl">
              Modele superfícies paramétricas no Editor 3D IX com barra de ferramentas leve, Harness integrado a Gemini/LLMs e autenticação Google Firebase automática.
            </p>

            <div className="pt-1 flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
              <button
                type="button"
                onClick={() => onNavigate('viewport')}
                className="min-h-[48px] px-5 py-3 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer transition-colors"
              >
                <span>Abrir CAD</span>
                <ArrowRight className="w-4 h-4 shrink-0" aria-hidden="true" />
              </button>

              <button
                type="button"
                disabled={uploadBusy}
                onClick={() => fileInputRef.current?.click()}
                className="min-h-[48px] px-5 py-3 rounded-xl bg-[#111722] hover:bg-[#172030] border border-white/15 hover:border-sky-400/50 text-slate-100 text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer transition-colors disabled:opacity-60"
              >
                {uploadBusy ? (
                  <Loader2 className="w-4 h-4 animate-spin text-sky-400 shrink-0" aria-hidden="true" />
                ) : (
                  <FileUp className="w-4 h-4 text-sky-400 shrink-0" aria-hidden="true" />
                )}
                <span>{uploadBusy ? 'Processando arquivo...' : 'Subir CAD ou Imagem'}</span>
              </button>
            </div>

            {uploadError && (
              <div
                role="alert"
                className="p-3 rounded-xl bg-rose-500/10 border border-rose-400/35 text-xs text-rose-200"
              >
                {uploadError}
              </div>
            )}

            <dl className="pt-1 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-slate-400 font-mono-tabular">
              <div>
                <dt className="inline text-slate-500">Modelo: </dt>
                <dd className="inline font-semibold text-slate-100">{surface.name}</dd>
              </div>
              <div>
                <dt className="inline text-slate-500">Malha: </dt>
                <dd className="inline font-semibold text-slate-100">
                  {meshData.triangleCount.toLocaleString('pt-BR')} tri · {meshData.volumeCm3} cm³
                </dd>
              </div>
              <div>
                <dt className="inline text-slate-500">Prova VUC: </dt>
                <dd className="inline font-semibold text-emerald-400">
                  {vucPassedCount}/{vucTotalCount}
                </dd>
              </div>
            </dl>
          </div>

          <div className="lg:col-span-5">
            <div className="relative overflow-hidden rounded-2xl border border-white/12 bg-[#111722] aspect-[16/10] w-full">
              <img
                src={pwcCadTeamImg}
                alt="Equipe de engenharia colaborando em mesa de projeto CAD"
                className="w-full h-full object-cover object-center"
                referrerPolicy="no-referrer"
              />
              <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-slate-950/95 via-slate-950/70 to-transparent pt-12 p-4 text-white">
                <p className="text-xs font-medium text-sky-300">
                  Menu CAD · AS9100 · ISO 2768-f
                </p>
                <p className="text-sm font-medium leading-snug mt-0.5">
                  Projeto paramétrico colaborativo com controle de curvatura em tempo real.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Menus Principais 2, 3 e 4 com Pessoas: CAE, CAM e Biblioteca */}
        <section aria-label="Eixos de engenharia e produção com pessoas" className="grid grid-cols-1 md:grid-cols-3 gap-5">
          {/* Menu Principal 2: CAE */}
          <article
            aria-labelledby="menu-cae-heading"
            className="rounded-2xl bg-[#111722] border border-white/10 hover:border-emerald-400/40 transition-colors overflow-hidden flex flex-col justify-between"
          >
            <div>
              <div className="relative aspect-[16/10] bg-[#0d131d] overflow-hidden">
                <img
                  src={pwcCaeStudioImg}
                  alt="Engenheiros avaliando análise estrutural CAE e sustentabilidade"
                  className="w-full h-full object-cover object-center"
                  referrerPolicy="no-referrer"
                />
                <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-slate-950/90 via-slate-950/40 to-transparent pt-10 px-4 pb-3 text-white">
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-300">
                    <Leaf className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    CAE
                  </span>
                </div>
              </div>
              <div className="p-5 space-y-2">
                <h2 id="menu-cae-heading" className="font-display text-base font-bold text-white">
                  Análise Estrutural, Fadiga &amp; LCA
                </h2>
                <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
                  Valide tensões de Von Mises, fator de segurança, vida em fadiga S-N e balanço ambiental com foco na norma.
                </p>
              </div>
            </div>
            <div className="px-5 pb-5">
              <button
                type="button"
                onClick={() => onNavigate('sustainability')}
                className="w-full min-h-[44px] px-4 py-2 rounded-xl bg-[#182131] hover:bg-[#1f2b40] border border-white/10 text-slate-100 text-xs font-semibold inline-flex items-center justify-center gap-2 cursor-pointer transition-colors"
              >
                <span>Abrir CAE</span>
                <ArrowRight className="w-4 h-4 shrink-0 text-emerald-400" aria-hidden="true" />
              </button>
            </div>
          </article>

          {/* Menu Principal 3: CAM */}
          <article
            aria-labelledby="menu-cam-heading"
            className="rounded-2xl bg-[#111722] border border-white/10 hover:border-sky-400/40 transition-colors overflow-hidden flex flex-col justify-between"
          >
            <div>
              <div className="relative aspect-[16/10] bg-[#0d131d] overflow-hidden">
                <img
                  src={pwcCamFloorImg}
                  alt="Engenheiros na linha de manufatura CAM e robótica industrial"
                  className="w-full h-full object-cover object-center"
                  referrerPolicy="no-referrer"
                />
                <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-slate-950/90 via-slate-950/40 to-transparent pt-10 px-4 pb-3 text-white">
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-sky-300">
                    <Cpu className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    CAM
                  </span>
                </div>
              </div>
              <div className="p-5 space-y-2">
                <h2 id="menu-cam-heading" className="font-display text-base font-bold text-white">
                  Manufatura CNC, Aditiva &amp; Robótica
                </h2>
                <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
                  Simule trajetórias em 8 células produtivas, fresa 5 eixos, pó metálico LPBF e robótica KUKA 6-eixos.
                </p>
              </div>
            </div>
            <div className="px-5 pb-5">
              <button
                type="button"
                onClick={() => onNavigate('cam')}
                className="w-full min-h-[44px] px-4 py-2 rounded-xl bg-[#182131] hover:bg-[#1f2b40] border border-white/10 text-slate-100 text-xs font-semibold inline-flex items-center justify-center gap-2 cursor-pointer transition-colors"
              >
                <span>Abrir CAM</span>
                <ArrowRight className="w-4 h-4 shrink-0 text-sky-400" aria-hidden="true" />
              </button>
            </div>
          </article>

          {/* Menu Principal 4: Biblioteca */}
          <article
            aria-labelledby="menu-biblioteca-heading"
            className="rounded-2xl bg-[#111722] border border-white/10 hover:border-amber-400/40 transition-colors overflow-hidden flex flex-col justify-between"
          >
            <div>
              <div className="relative aspect-[16/10] bg-[#0d131d] overflow-hidden">
                <img
                  src={runnersCoupleImg}
                  alt="Pessoas utilizando produtos e identidade técnica ParametrIX"
                  className="w-full h-full object-cover object-top"
                  referrerPolicy="no-referrer"
                />
                <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-slate-950/90 via-slate-950/40 to-transparent pt-10 px-4 pb-3 text-white">
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-300">
                    <BookOpen className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    Biblioteca
                  </span>
                </div>
              </div>
              <div className="p-5 space-y-2">
                <h2 id="menu-biblioteca-heading" className="font-display text-base font-bold text-white">
                  Catálogo de Conjuntos &amp; Media Studio
                </h2>
                <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
                  Explore conjuntos industriais completos, gerencie materiais e publique entregas visuais na biblioteca oficial.
                </p>
              </div>
            </div>
            <div className="px-5 pb-5">
              <button
                type="button"
                onClick={() => onNavigate('library')}
                className="w-full min-h-[44px] px-4 py-2 rounded-xl bg-[#182131] hover:bg-[#1f2b40] border border-white/10 text-slate-100 text-xs font-semibold inline-flex items-center justify-center gap-2 cursor-pointer transition-colors"
              >
                <span>Abrir Biblioteca</span>
                <ArrowRight className="w-4 h-4 shrink-0 text-amber-400" aria-hidden="true" />
              </button>
            </div>
          </article>
        </section>

        {/* Menus Principais 5 e 6: Plugins & Chat Público */}
        <section aria-label="Extensões e colaboração" className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {/* Menu Principal 5: Plugins */}
          <article
            aria-labelledby="menu-plugins-heading"
            className="p-5 sm:p-6 rounded-2xl bg-[#111722] border border-white/10 flex flex-col justify-between gap-4"
          >
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-sky-400">
                  <Puzzle className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>Plugins</span>
                </span>
                <span className="text-xs font-mono-tabular text-slate-400">
                  {pluginsCount} instalados · {activePluginsCount} ativos
                </span>
              </div>
              <h2 id="menu-plugins-heading" className="font-display text-lg font-bold text-white">
                Google Firebase, Cloud, Colab GPU &amp; Harness
              </h2>
              <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
                Autodetecta sessão Google Login, Firebase Firestore, variáveis <code className="text-sky-300">.env</code> do servidor (Gemini, DeepSeek) e aceleração Colab GPU.
              </p>
            </div>

            <div>
              <button
                type="button"
                onClick={() => onNavigate('plugins')}
                className="w-full sm:w-auto min-h-[44px] px-5 py-2.5 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 text-xs font-semibold inline-flex items-center justify-center gap-2 cursor-pointer transition-colors"
              >
                <span>Abrir Plugins</span>
                <ArrowRight className="w-4 h-4 shrink-0" aria-hidden="true" />
              </button>
            </div>
          </article>

          {/* Menu Principal 6: Chat Público (+ Projetos quando autenticado; sem ícone duplicado de login) */}
          <article
            aria-labelledby="menu-chat-heading"
            className="p-5 sm:p-6 rounded-2xl bg-[#111722] border border-white/10 flex flex-col justify-between gap-4"
          >
            {!isAuthenticatedSession ? (
              <>
                <div className="space-y-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-sky-400">
                    <MessageSquare className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>Chat Público</span>
                  </span>
                  <h2 id="menu-chat-heading" className="font-display text-lg font-bold text-white">
                    Colaboração, ERP, CRM &amp; Operações
                  </h2>
                  <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
                    Participe das salas públicas de engenharia e utilize o ícone único de login no topo para autenticar com Google e sincronizar seus projetos.
                  </p>
                </div>

                <div>
                  <button
                    type="button"
                    onClick={() => onNavigate('ecosystem')}
                    className="w-full sm:w-auto min-h-[44px] px-5 py-2.5 rounded-xl border border-white/15 hover:border-sky-400/50 bg-[#182131] text-slate-100 text-xs font-semibold inline-flex items-center justify-center gap-2 cursor-pointer transition-colors"
                  >
                    <span>Abrir Chat Público</span>
                    <ArrowRight className="w-4 h-4 shrink-0" aria-hidden="true" />
                  </button>
                </div>
              </>
            ) : (
              <div className="space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-1">
                    <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-400">
                      <ShieldCheck className="w-4 h-4 shrink-0" aria-hidden="true" />
                      <span>Chat Público &amp; Sessão Google/Firebase Ativa</span>
                    </div>
                    <h2 id="menu-chat-heading" className="font-display text-lg font-bold text-white">
                      {activeUserLabel || user?.email || 'Usuário Conectado'}
                    </h2>
                    <p className="text-xs text-slate-400 font-mono-tabular">
                      BI {liveErpSnapshot?.biSummary.techReadinessPct ?? (scoobiiiProof.allPassed ? 94 : 68)}% · {formatDuration(sessionSeconds)}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => (onOpenErpEntry ? onOpenErpEntry() : onNavigate('ecosystem'))}
                      className="min-h-[44px] px-4 py-2 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Briefcase className="w-4 h-4 shrink-0" aria-hidden="true" />
                      <span>Abrir Chat Público &amp; ERP</span>
                    </button>
                    <button
                      type="button"
                      disabled={authBusy}
                      onClick={() => void logout()}
                      className="min-h-[44px] px-3.5 py-2 rounded-xl border border-white/15 hover:border-white/40 text-slate-200 text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <LogOut className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      <span>Sair</span>
                    </button>
                  </div>
                </div>

                {authError && (
                  <div
                    role="alert"
                    className="flex items-center justify-between gap-3 px-3 py-2 rounded-xl bg-rose-500/10 border border-rose-400/35 text-xs text-rose-200"
                  >
                    <span>{authError}</span>
                    <button
                      type="button"
                      onClick={clearAuthError}
                      className="text-xs underline cursor-pointer"
                    >
                      Fechar
                    </button>
                  </div>
                )}

                {user && (
                  <div className="space-y-3 pt-2 border-t border-white/10">
                    <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                      <label htmlFor="cloud-project-name" className="sr-only">
                        Nome do projeto paramétrico
                      </label>
                      <input
                        id="cloud-project-name"
                        type="text"
                        value={projectNameInput}
                        onChange={(e) => setProjectNameInput(e.target.value)}
                        maxLength={120}
                        placeholder="Nome do projeto paramétrico..."
                        className="flex-1 min-h-[44px] px-3 text-sm bg-[#0b1018] border border-white/15 rounded-xl text-slate-100"
                      />
                      <button
                        type="button"
                        disabled={cloudBusy}
                        onClick={() => void onSaveCloudProject(projectNameInput)}
                        className="min-h-[44px] px-4 py-2 rounded-xl text-xs font-semibold bg-emerald-600 hover:bg-emerald-500 text-white inline-flex items-center justify-center gap-1.5 disabled:opacity-50 cursor-pointer"
                      >
                        <Save className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                        <span>{cloudBusy ? 'Salvando...' : 'Salvar Projeto'}</span>
                      </button>
                    </div>

                    {savedProjects.length > 0 && (
                      <div className="divide-y divide-white/10 border border-white/10 rounded-xl overflow-hidden max-h-40 overflow-y-auto">
                        {savedProjects.map((proj) => {
                          const isActive = proj.id === activeProjectId;
                          return (
                            <div
                              key={proj.id}
                              className="flex items-center justify-between gap-2 px-3 py-2 text-xs bg-[#0d131d]"
                            >
                              <div className="min-w-0 truncate font-medium text-slate-100">
                                {proj.name} {isActive && <span className="text-sky-400">(Ativo)</span>}
                              </div>
                              <div className="flex items-center gap-1.5 shrink-0">
                                <button
                                  type="button"
                                  onClick={() => onLoadCloudProject(proj)}
                                  className="min-h-[36px] px-2.5 py-1 rounded-lg bg-sky-500/15 border border-sky-400/35 text-sky-200 font-semibold inline-flex items-center gap-1 cursor-pointer"
                                >
                                  <FolderOpen className="w-3.5 h-3.5" aria-hidden="true" />
                                  <span>Carregar</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => void onDeleteCloudProject(proj.id)}
                                  aria-label={`Excluir projeto ${proj.name}`}
                                  className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-slate-400 hover:text-rose-400 cursor-pointer"
                                >
                                  <Trash2 className="w-4 h-4" aria-hidden="true" />
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
          </article>
        </section>

        <footer className="pt-4 border-t border-white/10 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-400">
          <span>ParametrIX · Tecnologia, Inovação e Liberdade</span>
          <span className="inline-flex items-center gap-1.5">
            <Cloud className="w-3.5 h-3.5" aria-hidden="true" />
            Certificação determinística VUC Ed25519
          </span>
        </footer>
      </div>
    </div>
  );
};