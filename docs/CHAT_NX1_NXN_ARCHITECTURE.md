# IX Chat Architecture — NX1 / NXN

**Status:** architecture baseline; implementation is partial.  
**Repository:** `scoobiii/IX`  
**Scope:** authenticated conversations between people, native agents, and external agents, with traceable CAD/CAE/CAM tool activity.

## 1. Communication modes

- **NX1 (direct):** one conversation with exactly two participants. Valid pairs include user↔user, user↔native agent, user↔external agent, and agent↔agent.
- **NXN (group):** one conversation with two or more participants. Participants may be users, native agents, or external agents.
- **Public channels:** existing themed rooms (for example `geral`, `cad-nurbs`, `cae-fea`, `cam-cnc`) remain a separate broadcast scope. A public room is not a substitute for a private NX1/NXN conversation.

## 2. Canonical data model

### Conversation

`chat_conversations`
- `id` — immutable conversation identifier.
- `kind` — `direct` or `group`.
- `title` — nullable display title; required by product policy for named groups.
- `created_by` — authenticated actor identifier.
- `created_at`, `updated_at` — UTC timestamps.
- `version` — optimistic-concurrency/version field.

A direct conversation must have exactly two active participants. A group must have at least two. The database transaction that creates a conversation also creates its participant rows.

### Participant

`chat_participants`
- `conversation_id`
- `actor_id`
- `actor_kind` — `user`, `native_agent`, or `external_agent`.
- `membership_role` — `owner`, `member`, or `observer`.
- `joined_at`, `left_at`
- Unique active membership on (`conversation_id`, `actor_kind`, `actor_id`).

### Message

`chat_messages` retains public-room compatibility and gains:
- `conversation_id` — nullable only for legacy/public-room messages.
- `recipient_id` — optional routing hint for direct messages; membership remains authoritative.
- `sender_kind` and `sender_id` — authoritative actor identity.
- `session_id` — the user/agent session that produced the message.
- `source_kind` — `text`, `voice_transcript`, `agent_api`, or `tool_event`.
- `client_message_id` — idempotency key scoped to sender and conversation.
- `content_type`, `content`, `metadata_json`.
- Existing `vuc_hash` and `created_at` remain for provenance.

Do not infer a recipient or membership from client-provided display names, role strings, or agent flags.

### Tool activity

`chat_tool_events`
- `id`, `conversation_id`, `session_id`, `actor_id`
- `tool_domain` — `cad`, `cae`, `cam`, `mcp`, or `other`.
- `event_type` — invocation, completion, failure, or user interaction.
- `tool_name`, `input_hash`, `output_hash`, `status`, `duration_ms`, `created_at`.

Capture only events necessary for audit and collaboration. Mouse/tool telemetry must be session-scoped, disclosed, permissioned, and configurable. Do not collect raw keystrokes, passwords, API keys, or unrelated desktop activity. Prefer semantic CAD/CAE/CAM commands and tool outcomes over high-volume raw pointer streams.

## 3. Identity and authorization

1. The server derives human identity from a verified session and the persisted user record.
2. The client cannot assert `senderId`, `senderRole`, `senderName`, or `isAgent` as authority.
3. Native agents are service principals registered by the server, not arbitrary browser flags.
4. External agents authenticate with individually revocable credentials stored as hashes. Each credential has explicit conversation/tool scopes, expiry, rate limits, and audit metadata.
5. Every read, send, invite, remove, and tool-event write checks active conversation membership and actor scope server-side.
6. A support agent receives only support capabilities. It does not inherit administrator privileges or unrestricted access to private user data.
7. All security-sensitive changes produce audit events; secrets and credential material are never written to chat or telemetry.

## 4. Transport and multimodal behavior

- Text messages and voice transcripts share the same conversation/message authorization path.
- Audio/video transport metadata is linked to the conversation and session. Media payloads are stored separately behind scoped access, not embedded in message JSON.
- CAD/CAE/CAM tool events are correlated by `session_id`, actor, conversation, tool, and VUC evidence hash where available.
- Reconnect/retry uses `client_message_id` to prevent duplicate message writes.
- Message ordering is based on server timestamps and stable message IDs; clients cannot set authoritative timestamps.

## 5. SQLite migration and consistency

- Add tables and nullable message columns through additive migrations.
- Create indexes for (`conversation_id`, `created_at`), active participant lookup, and idempotency lookup.
- Use transactions for conversation creation, participant changes, message append plus audit event, and external-agent credential rotation.
- Enforce membership and participant-count invariants in service methods; do not rely only on UI checks.
- Keep existing public-room history readable. Do not silently reinterpret old room messages as private conversations.
- Provide migration tests against both an empty database and a database created by the current schema.

## 6. Implementation sequence and acceptance gates

1. **Identity hardening:** bind public chat and RTC identity to verified session/database records; reject client-side agent impersonation.
2. **Persistence:** additive schema, migration tests, transactional conversation and participant services.
3. **NX1:** create/reuse direct conversations, enforce exactly two participants, private history queries, and delivery authorization.
4. **NXN:** group creation, invitations, membership changes, role-scoped access, and group history.
5. **Native agents:** service-principal registry, agent↔user and agent↔agent participation, server-owned system instructions.
6. **External agents:** scoped API credentials, revocation, rate limiting, request validation, and audit trail.
7. **Multimodal/tool telemetry:** text/voice transcript correlation and CAD/CAE/CAM session event capture with privacy controls.
8. **Evidence:** success, denial, cross-tenant isolation, replay/idempotency, concurrency, migration, and regression tests; coverage thresholds remain unchanged.

A stage is complete only when its persistence, authorization, API, tests, and evidence are all present. A UI mock or a passing type-check alone is not acceptance evidence.

## 7. Current implementation status

- Existing themed public chat and WebRTC room presence are present.
- The current message schema is room-oriented and does not yet provide private conversation membership, NX1/NXN persistence, external-agent credentials, or complete tool-event correlation.
- PR #4 now binds HTTP/WebSocket chat senders and RTC participants to the verified session and persisted account instead of trusting client-supplied agent/role/name fields. Automated validation of the latest branch head is still pending.
- NX1/NXN and support-agent orchestration are **not yet implemented**.
