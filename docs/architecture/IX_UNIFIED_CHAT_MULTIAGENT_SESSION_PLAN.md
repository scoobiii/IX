# IX — Plano de evolução do chat unificado, agentes e rastreabilidade por sessão

**Status:** proposta arquitetural — não implementada  
**Escopo:** repositório `scoobiii/IX`  
**Branch:** `docs/ix-unified-chat-agent-workspace-plan`  
**Base:** `main`  
**Regra:** nenhuma funcionalidade é considerada entregue apenas por existir no README, em uma trajetória declarada ou em um teste isolado. Cada etapa exige evidência de execução.

## 1. Objetivo

Evoluir o chat do IX para um workspace colaborativo no qual pessoas e agentes são participantes de primeira classe. O sistema deve aceitar agentes nativos do IX e agentes externos integrados por API, permitir conversação por texto e voz em paralelo e correlacionar mensagens, mídia, chamadas de ferramentas e interações CAD/CAE/CAM por usuário e sessão.

O chat é a linha do tempo comum de colaboração. Ele não substitui os runtimes nem os registros de execução: recebe eventos deles e apresenta a atividade de forma unificada.

## 2. Requisitos funcionais

### 2.1 Participantes humanos e agentes

- Usuários humanos autenticados participam de conversas e salas com identidade, papel e permissões.
- Agentes nativos do IX aparecem como participantes identificáveis, com provider/modelo, capacidades e estado.
- Agentes externos entram por adaptadores/API autenticados; não recebem acesso implícito ao banco, à sessão de outro usuário ou a ferramentas.
- Mensagens identificam `conversationId`, `sessionId`, `senderId`, `senderType` (human/agent/system), `agentId` quando aplicável, timestamp, canal e correlação.
- Respostas de agentes, chamadas de ferramenta, resultados, erros e solicitações de aprovação aparecem como eventos distintos na mesma timeline.
- O orquestrador permite colaboração agente-agente com limites de orçamento, timeout, profundidade, prevenção de ciclos e política de handoff.

### 2.2 Texto e voz simultâneos

- Texto e áudio podem trafegar simultaneamente na mesma conversa sem bloquear um ao outro.
- A camada de voz deve suportar captura de áudio, transcrição/legendas, envio de fala e eventos de início/fim/interrupção, mantendo timestamps e identidade do emissor.
- Voz full-duplex exige controle explícito de turn-taking, interrupção/barge-in, cancelamento, reconexão e sincronização entre áudio e texto.
- Áudio bruto, transcrição e mensagens são artefatos diferentes; política de retenção e consentimento deve ser configurável por sessão.
- WebRTC é candidato para mídia em tempo real; WebSocket pode transportar eventos de controle e sincronização. A escolha final deve respeitar o que já existe em `usePublicChatRtc.ts` e no servidor.

### 2.3 Telemetria de interação CAD/CAE/CAM

- Cada sessão pode registrar eventos da interface IX: movimento do ponteiro dentro da aplicação, clique, seleção, ferramenta acionada, comando, alteração de contexto e resultado.
- Eventos devem identificar usuário, sessão, projeto, módulo (CAD/CAE/CAM), componente quando houver, ferramenta, origem e timestamp.
- Registrar somente a superfície de interação do próprio IX e ferramentas instrumentadas. Não capturar teclado, mouse ou tela de outros aplicativos nem atividade fora da sessão.
- A gravação deve ser visível, autorizada, pausável e encerrável pelo usuário. Aplicar minimização de dados, limites de frequência, retenção configurável e controle de acesso.
- Captura de tela/vídeo é uma capacidade separada, opt-in, com indicador de gravação e consentimento de todos os participantes afetados.
- Eventos de ferramenta devem vir do ponto real de execução (tool runtime/adapter), não ser inferidos do texto do chat.

### 2.4 Auditoria e evidências

- Toda execução recebe `executionId` e correlação com conversa, sessão, usuário/ator, agente, ferramenta e projeto.
- Registrar solicitação, política/autorizações avaliadas, argumentos sanitizados, início/fim, resultado, erro, artefatos e hashes.
- Segredos, tokens, credenciais e dados pessoais desnecessários nunca entram no log.
- Distinguir `requested`, `accepted`, `started`, `succeeded`, `failed`, `cancelled` e `denied`; nunca representar uma intenção como execução concluída.
- Provas VUC e hashes complementam o ledger, mas não substituem evidência de que a ferramenta realmente executou e produziu artefato verificável.

