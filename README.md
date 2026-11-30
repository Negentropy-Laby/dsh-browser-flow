---
kind: package-bundle
description: "Let an Agent explore and operate its Session's existing Desktop Sidebar Browser pages when the plugin is enabled."
---
# @negentropy/dsh-browser-flow

## Summary

Let an Agent observe and operate pages that you already opened and logged into
in DeepSeek Harness Desktop's Sidebar Browser. **Enabling the plugin enables
the capability; no browser-control or per-page approval is required.** Its
background connection starts with the plugin and continues when the Browser
Flow panel is closed. Disabling or unloading the plugin stops that runtime.
Task instructions and private run data remain outside the distributed package.

Five views share one durable task history: `basic_law_index`,
`procedural_law_index`, `technical_law_index`, `knowledge_graph` and
`active_context`. Asset and exploration graphs are two views inside
`knowledge_graph`, not separate stores or permission systems. See the
[architecture and plugin-level control contract](docs/plugin-level-control.md).

## Table of Contents

- [Install](#install)
- [Use a task](#use-a-task)
- [Tools](#tools)
- [Protocol and safety properties](#protocol-and-safety-properties)
- [Privacy](#privacy)
- [Configuration](#configuration)
- [Development and verification](#development-and-verification)
- [Known limitations](#known-limitations)

## Install

Browser Flow supports DeepSeek Harness `>=0.2.1-rc.2 <0.2.4-0` on Desktop.
The installer checks `engines.dsh` in this package's manifest. This includes
prereleases from `0.2.1-rc.2` through the `0.2.3` series.

Use an existing DeepSeek Harness Desktop profile. From this repository, install
the locked dependencies and build the Client:

```sh
npm ci
npm run build
```

Fully quit Desktop, then install the plugin through the normal `dsh` CLI.
Replace the placeholders with your profile name and the absolute checkout
directory; no installation directory is assumed:

```text
dsh plugin --profile <profile> add "link:<absolute-plugin-directory>"
```

Start Desktop through that profile. The package's [profile patch](cordis.patch.yml)
registers the Host and Browser Flow panel without modifying Harness source.
A linked installation uses the checkout; rebuild after changes and reload both
Host and Client together. Package 0.2.0 uses Browser Flow protocol v5; mismatched
peers are rejected. See the [upgrade guide](docs/upgrade-v5.md).

The panel uses the Host's shared controls and theme. It displays state and accepts
task and file input; it does not own the browser execution loop. Stop task cancels
the current task. Closing the panel does not stop execution. Task lifecycle and
graph availability do not establish business acceptance.

## Use a task

With one available page, the standalone request “check the current page” (or “核对当前页面”) starts a read-only task for that document. A navigation or reconnection ends its page access. For uploads, page changes or additional requirements, use the review flow below. Tool results include `nextAction`, and the task overview links the original request and saved proposal versions.

1. Open the page in the Session's Sidebar Browser and log in if needed. In chat,
   describe what you want the Agent to do and how you will know it is done.
   For example, ask it to check the orders on the current page. The Agent can
   use `browser_tabs` to identify the Session's pages before proposing a task.
2. In Browser Flow, review the goal, completion criteria, text constraints and
   optional exact origins. Leave origins empty to allow this Session's HTTP(S)
   pages, or specify them to narrow the scope. Edit the card if needed, save
   your changes and click **Confirm and start** on the version you reviewed.
3. The Host saves the task and notifies the Agent in the same Session. The Agent
   first reads `browser_observe(view:"task")`, then works from fresh observations.
   A page read or `browser_find` binds an eligible page. If several pages match,
   the Agent selects a returned `pageId` with `browser_observe(view:"page", pageId:"<returned-page-id>")`.
4. If the creation result is unclear, use **Check creation result** on the card.
   If the task already exists and the notification result is unclear, check the
   conversation before asking the Agent to continue.

You can also use the panel to create a task manually, select a local definition
and workflow, or open the Session's existing task. For a manually created
task, ask the Agent to read its task and continue. Each Session owns at most
one task. Start a new Session for a new task.

Use **Stop task** to cancel, or end the task as a handoff. Disabling the plugin
stops browser capability for the profile. `browser_release` detaches the current
page. A later explicit page read can bind it again.

New generic tasks use **ARTEX-style goals, intents, facts and goal proofs**. One Agent alternates planner and worker phases, discovers site behavior from current observations and persists task-local knowledge. Host and Client validate authority, originals and source-backed assertions; business interpretation remains Agent-authored. All mandatory goals proved automatically completes the task and withdraws control. Old definition tasks keep their original workflows.
See the [workflow standard](docs/workflow.md) and [local task guide](docs/local-tasks.md).

Task definitions, business instructions, input files, local configuration and
detailed receipts belong in the private task store. This repository supplies
infrastructure and trusted validators, without a bundled local task or an
automatic website business state machine. Missing definitions do not prevent
the plugin and its seven tools from loading.

## Tools

| Tool | Purpose |
|---|---|
| `browser_task_propose` | Offer a goal, completion criteria, constraints and optional origins for review in the panel. The Host creates the task from the stored proposal. |
| `browser_tabs` | List this Session's pages with `pageId`, redacted addresses and current binding state |
| `browser_observe` | Read pages, regions, tables, selected files, task knowledge or scoped legacy views; select a page with `pageId` on a page observation |
| `browser_find` | Bind a page when needed and locate by visible text, explicit attribute or ARIA role; refuse ambiguity |
| `browser_act` | Record semantic exploration operations; click, type, select, check or upload one user-confirmed file |
| `browser_wait` | Wait for a bounded, cancellable DOM condition |
| `browser_release` | Detach the current page binding while retaining the page and task history |

`browser_act(action:"await_user", wait:{kind, reason, resumeCondition})` records a
task dependency without a page target. Kinds describe actual missing input such
as login or a selected file; new `page_authorization` waits are rejected. Old
journals remain readable. Resume supplies input and certifies no business result.

Text lookup retains the deepest visible matches. One nested label counts once;
separate controls with the same text remain ambiguous. No tool runs arbitrary
page JavaScript. A dispatched action does not prove its business effect.

## Protocol and safety properties

Host and Client use the authenticated existing `/api` connection and seven
`/api/browser-flow/` routes: `hello`, `poll`, `result`, `invalidate`, `task`,
`files` and `status`. The former `/authorize` and `/revoke` routes are removed.
Task lifecycle and explicit file input have their own endpoints. The Desktop
bridge remains at its independent version 1.

- A page binding is automatic routing state for the exact Agent, Session,
  task/run, guest, connection generation, lease, epoch and document. Rebinding
  an unchanged identity does not reset command sequences.
- Page reads and explicit file input establish bindings. Polling only mirrors
  an existing binding and cannot restore one after release. Actions and waits
  require a current binding and fresh document references.
- Receipts must identify the delivered command's panel, Session, generation,
  task/run, lease, epoch, ID and sequence. Old or foreign replies cannot settle it.
- Stopping a task blocks local dispatch before the HTTP request completes. The
  Host detaches control before durable lifecycle changes. Plugin disposal stops
  polling and execution independently of task-log availability.
- Commands use relative remaining budgets. Host waiting time and Client-local
  waiting are deducted; cross-process clock equality is not assumed.
- Navigation, guest replacement, reconnect and Agent replacement invalidate
  old commands and references. A fresh page read can recover the binding without
  another approval.
- Delivered commands are never replayed. An unknown write result blocks further
  writes to that task through restarts and revisions; read safely and hand off.
  A fresh binding never clears this block.

Trusted adapters add explicit restrictions and evidence-based predicates.
Generic tasks do not inherit a site's endpoints or success validator. File
selection and confirmation remain explicit task input, separate from capability
activation. File tools accept an opaque, user-confirmed grant rather than a disk
path. Browser Flow dispatches each confirmed selection once. If the connection
closes before the server responds, the browser can resend the HTTP upload.
Sites that need a single stored result should recognize a repeated upload by
an operation ID and return the receipt already recorded for it.

## Privacy

Observed page text and tool arguments enter the current Agent Session and may be
sent to its model. Refusing a tool call cannot remove arguments Harness already
logged. The page programs refuse password fields and do not read cookies,
storage or authentication tokens. Returned addresses redact recognized sensitive
query values. Visible page text is not automatically anonymized.

Private files, task instructions, response originals, runtime identities and
detailed receipts must not enter the public repository or distribution archive.
The ignored `/tasks/`, `/.evidence/` and `/.cache/` directories hold local data;
Git ignore rules do not remove information embedded in another tracked file.
Review the complete files and reachable history before publishing.

## Configuration

Override the `browser-flow` row's `config` through the profile. Invalid values
fail validation rather than silently falling back.

| Field | Default | Meaning |
|---|---|---|
| `commandBudgetMs` | 15000 | End-to-end command deadline in milliseconds |
| `observeMaxChars` | 8000 | Character budget per observation |
| `observeMaxNodes` | 400 | Element budget per observation |
| `findMaxMatches` | 20 | Maximum returned candidates without hiding ambiguity |
| `waitMaxMs` | 10000 | Maximum DOM wait; bounded by the command budget |
| `queueLimit` | 4 | Pending operations per page |
| `pollWaitMs` | 20000 | Retained legacy setting; current Client polling uses a 700 ms interval |
| `connectionIdleMs` | 60000 | Idle connection expiry |
| `importWindowMs` | 25000 | Supported passive import observation window |
| `taskProposalTtlMs` | 600000 | In-memory Agent proposal lifetime; 10000–3600000 |
| `taskProposalLimit` | 128 | Maximum retained proposals/results; 1–512 |
| `localTasksDir` | empty | Private task root; defaults to `profileContext.home/browser-flow/tasks` |

Configure local absolute directories in your private profile, never in committed
examples. Missing task directories are initialized lazily. An unwritable store
cannot enable task writes; detaching a page and stopping the plugin remain available.

## Development and verification

```sh
npm run build
npm run typecheck
npm run verify
```

Typechecking uses the declared local TypeScript compiler, or an explicit `DSH_TSC`
entry. A missing compiler fails the check. DOM tests use pinned local development
dependencies. Harness integration tests report skips when their optional artifacts
are unavailable. Automated checks
and synthetic fixtures do not establish logged-in website or business acceptance.

[PR #6](https://github.com/Negentropy-Laby/dsh-browser-flow/pull/6) records the
protocol v5 candidate's Windows Desktop, Host and read-only workbench checks.
Earlier results are available in the [qualification records](https://github.com/Negentropy-Laby/dsh-browser-flow/tree/master/docs/qualification)
and the [bounded evidence qualification](https://github.com/Negentropy-Laby/dsh-browser-flow/blob/b55dd017c2ef7217606688d2c15078e17eb29ecc/docs/qualification/bounded-evidence.md).

See [testing](https://github.com/Negentropy-Laby/dsh-browser-flow/blob/master/docs/testing.md) for explicit Host artifact inputs and local-only
receipts. The package whitelist distributes compiled code, required declarations, user
documentation, the profile patch and pinned runtime dependencies. Source code,
development instructions and qualification records remain in the repository;
local tasks and recorded runs remain private. See the
[distribution guide](docs/upgrade-guide/v0.1.0/simplification/guide.md).

## Known limitations

- Main-document DOM only: screenshots, visual input, cross-origin frames, canvas
  tables and virtualized data are unsupported.
- Actions need the live visible Desktop guest. Web hosts cannot execute these
  programs through their cross-origin Sidebar iframe.
- The user supplies login, selected files and task-specific human decisions.
- The Agent selects page writes within the user-authorized task. The plugin
  supplies no built-in site workflow, arbitrary script execution or write replay.
- Task completion and a user ending a task are separate facts. Unsupported or
  missing business evidence remains unverified.
- There is no graph UI or cross-task private-asset sharing. Asset and exploration
  graphs remain bounded, queryable views of the same task history.

Task fact authority and graph extraction are described in [Graph kernel](docs/graph-kernel.md).

The task graph uses an owned Go worker on Windows x64. The package contains the
helper; installed profiles need no Go toolchain. Graph details support complete,
projection-bound continuation; see [graph limits and failure handling](docs/graph-kernel.md).
Source builds use Go 1.26.5 and
`npm run build`, which emits the Host, Client and native artifacts. See the
[upgrade guide](docs/upgrade-v5.md) before reloading. Reload the protocol v5
Host and Client together with the packaged Go graph kernel v6. The Host and
kernel communicate over graph RPC v2. Existing generation 1 and 2 task journals
keep their original formats.

Reviewed exploration tasks use generation 3. Direct current-document inspections use generation 4. Use `list_goals` to link each direction to a current goal. Task views prioritize unresolved goals and recheck comparable evidence. See the [exploration contract](docs/exploration-contract.md).
