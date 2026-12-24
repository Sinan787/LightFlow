# Model-assisted drafting with a replaceable provider

**Status** Local discovery, formatted chat, short conversation titles, single-response board transfer and selective project revisions implemented. Multi-stage generation remains in design. Decisions D1–D14 reflect the product interview. Detailed safeguards, limits and remaining behavior below are proposals.

## Recorded decisions

| ID | Decision | Acceptance check |
| --- | --- | --- |
| D1 | Discover installed models automatically after the user connects. Let the user select one. Use an interchangeable provider adapter, starting with Ollama. | Replace Ollama with a fake provider without changing the domain, editor or review flow. A connection check sends no board content. |
| D2 | Choose context separately for every generation. | The preview identifies every included field. Previous consent never silently applies to a new request. |
| D3 | Review proposals by field and task. | Applying a subset changes only that subset in the draft. Saving remains explicit. |
| D4 | Make automatic scheduling optional. Supply the current local date for scheduling. | Use the device calendar day at request time, independent of server time, language and display format. |
| D5 | Defer custom servers. Start exclusively on the user's computer at http://127.0.0.1:11434. | Changing the address clears the old model selection and any pending approval. Never switch endpoints automatically. |
| D6 | Trial a collapsible assistant sidebar. | Expand and collapse without sending data, losing the active draft or applying a suggestion. Show the target project, server and model before generation. |
| D7 | Reference environment is an Apple M4 with 16 GB RAM and Qwen3.5:9B (Q4_K_M). | Record the actual model tag and quantization during evaluation. No model size or speed is assumed. |
| D8 | Create projects, generate tasks, improve existing drafts, fill individual fields, recommend priorities and optionally schedule. | No autonomous workflow changes or whole-board analysis in V1. |
| D9 | Support multi-turn chat with history. | Follow-up instructions can refine a proposal. Treat history as sensitive context. |
| D10 | Start with the instruction alone. Allow explicit inclusion of the current project, selected projects or current board. | Show exactly which content and chat turns will be sent. |
| D11 | Keep scheduling simple. Use the current day when enabled. | No work-hour or workweek configuration in V1. |
| D12 | Support multiple bounded calls for small context windows. | One user action can start a visible, cancellable sequence. |
| D13 | Provide central settings via a gear on home and board screens. | Language, dates, appearance and local model selection share one dialog. |
| D14 | Multiple independent chats per board. Save locally by default. Allow disabling persistence and deleting individual conversations. | A new chat has no prior context. Confirmed deletion cancels pending requests and removes the local thread. Deleting the last thread opens a blank conversation. |

## User journey

1. Enable the optional assistant in settings, review the destination and connect. Automatically list available models for manual selection. Distinguish the address from evidence about where inference runs.
2. Expand the sidebar for a new or existing project draft and describe a goal. Choose a full project, additional tasks or a single task. LightFlow currently calls the board card a Project and its children Tasks. No deeper hierarchy is assumed.
3. Inspect the exact user data to be shared, edit it and click Generate. Show progress and Cancel. Keep manual editing available.
4. Review a proposed change alongside existing values. Select individual fields and tasks, edit them or discard everything. Apply only selected changes to the draft. Normal Save commits the draft. Escape or Cancel leaves the board unchanged.

Example request: “Prepare a two-day photography workshop. Include a venue check and equipment checklist.” A useful proposal names the project, describes the goal and gives each task a concrete deliverable. The request supplies no deadline, so all due dates stay empty unless the user asks for an estimated schedule.

## Functional requirements

| ID | Proposed behavior |
| --- | --- |
| AI-01 | Default off. No probing on startup, board open, import, typing or hover. Only explicit user actions may list models or generate. No automatic downloads. |
| AI-02 | For a new project, propose all editable fields and optional tasks. For an existing draft, fill blanks and append by default. Overwriting a populated field requires selecting its replacement. Do not remove, reorder or silently duplicate existing tasks. Flag matching titles for review. |
| AI-03 | Use the same five fields for projects and tasks. Require a nonblank title, plain text description, priority Low/Medium/High, status Backlog/To Do for new entries and an ISO calendar date or empty string. Preserve existing status unless explicitly selected for editing. Existing entries use the normal workflow. |
| AI-04 | Apply R5, R11 and R12 again at save time. Reject newly assigned past dates. A retained overdue date may stay. Keep soft WIP warnings. LightFlow owns creation dates, identifiers, ordering, counts and progress. |
| AI-05 | Generate text in the interface language by default. Localize review, errors and cancellation in all five languages. Keep internal enums stable and display dates per R18. |
| AI-06 | Never commit an unreviewed result, including through keyboard save. Preserve unsaved manual work on failure. Invalidate results after relevant edits, navigation, cancellation, model change or disabling the feature. |
| AI-07 | Report unavailable server, blocked origin, unavailable model, unsupported output, timeout and invalid content without exposing raw payloads. Offer an explicit retry and manual entry. |

