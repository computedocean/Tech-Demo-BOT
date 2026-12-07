# a2a-relay-desk

## Goal
Ship a single-user Bun + Vite React **A2A relay desk**: three local mock agents (Planner, Researcher, Writer) discover each other from spec-accurate Agent Cards, exchange real A2A JSON-RPC (including SSE streaming), and show a live task-state timeline plus a raw protocol inspector — 100% offline, with deterministic replies and no API keys.

## Reality check
Verified 2026-12-02 from [a2aproject/A2A](https://github.com/a2aproject/A2A) (homepage [a2a-protocol.org](https://a2a-protocol.org/), latest released specification **1.0.0**). GitHub SPDX and the repo `LICENSE` are **Apache-2.0**. Last push on `main` at verification: **2026-12-01T17:38:47Z** (Tue Dec 1, 2026, 11:38 AM America/Chicago). About **26,791** GitHub stars at verification. The Agent2Agent (A2A) protocol is an open source project under the Linux Foundation, contributed by Google. Official sources used for this plan: the [README](https://github.com/a2aproject/A2A/blob/main/README.md), [A2A Protocol Specification](https://a2a-protocol.org/latest/specification/) / [docs/specification.md](https://github.com/a2aproject/A2A/blob/main/docs/specification.md), [Agent Discovery](https://a2a-protocol.org/latest/topics/agent-discovery/), [What’s New in v1.0](https://a2a-protocol.org/latest/whats-new-v1/), and [specification/a2a.proto](https://github.com/a2aproject/A2A/blob/main/specification/a2a.proto).

**Do not invent method or state names. Target specification 1.0 (not v0.3).** JSON-RPC 2.0 over HTTP(S) is the binding this demo implements. JSON field names are **camelCase**. Enum values on the wire are **SCREAMING_SNAKE_CASE** (ProtoJSON), not the v0.3 kebab-case strings.

**Agent Card well-known path.** An A2A server publishes its card at **`/.well-known/agent-card.json`** (RFC 8615). A `GET` returns the Agent Card JSON. Required v1.0 card fields include `name`, `description`, `version`, `supportedInterfaces` (ordered; first is preferred), `capabilities`, `defaultInputModes`, `defaultOutputModes`, and `skills`. Each `AgentInterface` has `url`, `protocolBinding` (core values include `JSONRPC`, `GRPC`, `HTTP+JSON`), and `protocolVersion` (use `"1.0"`). `capabilities.streaming` should be `true` for agents that implement streaming. Skills include `id`, `name`, `description`, `tags`, and optional `examples`, `inputModes`, `outputModes`. This demo uses the **JSONRPC** binding only. Because three agents share one dev origin, serve each card at a path-prefixed well-known URL, for example `/agents/planner/.well-known/agent-card.json` (and likewise for researcher and writer), and set that agent’s `supportedInterfaces[0].url` to its JSON-RPC endpoint (e.g. `/agents/planner/rpc`). Do not use a made-up well-known filename.

**JSON-RPC methods (v1.0).** Method names are **PascalCase**, matching the spec’s JSON-RPC binding (Section 9):

| Operation | JSON-RPC method (v1.0) | Legacy v0.3 name | REST (for reference only) |
|---|---|---|---|
| Send message | **`SendMessage`** | `message/send` | `POST /message:send` |
| Send streaming message | **`SendStreamingMessage`** | `message/stream` | `POST /message:stream` |
| Get task | **`GetTask`** | `tasks/get` | `GET /tasks/{id}` |
| Cancel task | **`CancelTask`** | `tasks/cancel` | `POST /tasks/{id}:cancel` |

Use **`SendMessage`** and **`SendStreamingMessage`** on the wire. Do not send the legacy slash names as the current methods (the inspector may note the v0.3 aliases). Requests are standard JSON-RPC 2.0 (`jsonrpc: "2.0"`, `id`, `method`, `params`) posted as `application/json`. `SendStreamingMessage` responds with HTTP 200 and `Content-Type: text/event-stream`; each SSE `data:` line is a JSON-RPC result. v1.0 stream events **do not** use a `kind` discriminator; wrap updates as **`statusUpdate`** / **`artifactUpdate`** member names. Terminal states close the stream.

**Task states (v1.0 `TaskStatus.state`).** Use the normative enum strings from `TaskState` in `a2a.proto`:

- In progress: `TASK_STATE_SUBMITTED`, `TASK_STATE_WORKING`
- Interrupted: `TASK_STATE_INPUT_REQUIRED`, `TASK_STATE_AUTH_REQUIRED`
- Terminal: `TASK_STATE_COMPLETED`, `TASK_STATE_FAILED`, `TASK_STATE_CANCELED`, `TASK_STATE_REJECTED`

The UI timeline should at least show **submitted → working → (input-required) → completed**, using those official strings (labels like “input-required” may appear as display text). Do not emit v0.3 kebab-case values (`submitted`, `working`, `input-required`, `completed`) as the JSON `state`. Multi-turn: when a task is `TASK_STATE_INPUT_REQUIRED`, the client continues by sending another `SendMessage` / `SendStreamingMessage` with the same **`taskId`** and **`contextId`**. Message roles on the wire are `ROLE_USER` and `ROLE_AGENT`. Parts are v1.0 member-discriminated (`{ "text": "..." }` for text), not `{ "kind": "text", "text": "..." }`.

**This demo is not official A2A and is not affiliated** with the A2A project, the Linux Foundation, or Google. Agents are **deterministic local mocks**, not live LLMs. Official SDKs exist (`@a2a-js/sdk`, etc.); use one only if it clearly supports specification **1.0** at implementation time. Otherwise implement the documented JSON-RPC + SSE binding directly. Do not invent SDK APIs.

## Single-user MVP
- Scaffold with `bunx create-vite` (React + TypeScript). Add `bunfig.toml` with `[install]` and `minimumReleaseAge = 259200` **before** any install, then `bun install`.
- Init shadcn/ui with a minimalist preset (Nova or the closest available preset).
- Self-contained `package.json`; no monorepo workspace dependencies.
- Add a `.gitignore` covering `node_modules`, `dist`, `.vite`, `.env`, and `.env.local`. No API keys; do not add `VITE_*` secrets or a model path.
- **`bun install && bun run dev` starts the UI and all three agents in one command** (Vite dev middleware or a small Bun server proxied by Vite). No extra processes required for the default path.
- One-page **relay desk**:
  1. **Three local A2A servers: Planner, Researcher, Writer.** Each serves its Agent Card at the path-prefixed well-known location and a JSON-RPC endpoint advertised in `supportedInterfaces`. Cards declare `protocolVersion: "1.0"`, `protocolBinding: "JSONRPC"`, skills, and `capabilities.streaming: true`. Replies are **deterministic mocks** (scripted from the prompt / task text). Planner is an A2A **client** of the other two: it discovers their cards and delegates sub-tasks with real HTTP `SendMessage` / `SendStreamingMessage` (SSE) calls — not in-process function calls pretending to be A2A.
  2. **Discovery panel.** On load (and on refresh), `GET` each Agent Card from its well-known path and display name, description, version, skills (id, name, description, tags, examples), capabilities, and the JSON-RPC endpoint URL.
  3. **Task composer.** The user sends a text message to the **Planner** (A2A `SendStreamingMessage` preferred so the timeline can follow SSE, with `SendMessage` acceptable for non-streamed steps). Include **2–3 preset prompts**, one of which forces an **`TASK_STATE_INPUT_REQUIRED`** turn (Planner asks a follow-up; the user answers; the same `taskId` / `contextId` continues and then reaches `TASK_STATE_COMPLETED`). Other presets should show Planner delegating to Researcher and Writer (for example, research notes then a short written summary).
  4. **Live task-state timeline** across all three agents, showing at least `TASK_STATE_SUBMITTED`, `TASK_STATE_WORKING`, `TASK_STATE_INPUT_REQUIRED`, and `TASK_STATE_COMPLETED` when they occur, with timestamps from `TaskStatus.timestamp` when present.
  5. **Raw message inspector.** Log every A2A JSON-RPC request, SSE event, and response payload (method, id, params, result/error) so a viewer can see the protocol, including Planner→Researcher and Planner→Writer calls.
  6. Footer: **independent demo, not affiliated with the A2A project, the Linux Foundation, or Google**; deterministic local mock agents; no live models. Attribute **A2A Protocol, Apache-2.0**, and link https://github.com/a2aproject/A2A. Mention specification **1.0**.
- `bun install && bun run dev` from `apps/a2a-relay-desk/` must run with **no secrets**, no paid APIs, no Python, and no network requirement after install.
- **Tests (required):** `bun test` covering at least: (a) each agent serves a v1.0 Agent Card at `.../.well-known/agent-card.json` with the required fields and a `JSONRPC` interface at `protocolVersion` `"1.0"`; (b) `SendMessage` / `SendStreamingMessage` accept a valid JSON-RPC request and emit documented task states (including a stream of `statusUpdate` events for the streaming method); (c) the input-required preset reaches `TASK_STATE_INPUT_REQUIRED`, and a follow-up with the same `taskId` and `contextId` reaches `TASK_STATE_COMPLETED`; (d) a delegation preset produces real Planner→Researcher and Planner→Writer JSON-RPC calls (assertable in an inspector log or test double); (e) no secrets or `VITE_*` keys in the client bundle, and the default path does not call an external model or network host.
- **Validation:** Playwright captures **at least one screenshot** of the running UI (discovery cards, composer, timeline, and inspector visible). The PR also includes **at least one video** (under 15 MB) of loading discovery, running a preset, watching delegation and state changes, completing the input-required follow-up, and opening a raw JSON-RPC/SSE payload in the inspector. Attach both to **exactly one PR**. Do not commit large videos. **Do not merge the PR.**

## Explicitly out of scope
- Live LLMs, paid APIs, `VITE_*` secrets, or remote A2A hosts.
- gRPC / `HTTP+JSON` bindings, push notifications, extended/authenticated Agent Cards, Agent Card JWS, MCP, and multi-tenant routing (beyond path-prefixed local agents).
- Emitting v0.3 method names or kebab-case task states as the current wire format.
- Auth, deploy, a new GitHub repo, or changes outside `apps/a2a-relay-desk/`.
- Shared monorepo workspace deps. Merging the PR. Implying affiliation with the A2A project, the Linux Foundation, or Google.

## Outcome-oriented tasks
1. Scaffold Vite React-TS under `apps/a2a-relay-desk/`, add `bunfig.toml` and `.gitignore`, install with Bun (after the bunfig), init shadcn, and add a dev-server (or Vite middleware) that starts all three mock A2A agents with `bun run dev`.
2. Serve v1.0 Agent Cards at the well-known path for each agent; build the discovery panel that fetches them live.
3. Implement JSON-RPC `SendMessage` and SSE `SendStreamingMessage` with deterministic mocks, Planner delegation over real HTTP, the input-required follow-up, the cross-agent timeline, and the raw inspector.
4. Write `bun test` coverage for cards, JSON-RPC/SSE states, the input-required continuation, delegation traces, and “no keys / no external model.”
5. Add Playwright screenshot capture of the running app, record a short video (under 15 MB), and open exactly one PR with both artifacts attached. Do not merge.

## Stack
- **Bun** — runtime, package manager, scripts, tests, and the local A2A agent HTTP/SSE server (repo rule).
- **Vite + React + TypeScript** — official one-screen scaffold; one `bun run dev` command for UI + agents.
- **shadcn/ui + Tailwind** — discovery, composer, timeline, and inspector.
- **A2A specification 1.0 JSON-RPC + SSE** — implemented directly, or via `@a2a-js/sdk` only if it is confirmed to speak v1.0.
- **Playwright** — screenshot validation of the running UI (plus a manually or script-recorded video attached to the PR).

## Secrets
None required. Do not add API keys, `VITE_*` secrets, or a remote agent URL. Do not commit tokens. Local agents do not require authentication for this demo.

## License limits
A2A is **Apache-2.0**. This desk is original work in the monorepo and is **not** an official A2A, Linux Foundation, or Google product. Reuse upstream source or SDK code only with attribution and the Apache-2.0 notice. Deterministic mock agents are not affiliated implementations of any vendor’s hosted agents.

## Deferred
- `GetTask` polling UI, `CancelTask`, `ListTasks`, and `SubscribeToTask` — streaming plus the required states is enough; `GetTask` may be used internally if helpful.
- Push notifications, extended cards, signatures, and gRPC — out of scope on purpose.
- Cloudflare Pages preview wiring — optional later (the local agents must still be defined).

## Source
https://github.com/a2aproject/A2A  
Specification: https://a2a-protocol.org/latest/specification/ (v1.0.0)  
Bookmark (approval source): https://x.com/rvaniaaaa/status/2127740716407243157
