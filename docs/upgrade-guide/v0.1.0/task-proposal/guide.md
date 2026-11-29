---
kind: upgrade-guide
description: "Browser Flow v5 adds the Agent task-proposal tool and requires paired Host and Client reload."
---
# Browser Flow v5 task proposal

## Change

Within Browser Flow protocol v5, the new `browser_task_propose` tool lets an Agent propose a generic
goal, completion criteria, constraints and optional exact origins. It does not create a task or authorize a page.

The panel adds **Confirm and start** and **Dismiss** for the proposal. Confirming
uses the Host's stored original text and creates at most one task. An explicit page read binds the eligible page automatically.

## Migration

1. Rebuild the Host and Client from the same package, then fully restart
   Desktop. Do not mix v4 and v5 halves.
2. Confirm the panel shows protocol v5 and the tool list includes
   `browser_task_propose`.
3. In a Session without a task, ask the Agent to propose a goal and exact
   origins. Check the goal and origins in the panel.
4. Click **Confirm and start**, then read the target page. When several pages match, select its `pageId`.
5. If the result is unknown, inspect the Session task in the panel; do not
   submit a second proposal. Proposals expire after 10 minutes by default and
   are not restored after a Host reload.

Configuration additions: `taskProposalTtlMs` (default 600000, range
10000-3600000) and `taskProposalLimit` (default 128, range 1-512). Existing
tasks, journals and file grants need no migration.

A confirmation immediately shows a pending result. If its response is lost, the panel blocks another creation and keeps **Check creation result** available. A successful task read clears the pending-result notice; a late request failure cannot replace that result.

Before creating a task, use `browser_tabs` for Session-local candidate metadata. Review or edit the card, save changes and confirm the new version. Each completion criterion becomes a mandatory goal. Text constraints remain instructions.