## Scheduling contract (D4)

Proposed default is off. Preserve explicit dates and leave missing dates empty. With scheduling on, include a visible reference date from EntryRules.today() in YYYY-MM-DD. Resolve relative dates against this same reference. Use calendar days unless the user specifies otherwise. Mark estimated dates in review. Do not silently extend an explicit deadline. Flag task dates later than their parent deadline. If the local day changes before acceptance, revalidate against the new day and require review of stale estimates. Never rely on the model clock. No device location or precise timestamp is required.

## Security boundaries

Protect personal plans, imported text, model inventory, local compute and board integrity. Assume a trusted user device and genuine Ollama installation. A compromised browser, extension or host can read data outside this design. Existing browser storage and exported files remain outside model access.

| ID | Risk | Proposed control |
| --- | --- | --- |
| S1 | Wrong destination | Fix the adapter to HTTP loopback 127.0.0.1 port 11434. Reject redirects. Omit cookies and referrers. No external servers, user URLs, remote fallback or wildcard origin changes. |
| S2 | Unexpected external processing | Require cloud features disabled and an installed local model before generation. A model listing only establishes connectivity. Explicit cloud entries are excluded from selection. |
| S3 | Excessive context | Start each request with the instruction alone as user content. Let the user opt into selected fields. Preview system metadata including language, schema and scheduling date when needed. Never include unrelated projects, files, browser storage, prior prompts or credentials implicitly. |
| S4 | Instructions embedded in imported text or model output | Treat both as untrusted data. No tools, file access, link fetching, shell, model management or board write capability. Only list models and request structured text. Render chat via restricted Markdown and KaTeX without raw HTML or remote images. Keep board fields plain text. |
| S5 | Malformed or harmful changes | Request constrained JSON and validate independently with strict Zod objects at every level. Reject unknown keys, invalid types, nested tasks and business-rule violations before review. Map approved fields explicitly. Never merge arbitrary response objects. |
| S6 | Resource exhaustion | Initial budgets of 4,000 instruction characters, 16 KiB total user context, 20 proposed tasks, 160 characters per title, 2,000 per description and 128 KiB response body. Bound the reader before parsing. One request at a time, 90 second timeout, no automatic retries. Abort client work and ignore late results. Server compute may continue. |
| S7 | Accidental retention | Store completed chat exchanges in a separate local namespace when enabled. Exclude chats from board exports, logs and analytics. Keep drafts and raw transport payloads in memory only. Explain that Ollama and OS logging are controlled separately. |

## Small context workflow (proposed)

The local M4 server reported a 4,096-token default context. Check the active runtime budget before generation. Never assume that the model metadata maximum fits the device. Reserve room for schema, instructions and output on every call. Byte limits in S6 are additional ceilings, not token estimates.

1. For a small edit, request only the chosen fields. For a large project, first request a short outline with task titles and stable temporary references.
2. Enrich small groups sequentially using the approved objective, applicable constraints and relevant outline entries. Reduce group size if necessary. Never expand permissions between calls. If the minimum request cannot fit, ask the user to narrow it.
3. Display stage progress and cancel the remaining sequence on stop, context change or failure. Propose a maximum of six calls per run. Do not retry silently. Validate each part and check duplicates and cross-task constraints locally before one combined review.
4. Keep visible chat history separate from the model input. Preview selected prior turns or a user-approved summary. Do not silently drop constraints. Chat history is stored locally unless disabled. The current text chat includes at most two prior exchanges in the same thread. Never include chat in board files.

## Adapter contract and trust boundaries