## 3. Inventário inicial observado no repositório

Os itens abaixo existem em `main` no momento da elaboração; a presença do arquivo não comprova todos os comportamentos descritos.

| Área | Evidência existente | Leitura inicial / lacuna a validar |
|---|---|---|
| Aplicação | `src/App.tsx` | Estado de chat, Harness, voz, usuário e sessão concentrado no componente; mapear acoplamentos antes de extrair módulos |
| Harness | `src/kernel/qwenSimpleToolHarness.ts`, `src/components/AgentHarnessDock.tsx` | Há execução do Harness; verificar fronteira entre trajetória declarada e chamada real de ferramenta |
| Barra de voz | `src/components/AgentVoiceCommandBar.tsx`, `src/kernel/voiceCommandParser.ts` | Parser de comandos; validar streaming de áudio, transcrição contínua e full-duplex |
| Chat / sinalização | `src/kernel/publicChatSignaling.ts`, `src/hooks/usePublicChatRtc.ts` | Validação de mensagens e presença/mídia RTC; validar persistência, autenticação, entrega e reconexão no servidor |
| Backend | `server.ts` | Mapear rotas, WebSocket, autenticação, sessões e pontos de publicação de eventos |
| Persistência | `src/server/sqliteStore.ts`, `src/lib/persistence/sqlite.ts` | SQLite já existe; inspecionar schema real e migrações antes de propor tabelas |
| Captura de ponteiro | `src/kernel/sessionPointerRecorder.ts` | Amostragem e análise de eventos por sessão já existem; validar coleta real, consentimento, associação usuário/sessão e persistência |
| Proveniência | `src/kernel/agentProvenanceHeader.ts` | Base para proveniência; validar cobertura nos adaptadores e nas chamadas externas |
| MCP | `src/kernel/mcpServer.ts`, `src/server/mcpAeroCadHandler.ts` | Catálogo/handler de ferramentas; validar autorização, execução, cancelamento e ledger |
| Testes | `tests/publicChatSignaling.test.ts`, `tests/sessionPointerRecorder.test.ts`, `tests/qwenSimpleToolHarness.test.ts`, `tests/agentProvenanceHeader.test.ts` | Existem testes de kernel; faltam evidências integradas de conversa multiusuário/multiagente e eventos reais ponta a ponta |

## 4. Arquitetura-alvo

### 4.1 Camadas

1. **Identity & Access:** identidade humana/agente, papéis, escopos, consentimento e autorização por conversa/sessão/projeto.
2. **Conversation Service:** conversas, participantes, salas, mensagens e timeline.
3. **Realtime Gateway:** WebSocket para eventos e controle; WebRTC para mídia quando aplicável.
4. **Agent Gateway:** adaptadores para agentes nativos e APIs externas, com autenticação, quotas, timeouts e normalização de protocolo.
5. **Agent Orchestrator:** delegação, colaboração entre agentes, handoff, cancelamento e prevenção de ciclos.
6. **Tool Runtime / Tool Router:** descoberta e execução real das ferramentas CAD/CAE/CAM/MCP, com autorização por chamada.
7. **Session Interaction Recorder:** eventos da UI IX e eventos emitidos pelas ferramentas, correlacionados à sessão.
8. **Execution Ledger & Evidence Store:** estados de execução, logs sanitizados, artefatos e hashes.
9. **Multimodal Gateway:** texto, áudio, transcrição, vídeo/tela opt-in e sincronização temporal.

### 4.2 Envelope de evento comum

Contrato lógico mínimo (campos opcionais conforme tipo):

```ts
type IXEvent = {
  eventId: string;
  conversationId: string;
  sessionId: string;
  sequence: number;
  occurredAt: string;
  actor: { id: string; type: 'human' | 'agent' | 'system' };
  source: 'chat' | 'voice' | 'agent-api' | 'tool' | 'ui' | 'system';
  kind: string;
  correlationId?: string;
  executionId?: string;
  projectId?: string;
  payload: Record<string, unknown>; // schema específico por kind; sanitizado
};
```

O envelope deve ter schema versionado, validação na entrada, ordenação por sessão e idempotência. Não usar `payload` livre como justificativa para aceitar comandos arbitrários.

