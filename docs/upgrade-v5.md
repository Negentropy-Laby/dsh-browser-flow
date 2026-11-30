# Upgrade to Browser Flow v5

Package 0.2.0 changes activation to the plugin lifecycle. Enabling the plugin
starts background discovery and command transport; the panel is optional.
Browser-control and per-page approval are removed. Disabling or unloading the
plugin stops the runtime. Rebuild and reload matching Host and Client together;
protocol v4 peers are rejected.

The package retains the declared Harness range `>=0.2.1-rc.2 <0.2.4-0`.
Compatibility fixtures use the selected Harness version and tool registry;
earlier Windows qualification records remain evidence for their recorded
candidate and do not qualify the new activation runtime automatically.

## Changes for users and callers

- Create a task and observe the Session's page. A fresh page read or explicit
  file input establishes routing automatically. With several candidates, use
  the `pageId` returned by `browser_tabs` in `browser_observe(view:"page")`.
- Generic tasks may omit `origins` or provide an empty array. Nonempty exact
  origins remain a task restriction. Definition-backed tasks retain their
  declared site scope.
- Closing the panel does not stop execution. Use Stop task or task handoff to
  end the task; disable the plugin to stop the capability. `browser_release`
  only detaches the current page, and a later explicit read may bind it again.
- File selection and confirmation remain explicit task input. They no longer
  require a separate page approval first.
- New `await_user` requests cannot use `page_authorization`. Historical waits
  remain readable and can be resumed using a current automatic binding.

Each Session discovers and polls its own pages. Closing the last Session view and Guest releases its idle connection. If the Host rejects an edit and confirms the same run, correct the input and observe again. An explicit stop or an uncertain revision keeps dispatch paused.

## Protocol and compatibility

The seven routes are now `hello`, `poll`, `result`, `invalidate`, `task`, `files`
and `status`. Each invalidation must include `protocolVersion: 5`; missing and older versions return HTTP 400 before changing a binding. `/authorize` and `/revoke` are removed. `/task` owns lifecycle and
human input; `/files` owns preparation and confirmation. Poll responses include
the complete current binding or `null`, before that batch's command sequence is
consumed. Repeated identity-equal binding does not reset execution state.

`browser_tabs` reports `pageId` and `bound`. Task views use
`active_context.pageControl: "bound"` and page-asset validity
`"current_bound_document"`. These describe current routing, not a user grant.
Old tool descriptions or cached Client bundles must be reloaded with the Host.

The Host reads journal generations 1 and 2 and writes generation 3 for reviewed explorations and generation 4 for direct read-only inspections. Reload the packaged Go kernel v6 with the Host. It accepts unverified goals and validates direction-to-goal edges. The handshake rejects kernel v5. Graph RPC uses v2 and cold summaries use `structural-v1`. No history is rewritten and no command is replayed. The Windows x64
helper remains the packaged production graph worker. Unknown write outcomes
remain blocked across restarts, revisions and new bindings.

Historical qualification records describe their named candidate. Verify this
candidate's local tests and, separately, the actual Host/Desktop and business
environment. See [testing](testing.md), [workflow](workflow.md) and the
[architecture contract](plugin-level-control.md).

### Exploration journals

Generation 4 retains generation 3 goal and evidence semantics and restricts browser access to the original document. Supply goal_ids from list_goals on every add_intent item. Open existing generation 2 tasks with their original direction format. Generation 1 local workflows retain their recorded behavior. An older Host cannot write generation 3 journals. Reload the matched Host and Client.

## Agent-proposed tasks

Reload both Host and Client to use the seventh tool, `browser_task_propose`. In a Session without a task, the Agent can propose a goal, completion criteria, text constraints and optional exact origins. The user can edit, confirm or dismiss the proposal in the panel. Confirmation creates the task from the stored specification. The first explicit page read uses the existing automatic binding. See the [task proposal guide](upgrade-guide/v0.1.0/task-proposal/guide.md).

If a confirmation response is lost, choose **Check creation result** in the panel. A pending proposal receives a fresh identity so that an earlier delayed request cannot create the task. A completed confirmation opens the current revision of the Session's task.

**Confirm and start** creates the reviewed specification, then queues one normal follow-up for the same live Agent to read its task. The panel distinguishes notification from observed task activity. If the Agent was replaced or the Host lacks follow-up support, continue in the Session. After interrupted delivery, check the conversation before continuing. A duplicate confirmation opens the same task without dispatching a second turn.