LightFlow owns a small ModelProvider interface. The application injects an OllamaAdapter into ProjectGenerator. The sidebar depends on the generator. Only the adapter knows Ollama routes and wire formats.

- listModels(signal) returns provider-neutral model identifiers and labels.
- complete accepts a scoped prompt and optional JSON schema, returning untrusted text. ProjectGenerator parses and validates proposed entries before review. Neither operation receives the live Board, storage handle or arbitrary tools.
- ProjectGenerator checks consent and request freshness. ProposalValidator checks shape and business rules independently of the provider. Provider errors map to the same localized failure states.
- The adapter is scoped to one configured destination. Changing providers, endpoints or models cancels in-flight work, discards late results and clears approval. Credentials, if needed, belong only to the destination-specific transport. Never store them in localStorage, board files, prompts or logs.

## Engineering plan and evidence

Keep the React editor responsible for review. A small Ollama client owns transport and cancellation. A proposal validator owns strict response parsing and delegates workflow decisions to EntryRules. Pass a copy of selected fields to the client. Keep Board and StorageFile independent of inference.

**Local-only verification before real data.** With synthetic input, verify local-only configuration on the supported Ollama version, the exact allowed browser origin and model provenance. Check whether a reliable runtime signal exists. If it does not, decide whether to require an isolated local deployment with enforced outbound restrictions. Do not label a connection check as verified offline processing. Test both offline success and denial when local-only conditions are absent. No changes to the user's Ollama configuration are authorized by this draft.

| Planned test | Acceptance criteria |
| --- | --- |
| T1 · AI-01, S1–S3 | Observe zero calls while disabled. Use distinct marker strings in two boards. Capture the request and verify only approved fields leave the editor. Reject redirects and unverified cloud routing before sending content. |
| T2 · AI-02–05 | Use a deterministic fake response in each language. Select some fields, leave others untouched, append tasks and verify file round trip, date formatting, WIP and progress. |
| T3 · AI-03–04, S4–S5 | Supply instruction-like text, markup, extra keys, invalid dates, unknown priorities and forbidden starting states. No execution, secondary requests or invalid writes occur. |
| T4 · AI-06–07, S6 | Exercise cancellation, timeout, oversized response, invalid JSON, unavailable model, rapid resubmission, editing and switching boards. No stale or partial writes occur. |
| T5 · AI-06, S7 | Compare storage, downloads and application logs before review, after discard and after save. Only approved board content survives in files. Check the separate chat preference and thread deletion. Run existing regression and browser suites with Ollama absent. |
| T6 · D1, D5, S1–S2 | Swap adapters and simulate an endpoint change mid-request. Verify no data or credentials reach the new endpoint without fresh approval. Reject insecure remote URLs and redirected requests. |
| T7 · D4 | Freeze the device clock near midnight with a different server date. Verify the ISO reference day, disabled scheduling, a day rollover, month boundaries and retained explicit dates. |
| T8 · D2, D3, D6 | Collapse and reopen during review. Preserve selections and draft, send nothing, and reset consent for the next generation. |
| T9 · D7 | Benchmark cold and warm runs with synthetic projects on the target Mac. Record latency, memory pressure, valid proposal rate and cancellation responsiveness. |

## Remaining security decisions

- The local chat checks /api/status for cloud.disabled=true before each request and checks the selected model against discovery. This relies on a trusted local service. Browser storage is unencrypted. Deletion covers the application copy only.
- Establish a reliable local-only assurance check before enabling real project generation.
- Validate the proposed call budget and cancellation behavior on synthetic long prompts.

## Primary references

- [Ollama authentication](https://docs.ollama.com/api/authentication) describes unauthenticated local API access and cloud use through a local server.
- [Ollama local FAQ](https://docs.ollama.com/faq) documents loopback binding, allowed origins and disabling cloud features with OLLAMA_NO_CLOUD=1 or disable_ollama_cloud, followed by restart and log verification.
- [Model listing](https://docs.ollama.com/api/tags), [chat](https://docs.ollama.com/api/chat) and [structured outputs](https://docs.ollama.com/capabilities/structured-outputs) describe the proposed API surface and schema support.
- [OWASP REST Security Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/REST_Security_Cheat_Sheet.html) informs the proposed remote transport and access controls.
- [Ollama context length](https://docs.ollama.com/context-length) describes memory and context sizing.
