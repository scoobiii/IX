import React, { useState } from 'react';
import { Cloud, Code2, Cpu, Flame, Sparkles } from 'lucide-react';
import { AgentHarnessDock, type AgentHarnessDockProps } from './AgentHarnessDock';
import type { EngineeringArea } from '../types/cad';
import type { HarnessLayer } from '../kernel/qwenSimpleToolHarness';

interface AgentVoiceCommandBarProps {
  offlineMode?: boolean;
  googleUserEmail?: string | null;
  googleAccessToken?: string | null;
  onConnectGoogleDrive?: () => Promise<string | null | void>;
  onOpenLoginModal?: () => void;
  activeArea: EngineeringArea;
  harnessLayer?: HarnessLayer;
  activeAxisLabel?: string;
  activeProjectTitle?: string;
  lastVoiceStatus: string | null;
  harnessDockProps?: Omit<AgentHarnessDockProps, 'layer' | 'title'>;
}

const ENGINE_SHORT_LABELS: Record<string, string> = {
  gemini: 'Gemini 4',
  'local-llm': 'Qwen 0.5B',
  deepseek: 'DeepSeek',
  openai: 'OpenAI',
  claude: 'Claude',
  grok: 'Grok',
  qwen: 'Qwen Local',
};

export const AgentVoiceCommandBar: React.FC<AgentVoiceCommandBarProps> = ({
  offlineMode = false,
  googleUserEmail = null,
  googleAccessToken = null,
  onConnectGoogleDrive,
  onOpenLoginModal,
  activeArea,
  harnessLayer,
  activeAxisLabel,
  activeProjectTitle,
  lastVoiceStatus,
  harnessDockProps,
}) => {
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [drawerSubView, setDrawerSubView] = useState<'chat' | 'qwen-inspector'>('chat');

  const openPanel = (mode: 'chat' | 'qwen-inspector') => {
    if (drawerOpen && drawerSubView === mode) {
      setDrawerOpen(false);
      return;
    }
    setDrawerSubView(mode);
    setDrawerOpen(true);
  };

  const activeEngineLabel =
    ENGINE_SHORT_LABELS[harnessDockProps?.selectedEngineId ?? 'local-llm'] || 'Harness LLM';

  return (
    <div className="border-b border-white/10 bg-[#0b1018] px-3 sm:px-5 py-1.5 shrink-0 relative z-40">
      <div className="flex flex-wrap items-center justify-between gap-2">
        {/* Left: Light Single-Line Status Context (Axis, Project, LLM & Google/Firebase Auto-Detect) */}
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="inline-flex items-center gap-1.5 text-[11px] font-mono-tabular text-sky-300 font-semibold whitespace-nowrap">
            <Cpu className="w-3.5 h-3.5 shrink-0 text-emerald-400" />
            {activeAxisLabel || activeArea.toUpperCase()}
          </span>

          {activeProjectTitle && (
            <span className="text-[11px] text-slate-300 truncate max-w-[160px] sm:max-w-[260px]">
              · {activeProjectTitle}
            </span>
          )}

          <span className="hidden md:inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-[#141b27] border border-white/10 text-[10px] font-mono-tabular text-emerald-300 whitespace-nowrap">
            {activeEngineLabel}
          </span>

          {lastVoiceStatus && (
            <span className="hidden xl:inline text-[11px] font-mono-tabular text-slate-400 truncate max-w-[280px]">
              · {lastVoiceStatus}
            </span>
          )}

          {googleUserEmail ? (
            <div className="hidden sm:flex items-center gap-1.5 text-[10px] font-mono-tabular text-slate-300 border-l border-white/10 pl-2.5">
              <Flame className="w-3 h-3 text-amber-400 shrink-0" />
              <span className="text-emerald-300">Firebase OK</span>
              <span className="text-slate-500">·</span>
              <Cloud className="w-3 h-3 text-sky-400 shrink-0" />
              {googleAccessToken ? (
                <span className="text-sky-300">Drive OK</span>
              ) : (
                onConnectGoogleDrive && (
                  <button
                    type="button"
                    onClick={() => void onConnectGoogleDrive()}
                    className="text-sky-300 hover:text-sky-200 underline cursor-pointer whitespace-nowrap"
                  >
                    Ativar Drive
                  </button>
                )
              )}
            </div>
          ) : (
            onOpenLoginModal && (
              <button
                type="button"
                onClick={onOpenLoginModal}
                className="hidden md:inline-flex items-center gap-1 text-[10px] font-mono-tabular text-slate-400 hover:text-sky-300 border-l border-white/10 pl-2.5 cursor-pointer whitespace-nowrap"
              >
                <Flame className="w-3 h-3 text-amber-400 shrink-0" />
                Conectar Google/Firebase
              </button>
            )
          )}
        </div>

        {/* Right: Single Unified Launcher for Harness & Tools (LLM) + Qwen Inspector */}
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => openPanel('chat')}
            className={`min-h-[34px] flex items-center gap-1.5 px-2.5 py-1 border rounded text-[11px] font-semibold cursor-pointer transition-colors whitespace-nowrap shrink-0 ${
              drawerOpen && drawerSubView === 'chat'
                ? 'border-sky-400 bg-sky-500/20 text-sky-100'
                : 'border-emerald-400/45 bg-emerald-500/12 hover:bg-emerald-500/22 text-emerald-200'
            }`}
            title="Abrir Harness & Ferramentas integradas ao Gemini ou LLM selecionado"
          >
            <Sparkles className="w-3.5 h-3.5 shrink-0 text-emerald-300" aria-hidden="true" />
            <span className="sm:hidden">{offlineMode ? 'Offline' : 'Harness'}</span>
            <span className="hidden sm:inline">
              {offlineMode ? 'Offline: ' : ''}Harness &amp; Tools ({activeEngineLabel})
            </span>
          </button>

          <button
            type="button"
            onClick={() => openPanel('qwen-inspector')}
            className={`min-h-[34px] flex items-center gap-1.5 px-2.5 py-1 border rounded text-[11px] font-mono-tabular cursor-pointer transition-colors whitespace-nowrap shrink-0 ${
              drawerOpen && drawerSubView === 'qwen-inspector'
                ? 'border-amber-400 bg-amber-500/20 text-amber-100'
                : 'border-white/15 bg-[#141a24] hover:border-amber-400/50 text-slate-200'
            }`}
            title="Inspecionar pacote JSON/STv1 Wire enviado ao Qwen, RAG e Olho MCP"
          >
            <Code2 className="w-3.5 h-3.5 shrink-0 text-amber-400" aria-hidden="true" />
            <span className="sm:hidden">Qwen</span>
            <span className="hidden sm:inline">Qwen Inspector</span>
          </button>
        </div>
      </div>

      {drawerOpen && harnessDockProps && (
        <div className="mt-2">
          <AgentHarnessDock
            layer={harnessLayer ?? activeArea}
            title={`${activeAxisLabel || activeArea.toUpperCase()} · Harness ParametrIX`}
            defaultExpanded
            initialSubView={drawerSubView}
            {...harnessDockProps}
          />
        </div>
      )}
    </div>
  );
};
