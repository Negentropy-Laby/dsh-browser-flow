---
kind: upgrade-guide
description: "Browser Flow v5 adds the Agent task-proposal tool and requires paired Host and Client reload."
---
# Browser Flow v5 task proposal

## Change

Browser Flow v5 adds `browser_task_propose`. An Agent can offer a goal,
completion criteria, text constraints and optional exact origins. Confirming
the reviewed card creates the task and notifies the Agent in the same Session.
Each Session can own at most one task.

## Migration

1. Reload the Host and Client from the same package and fully restart Desktop.
   Check that the panel shows protocol v5 and the tool list includes
   `browser_task_propose`.
2. In a Session without a task, describe your goal in chat. For a request about
   the current page, the Agent can use `browser_tabs` to see the Session's
   candidate page IDs, titles and redacted addresses.
3. Review the card. Each completion criterion becomes a required goal. Text
   constraints guide the Agent. Leave origins empty to allow the Session's
   HTTP(S) pages, or enter exact origins to narrow the scope. If you edit the
   card, click **Save changes** and review the new version.
4. Click **Confirm and start**. The Host creates the task from that version.
   The Agent first reads `browser_observe(view:"task")` and continues. Its
   first explicit page read binds the target. If several pages match, it can
   select the `pageId` returned by `browser_tabs`.

## Recovery

If the confirmation response is lost, click **Check creation result**. The
panel opens the existing task if creation succeeded. If creation has not
started and the proposal is still pending, review the replacement card before
confirming it.

If the task exists but the notification result is unknown, check the original
conversation before asking the Agent to continue. If the panel says to continue
manually, return to that Session.

Pending proposals expire after 10 minutes by default and are cleared when the
Host reloads. `taskProposalTtlMs` defaults to 600000 (range 10000–3600000).
`taskProposalLimit` defaults to 128 (range 1–512). Existing tasks, journals
and file grants require no migration.

A direct current-page inspection uses generation 4 storage. Earlier Hosts can inspect its history. Use a new Session for a different document.