### 4.3 Fluxo de execução

1. Usuário ou agente envia texto/voz e o gateway valida identidade, conversa e sessão.
2. A mensagem entra na timeline e pode ser roteada ao orquestrador.
3. O orquestrador seleciona agente nativo ou externo conforme política/capacidade.
4. Se houver ferramenta, o Tool Router verifica autorização e cria `executionId`.
5. O runtime executa a ferramenta e emite estados/eventos reais.
6. O recorder associa eventos UI/tool à sessão e ao ator correto.
7. O ledger persiste resultado, erro, artefatos e hashes.
8. A timeline apresenta mensagens e eventos correlacionados, sem confundir fala, intenção e execução.

## 5. Arquivos: aproveitar, extrair e criar

### 5.1 Arquivos existentes a revisar/integrar

- `server.ts`: rotas, WebSocket, autenticação e publicação de eventos.
- `src/App.tsx`: reduzir estado/acoplamento e integrar workspace.
- `src/components/AgentHarnessDock.tsx` e `AgentVoiceCommandBar.tsx`: integrar ao chat, não manter experiências isoladas.
- `src/hooks/usePublicChatRtc.ts`: revisar mídia, presença, ciclo de vida e reconexão.
- `src/kernel/publicChatSignaling.ts`: contratos de sala e mensagens.
- `src/kernel/qwenSimpleToolHarness.ts`: adaptar para runtime/orquestração com execução rastreável.
- `src/kernel/sessionPointerRecorder.ts`: ampliar tipos de evento e política de consentimento sem perder compatibilidade.
- `src/kernel/agentProvenanceHeader.ts`: propagar proveniência em todos os adaptadores.
- `src/kernel/mcpServer.ts` e `src/server/mcpAeroCadHandler.ts`: autorização, despacho e telemetria de ferramenta.
- `src/server/sqliteStore.ts`: migrações e persistência após auditoria do schema atual.
- `src/types/cad.ts`: tipos compartilhados; avaliar separar contratos de colaboração do domínio CAD.

### 5.2 Novos módulos propostos (nomes sujeitos ao inventário F0)

- `src/kernel/ixEventContract.ts`: envelope, schema versionado e validação.
- `src/server/services/conversationService.ts`: ciclo de vida de conversas e participantes.
- `src/server/services/messageBus.ts`: publicação, ordenação, idempotência e fan-out.
- `src/server/services/agentGateway.ts`: adaptadores de agentes nativos/externos.
- `src/server/services/agentOrchestrator.ts`: colaboração, handoff e limites.
- `src/server/services/toolExecutionService.ts`: autorização e execução real.
- `src/server/services/sessionEventService.ts`: ingestão e correlação de eventos UI/tool.
- `src/server/services/executionLedger.ts`: estados e auditoria de execução.
- `src/server/services/mediaSessionService.ts`: ciclo de vida e metadados de mídia.
- `src/server/routes/conversations.ts`, `messages.ts`, `agents.ts`, `executions.ts`: APIs versionadas, caso o inventário confirme que não há rotas equivalentes.
- `src/components/chat/ChatWorkspace.tsx`, `MessageTimeline.tsx`, `ParticipantPanel.tsx`, `Composer.tsx`, `ExecutionTimeline.tsx`: interface unificada.
- `src/components/chat/VoiceSessionControls.tsx`: controles de áudio, consentimento e estado full-duplex.

Esses são destinos propostos, não arquivos cuja existência esteja confirmada.

## 6. Plano de execução e gates

### F0 — Inventário e baseline
- Mapear rotas REST/WS, componentes de chat, autenticação, RTC, schema SQLite e migrações.
- Rastrear o ciclo completo de uma mensagem e uma chamada real de ferramenta.
- Identificar quais eventos de ponteiro são coletados hoje e onde são persistidos.
- **Gate:** mapa de fluxo com caminhos e linhas reais; baseline de testes; nenhuma alteração funcional.

### F1 — Contratos e segurança
- Definir envelope de evento, identidade de agente, escopos, consentimento e estados de execução.
- Threat model para API externa, prompt injection, replay, impersonação, vazamento entre sessões e abuso de ferramentas.
- **Gate:** schemas versionados, testes negativos e autorização fail-closed.

### F2 — Backend conversacional
- Consolidar conversas, participantes, mensagens e fan-out em tempo real.
- Suportar humanos e agentes como participantes; persistir ordenação/idempotência.
- **Gate:** teste integrado com dois usuários e dois agentes na mesma conversa, isolamento entre conversas e reconexão.

### F3 — Agentes nativos e externos
- Adaptadores por provider/API, proveniência, quotas, timeout, retry limitado e cancelamento.
- Comunicação agente-agente sob política do orquestrador.
- **Gate:** agente externo não contorna autorização; chamadas e respostas aparecem na timeline com identidade verificável.

### F4 — Tool runtime e rastreabilidade
- Conectar Harness/MCP ao Tool Router e ao ledger; instrumentar CAD/CAE/CAM no ponto real de execução.
- Associar eventos de mouse/UI e uso de tools a usuário, sessão, projeto e execução.
- **Gate:** executar uma ferramenta real em ambiente de teste e comprovar evento, resultado e artefato; trilha não pode ser fabricada pelo texto da resposta.

### F5 — Workspace de chat unificado
- Integrar mensagens, agentes, voz, presença, execuções e aprovações em uma timeline.
- Migrar progressivamente as experiências existentes; manter fallback até paridade funcional.
- **Gate:** fluxo completo humano → agente → ferramenta → resultado → evidência, sem perder contexto.

### F6 — Voz simultânea/full-duplex
- Implementar streaming de áudio, transcrição, interrupção, sincronização e reconexão.
- **Gate:** texto e voz ativos simultaneamente em teste multiusuário, com timestamps, autoria e cancelamento corretos.

### F7 — Tela/vídeo e captura avançada opt-in
- Se necessário, adicionar compartilhamento de tela/vídeo com consentimento e indicador persistente.
- **Gate:** gravação pausável, consentimento registrado, acesso restrito e política de retenção aplicada.

### F8 — Remoção do legado
- Só remover chats/controles antigos após paridade, migração e rollback testados.
- **Gate:** aprovação explícita, cobertura de regressão e plano de reversão.

## 7. Critérios de aceite globais

- [ ] Humanos, agentes nativos e agentes externos aparecem como participantes distintos.
- [ ] Texto e voz coexistem na mesma conversa; full-duplex é demonstrado, não presumido.
- [ ] Cada mensagem, mídia e execução tem identidade e correlação de sessão.
- [ ] Eventos de mouse/UI e ferramentas CAD/CAE/CAM são registrados apenas no escopo autorizado do IX.
- [ ] Usuário pode ver, pausar e encerrar a coleta; captura de tela é opt-in.
- [ ] Agentes externos operam por API autenticada, escopada e auditada.
- [ ] Chamadas de ferramenta passam por autorização e runtime real.
- [ ] Resultados, erros e artefatos são vinculados ao `executionId`.
- [ ] Não há vazamento entre usuários, conversas ou sessões.
- [ ] Logs não contêm segredos; retenção e exclusão são verificáveis.
- [ ] Testes de integração cobrem concorrência, reconexão, duplicação, cancelamento e falhas.
- [ ] `main` permanece protegida; alterações entram por PRs pequenos e revisáveis.

## 8. Fora do escopo deste PR

Este PR entrega somente o plano. Não implementa chat, agentes, voz, captura de mouse/tela, APIs, migrações SQLite ou execução de ferramentas. Não altera `main`, não modifica o PR #1 existente e não declara as capacidades descritas como concluídas.

## 9. Riscos e decisões pendentes

- Confirmar se `/ws` é o transporte definitivo ou se há mais de um servidor/socket concorrente.
- Confirmar como o chat atual persiste mensagens e como autentica participantes no handshake.
- Auditar o schema SQLite antes de criar tabelas ou migrações.
- Definir provedores externos iniciais, protocolo de streaming e política de credenciais.
- Definir retenção para áudio/transcrições/eventos de ponteiro e requisitos de consentimento.
- Medir volume de eventos e custo de armazenamento; aplicar sampling e backpressure sem perder eventos críticos de ferramenta.
- Definir se gravação de tela/vídeo é necessária no MVP ou deve permanecer fase posterior.

---

**Princípio de entrega:** primeiro provar o fluxo existente, depois integrar e ampliar. Sem evidência de execução ponta a ponta, não declarar concluído.
