window.__ModuleLoader__.load({
  id: '@negentropy/dsh-browser-flow',
  factory(require) {
    var module = { exports: {} }
    var exports = module.exports
    Object.defineProperty(exports, Symbol.toStringTag, { value: 'Module' })
    const react = require('react')
    const primitives = require('@deepseek-ai/dsh-client-ui-primitives')
    const panelCss = "[data-browser-flow-panel] {\n  box-sizing: border-box;\n  min-width: 0;\n  min-height: 0;\n  height: 100%;\n  display: flex;\n  flex-direction: column;\n  overflow: hidden;\n  color: var(--dsw-alias-label-primary);\n  font-family: var(--dsw-font-family);\n  font-size: 13px;\n  line-height: 20px;\n  container-type: inline-size;\n}\n[data-browser-flow-panel] * { box-sizing: border-box; min-width: 0; }\n[data-browser-flow-panel] :is(h3, h4, p, ul, dl, dd) { margin: 0; }\n[data-browser-flow-panel] :is(h3, h4) { font-size: 14px; line-height: 22px; font-weight: 500; }\n[data-browser-flow-panel] .bf-header { flex: none; display: grid; grid-template-columns: minmax(0, 1fr) auto; align-items: center; gap: 8px; padding: 12px 16px; border-bottom: 0.5px solid var(--dsw-alias-border-l4); background: var(--dsw-alias-bg-layer-1); }\n[data-browser-flow-panel] .bf-header-status { grid-column: 1 / -1; display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }\n[data-browser-flow-panel] .bf-status { display: inline-flex; align-items: center; gap: 6px; }\n[data-browser-flow-panel] .bf-content { flex: 1; min-height: 0; overflow: auto; padding: 16px; }\n[data-browser-flow-panel] .bf-section { display: grid; gap: 12px; margin-bottom: 20px; }\n[data-browser-flow-panel] .bf-section:last-child { margin-bottom: 0; }\n[data-browser-flow-panel] .bf-section-heading { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 6px 10px; }\n[data-browser-flow-panel] .bf-actions { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }\n[data-browser-flow-panel] label { display: flex; flex-direction: column; gap: 6px; margin: 0; }\n[data-browser-flow-panel] .bf-form { display: grid; gap: 12px; }\n[data-browser-flow-panel] :is(input, select, textarea) { width: 100%; font: inherit; color: inherit; }\n[data-browser-flow-panel] :is(select, textarea) { padding: 8px 10px; border: 0.5px solid var(--dsw-alias-border-l4); border-radius: var(--dsw-radius-sm); background: var(--dsw-alias-bg-layer-1); }\n[data-browser-flow-panel] textarea { min-height: 88px; resize: vertical; }\n[data-browser-flow-panel] :is(select, textarea):focus-visible { outline: 2px solid var(--dsw-alias-label-primary); outline-offset: 2px; }\n[data-browser-flow-panel] :is(select, textarea):disabled { opacity: 0.5; }\n[data-browser-flow-panel] [data-browser-flow-ui='button'] { max-width: 100%; height: auto; min-height: 28px; white-space: normal; text-align: start; }\n[data-browser-flow-panel] .bf-row { display: grid; gap: 12px; }\n[data-browser-flow-panel] .bf-pages { list-style: none; padding: 0; display: grid; gap: 12px; }\n[data-browser-flow-panel] .bf-page { padding: 12px; border: 0.5px solid var(--dsw-alias-border-l4); border-radius: var(--dsw-radius-md); background: var(--dsw-alias-bg-layer-1); display: grid; gap: 8px; }\n[data-browser-flow-panel] .bf-page-title { font-weight: 500; overflow-wrap: anywhere; }\n[data-browser-flow-panel] :is(.bf-secondary, .bf-page-url, .bf-page-alias, .bf-note, dt) { color: var(--dsw-alias-label-secondary); }\n[data-browser-flow-panel] :is(.bf-secondary, .bf-page-url, .bf-page-alias, .bf-note, .bf-task-goal, .bf-selectable, dd) { overflow-wrap: anywhere; }\n[data-browser-flow-panel] .bf-identities { display: grid; gap: 4px; }\n[data-browser-flow-panel] .bf-identities dd { margin-bottom: 8px; user-select: text; }\n[data-browser-flow-panel] .bf-notices { display: grid; gap: 10px; }\n[data-browser-flow-panel] .bf-notices:not(:empty) { margin-bottom: 20px; }\n[data-browser-flow-panel] .bf-notice { display: grid; gap: 10px; padding: 12px; border: 0.5px solid var(--dsw-alias-border-l4); border-radius: var(--dsw-radius-sm); background: var(--dsw-alias-bg-layer-2); overflow-wrap: anywhere; }\n[data-browser-flow-panel] .bf-critical { border-color: var(--dsw-alias-state-error-primary); }\n[data-browser-flow-panel] .bf-field-error { color: var(--dsw-alias-state-error-primary); overflow-wrap: anywhere; }\n[data-browser-flow-panel] .bf-empty { color: var(--dsw-alias-label-secondary); padding: 12px; border: 0.5px dashed var(--dsw-alias-border-l4); border-radius: var(--dsw-radius-sm); }\n[data-browser-flow-panel] .bf-details { border-top: 0.5px solid var(--dsw-alias-border-l4); padding-top: 12px; }\n[data-browser-flow-panel] [data-browser-flow-disclosure] { max-width: 100%; }\n[data-browser-flow-panel] [data-browser-flow-file-preview] { display: grid; gap: 12px; padding: 12px; background: var(--dsw-alias-bg-layer-2); border-radius: var(--dsw-radius-sm); overflow-wrap: anywhere; }\n@container (min-width: 360px) {\n  [data-browser-flow-panel] .bf-row { grid-template-columns: repeat(2, minmax(0, 1fr)); }\n}\n"
// ---- src/object.ts ----
/** Shared dependency-free JSON object shape guard; arrays and null are excluded. */
function isRecord(value) {
    return value !== null && typeof value === 'object' && !Array.isArray(value);
}

// ---- src/task-scope.ts ----
/** Stable Host identity bytes; changing this field order changes existing IDs. */
function runIdentity(run) {
    return [run.profileId, run.taskId, run.ownerSessionId, run.scopeRevision, run.runId, run.workflowRef];
}
/** Go's Scope struct field order for the separate direct-IPC fallback encoding. */
function orderedRunScope(run) {
    const [profileId, taskId, ownerSessionId, scopeRevision, runId, workflowRef] = runIdentity(run);
    return { profileId, taskId, ownerSessionId, scopeRevision, runId, workflowRef };
}
/** Browser Flow v3 task and run identifiers, shared by Host and Client. */
/** @param {unknown} value - JSON value. @returns {value is Record<string, unknown>} object. */
/** @param {unknown} value - scope from disk/wire. @returns {value is TaskScope} validated public identifiers. */
function validTaskScope(value) {
    return isRecord(value) && typeof value.profileId === 'string' && /^profile-[a-f0-9]{32}$/.test(value.profileId)
        && typeof value.taskId === 'string' && /^task-[a-f0-9-]{36}$/.test(value.taskId)
        && typeof value.ownerSessionId === 'string' && value.ownerSessionId.length > 0 && value.ownerSessionId.length <= 200
        && Number.isSafeInteger(value.scopeRevision) && Number(value.scopeRevision) >= 1;
}
/** @param {unknown} value - run scope. @returns {value is RunScope} complete run identity. */
function validRunScope(value) {
    return validTaskScope(value) && 'runId' in value && typeof value.runId === 'string' && /^run-[a-f0-9-]{36}$/.test(value.runId)
        && 'workflowRef' in value && typeof value.workflowRef === 'string' && value.workflowRef.length > 0 && value.workflowRef.length <= 100;
}
/** @param {TaskScope} left - one scope. @param {TaskScope} right - another scope. @returns {boolean} exact task ownership/revision. */
function sameTaskScope(left, right) {
    return left.profileId === right.profileId && left.taskId === right.taskId && left.ownerSessionId === right.ownerSessionId && left.scopeRevision === right.scopeRevision;
}
/** @param {RunScope} left - one run. @param {RunScope} right - another run. @returns {boolean} exact task/run. */
function sameRunScope(left, right) { return sameTaskScope(left, right) && left.runId === right.runId && left.workflowRef === right.workflowRef; }
function taskFileMode(m) {
    if ((m.schemaVersion === 2 || m.schemaVersion === 3) && m.adapter === 'generic' && m.workflowRef === 'exploration')
        return 'generic';
    return m.adapter === 'bjrsj' && m.workflowRef === 'import' ? 'legacy_import' : 'none';
}
/** Generations with goal-linked intents and evidence freshness checks. */
const hasGoalLinks = (version) => version === 3 || version === 4;

// ---- src/task-guidance.ts ----
function proposalGuidance(state, code) {
    if (state === 'failed')
        return { nextAction: 'blocked', reason: code ?? 'task_storage_failed' };
    if (state === 'confirming')
        return { nextAction: 'check_creation' };
    return { nextAction: state === 'pending' ? 'await_review' : 'propose_task' };
}
function taskGuidance(state, delivery, read, block) {
    if (block)
        return { nextAction: 'blocked', reason: block };
    if (['completed', 'cancelled', 'handed_off', 'read_only'].includes(state))
        return { nextAction: 'new_session' };
    if (state === 'awaiting_user')
        return { nextAction: 'wait_user' };
    if (state !== 'active')
        return { nextAction: 'blocked', reason: state };
    if (read)
        return { nextAction: 'continue_task' };
    if (delivery === 'manual')
        return { nextAction: 'continue_session' };
    if (delivery === 'unknown')
        return { nextAction: 'check_session' };
    return { nextAction: 'read_task' };
}

// ---- src/panel-view.ts ----
const states = { active: { key: 'stateActive', tone: 'info' }, awaiting_user: { key: 'waitingUser', tone: 'warning' }, read_only: { key: 'stateReadOnly', tone: 'neutral' }, write_blocked: { key: 'stateBlocked', tone: 'danger' }, cancelled: { key: 'stateCancelled', tone: 'neutral' }, completed: { key: 'stateCompleted', tone: 'neutral' }, handed_off: { key: 'stateHandedOff', tone: 'neutral' } };
/** @param state - Host lifecycle label, distinct from a business verdict. @returns Whether writes may depend on this known active lifecycle. */
function activeTaskState(state) { return state === 'active'; }
/** @param input - current task-scoped values and explicit user callbacks. @returns A compact single-column presentation with no effects or business authority. */
function renderPanelView({ h, ui, t, model: m, actions: a }) {
    const button = ui.button, task = m.task, known = task ? states[task.state] : undefined, waiting = task?.active_context?.waiting;
    const taskStateLabel = task?.state === 'active' && task.proposalDelivery && task.proposalDelivery !== 'running' ? 'taskCreated' : known?.key ?? 'stateUnknown';
    const unavailable = m.taskBinding === 'unavailable', proposal = task ? undefined : m.taskProposal;
    const canProvide = !!task && ['active', 'awaiting_user'].includes(task.state) && !task.writeBlocked && !m.stopped;
    const editable = !!task && task.accessMode !== 'current_document_read_only' && activeTaskState(task.state) && !task.writeBlocked && !m.stopped, stale = !!task && !!m.editing && !sameRunScope(m.editing, task.task);
    const actionLabels = { 'task-create': 'createTask', 'task-open': 'openTask', 'task-revise': 'reviseTask', 'task-cancel': 'cancelTask', 'task-finish': 'finishTask', 'task-resume': 'resumeTask', 'prepare-file': 'prepareFile', 'stop-task': 'stopTask', 'proposal-edit': 'editTask', 'proposal-save': 'saveProposal', 'proposal-cancel-edit': 'cancelEdit', 'proposal-check': 'proposalCheck', 'proposal-confirm': 'proposalConfirm', 'proposal-dismiss': 'proposalDismiss' };
    const label = (key) => m.pending === key ? h('span', { className: 'bf-status' }, ui.dot('ongoing'), t('working')) : t(actionLabels[key] ?? key);
    const action = (key, click, disabled = false, primary = false) => button({ 'data-browser-flow-action': key, onClick: click, disabled, 'aria-busy': m.pending === key, variant: primary ? 'primary' : 'outline' }, label(key));
    const proposalAction = proposalGuidance(proposal?.state, proposal?.error?.code).nextAction;
    const canProposal = !!proposal && proposalAction === 'await_review' && m.connected && m.liveAgent && !unavailable;
    const proposalNotice = proposal ? (proposal.state === 'pending' ? t('proposalNotice') : proposal.state === 'confirming' ? t('proposalConfirmingNotice') : t('proposalFailedNotice')) : undefined;
    const draft = m.proposalDraft?.proposalId === proposal?.proposalId ? m.proposalDraft : undefined;
    const listKeys = ['criteria', 'origins', 'constraints'];
    const fieldLabels = { criteria: 'proposalCriteria', origins: 'proposalOrigins', constraints: 'proposalConstraints' };
    const proposalFields = proposal && h('dl', { className: 'bf-identities' }, h('dt', null, t('proposalGoal')), h('dd', null, proposal.goal), ...listKeys.filter(key => key === 'origins' || proposal[key]?.length).map(key => h('div', { key }, h('dt', null, t(fieldLabels[key])), h('dd', null, ...(proposal[key]?.length ? proposal[key].map((line, i) => h('div', { key: i }, line)) : [t('sessionPages')])))), h('dt', null, t('proposalExpires')), h('dd', null, proposal.expiresAt));
    const editFields = draft && h('div', { className: 'bf-form' }, h('label', null, t('proposalGoal'), h('textarea', { value: draft.goal, maxLength: 2000, onChange: (e) => a.changeProposal({ ...draft, goal: e.target.value }) })), ...listKeys.map(key => h('fieldset', { key }, h('legend', null, t(fieldLabels[key])), ...draft[key].map((line, i) => h('div', { key: i }, h('textarea', { 'aria-label': t(fieldLabels[key]) + ' ' + (i + 1), value: line, maxLength: key === 'origins' ? 512 : 1000, onChange: (e) => a.changeProposal({ ...draft, [key]: draft[key].map((v, n) => n === i ? e.target.value : v) }) }), button({ onClick: () => a.changeProposal({ ...draft, [key]: draft[key].filter((_, n) => n !== i) }) }, t('removeItem')))), button({ disabled: draft[key].length >= (key === 'origins' ? 16 : 32), onClick: () => a.changeProposal({ ...draft, [key]: [...draft[key], ''] }) }, t('addItem')))));
    const proposalPanel = proposal ? h('section', { 'data-browser-flow-proposal': '', className: 'bf-section' }, h('h4', null, t('proposalTitle')), h('p', { className: 'bf-secondary' }, proposalNotice), draft ? editFields : proposalFields, proposal.error ? h('p', { role: 'alert' }, proposal.error.message) : null, h('div', { className: 'bf-actions' }, draft ? [
        action('proposal-save', () => a.proposal('save', proposal.proposalId), m.busy || !canProposal, true),
        action('proposal-cancel-edit', () => a.proposal('cancel-edit', proposal.proposalId), m.busy)
    ] : proposalAction === 'check_creation' ? action('proposal-check', () => a.proposal('check', proposal.proposalId), !m.connected || m.busy, true) : [
        action('proposal-confirm', () => a.proposal('confirm', proposal.proposalId), !canProposal || m.busy, true),
        action('proposal-edit', () => a.proposal('edit', proposal.proposalId), !canProposal || m.busy),
        action('proposal-dismiss', () => a.proposal('dismiss', proposal.proposalId), m.busy || unavailable)
    ])) : null;
    const field = (name, title, control) => h('label', null, h('span', null, title), control, m.errors[name] ? h('span', { className: 'bf-field-error', role: 'alert' }, m.errors[name]) : null);
    const selected = m.definitions.find(d => d.id === m.taskForm.definitionId);
    const taskForm = h('div', { className: 'bf-form', 'data-browser-flow-task-form': '', onKeyDown: (event) => {
            if (event.key === 'Escape' && m.editing) {
                event.preventDefault();
                a.cancelEdit();
                event.currentTarget.closest('[data-browser-flow-task]')?.querySelector('[data-browser-flow-action="editTask"]')?.focus();
            }
        } }, !task ? field('definitionId', t('taskDefinition'), h('select', { 'data-browser-flow-input': 'task-definition', value: m.taskForm.definitionId, disabled: m.busy, onChange: (e) => a.changeTask('definitionId', e.target.value) }, h('option', { value: '' }, t('taskGeneric')), ...m.definitions.map(d => h('option', { key: d.id, value: d.id }, d.id)))) : null, field('goal', t('taskGoal'), h('textarea', { 'data-browser-flow-input': 'task-goal', value: m.taskForm.goal, disabled: m.busy || stale, maxLength: 2000, 'aria-invalid': !!m.errors.goal, onChange: (e) => a.changeTask('goal', e.target.value) })), (task?.adapter === 'generic' || !task && !selected) ? field('origins', t('taskOrigins'), ui.input({ 'data-browser-flow-input': 'task-origins', value: m.taskForm.origins, disabled: m.busy || stale, 'aria-invalid': !!m.errors.origins, onChange: e => a.changeTask('origins', e.target.value) })) : null, !task && selected ? field('workflowRef', t('taskWorkflow'), h('select', { 'data-browser-flow-input': 'task-workflow', value: m.taskForm.workflowRef, disabled: m.busy, onChange: (e) => a.changeTask('workflowRef', e.target.value) }, ...selected.workflows.map(w => h('option', { key: w.id, value: w.id }, w.description)))) : null, stale ? h('div', { className: 'bf-notice', role: 'alert' }, h('p', null, t('draftChanged')), action('reloadDraft', a.reloadDraft, m.busy)) : null, h('div', { className: 'bf-actions' }, task ? action('task-revise', () => a.task('revise'), m.busy || stale || !editable || !m.connected, true) : action('task-create', () => a.task('create'), m.busy || !m.connected || unavailable || proposal?.state === 'confirming', true), task ? action('cancelEdit', a.cancelEdit, m.busy) : action('task-open', () => a.task('open'), m.busy || !m.connected)));
    const taskPanel = h('section', { 'data-browser-flow-task': '', className: 'bf-section' }, h('div', { className: 'bf-section-heading' }, h('h4', null, t('taskTitle')), task ? ui.tag(known?.tone ?? 'warning', t(taskStateLabel)) : unavailable ? ui.tag('danger', t('stateUnavailable')) : ui.tag('neutral', t('stateUnbound'))), task ? h('div', { 'data-browser-flow-task-identity': '', className: 'bf-task-goal' }, task.goal) : unavailable ? h('p', { className: 'bf-notice bf-critical', role: 'alert' }, t('taskBindingUnavailable')) : h('p', { className: 'bf-secondary' }, t('taskMissing')), task?.proposalDelivery && task.state === 'active' ? h('p', { 'data-browser-flow-delivery': task.proposalDelivery, role: 'status' }, t('delivery_' + task.proposalDelivery)) : null, proposalPanel, !task && !proposal || m.editing ? taskForm : null, task ? h('div', { className: 'bf-actions' }, action('editTask', m.editing ? a.cancelEdit : a.edit, m.busy || !editable || !m.connected), h('div', { 'data-browser-flow-disclosure': 'task' }, ui.disclosure({ title: t('taskActions'), open: m.moreOpen, onToggle: a.toggleMore, children: h('div', { className: 'bf-actions' }, action('task-cancel', () => a.task('cancel'), ['cancelled', 'handed_off', 'completed'].includes(task.state)), action('task-finish', () => a.task('finish'), ['cancelled', 'handed_off', 'completed'].includes(task.state))) }))) : null);
    const notices = h('div', { className: 'bf-notices' }, !m.supported ? h('div', { role: 'status', className: 'bf-notice' }, t('unsupportedHost')) : null, m.supported && !m.connected ? h('div', { role: 'status', className: 'bf-notice' }, t('disconnected')) : null, m.connected && !m.liveAgent ? h('div', { role: 'status', className: 'bf-notice' }, t('noAgent')) : null, m.stopped && task && activeTaskState(task.state) ? h('div', { role: 'status', className: 'bf-notice' }, t('stoppedLocally')) : null, task && !known ? h('div', { role: 'alert', className: 'bf-notice' }, t('unknownStateHint')) : null, task?.writeBlocked ? h('div', { role: 'alert', className: 'bf-notice bf-critical' }, t(task.state === 'read_only' ? 'taskReadOnly' : 'taskBlocked')) : null, m.error ? h('div', { role: 'alert', className: 'bf-notice bf-critical' }, h('p', null, t('operationFailed')), h('p', { className: 'bf-secondary' }, m.error.message)) : null, waiting ? h('section', { 'data-browser-flow-user-wait': '', className: 'bf-notice' }, h('h4', null, t('waitingUser')), h('p', null, waiting.reason), h('p', { className: 'bf-secondary' }, waiting.resumeCondition), field('userInput', t('userInput'), ui.input({ 'data-browser-flow-input': 'user-input', value: m.userInput, onChange: e => a.changeUserInput(e.target.value), disabled: m.busy })), action('task-resume', () => a.task('resume'), m.busy || !!task?.writeBlocked || !!m.stopped || !m.connected, true)) : null);
    const pageRows = m.pages.map(page => {
        const isBound = m.boundPage === page.lease, open = m.pageDetails.includes(page.lease);
        let origin = page.url;
        try {
            origin = new URL(page.url).origin;
            if (origin === 'null')
                origin = page.url;
        }
        catch { /* The page probe may return a non-HTTP document; Host policy still owns admission. */ }
        return h('li', { key: page.lease, 'data-browser-flow-page': page.lease, className: 'bf-page' }, h('div', { className: 'bf-section-heading' }, h('div', { className: 'bf-page-title' }, page.title || page.url), ui.tag(isBound ? 'success' : 'neutral', t(isBound ? 'pageBound' : 'pageAvailable'))), h('p', { className: 'bf-page-url' }, origin), h('p', { className: 'bf-page-alias' }, t('pageAlias') + ': ' + page.lease.slice(-12)), h('div', { 'data-browser-flow-disclosure': page.lease }, ui.disclosure({ title: t('pageTarget'), open, onToggle: () => a.togglePage(page.lease), children: h('dl', { className: 'bf-identities' }, h('dt', null, t('pageAddress')), h('dd', null, page.url), h('dt', null, t('pageAlias')), h('dd', null, page.lease), h('dt', null, t('session')), h('dd', null, m.sessionId), h('dt', null, t('agentInstance')), h('dd', null, m.agent?.instance ?? t('agentUnavailable'))) })));
    });
    const pagePanel = h('section', { className: 'bf-section' }, h('div', { className: 'bf-section-heading' }, h('h4', null, t('pagesTitle')), h('span', { className: 'bf-secondary' }, String(m.pages.length))), m.supported ? (pageRows.length ? h('ul', { className: 'bf-pages' }, ...pageRows) : h('div', { className: 'bf-empty' }, t('empty'))) : null);
    const genericFile = task?.fileMode === 'generic';
    const canFile = (task?.fileMode === 'legacy_import' || genericFile) && canProvide;
    const filePanel = canFile ? h('section', { 'data-browser-flow-import': '', className: 'bf-section' }, h('h4', null, t(genericFile ? 'genericFileTitle' : 'importTitle')), h('p', { className: 'bf-secondary' }, t(genericFile ? 'genericFileHint' : 'importHint')), m.error?.pages?.length ? field('pageId', t('filePage'), h('select', { 'data-browser-flow-input': 'file-page', value: m.fileForm.pageId ?? '', disabled: m.busy, onChange: (e) => a.changeFile('pageId', e.target.value) }, h('option', { value: '' }, t('choosePage')), ...m.error.pages.map(p => h('option', { key: p.pageId, value: p.pageId }, p.title + ' · ' + p.url)))) : null, field('path', t(genericFile ? 'genericFilePath' : 'file_path'), ui.input({ 'data-browser-flow-input': 'path', value: m.fileForm.path, disabled: m.busy, onChange: e => a.changeFile('path', e.target.value), autoComplete: 'off' })), ...(!genericFile ? [field('kind', t('file_kind'), h('select', { 'data-browser-flow-input': 'kind', value: m.fileForm.kind, disabled: m.busy, onChange: (e) => a.changeFile('kind', e.target.value) }, ...['add', 'modify', 'reduce'].map(kind => h('option', { key: kind, value: kind }, t('file_' + kind))))),
        ...['unitId', 'legalIdentity'].map(key => field(key, t('file_' + key), ui.input({ 'data-browser-flow-input': key, value: m.fileForm[key], disabled: m.busy, onChange: e => a.changeFile(key, e.target.value), autoComplete: 'off' }))),
        h('div', { className: 'bf-row' }, ...['firstRow', 'lastRow'].map(key => field(key, t('file_' + key), ui.input({ 'data-browser-flow-input': key, type: 'text', value: m.fileForm[key], disabled: m.busy, onChange: e => a.changeFile(key, e.target.value) })))),
    ] : []), action('prepare-file', () => a.file('prepare'), m.busy, true), m.filePreview ? h('div', { 'data-browser-flow-file-preview': '' }, h('h4', null, t('fileReview')), h('p', { className: 'bf-selectable' }, m.filePreview.path), h('dl', { className: 'bf-identities' }, ...(!genericFile ? [h('dt', null, t('file_kind')), h('dd', null, t('file_' + m.filePreview.kind))] : []), h('dt', null, t('fileSize')), h('dd', null, String(m.filePreview.bytes) + ' ' + t('bytes')), h('dt', null, t('fileRows')), h('dd', null, String(m.filePreview.rows)), h('dt', null, t('fileDigest')), h('dd', null, m.filePreview.sha256)), h('p', null, t(genericFile ? 'genericFileBoundary' : 'stopBoundary')), button({ variant: 'primary', 'data-browser-flow-action': 'confirm-file', disabled: m.busy || m.filePreview.confirmed, onClick: () => a.file('confirm'), 'aria-busy': m.pending === 'confirm-file' }, t(m.filePreview.confirmed ? 'fileConfirmed' : m.pending === 'confirm-file' ? 'working' : 'confirmFile'))) : null) : null;
    const details = h('section', { className: 'bf-section bf-details', 'data-browser-flow-disclosure': 'details' }, ui.disclosure({ title: t('detailsTitle'), open: m.detailsOpen, onToggle: a.toggleDetails, children: h('div', null, h('dl', { className: 'bf-identities', 'data-browser-flow-target': '' }, h('dt', null, t('session')), h('dd', null, m.sessionId), h('dt', null, t('agentInstance')), h('dd', null, m.agent?.instance ?? t('agentUnavailable')), task ? h('dt', null, t('taskId')) : null, task ? h('dd', null, task.task.taskId) : null, task ? h('dt', null, t('taskScope')) : null, task ? h('dd', null, String(task.task.scopeRevision)) : null, task ? h('dt', null, t('taskOrigins')) : null, task ? h('dd', null, task.origins.join(', ')) : null), m.error ? h('div', { 'data-browser-flow-error-details': '', className: 'bf-selectable' }, h('p', null, m.error.code), h('p', null, m.error.message)) : null, h('p', { className: 'bf-note' }, t('privacy')), h('p', { className: 'bf-note' }, t('limit')), h('p', { className: 'bf-note' }, t('stopHint'))) }));
    return h('section', { 'data-browser-flow-panel': '', 'aria-label': t('title'), onKeyDown: (event) => { if (event.key !== 'Escape')
            return; const row = event.target.closest('[data-browser-flow-disclosure]'); if (!row)
            return; const key = row.dataset.browserFlowDisclosure; if (key === 'details' && m.detailsOpen)
            a.toggleDetails();
        else if (key === 'task' && m.moreOpen)
            a.toggleMore();
        else if (key && m.pageDetails.includes(key))
            a.togglePage(key);
        else
            return; event.preventDefault(); row.querySelector('[role="button"],button')?.focus(); } }, h('header', { className: 'bf-header' }, h('h3', null, t('title')), button({ 'data-browser-flow-action': 'stop-task', onClick: a.stop, disabled: !task || ['cancelled', 'handed_off', 'completed'].includes(task.state), variant: 'outline', 'aria-busy': m.pending === 'stop-task' }, t(m.pending === 'stop-task' ? 'working' : 'stopTask')), h('div', { className: 'bf-header-status' }, h('span', { className: 'bf-status', role: 'status' }, ui.dot(m.connected ? 'done' : 'idle'), t(m.connected ? 'connected' : 'disconnected')), h('span', { className: 'bf-secondary' }, t('automaticMode')))), h('div', { className: 'bf-content' }, taskPanel, notices, pagePanel, filePanel, details));
}

// ---- src/task-spec.ts ----
/** Exact task-scope origins. Only definition-free generic tasks may omit this restriction. */
function validOrigins(value, allowEmpty = false) {
    return Array.isArray(value) && (allowEmpty || value.length > 0) && value.length <= 16 && value.every(item => {
        if (typeof item !== 'string' || item.length > 512)
            return false;
        try {
            const url = new URL(item);
            return ['http:', 'https:'].includes(url.protocol) && url.origin === item && !url.username && !url.password;
        }
        catch {
            return false;
        }
    }) && new Set(value).size === value.length;
}
/** Text lists accepted by task persistence, including released task manifests. */
function validConditions(value) {
    return Array.isArray(value) && value.length <= 32 && value.every(item => typeof item === 'string' && item.length > 0 && item.length <= 1000);
}
/** Validate generic exploration fields before either displaying or saving a proposal. */
function validProposalFields(value) {
    return typeof value.goal === 'string' && !!value.goal.trim() && value.goal.length <= 2000
        && validOrigins(value.origins === undefined ? [] : value.origins, true)
        && (value.criteria === undefined || validConditions(value.criteria) && value.criteria.every(item => !!item.trim()))
        && (value.constraints === undefined || validConditions(value.constraints));
}

// ---- src/file-mode.ts ----
/** Normalize old envelopes at one boundary; new dispatches always name the mode. */
function operationFileMode(op) {
    const legacy = op.importScope !== undefined || (op.pagePolicy !== null && typeof op.pagePolicy === 'object' && 'adapter' in op.pagePolicy && op.pagePolicy.adapter === 'bjrsj');
    if (op.fileMode !== undefined && !['generic', 'legacy_import'].includes(String(op.fileMode)))
        throw new Error('invalid file mode');
    if (op.fileMode === 'generic' && legacy)
        throw new Error('file mode conflicts with legacy metadata');
    return op.fileMode === 'legacy_import' || op.fileMode === undefined && legacy ? 'legacy_import' : 'generic';
}

// ---- src/protocol.ts ----
/**
 * Wire vocabulary and boundary validation shared by the Host half and the
 * Client bundle.
 *
 * This module is intentionally dependency-free and side-effect free: the Host
 * imports it as ESM, and the Client bundle inlines the same source text at
 * build time, so both ends validate with one implementation instead of two
 * hand-copied rule sets.
 *
 * Everything arriving from the other process is untrusted: every message is
 * validated structurally before any state changes, and an invalid message
 * never partially applies.
 *
 * @module @negentropy/dsh-browser-flow/protocol
 */

/** Protocol revision. A mismatch fails the handshake loudly instead of guessing. */
const PROTOCOL_VERSION = 5;
/** Base path of this plugin's Host routes on the existing `/api` connection. */
const ROUTE_PREFIX = '/api/browser-flow';
/** Longest accepted opaque token, in characters. */
const MAX_TOKEN = 200;
/** Longest accepted free-text field (title, url, error detail), in characters. */
const MAX_TEXT = 4000;
/** Largest accepted element/observation payload, in characters. */
const MAX_PAYLOAD = 400_000;
/** Errors this plugin reports to the model and the panel. */
const ERROR_CODES = Object.freeze([
    'not_authorized',
    'task_not_bound',
    'task_read_only',
    'awaiting_user',
    'task_scope_mismatch',
    'task_write_blocked',
    'task_unavailable',
    'task_storage_failed',
    'task_bound',
    'task_busy',
    'proposal_pending',
    'proposal_expired',
    'proposal_limit',
    'proposal_busy',
    'definition_unavailable',
    'no_live_agent',
    'agent_mismatch',
    'agent_replaced',
    'page_unavailable',
    'page_ambiguous',
    'stopped_locally',
    'page_replaced',
    'stale_observation',
    'ambiguous_match',
    'not_found',
    'not_operable',
    'unsupported',
    'protocol_violation',
    'connection_stale',
    'queue_full',
    'deadline_exceeded',
    'unknown_outcome',
    'revoked',
    'invalid_request',
    'internal',
]);
/** Error codes that mean "the action did not run and can be retried after re-observing". */
const RETRYABLE_CODES = Object.freeze([
    'stale_observation',
    'page_replaced',
    'ambiguous_match',
    'not_found',
    'not_operable',
    'queue_full',
    'deadline_exceeded',
]);
/**
 * Whether a failure code may be retried after a fresh observation.
 * `unknown_outcome` is deliberately excluded: a write whose outcome is unknown
 * must never be re-sent automatically.
 * @param {string} code - failure code.
 * @returns {boolean} true when a retry after re-observing is meaningful.
 */
function isRetryable(code) {
    return RETRYABLE_CODES.includes(code);
}
/**
 * Build a structured failure payload.
 * @param {ErrorCode} code - stable failure category.
 * @param {string} message - human-actionable explanation without page secrets.
 * @param {Record<string, unknown>} [details] - extra structured facts.
 * @returns {{ ok: false, error: { code: string, message: string, details?: Record<string, unknown> } }} failure.
 */
function failure(code, message, details) {
    const error = { code, message };
    if (details !== undefined)
        error.details = details;
    return { ok: false, error };
}
/**
 * Build a structured success payload.
 * @param {unknown} value - canonical result.
 * @returns {{ ok: true, value: unknown }} success.
 */
function success(value) {
    return { ok: true, value };
}
/**
 * Whether a value is a plain JSON object.
 *
 * Declared as a type predicate so the validators below narrow their inputs: each
 * one starts from `unknown` and then reads named fields off the record.
 * @param {unknown} value - candidate.
 * @returns {value is Record<string, unknown>} whether it is a plain object.
 */

/**
 * Read a required string field with a length bound.
 * @param {Record<string, unknown>} row - source object.
 * @param {string} key - field name.
 * @param {number} [max] - maximum accepted length.
 * @returns {string | undefined} the value, or undefined when absent/invalid.
 */
function readString(row, key, max = MAX_TEXT) {
    const value = row[key];
    return typeof value === 'string' && value.length <= max ? value : undefined;
}
/**
 * Read an optional string field with a length bound.
 * @param {Record<string, unknown>} row - source object.
 * @param {string} key - field name.
 * @param {number} [max] - maximum accepted length.
 * @returns {string | undefined} the value when it is a bounded string.
 */
function readOptionalString(row, key, max = MAX_TEXT) {
    return row[key] === undefined ? undefined : readString(row, key, max);
}
/**
 * Read a required non-negative safe integer field.
 * @param {Record<string, unknown>} row - source object.
 * @param {string} key - field name.
 * @returns {number | undefined} the value, or undefined when absent/invalid.
 */
function readCount(row, key) {
    const value = row[key];
    return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 ? value : undefined;
}
/**
 * Read a boolean field.
 * @param {Record<string, unknown>} row - source object.
 * @param {string} key - field name.
 * @returns {boolean | undefined} the value, or undefined when absent/not boolean.
 */
function readBoolean(row, key) {
    const value = row[key];
    return typeof value === 'boolean' ? value : undefined;
}
/** Kinds of page operations the plugin can dispatch. */
const OP_KINDS = Object.freeze(['observe', 'find', 'act', 'wait']);
/** Action kinds inside an `act` operation. */
const ACTIONS = Object.freeze(['click', 'type', 'select', 'check', 'set_file']);
/** Wait condition kinds. */
const WAIT_CONDITIONS = Object.freeze(['present', 'absent', 'text']);
/**
 * Validate one Host → Client command envelope.
 *
 * The envelope is the only thing the Client executes, so every field is
 * checked here and nothing is coerced.
 * @param {unknown} value - candidate command.
 * @returns {{ ok: true, command: Record<string, unknown> } | { ok: false, reason: string }} verdict.
 */
function validateCommand(value) {
    if (!isRecord(value))
        return { ok: false, reason: 'command must be an object' };
    const kind = readString(value, 'kind');
    if (kind !== 'command')
        return { ok: false, reason: 'kind must be "command"' };
    if (value.protocolVersion !== PROTOCOL_VERSION || !validRunScope(value.task))
        return { ok: false, reason: 'protocol v5 and complete task/run scope are required' };
    const id = readString(value, 'id', MAX_TOKEN);
    if (id === undefined || id.length === 0)
        return { ok: false, reason: 'id is required' };
    const leaseId = readString(value, 'leaseId', MAX_TOKEN);
    if (leaseId === undefined || leaseId.length === 0)
        return { ok: false, reason: 'leaseId is required' };
    const connectionGeneration = readCount(value, 'connectionGeneration');
    if (connectionGeneration === undefined)
        return { ok: false, reason: 'connectionGeneration is required' };
    const epoch = readCount(value, 'epoch');
    if (epoch === undefined)
        return { ok: false, reason: 'epoch is required' };
    const sequence = readCount(value, 'sequence');
    if (sequence === undefined)
        return { ok: false, reason: 'sequence is required' };
    const deadlineAt = value.deadlineAt;
    if (typeof deadlineAt !== 'number' || !Number.isFinite(deadlineAt) || deadlineAt < 0)
        return { ok: false, reason: 'deadlineAt is required' };
    const op = value.op;
    if (!isRecord(op))
        return { ok: false, reason: 'op is required' };
    const opKind = readString(op, 'kind');
    if (opKind === undefined || !OP_KINDS.includes(opKind))
        return { ok: false, reason: 'op.kind is unknown' };
    const validatedOp = validateOp(opKind, op);
    if (!validatedOp.ok)
        return { ok: false, reason: validatedOp.reason };
    const extended = validateImportExtension(op);
    if (!extended.ok)
        return extended;
    return {
        ok: true,
        command: {
            kind: 'command', protocolVersion: PROTOCOL_VERSION, task: { ...value.task }, id, leaseId, connectionGeneration, epoch, sequence, deadlineAt, op: { ...validatedOp.op, ...extended.fields },
        },
    };
}
/** @param {Record<string, unknown>} op - wire operation. @returns {{ok: true, fields: Record<string,unknown>} | {ok: false, reason: string}} bounded import metadata. */
function validateImportExtension(op) {
    const fields = {};
    if (op.pagePolicy !== undefined) {
        const policy = op.pagePolicy;
        if (!isRecord(policy) || policy.adapter !== 'bjrsj' || !['navigation', 'import'].includes(String(policy.workflow)) || Object.keys(policy).some(key => !['adapter', 'workflow', 'kind'].includes(key)) || (policy.kind !== undefined && !['add', 'modify', 'reduce'].includes(String(policy.kind))))
            return { ok: false, reason: 'unsupported site action policy' };
        fields.pagePolicy = { ...policy };
    }
    if (op.fileMode !== undefined && op.action !== 'set_file')
        return { ok: false, reason: 'file mode is only valid for set_file' };
    let mode;
    try {
        mode = operationFileMode(op);
    }
    catch {
        return { ok: false, reason: 'file mode conflicts with its envelope' };
    }
    const legacy = mode === 'legacy_import';
    if (op.action === 'set_file')
        fields.fileMode = mode;
    const required = (op.action === 'set_file' && legacy) || op.view === 'bjrsj_import';
    if (op.importScope !== undefined || required) {
        const scope = op.importScope;
        if (!isRecord(scope) || typeof scope.kind !== 'string' || !['add', 'modify', 'reduce'].includes(scope.kind) || Object.keys(scope).length !== 1
            || typeof op.importOwner !== 'string' || !op.importOwner || op.importOwner.length > 500
            || typeof op.windowMs !== 'number' || !Number.isSafeInteger(op.windowMs) || op.windowMs < 100 || op.windowMs > 900_000)
            return { ok: false, reason: 'import scope, owner and window are required' };
        fields.importScope = { kind: scope.kind };
        fields.importOwner = op.importOwner;
        fields.windowMs = op.windowMs;
    }
    if (op.view !== undefined) {
        if (op.kind !== 'observe' || !['bjrsj_import', 'table', 'region'].includes(String(op.view)))
            return { ok: false, reason: 'observe view is unknown' };
        fields.view = op.view;
        if (op.target !== undefined) {
            const target = validateTarget(op.target);
            if (!target.ok)
                return target;
            fields.target = target.target;
        }
    }
    if (op.action === 'set_file') {
        const file = op.file;
        if (!isRecord(file) || Object.keys(file).some(key => !['fileGrantId', 'name', 'expectedIdentity', 'sha256', 'base64', 'bytes', 'kind'].includes(key))
            || typeof file.fileGrantId !== 'string' || !file.fileGrantId || file.fileGrantId.length > MAX_TOKEN
            || typeof file.sha256 !== 'string' || !/^[a-f0-9]{64}$/.test(file.sha256)
            || typeof file.name !== 'string' || !file.name || file.name.length > 255 || /[\\/\x00-\x1f]/.test(file.name)
            || legacy && (!isRecord(file.expectedIdentity) || typeof file.expectedIdentity.unitId !== 'string' || !/^[A-Z0-9-]{1,64}$/.test(file.expectedIdentity.unitId)
                || typeof file.expectedIdentity.legalIdentity !== 'string' || !/^[A-Z0-9]{18}$/.test(file.expectedIdentity.legalIdentity))
            || typeof file.bytes !== 'number' || !Number.isSafeInteger(file.bytes) || file.bytes < 1 || file.bytes > (legacy ? 10 * 1024 * 1024 : 16_000_000)
            || typeof file.base64 !== 'string' || file.base64.length !== 4 * Math.ceil(file.bytes / 3) || !/^[A-Za-z0-9+/]+={0,2}$/.test(file.base64)
            || legacy && file.kind !== fields.importScope.kind || !legacy && (file.kind !== undefined || file.expectedIdentity !== undefined))
            return { ok: false, reason: 'file envelope is invalid or exceeds its own limit' };
        const padding = file.bytes % 3 === 1 ? '==' : file.bytes % 3 === 2 ? '=' : '';
        if ((file.base64.match(/=*$/)?.[0] ?? '') !== padding)
            return { ok: false, reason: 'file encoding length mismatch' };
        fields.file = { ...file };
    }
    return { ok: true, fields };
}
/**
 * Validate the operation payload carried by one command.
 * @param {string} kind - operation kind.
 * @param {Record<string, unknown>} op - candidate operation.
 * @returns {{ ok: true, op: Record<string, unknown> } | { ok: false, reason: string }} verdict.
 */
function validateOp(kind, op) {
    if (kind === 'observe') {
        const maxChars = readCount(op, 'maxChars');
        const maxNodes = readCount(op, 'maxNodes');
        if (maxChars === undefined || maxNodes === undefined)
            return { ok: false, reason: 'observe bounds are required' };
        return { ok: true, op: { kind, maxChars, maxNodes } };
    }
    if (kind === 'find') {
        const query = isRecord(op.query) ? op.query : undefined;
        if (query === undefined)
            return { ok: false, reason: 'find.query is required' };
        const by = readString(query, 'by');
        if (by !== 'text' && by !== 'attr' && by !== 'role')
            return { ok: false, reason: 'find.query.by is unknown' };
        const text = readString(query, 'value', MAX_TEXT);
        if (text === undefined || text.length === 0)
            return { ok: false, reason: 'find.query.value is required' };
        const name = readOptionalString(query, 'name', MAX_TOKEN);
        if (by === 'attr' && name === undefined)
            return { ok: false, reason: 'find.query.name is required for attr' };
        const limit = readCount(op, 'limit');
        if (limit === undefined)
            return { ok: false, reason: 'find.limit is required' };
        return { ok: true, op: { kind, query: { by, value: text, ...(name === undefined ? {} : { name }) }, limit } };
    }
    if (kind === 'wait') {
        const condition = readString(op, 'condition');
        if (condition === undefined || !WAIT_CONDITIONS.includes(condition))
            return { ok: false, reason: 'wait.condition is unknown' };
        const target = op.target;
        const validatedTarget = validateTarget(target);
        if (!validatedTarget.ok)
            return { ok: false, reason: validatedTarget.reason };
        const text = readOptionalString(op, 'text', MAX_TEXT);
        if (condition === 'text' && (text === undefined || text.length === 0))
            return { ok: false, reason: 'wait.text is required' };
        const timeoutMs = readCount(op, 'timeoutMs');
        if (timeoutMs === undefined)
            return { ok: false, reason: 'wait.timeoutMs is required' };
        return {
            ok: true,
            op: {
                kind, condition, target: validatedTarget.target, timeoutMs,
                ...(condition === 'text' ? { text } : {}),
            },
        };
    }
    if (kind === 'act') {
        const action = readString(op, 'action');
        if (action === undefined || !ACTIONS.includes(action))
            return { ok: false, reason: 'act.action is unknown' };
        const target = validateTarget(op.target);
        if (!target.ok)
            return { ok: false, reason: target.reason };
        const value = readOptionalString(op, 'value', MAX_TEXT);
        if (action === 'type' && (value === undefined || value.length === 0))
            return { ok: false, reason: 'act.value is required for type' };
        if (action === 'select' && (value === undefined || value.length === 0))
            return { ok: false, reason: 'act.value is required for select' };
        if (action === 'check' && typeof op.checked !== 'boolean')
            return { ok: false, reason: 'act.checked is required for check' };
        if (action === 'click' && (value !== undefined || op.checked !== undefined)) {
            return { ok: false, reason: 'click takes no value or checked' };
        }
        const result = { kind, action, target: target.target };
        if (value !== undefined && action !== 'click')
            result.value = value;
        if (action === 'check')
            result.checked = op.checked;
        return { ok: true, op: result };
    }
    return { ok: false, reason: 'op.kind is unknown' };
}
/**
 * Validate one element target reference.
 *
 * A target names either a document-scoped element reference produced by an
 * earlier observation (`elementRef`) or a fresh selector for `find`-less use.
 * Both forms are bounded and never interpreted as code.
 * @param {unknown} value - candidate target.
 * @returns {{ ok: true, target: Record<string, unknown> } | { ok: false, reason: string }} verdict.
 */
function validateTarget(value) {
    if (!isRecord(value))
        return { ok: false, reason: 'target is required' };
    const documentToken = readString(value, 'documentToken', MAX_TOKEN);
    if (documentToken === undefined || documentToken.length === 0)
        return { ok: false, reason: 'target.documentToken is required' };
    const elementRef = readString(value, 'elementRef', MAX_TOKEN);
    if (elementRef === undefined || elementRef.length === 0)
        return { ok: false, reason: 'target.elementRef is required' };
    return { ok: true, target: { documentToken, elementRef } };
}
/**
 * Validate one Client → Host result envelope.
 * @param {unknown} value - candidate result.
 * @returns {{ ok: true, result: Record<string, unknown> } | { ok: false, reason: string }} verdict.
 */
function validateResult(value) {
    if (!isRecord(value))
        return { ok: false, reason: 'result must be an object' };
    if (readString(value, 'kind') !== 'result')
        return { ok: false, reason: 'kind must be "result"' };
    if (value.protocolVersion !== PROTOCOL_VERSION || !validRunScope(value.task))
        return { ok: false, reason: 'protocol v5 and complete task/run scope are required' };
    const id = readString(value, 'id', MAX_TOKEN);
    if (id === undefined || id.length === 0)
        return { ok: false, reason: 'id is required' };
    const leaseId = readString(value, 'leaseId', MAX_TOKEN);
    if (leaseId === undefined || leaseId.length === 0)
        return { ok: false, reason: 'leaseId is required' };
    const connectionGeneration = readCount(value, 'connectionGeneration');
    if (connectionGeneration === undefined)
        return { ok: false, reason: 'connectionGeneration is required' };
    const epoch = readCount(value, 'epoch');
    if (epoch === undefined)
        return { ok: false, reason: 'epoch is required' };
    const sequence = readCount(value, 'sequence');
    if (sequence === undefined)
        return { ok: false, reason: 'sequence is required' };
    const outcome = readString(value, 'outcome');
    if (outcome !== 'ok' && outcome !== 'failed' && outcome !== 'dropped' && outcome !== 'unknown_outcome') {
        return { ok: false, reason: 'outcome is unknown' };
    }
    if (outcome === 'failed') {
        const error = value.error;
        if (!isRecord(error))
            return { ok: false, reason: 'failed result requires error' };
        const code = readString(error, 'code', MAX_TOKEN);
        const message = readString(error, 'message', MAX_TEXT);
        if (code === undefined || !ERROR_CODES.includes(code))
            return { ok: false, reason: 'failed result has unknown code' };
        if (message === undefined)
            return { ok: false, reason: 'failed result requires message' };
    }
    let diagnostic;
    if (value.error !== undefined) {
        if (!isRecord(value.error))
            return { ok: false, reason: 'result error must be an object' };
        const message = readOptionalString(value.error, 'message', MAX_TEXT);
        if (value.error.message !== undefined && message === undefined)
            return { ok: false, reason: 'result error message must be a bounded string' };
        diagnostic = { ...value.error, ...(message === undefined ? {} : { message }) };
    }
    const payload = value.payload;
    if (payload !== undefined && !isRecord(payload))
        return { ok: false, reason: 'payload must be an object' };
    if (payload !== undefined && JSON.stringify(payload).length > MAX_PAYLOAD) {
        return { ok: false, reason: 'payload exceeds the accepted size' };
    }
    const instanceId = readString(value, 'instanceId', MAX_TOKEN);
    if (instanceId === undefined || instanceId.length === 0)
        return { ok: false, reason: 'instanceId is required' };
    return {
        ok: true,
        result: {
            kind: 'result', protocolVersion: PROTOCOL_VERSION, task: { ...value.task }, id, leaseId, connectionGeneration, epoch, sequence, outcome,
            instanceId,
            ...(diagnostic === undefined ? {} : { error: diagnostic }),
            ...(payload === undefined ? {} : { payload }),
        },
    };
}
/**
 * Validate one Client → Host registration envelope (handshake).
 * @param {unknown} value - candidate hello.
 * @returns {{ ok: true, hello: Record<string, unknown> } | { ok: false, reason: string }} verdict.
 */
function validateHello(value) {
    if (!isRecord(value))
        return { ok: false, reason: 'hello must be an object' };
    if (readString(value, 'kind') !== 'hello')
        return { ok: false, reason: 'kind must be "hello"' };
    if (readCount(value, 'protocolVersion') !== PROTOCOL_VERSION) {
        return { ok: false, reason: `protocolVersion must be ${PROTOCOL_VERSION}` };
    }
    const connectionGeneration = readCount(value, 'connectionGeneration');
    if (connectionGeneration === undefined)
        return { ok: false, reason: 'connectionGeneration is required' };
    const sessionId = readString(value, 'sessionId', MAX_TOKEN);
    if (sessionId === undefined || sessionId.length === 0)
        return { ok: false, reason: 'sessionId is required' };
    const panel = value.panel;
    if (!isRecord(panel))
        return { ok: false, reason: 'panel is required' };
    const panelInstance = readString(panel, 'instanceId', MAX_TOKEN);
    if (panelInstance === undefined || panelInstance.length === 0)
        return { ok: false, reason: 'panel.instanceId is required' };
    const pages = panel.pages;
    if (!Array.isArray(pages) || pages.length > 200)
        return { ok: false, reason: 'panel.pages must be a bounded array' };
    const parsedPages = [];
    for (const page of pages) {
        if (!isRecord(page))
            return { ok: false, reason: 'panel.pages entries must be objects' };
        const lease = readString(page, 'lease', MAX_TOKEN);
        const partition = readString(page, 'partition', MAX_TOKEN);
        const url = readString(page, 'url', MAX_TEXT);
        const title = readOptionalString(page, 'title', MAX_TEXT);
        const documentToken = readString(page, 'documentToken', MAX_TOKEN);
        const tabId = readOptionalString(page, 'tabId', MAX_TOKEN);
        const sessionIdOfPage = readOptionalString(page, 'sessionId', MAX_TOKEN);
        if (lease === undefined || partition === undefined || url === undefined || documentToken === undefined) {
            return { ok: false, reason: 'panel.pages entries need lease, partition, url and documentToken' };
        }
        parsedPages.push({
            lease, partition, url, documentToken,
            ...(title === undefined ? {} : { title }),
            ...(tabId === undefined ? {} : { tabId }),
            ...(sessionIdOfPage === undefined ? {} : { sessionId: sessionIdOfPage }),
        });
    }
    return {
        ok: true,
        hello: {
            kind: 'hello', protocolVersion: PROTOCOL_VERSION, connectionGeneration, sessionId,
            panel: { instanceId: panelInstance, pages: parsedPages },
        },
    };
}
/**
 * Build a Host → Client command envelope.
 * @param {object} input - command fields.
 * @param {import('./task-scope.ts').RunScope} input.task - exact immutable task/run.
 * @param {string} input.id - command id.
 * @param {string} input.leaseId - control lease.
 * @param {number} input.connectionGeneration - panel generation.
 * @param {number} input.epoch - observation epoch.
 * @param {number} input.sequence - strict next sequence.
 * @param {number} input.deadlineAt - monotonic deadline.
 * @param {object} input.op - validated operation.
 * @returns {Record<string, unknown>} the envelope.
 */
function commandEnvelope(input) {
    return {
        kind: 'command',
        protocolVersion: PROTOCOL_VERSION,
        task: { ...input.task },
        id: input.id,
        leaseId: input.leaseId,
        connectionGeneration: input.connectionGeneration,
        epoch: input.epoch,
        sequence: input.sequence,
        deadlineAt: input.deadlineAt,
        op: input.op,
    };
}
/**
 * Serialize a payload to lossless JSON with a size bound.
 * @param {unknown} value - payload.
 * @returns {{ ok: true, text: string } | { ok: false, reason: string }} encoded text or refusal.
 */
function encodePayload(value) {
    let text;
    try {
        text = JSON.stringify(value);
    }
    catch (cause) {
        return { ok: false, reason: `payload is not JSON-serializable: ${String(cause)}` };
    }
    if (typeof text !== 'string')
        return { ok: false, reason: 'payload has no JSON representation' };
    if (text.length > MAX_PAYLOAD)
        return { ok: false, reason: 'payload exceeds the accepted size' };
    return { ok: true, text };
}

// ---- src/client-wire.ts ----
/** JSON response decoding for the panel's existing authenticated routes. */


const strings = (value) => Array.isArray(value) && value.every(item => typeof item === 'string');
function validBrowserBinding(value) {
    return isRecord(value) && validRunScope(value.task) && ['controlLeaseId', 'lease', 'partition', 'tabId', 'documentToken'].every(key => typeof value[key] === 'string')
        && ['epoch', 'nextSequence', 'connectionGeneration'].every(key => typeof value[key] === 'number' && Number.isSafeInteger(value[key]) && value[key] >= 0)
        && strings(value.origins) && (value.pagePolicy === undefined || isRecord(value.pagePolicy) && typeof value.pagePolicy.adapter === 'string' && typeof value.pagePolicy.workflow === 'string');
}
/** @param value - panel proposal shape. @returns Whether every displayed field is bounded and valid. */
function isTaskProposal(value) {
    if (!isRecord(value) || typeof value.proposalId !== 'string' || !/^proposal-[a-f0-9-]{36}$/.test(value.proposalId))
        return false;
    if (!Array.isArray(value.origins) || !validProposalFields(value))
        return false;
    if (typeof value.expiresAt !== 'string' || value.expiresAt.length > 40 || Number.isNaN(Date.parse(value.expiresAt)))
        return false;
    if (typeof value.state !== 'string' || !['pending', 'confirming', 'failed'].includes(value.state))
        return false;
    if (value.error !== undefined && (!isRecord(value.error) || typeof value.error.code !== 'string' || typeof value.error.message !== 'string'))
        return false;
    return true;
}
/** @param value - route data. @returns Whether it contains the task fields displayed by the panel. */
function isTaskSummary(value) {
    if (!isRecord(value) || !validRunScope(value.task) || typeof value.state !== 'string' || typeof value.goal !== 'string' || typeof value.adapter !== 'string' || typeof value.writeBlocked !== 'boolean')
        return false;
    if (!strings(value.origins) || (value.adapter !== 'generic' && value.origins.length === 0) || value.origins.some(origin => { try {
        return new URL(origin).origin !== origin || !['http:', 'https:'].includes(new URL(origin).protocol);
    }
    catch {
        return true;
    } }))
        return false;
    if (value.proposalDelivery !== undefined && !['unknown', 'manual', 'notified', 'running'].includes(String(value.proposalDelivery)))
        return false;
    if (value.fileMode !== undefined && !['generic', 'legacy_import', 'none'].includes(String(value.fileMode)))
        return false;
    if (value.contextVersion !== undefined && (typeof value.contextVersion !== 'number' || !Number.isSafeInteger(value.contextVersion) || value.contextVersion < 0))
        return false;
    if (value.active_context !== undefined) {
        if (!isRecord(value.active_context))
            return false;
        const wait = value.active_context.waiting;
        if (wait !== undefined && wait !== null && (!isRecord(wait) || typeof wait.id !== 'string' || typeof wait.reason !== 'string' || typeof wait.resumeCondition !== 'string'))
            return false;
    }
    return true;
}
/** @param value - private panel preview. @returns Whether all displayed file fields are present. */
function isFilePreview(value) {
    return isRecord(value) && ['fileGrantId', 'path'].every(key => typeof value[key] === 'string' && value[key].length > 0) && typeof value.sha256 === 'string' && /^[a-f0-9]{64}$/.test(value.sha256) && typeof value.kind === 'string' && ['add', 'modify', 'reduce', 'generic'].includes(value.kind) && typeof value.bytes === 'number' && Number.isSafeInteger(value.bytes) && value.bytes > 0 && typeof value.rows === 'number' && Number.isSafeInteger(value.rows) && value.rows >= 0 && (value.confirmed === undefined || typeof value.confirmed === 'boolean');
}
/** @param raw - untrusted response JSON. @returns A decoded reply or a visible protocol refusal. */
function decodePanelReply(raw) {
    const invalid = { ok: false, error: { code: 'protocol_violation', message: 'Host response fields are invalid; reload the paired Host and Client' } };
    if (!isRecord(raw))
        return invalid;
    if (raw.ok !== true) {
        if (!isRecord(raw.error) || typeof raw.error.code !== 'string' || typeof raw.error.message !== 'string')
            return invalid;
        const { code, message, details } = raw.error;
        const choices = code === 'page_ambiguous' && isRecord(details) ? details.pages : undefined;
        if (choices !== undefined && (!Array.isArray(choices) || !choices.every(p => isRecord(p) && typeof p.pageId === 'string' && typeof p.title === 'string' && typeof p.url === 'string')))
            return invalid;
        return { ok: false, error: { code, message, ...(Array.isArray(choices) ? { pages: choices.map(({ pageId, title, url }) => ({ pageId, title, url })) } : {}) } };
    }
    const value = raw.value;
    if (!isRecord(value) || value.pageId !== undefined && typeof value.pageId !== 'string')
        return invalid;
    for (const key of ['protocolVersion', 'generation', 'epoch', 'nextSequence'])
        if (value[key] !== undefined && (typeof value[key] !== 'number' || !Number.isSafeInteger(value[key])))
            return invalid;
    if (value.protocolVersion !== undefined && value.protocolVersion !== PROTOCOL_VERSION)
        return invalid;
    for (const key of ['controlLeaseId', 'documentToken'])
        if (value[key] !== undefined && typeof value[key] !== 'string')
            return invalid;
    for (const key of ['dropped', 'controls', 'origins'])
        if (value[key] !== undefined && !strings(value[key]))
            return invalid;
    if (value.taskBinding !== undefined && (typeof value.taskBinding !== 'string' || !['absent', 'bound', 'unavailable'].includes(value.taskBinding)))
        return invalid;
    if (value.taskProposal !== undefined && value.taskProposal !== null && !isTaskProposal(value.taskProposal))
        return invalid;
    if (value.task !== undefined && value.task !== null && !validRunScope(value.task) && !isTaskSummary(value.task))
        return invalid;
    if (value.binding !== undefined && value.binding !== null && !validBrowserBinding(value.binding))
        return invalid;
    if (value.commands !== undefined && (!Array.isArray(value.commands) || !value.commands.every(command => isRecord(command) && validateCommand({ ...command, kind: 'command' }).ok && (command.budgetMs === undefined || (typeof command.budgetMs === 'number' && Number.isFinite(command.budgetMs) && command.budgetMs >= 0)))))
        return invalid;
    if (value.definitions !== undefined && (!Array.isArray(value.definitions) || !value.definitions.every(row => isRecord(row) && typeof row.id === 'string' && Array.isArray(row.workflows) && row.workflows.every(workflow => isRecord(workflow) && typeof workflow.id === 'string' && typeof workflow.description === 'string'))))
        return invalid;
    if (value.affected !== undefined && (!Array.isArray(value.affected) || !value.affected.every(row => isRecord(row) && typeof row.controlLeaseId === 'string' && typeof row.state === 'string' && typeof row.epoch === 'number')))
        return invalid;
    if (value.agent !== undefined && value.agent !== null && (!isRecord(value.agent) || typeof value.agent.instance !== 'string' || typeof value.agent.id !== 'string' || (value.agent.boundLeaseCount !== undefined && (typeof value.agent.boundLeaseCount !== 'number' || !Number.isSafeInteger(value.agent.boundLeaseCount) || value.agent.boundLeaseCount < 0)) || (value.agent.controlLeaseIds !== undefined && !strings(value.agent.controlLeaseIds))))
        return invalid;
    if (value.pagePolicy !== undefined && (!isRecord(value.pagePolicy) || typeof value.pagePolicy.adapter !== 'string' || typeof value.pagePolicy.workflow !== 'string' || (value.pagePolicy.kind !== undefined && (typeof value.pagePolicy.kind !== 'string' || !['add', 'modify', 'reduce'].includes(value.pagePolicy.kind)))))
        return invalid;
    return { ok: true, value: value };
}

// ---- src/clientcore.ts ----
/**
 * Pure client-side helpers, shared by the panel bundle and its tests.
 *
 * These functions hold the parts of the browser-side logic that can be reasoned
 * about without a DOM: which fixed program to run for one Host operation, how to
 * read a guest element's identity markers, and how to classify an execution
 * failure. Keeping them here means the bundle inlines tested code rather than
 * untested inline logic.
 *
 * @module @negentropy/dsh-browser-flow/clientcore
 */

/** Marker the shipped Browser UI puts on a live Electron guest element. */
const WEBVIEW_SELECTOR = 'webview[data-sidebar-browser-frame="webview"]';
/**
 * Choose the fixed page program for one Host operation.
 *
 * Only the operations this build implements are accepted; anything else throws
 * so the panel reports `unsupported` instead of executing an empty program.
 * @param {PagePrograms} pageCode - program builders.
 * @param {PageOperation} op - validated operation from the Host.
 * @returns {string} program source to execute in the page.
 * @throws {Error} for an operation this build does not implement.
 */
function programFor(pageCode, op) {
    if (op.view === 'bjrsj_import' || (op.kind === 'act' && op.action === 'set_file' && operationFileMode(op) === 'legacy_import')) {
        if (!pageCode.import)
            throw new Error('the scoped import program is unavailable');
        return pageCode.import({ mode: op.action === 'set_file' ? 'set_file' : 'observe', owner: op.importOwner, scope: op.importScope, windowMs: op.windowMs, target: op.target, file: op.file });
    }
    if (op.kind === 'observe')
        return pageCode.observe((op.maxChars), (op.maxNodes), { view: op.view, documentToken: op.target?.documentToken, elementRef: op.target?.elementRef });
    if (op.kind === 'find')
        return pageCode.find((op.query), (op.limit));
    if (op.kind === 'act') {
        const target = (op.target);
        return pageCode.act({
            documentToken: target.documentToken,
            elementRef: target.elementRef,
            action: op.action,
            ...(op.pagePolicy === undefined ? {} : { pagePolicy: op.pagePolicy }),
            ...(op.importScope === undefined ? {} : { importScope: op.importScope }),
            ...(op.file === undefined ? {} : { file: op.file }),
            ...(op.value === undefined ? {} : { value: op.value }),
            ...(op.checked === undefined ? {} : { checked: op.checked }),
        });
    }
    if (op.kind === 'wait') {
        return pageCode.wait({
            condition: op.condition,
            target: op.target,
            timeoutMs: op.timeoutMs,
            ...(op.text === undefined ? {} : { text: op.text }),
        });
    }
    throw new Error(`unsupported operation ${String(op.kind)}`);
}
/**
 * Read the identity markers of one live guest element.
 *
 * The shipped Browser UI emits these markers on the element and its ancestors.
 * They are observations used to group pages in the panel; the Host never trusts
 * them as an identity claim.
 * @param {Element} element - guest element.
 * @returns {{ lease: string, partition: string, sessionId: string, tabId: string }} identity facts.
 */
function identityOf(element) {
    const sessionHost = element.closest('[data-sidebar-right-session]');
    const tabHost = element.closest('[data-sidebar-right-tab]') || element.closest('[data-dockkit-content]');
    return {
        lease: element.getAttribute('name') || '',
        partition: element.getAttribute('partition') || '',
        sessionId: sessionHost === null ? '' : (sessionHost.getAttribute('data-sidebar-right-session') || ''),
        tabId: tabHost === null ? '' : (tabHost.getAttribute('data-sidebar-right-tab') || tabHost.getAttribute('data-dockkit-content') || ''),
    };
}
/**
 * Classify one in-page execution outcome.
 *
 * A thrown `executeJavaScript` call means the page may already have acted, so
 * it is reported as `unknown_outcome`; only a well-formed program result can
 * claim success or a specific failure.
 * @param {unknown} result - value returned by `executeJavaScript`.
 * @returns {{ outcome: 'ok', payload: unknown } | { outcome: 'failed' | 'unknown_outcome', error: { code: string, message: string } }} outcome.
 */
function classifyResult(result) {
    if (result === undefined || result === null) {
        return { outcome: 'unknown_outcome', error: { code: 'unknown_outcome', message: 'the page returned no result' } };
    }
    const record = typeof result === 'object' && result !== null ? (result) : undefined;
    if (record === undefined || record.ok !== true) {
        const raw = record?.error;
        const detail = typeof raw === 'object' && raw !== null ? (raw) : {};
        return {
            outcome: 'failed',
            error: {
                code: typeof detail.code === 'string' ? detail.code : 'internal',
                message: typeof detail.message === 'string' ? detail.message : 'the page reported a failure',
            },
        };
    }
    return { outcome: 'ok', payload: record.value };
}
/**
 * Classify a thrown execution.
 * @param {unknown} failure - thrown value.
 * @returns {{ outcome: 'unknown_outcome', error: { code: string, message: string } }} outcome.
 */
function classifyThrow(failure) {
    return {
        outcome: 'unknown_outcome',
        error: { code: 'unknown_outcome', message: String((failure)?.message ?? failure) },
    };
}
/**
 * Refuse a command that does not address the runtime's current automatic binding.
 *
 * A valid command for a previous page cannot execute against a new guest merely
 * because both are discovered by the same plugin. Identity is checked before
 * entering the page, independently of how the UI is mounted.
 * @param {object} command - command envelope taken from the Host.
 * @param {object | undefined} binding - the automatic binding this runtime holds.
 * @param {number} generation - this panel's connection generation.
 * @returns {{ outcome: string, error: { code: string, message: string } } | undefined} a refusal, or undefined to proceed.
 */
function refuseCommand(envelope, held, generation) {
    if (held === undefined) {
        return { outcome: 'failed', error: { code: 'page_unavailable', message: 'this Session has no current page binding' } };
    }
    if (!validRunScope(envelope.task) || !validRunScope(held.task) || !sameRunScope(envelope.task, held.task))
        return { outcome: 'failed', error: { code: 'task_scope_mismatch', message: 'command task/run differs from the current task' } };
    if (held.pagePolicy && (!samePolicy(envelope.op?.pagePolicy, held.pagePolicy)))
        return { outcome: 'failed', error: { code: 'task_scope_mismatch', message: 'command omitted or changed the task site policy' } };
    if (envelope.leaseId !== held.controlLeaseId) {
        return { outcome: 'failed', error: { code: 'page_replaced', message: 'the command is for another page binding' } };
    }
    if (envelope.connectionGeneration !== generation) {
        return { outcome: 'failed', error: { code: 'connection_stale', message: 'the command is for an earlier panel connection' } };
    }
    if (envelope.epoch !== held.epoch) {
        return { outcome: 'failed', error: { code: 'stale_observation', message: 'the page changed since it was observed; observe it again' } };
    }
    if (envelope.sequence !== held.expectedSequence) {
        return { outcome: 'failed', error: { code: 'stale_observation', message: 'the command is out of sequence' } };
    }
    return undefined;
}
/**
 * Cap a command's own time allowance to what is left of its budget.
 *
 * The Host's deadline covers the whole call; a `wait` that runs for its full
 * requested timeout can outlive that deadline, at which point the Host has
 * already settled the call as an unknown outcome while the page keeps waiting.
 * The plan forbids renewing the budget, so the panel gives the page only what
 * remains, keeping a margin for the round trip that reports the result.
 * @param {object} op - the operation the Host dispatched.
 * @param {number} remainingMs - time left on the command budget.
 * @param {number} [marginMs] - time reserved to report the result.
 * @returns {object} the operation to run.
 */
function capToBudget(operation, remainingMs, marginMs = 250) {
    if (operation.kind !== 'wait')
        return operation;
    const allowance = Math.max(0, Math.floor(remainingMs - marginMs));
    const requested = typeof operation.timeoutMs === 'number' ? operation.timeoutMs : allowance;
    return { ...operation, timeoutMs: Math.max(0, Math.min(requested, allowance)) };
}
/**
 * Name the invalidation event a document change represents.
 *
 * A navigation within the same origin replaces the document but keeps the
 * task site; cross-origin navigation requires a fresh automatic binding.
 * @param {string | undefined} before - the previously bound address.
 * @param {string | undefined} after - the address now in the guest.
 * @returns {'same_origin_navigation' | 'cross_origin_navigation'} the event to report.
 */
function navigationEvent(before, after) {
    try {
        if (before !== undefined && after !== undefined && new URL(before).origin === new URL(after).origin) {
            return 'same_origin_navigation';
        }
    }
    catch {
        // An unparseable address cannot be shown to share an origin.
    }
    return 'cross_origin_navigation';
}
/**
 * Whether the panel may run page programs on this host.
 *
 * The Web carrier renders the Browser as a cross-origin sandboxed iframe, so
 * only the Desktop carrier with its product bridge can execute page programs.
 * @param {object} [carrier] - `globalThis.dshDesktop`, when present.
 * @returns {boolean} true when the Desktop bridge is available.
 */
function hostSupportsPageControl(carrier) {
    return (carrier ?? {})?.protocolVersion === 1;
}
function samePolicy(left, right) {
    const l = left;
    const r = right;
    return l?.adapter === r.adapter && l?.workflow === r.workflow;
}

// ---- generated/PAGE_FILE_SOURCE ----
const PAGE_FILE_SOURCE = "function materializeFile(node, file, policy) {\n    const refusal = (code, message) => ({ ok: false, error: { code, message } });\n    let bytes;\n    try {\n        const raw = atob(file.base64);\n        bytes = Uint8Array.from(raw, c => c.charCodeAt(0));\n        if (bytes.length !== file.bytes)\n            throw new Error('size');\n    }\n    catch {\n        return refusal('invalid_request', 'file encoding or size is invalid');\n    }\n    const assign = () => {\n        const refused = policy.recheck();\n        if (refused)\n            return refused;\n        const transfer = new DataTransfer();\n        transfer.items.add(new File([bytes], file.name, { type: policy.mime }));\n        try {\n            policy.beforeAssign?.();\n            node.files = transfer.files;\n            node.dispatchEvent(new Event('input', { bubbles: true, composed: policy.inputComposed }));\n            node.dispatchEvent(new Event('change', { bubbles: true, composed: policy.changeComposed }));\n        }\n        catch {\n            return refusal('unknown_outcome', 'file selection may have run');\n        }\n        return { ok: true, value: { action: 'set_file', fileGrantId: file.fileGrantId, dispatched: true, ...(policy.elementRef ? { elementRef: policy.elementRef } : {}) } };\n    };\n    if (!policy.digest)\n        return assign();\n    if (!globalThis.crypto?.subtle)\n        return refusal('unsupported', 'secure file digest is unavailable in this document');\n    return crypto.subtle.digest('SHA-256', bytes).then(digest => {\n        const actual = Array.from(new Uint8Array(digest)).map(b => b.toString(16).padStart(2, '0')).join('');\n        return actual === file.sha256 ? assign() : refusal('invalid_request', 'file digest mismatch');\n    });\n}";

// ---- generated/PAGE_RUNTIME_SOURCE ----
const PAGE_RUNTIME_SOURCE = "function createRuntime() {\n    const REGISTRY = \"__dshBrowserFlow\";\n    const SENSITIVE_QUERY = [\"token\", \"access_token\", \"id_token\", \"refresh_token\", \"code\", \"key\", \"api_key\", \"secret\", \"client_secret\", \"password\", \"passwd\", \"pwd\", \"session\", \"sessionid\", \"auth\", \"authorization\", \"sig\", \"signature\", \"credential\", \"otp\"];\n    const registry = () => {\n        const existing = Object.getOwnPropertyDescriptor(globalThis, REGISTRY);\n        if (existing && existing.value && typeof existing.value === 'object')\n            return existing.value;\n        const created = { documentToken: mintToken(), refs: new Map(), nextRef: 0 };\n        Object.defineProperty(globalThis, REGISTRY, { value: created, configurable: true, enumerable: false, writable: false });\n        return created;\n    };\n    const mintToken = () => {\n        const bytes = new Uint8Array(16);\n        if (globalThis.crypto && typeof globalThis.crypto.getRandomValues === 'function')\n            globalThis.crypto.getRandomValues(bytes);\n        else\n            for (let index = 0; index < bytes.length; index++)\n                bytes[index] = Math.floor(Math.random() * 256);\n        return Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('');\n    };\n    const mintRef = (element) => {\n        const state = registry();\n        const ref = 'el-' + (state.nextRef++).toString(36);\n        state.refs.set(ref, element);\n        return ref;\n    };\n    const elementOf = (ref) => {\n        const element = registry().refs.get(ref);\n        return element && element.isConnected ? element : undefined;\n    };\n    const visible = (element) => {\n        if (!element || !element.isConnected)\n            return false;\n        const style = globalThis.getComputedStyle ? getComputedStyle(element) : undefined;\n        if (style && (style.display === 'none' || style.visibility === 'hidden' || style.visibility === 'collapse'))\n            return false;\n        const rect = element.getBoundingClientRect();\n        return rect.width > 0 && rect.height > 0;\n    };\n    const operable = (element) => {\n        if (!visible(element))\n            return false;\n        if ('disabled' in element && element.disabled === true)\n            return false;\n        if (element.getAttribute && element.getAttribute('aria-disabled') === 'true')\n            return false;\n        if (element.closest && element.closest('[inert]'))\n            return false;\n        return true;\n    };\n    const isPasswordField = (element) => element instanceof HTMLInputElement && element.type === 'password';\n    const isHiddenField = (element) => element instanceof HTMLInputElement && element.type === 'hidden';\n    const tagOf = (element) => (element.tagName || '').toLowerCase();\n    const roleOf = (element) => element.getAttribute('role') || '';\n    const labelOf = (element) => {\n        const direct = element.getAttribute('aria-label');\n        if (direct)\n            return direct;\n        const labelled = element.getAttribute('aria-labelledby');\n        if (labelled) {\n            const parts = labelled.split(/\\s+/).map(id => {\n                const target = document.getElementById(id);\n                return target ? (target.textContent || '').trim() : '';\n            }).filter(Boolean);\n            if (parts.length)\n                return parts.join(' ');\n        }\n        if (element instanceof HTMLInputElement || element instanceof HTMLTextAreaElement || element instanceof HTMLSelectElement) {\n            const labels = element.labels;\n            if (labels && labels.length)\n                return (labels[0].textContent || '').trim();\n            return element.getAttribute('name') || '';\n        }\n        return '';\n    };\n    const textOf = (element) => {\n        if (element instanceof HTMLInputElement || element instanceof HTMLTextAreaElement)\n            return '';\n        if (element instanceof HTMLSelectElement) {\n            const option = element.options[element.selectedIndex];\n            return option ? (option.textContent || '').trim() : '';\n        }\n        return (element.innerText !== undefined ? element.innerText : element.textContent || '').replace(/\\s+/g, ' ').trim();\n    };\n    const valueOf = (element) => {\n        if (isPasswordField(element) || isHiddenField(element))\n            return { redacted: true };\n        if (element instanceof HTMLInputElement || element instanceof HTMLTextAreaElement)\n            return { value: element.value };\n        if (element instanceof HTMLSelectElement)\n            return { value: element.value, selected: element.selectedIndex };\n        if (element.isContentEditable)\n            return { value: (element.innerText || '').trim() };\n        return {};\n    };\n    const stateOf = (element) => {\n        if (element instanceof HTMLInputElement) {\n            return element.type === 'checkbox' || element.type === 'radio'\n                ? { checked: element.checked, ...(isPasswordField(element) || isHiddenField(element) ? {} : { value: element.value }) }\n                : isPasswordField(element) || isHiddenField(element) ? {} : { value: element.value };\n        }\n        if (element instanceof HTMLTextAreaElement)\n            return isPasswordField(element) ? {} : { value: element.value };\n        if (element instanceof HTMLSelectElement)\n            return { value: element.value, selected: element.selectedIndex };\n        if (element.isContentEditable)\n            return { value: (element.innerText || '').trim() };\n        return {};\n    };\n    const describe = (element, ref) => ({\n        elementRef: ref,\n        tag: tagOf(element),\n        role: roleOf(element),\n        label: labelOf(element),\n        text: textOf(element).slice(0, 500),\n        ...valueOf(element),\n        ...(element instanceof HTMLInputElement ? { type: element.type } : {}),\n        ...(element instanceof HTMLAnchorElement ? { href: safeUrl(element.href) } : {}),\n        visible: visible(element),\n        operable: operable(element),\n        rect: (() => { const r = element.getBoundingClientRect(); return { x: Math.round(r.x), y: Math.round(r.y), width: Math.round(r.width), height: Math.round(r.height) }; })(),\n    });\n    const safeUrl = (value) => {\n        try {\n            const url = new URL(value);\n            for (const name of [...url.searchParams.keys()]) {\n                if (SENSITIVE_QUERY.some(sensitive => name.toLowerCase() === sensitive))\n                    url.searchParams.set(name, '[redacted]');\n            }\n            url.username = '';\n            url.password = '';\n            return url.href;\n        }\n        catch {\n            return '[invalid-url]';\n        }\n    };\n    const documentToken = () => registry().documentToken;\n    return { REGISTRY, SENSITIVE_QUERY, registry, mintToken, mintRef, elementOf, visible, operable, isPasswordField, isHiddenField, tagOf, roleOf, labelOf, textOf, valueOf, stateOf, describe, safeUrl, documentToken };\n}";

// ---- generated/PAGE_IDENTITY_SOURCE ----
const PAGE_IDENTITY_SOURCE = "function identity(runtime) {\n    const { safeUrl, documentToken } = runtime;\n    return {\n        ok: true,\n        value: {\n            documentToken: documentToken(),\n            url: safeUrl(location.href),\n            title: (document.title || '').slice(0, 300),\n            readyState: document.readyState,\n        },\n    };\n}";

// ---- generated/PAGE_OBSERVE_SOURCE ----
const PAGE_OBSERVE_SOURCE = "function observe(runtime, MAX_CHARS, MAX_NODES, options) {\n    const { registry, mintRef, visible, textOf, describe, safeUrl, documentToken } = runtime;\n    let root = document.body || document.documentElement;\n    if (options?.elementRef) {\n        if (options.documentToken !== documentToken())\n            return { ok: false, error: { code: 'stale_observation', message: 'observe the current document again' } };\n        const found = runtime.elementOf(options.elementRef);\n        if (!found || !visible(found))\n            return { ok: false, error: { code: 'stale_observation', message: 'the observation region is no longer visible' } };\n        root = found;\n    }\n    const state = registry();\n    state.refs.clear();\n    if (options?.view === 'table' || options?.view === 'region') {\n        let used = 0, count = 0, truncated = false, exhausted = false;\n        const reserve = () => { if (count >= MAX_NODES || MAX_CHARS - used < 60) {\n            truncated = true;\n            exhausted = true;\n            return false;\n        } count++; used += 60; return true; };\n        const take = (element) => {\n            if (!reserve())\n                return undefined;\n            const raw = textOf(element), remaining = MAX_CHARS - used;\n            let text = raw.slice(0, remaining);\n            if (text.length < raw.length && /[\\uD800-\\uDBFF]$/.test(text))\n                text = text.slice(0, -1);\n            used += text.length;\n            const clipped = text.length < raw.length;\n            if (clipped)\n                truncated = true;\n            return { elementRef: mintRef(element), text, truncated: clipped };\n        };\n        const region = options.view === 'region' ? take(root) : undefined;\n        const tableSelector = 'table,[role=\"table\"],[role=\"grid\"]', rowSelector = 'tr,[role=\"row\"]';\n        const cellSelector = 'th,td,[role=\"cell\"],[role=\"gridcell\"],[role=\"columnheader\"],[role=\"rowheader\"]';\n        const tables = [];\n        const candidates = [...(root.matches(tableSelector) ? [root] : []), ...root.querySelectorAll(tableSelector)].filter(visible);\n        for (const table of candidates) {\n            if (!reserve())\n                break;\n            const tableRef = mintRef(table), columns = [], rows = [], diagnostics = [];\n            const allRows = Array.from(table.querySelectorAll(rowSelector)).filter(row => row.closest(tableSelector) === table);\n            const occupied = new Map();\n            let previousRow = -1, tableTruncated = false;\n            const number = (element, name, fallback, zero = false) => {\n                const raw = element.getAttribute(name);\n                if (raw === null)\n                    return fallback;\n                if (!/^\\d+$/.test(raw) || !Number.isSafeInteger(Number(raw)) || Number(raw) < (zero ? 0 : 1) || Number(raw) > 10000) {\n                    diagnostics.push('invalid ' + name);\n                    return null;\n                }\n                return Number(raw);\n            };\n            for (let ordinal = 0; ordinal < allRows.length; ordinal++) {\n                const row = allRows[ordinal], native = table.tagName === 'TABLE', declared = native ? ordinal + 1 : number(row, 'aria-rowindex', previousRow + 2);\n                if (declared === null || declared - 1 <= previousRow) {\n                    diagnostics.push('ambiguous row index');\n                    continue;\n                }\n                const rowIndex = declared - 1;\n                previousRow = rowIndex;\n                let nextColumn = 0;\n                const cells = [], sourceCells = Array.from(row.querySelectorAll(cellSelector)).filter(c => c.closest(rowSelector) === row && c.closest(tableSelector) === table);\n                for (const cell of sourceCells) {\n                    const rowSpanValue = number(cell, native ? 'rowspan' : 'aria-rowspan', 1, native), colSpan = number(cell, native ? 'colspan' : 'aria-colspan', 1);\n                    if (rowSpanValue === null || colSpan === null) {\n                        diagnostics.push('ambiguous cell span');\n                        continue;\n                    }\n                    const groupEnd = native ? allRows.findIndex((r, i) => i > ordinal && r.parentElement !== row.parentElement) : -1;\n                    const remainingGroup = (groupEnd < 0 ? allRows.length : groupEnd) - ordinal;\n                    const rowSpan = native ? Math.min(rowSpanValue === 0 ? remainingGroup : rowSpanValue, remainingGroup) : rowSpanValue;\n                    while ((occupied.get(nextColumn) ?? -1) >= rowIndex)\n                        nextColumn++;\n                    const explicit = native ? nextColumn + 1 : number(cell, 'aria-colindex', nextColumn + 1);\n                    let column = explicit === null ? null : explicit - 1;\n                    if (column !== null && (column < nextColumn || Array.from({ length: colSpan }, (_, i) => column + i).some(c => (occupied.get(c) ?? -1) >= rowIndex))) {\n                        diagnostics.push('overlapping cell coordinates');\n                        column = null;\n                    }\n                    if (column !== null) {\n                        for (let c = column; c < column + colSpan; c++)\n                            occupied.set(c, rowIndex + rowSpan - 1);\n                        nextColumn = column + colSpan;\n                    }\n                    if (!visible(row) || !visible(cell))\n                        continue;\n                    const value = take(cell);\n                    if (!value) {\n                        tableTruncated = true;\n                        break;\n                    }\n                    tableTruncated ||= value.truncated;\n                    const entry = { row: rowIndex, column, rowSpan, colSpan, ...value };\n                    cells.push(entry);\n                    if (cell.matches('th,[role=\"columnheader\"]'))\n                        columns.push(entry);\n                }\n                if (cells.length)\n                    rows.push({ index: rowIndex, cells });\n                if (exhausted)\n                    break;\n            }\n            const layoutComplete = diagnostics.length === 0;\n            tables.push({ elementRef: tableRef, columns, rows, layoutComplete, diagnostics: [...new Set(diagnostics)], truncated: tableTruncated, domComplete: !tableTruncated && !exhausted && layoutComplete, datasetComplete: false });\n            if (exhausted)\n                break;\n        }\n        const layoutComplete = tables.every(table => table.layoutComplete === true);\n        return { ok: true, value: { documentToken: documentToken(), url: safeUrl(location.href), title: (document.title || '').slice(0, 300), view: options.view, tables, ...(region ? { region } : {}), truncated, layoutComplete, domComplete: !truncated && layoutComplete, datasetComplete: false } };\n    }\n    const roots = [root];\n    const candidates = [];\n    const interactive = 'a[href],button,input,select,textarea,[role],[contenteditable=\"\"],[contenteditable=\"true\"],[tabindex]';\n    for (const root of roots) {\n        if (!root)\n            continue;\n        for (const element of root.querySelectorAll('*')) {\n            if (candidates.length >= MAX_NODES)\n                break;\n            if (element.closest('script,style,noscript,template'))\n                continue;\n            if (element === document.documentElement)\n                continue;\n            const hasText = (element.children.length === 0) && textOf(element).length > 0;\n            const matches = element.matches(interactive);\n            if (!hasText && !matches)\n                continue;\n            if (!visible(element))\n                continue;\n            candidates.push(element);\n        }\n    }\n    const nodes = [];\n    let used = 0;\n    let truncated = false;\n    for (const element of candidates) {\n        const ref = mintRef(element);\n        const entry = describe(element, ref);\n        const cost = (entry.text || '').length + (entry.label || '').length + 40;\n        if (used + cost > MAX_CHARS) {\n            truncated = true;\n            break;\n        }\n        used += cost;\n        nodes.push(entry);\n    }\n    const text = candidates.slice(0, nodes.length).map(element => {\n        const entry = textOf(element);\n        return entry ? entry : '';\n    }).filter(Boolean).join('\\n').slice(0, MAX_CHARS);\n    return {\n        ok: true,\n        value: {\n            documentToken: documentToken(),\n            url: safeUrl(location.href),\n            title: (document.title || '').slice(0, 300),\n            readyState: document.readyState,\n            nodes,\n            text,\n            truncated,\n        },\n    };\n}";

// ---- generated/PAGE_FIND_SOURCE ----
const PAGE_FIND_SOURCE = "function find(runtime, QUERY, LIMIT) {\n    const { mintRef, visible, tagOf, roleOf, textOf, describe, documentToken } = runtime;\n    const candidates = new Set();\n    const matchingAncestors = new Set();\n    const matches = [];\n    for (const element of document.querySelectorAll('*')) {\n        if (QUERY.by !== 'text' && candidates.size >= Math.max(2, LIMIT))\n            break;\n        if (element.closest('script,style,noscript,template'))\n            continue;\n        if (!visible(element))\n            continue;\n        let hit = false;\n        if (QUERY.by === 'text') {\n            const text = textOf(element);\n            hit = text.length > 0 && text.includes(QUERY.value);\n        }\n        else if (QUERY.by === 'attr') {\n            hit = element.getAttribute(QUERY.name) === QUERY.value;\n        }\n        else {\n            hit = roleOf(element) === QUERY.value || tagOf(element) === QUERY.value;\n        }\n        if (!hit)\n            continue;\n        candidates.add(element);\n        if (QUERY.by === 'text') {\n            for (let ancestor = element.parentElement; ancestor; ancestor = ancestor.parentElement) {\n                matchingAncestors.add(ancestor);\n            }\n        }\n    }\n    const distinct = Array.from(candidates).filter(element => !matchingAncestors.has(element));\n    for (const element of distinct) {\n        if (matches.length >= LIMIT)\n            break;\n        const ref = mintRef(element);\n        matches.push(describe(element, ref));\n    }\n    return {\n        ok: true,\n        value: {\n            documentToken: documentToken(),\n            matches,\n            ambiguous: distinct.length > 1,\n            limitReached: matches.length >= LIMIT,\n        },\n    };\n}";

// ---- generated/PAGE_ACTION_SOURCE ----
const PAGE_ACTION_SOURCE = "function action(runtime, input, policy, materialize) {\n    const { elementOf, visible, operable, isPasswordField, documentToken } = runtime;\n    if (documentToken() !== input.documentToken) {\n        return { ok: false, error: { code: 'stale_observation', message: 'the document changed since the observation; observe again' } };\n    }\n    const element = elementOf(input.elementRef);\n    if (element === undefined) {\n        return { ok: false, error: { code: 'stale_observation', message: 'the referenced element is gone; observe again' } };\n    }\n    if (isPasswordField(element)) {\n        return { ok: false, error: { code: 'unsupported', message: 'password fields are not operated by this plugin' } };\n    }\n    if (!visible(element)) {\n        return { ok: false, error: { code: 'not_operable', message: 'the referenced element is not visible' } };\n    }\n    const refused = policy(runtime, input.pagePolicy ?? input.importScope, element, input.action);\n    if (refused)\n        return refused;\n    if (input.action === 'set_file') {\n        if (!(element instanceof HTMLInputElement) || element.type !== 'file' || !operable(element))\n            return { ok: false, error: { code: 'not_operable', message: 'target must be a visible enabled file input' } };\n        return materialize(element, input.file, { mime: 'application/octet-stream', digest: true, inputComposed: true, changeComposed: false, elementRef: input.elementRef,\n            recheck: () => documentToken() !== input.documentToken || elementOf(input.elementRef) !== element || !visible(element) || !operable(element) ? { ok: false, error: { code: 'stale_observation', message: 'file target changed before dispatch' } } : undefined });\n    }\n    if (input.action === 'click') {\n        if (!operable(element)) {\n            return { ok: false, error: { code: 'not_operable', message: 'the referenced element is disabled or inert' } };\n        }\n        element.focus({ preventScroll: true });\n        element.click();\n        return { ok: true, value: { action: 'click', elementRef: input.elementRef, dispatched: true } };\n    }\n    if (input.action === 'type') {\n        const isField = element instanceof HTMLInputElement || element instanceof HTMLTextAreaElement;\n        if (!isField && !element.isContentEditable) {\n            return { ok: false, error: { code: 'unsupported', message: 'this element does not accept text input' } };\n        }\n        if (!operable(element)) {\n            return { ok: false, error: { code: 'not_operable', message: 'the referenced field is disabled or read-only' } };\n        }\n        if ('readOnly' in element && element.readOnly === true) {\n            return { ok: false, error: { code: 'not_operable', message: 'the referenced field is read-only' } };\n        }\n        element.focus({ preventScroll: true });\n        if (isField) {\n            const prototype = element instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;\n            const setter = Object.getOwnPropertyDescriptor(prototype, 'value');\n            if (setter && setter.set)\n                setter.set.call(element, input.value);\n            else\n                element.value = input.value;\n        }\n        else {\n            const range = document.createRange();\n            range.selectNodeContents(element);\n            const selection = globalThis.getSelection();\n            if (selection) {\n                selection.removeAllRanges();\n                selection.addRange(range);\n            }\n            let inserted = false;\n            if (typeof document.execCommand === 'function') {\n                try {\n                    inserted = document.execCommand('insertText', false, input.value);\n                }\n                catch {\n                    inserted = false;\n                }\n            }\n            if (!inserted) {\n                element.textContent = input.value;\n                const range2 = document.createRange();\n                range2.selectNodeContents(element);\n                const selection2 = globalThis.getSelection();\n                if (selection2) {\n                    selection2.removeAllRanges();\n                    selection2.addRange(range2);\n                }\n            }\n        }\n        element.dispatchEvent(new Event('input', { bubbles: true, composed: true }));\n        element.dispatchEvent(new Event('change', { bubbles: true }));\n        return { ok: true, value: { action: 'type', elementRef: input.elementRef, dispatched: true, replaced: true, length: input.value.length } };\n    }\n    if (input.action === 'select') {\n        if (!(element instanceof HTMLSelectElement)) {\n            return { ok: false, error: { code: 'unsupported', message: 'the referenced element is not a select control' } };\n        }\n        if (!operable(element)) {\n            return { ok: false, error: { code: 'not_operable', message: 'the select control is disabled' } };\n        }\n        const option = Array.from(element.options).find(candidate => candidate.value === input.value || (candidate.textContent || '').trim() === input.value);\n        if (option === undefined) {\n            return { ok: false, error: { code: 'not_found', message: 'no option matches the requested value' } };\n        }\n        element.focus({ preventScroll: true });\n        const setter = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value');\n        if (setter && setter.set)\n            setter.set.call(element, option.value);\n        else\n            element.value = option.value;\n        element.dispatchEvent(new Event('input', { bubbles: true, composed: true }));\n        element.dispatchEvent(new Event('change', { bubbles: true }));\n        return { ok: true, value: { action: 'select', elementRef: input.elementRef, dispatched: true, selected: option.value } };\n    }\n    if (input.action === 'check') {\n        const boxy = element instanceof HTMLInputElement && (element.type === 'checkbox' || element.type === 'radio');\n        const aria = element.getAttribute('aria-checked');\n        if (!boxy && aria === null) {\n            return { ok: false, error: { code: 'unsupported', message: 'the referenced element has no checkable state' } };\n        }\n        if (!operable(element)) {\n            return { ok: false, error: { code: 'not_operable', message: 'the referenced control is disabled' } };\n        }\n        element.focus({ preventScroll: true });\n        if (boxy) {\n            const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'checked');\n            if (setter && setter.set)\n                setter.set.call(element, input.checked);\n            else\n                element.checked = input.checked;\n        }\n        else {\n            element.setAttribute('aria-checked', input.checked ? 'true' : 'false');\n        }\n        element.dispatchEvent(new Event('input', { bubbles: true, composed: true }));\n        element.dispatchEvent(new Event('change', { bubbles: true }));\n        return { ok: true, value: { action: 'check', elementRef: input.elementRef, dispatched: true, checked: input.checked } };\n    }\n    return { ok: false, error: { code: 'unsupported', message: 'unknown action' } };\n}";

// ---- generated/PAGE_WAIT_SOURCE ----
const PAGE_WAIT_SOURCE = "function wait(runtime, input) {\n    const { elementOf, visible, textOf, documentToken } = runtime;\n    if (documentToken() !== input.target.documentToken) {\n        return { ok: false, error: { code: 'stale_observation', message: 'the document changed since the observation; observe again' } };\n    }\n    const evaluate = () => {\n        const element = elementOf(input.target.elementRef);\n        if (input.condition === 'absent')\n            return element === undefined || !visible(element);\n        if (element === undefined)\n            return false;\n        if (input.condition === 'present')\n            return visible(element);\n        return textOf(element).includes((input.text ?? ''));\n    };\n    if (evaluate()) {\n        return { ok: true, value: { condition: input.condition, satisfied: true, waitedMs: 0 } };\n    }\n    const started = Date.now();\n    return new Promise(resolve => {\n        const finish = (satisfied, timedOut) => {\n            observer.disconnect();\n            clearTimeout(timer);\n            resolve({ ok: true, value: { condition: input.condition, satisfied, timedOut, waitedMs: Date.now() - started } });\n        };\n        const observer = new MutationObserver(() => { if (evaluate())\n            finish(true, false); });\n        observer.observe(document.documentElement, { subtree: true, childList: true, attributes: true, characterData: true });\n        const timer = setTimeout(() => finish(evaluate(), true), Math.max(0, input.timeoutMs));\n    });\n}";

// ---- generated/PAGE_POLICY_SOURCE ----
const PAGE_POLICY_SOURCE = "function policy(runtime, scope, element, ACTION) {\n    const { registry, visible, textOf } = runtime;\n    const importRestriction = scope || registry().importState?.scope;\n    if (importRestriction) {\n        if (location.origin !== \"https://fuwu.rsj.beijing.gov.cn\" || ACTION !== 'click')\n            return { ok: false, error: { code: 'not_operable', message: 'the import scope permits only its named navigation actions' } };\n        const control = (element.closest('button,a,input,[role=\"button\"],[role=\"tab\"],.el-menu-item,.el-submenu__title') || element);\n        const clean = (value) => String(value || '').replace(/\\s/g, '');\n        const descriptions = [textOf(control), control.getAttribute('aria-label'), control.getAttribute('title'), control.value].filter(Boolean).map(clean);\n        const label = clean(textOf(element));\n        if (control instanceof HTMLButtonElement && control.form && control.type !== 'button')\n            return { ok: false, error: { code: 'not_operable', message: 'form submission is outside the import scope' } };\n        if (control.getAttribute('formaction') || descriptions.some(text => /提交|保存|送达|审核|删除|上传|申报/.test(text)))\n            return { ok: false, error: { code: 'not_operable', message: 'business dispatch is outside the import scope' } };\n        const allowed = importRestriction.workflow === \"navigation\" ? [\"在职职工管理\", \"（增减员）\", \"批量导入\"] : [...[\"在职职工管理\", \"（增减员）\", \"批量导入\", \"单位信息\", \"单位信息变更\", \"返回工作台\"], ...[\"信息录入成功\", \"信息录入失败\"], { \"add\": \"批量增员\", \"modify\": \"批量修改\", \"reduce\": \"批量减员\" }[importRestriction.kind ?? '']];\n        if (registry().importState?.selectedAt !== null && registry().importState?.selectedAt !== undefined && !registry().importState?.closed && [\"信息录入成功\", \"信息录入失败\"].includes(label))\n            return { ok: false, error: { code: 'not_operable', message: 'result tabs cannot manufacture a refresh during import verification' } };\n        if (!allowed.includes(label) || descriptions.some(text => text !== label)) {\n            const box = control.closest('.el-message-box');\n            const buttons = box ? Array.from(box.querySelectorAll('button,a,input,[role=\"button\"]')).filter(visible) : [];\n            const summary = box ? clean(box.textContent) : '';\n            const dismissible = importRestriction.workflow !== \"navigation\" && box && /导入/.test(summary) && /(?:成功|失败|记录)/.test(summary)\n                && buttons.length === 1 && buttons[0] === control && ['确定', '关闭', 'Close'].includes(label)\n                && control.type === 'button' && descriptions.every(text => ['确定', '关闭', 'Close'].includes(text));\n            if (!dismissible)\n                return { ok: false, error: { code: 'not_operable', message: 'this action is outside the import scope' } };\n        }\n    }\n}";

// ---- generated/passive-import ----
const PASSIVE_IMPORT_SOURCE = "function passiveImport(runtime, input, config, materialize) {\n    const { registry, elementOf, visible, operable, textOf, documentToken } = runtime;\n    const { origin, paths, tabs, knowledge, limit } = config;\n    const refusal = (code, message) => ({ ok: false, error: { code, message } });\n    let state = registry().importState;\n    if (input.mode === 'dispose') {\n        if (state && state.owner === input.owner) {\n            state.dispose();\n            delete registry().importState;\n        }\n        return { ok: true, value: { cleanupFailed: !!state?.cleanupFailed } };\n    }\n    if (location.origin !== origin)\n        return refusal('unsupported', 'Beijing import requires its exact portal origin');\n    if (!state || state.owner !== input.owner) {\n        if (state)\n            state.dispose();\n        const originals = { fetch: globalThis.fetch, open: globalThis.XMLHttpRequest?.prototype.open, send: globalThis.XMLHttpRequest?.prototype.send };\n        const initialized = { owner: input.owner, scope: input.scope, documentToken: documentToken(), closed: false, cleanupFailed: false, coverage: false,\n            requests: [], resources: [], unitBodies: [], unitPending: 0, selectedAt: null, fileGrantId: null, selectedNode: null, acceptedChange: -1, rejectedChange: -1, version: 0, summary: null, summaryAt: -1, issue: false, expired: false, cache: null, listeners: [], timer: null, observer: null, resourceObserver: null, hooksIntact: () => false, dispose: () => { throw new Error('capture-initializing'); }, snapshot: () => { throw new Error('capture-initializing'); } };\n        state = initialized;\n        registry().importState = state;\n        const owned = state;\n        const native = (fn) => typeof fn === 'function' && Function.prototype.toString.call(fn).includes('[native code]');\n        const endpoint = (url) => { try {\n            const parsed = new URL(url, location.href);\n            return parsed.origin === origin ? parsed.pathname : null;\n        }\n        catch {\n            return null;\n        } };\n        const unitPath = (url) => { const path = endpoint(url)?.toLowerCase(); return path && knowledge.unitPathSuffixes.some(suffix => path.endsWith(suffix)); };\n        const checkPath = (url) => Object.values(paths).some(path => path === endpoint(url));\n        const remember = (method, url) => {\n            if (owned.closed)\n                return null;\n            const unit = !!unitPath(url);\n            const check = checkPath(url);\n            if (!unit && !check)\n                return null;\n            if (owned.requests.length >= 1000) {\n                owned.issue = true;\n                return null;\n            }\n            const request = { id: 'request-' + owned.requests.length, method: String(method).toUpperCase(), url: new URL(url, location.href).href, unit, check, owned: owned.selectedAt !== null, startedAt: performance.now(), complete: false, status: 0, body: '', failed: false };\n            owned.requests.push(request);\n            if (unit)\n                owned.unitPending++;\n            return request;\n        };\n        const finish = (request, status, body, complete, responseUrl) => {\n            if (!request || owned.closed || request.finished)\n                return;\n            request.finished = true;\n            request.responseUrl = responseUrl || '';\n            request.status = status;\n            request.complete = !!complete && request.responseUrl === request.url;\n            request.body = typeof body === 'string' ? body.slice(0, limit) : '';\n            if (request.unit) {\n                owned.unitPending--;\n                if (status >= 200 && status < 300 && request.complete && typeof body === 'string' && body.length < limit) {\n                    if (owned.unitBodies.length >= 64)\n                        owned.issue = true;\n                    else\n                        owned.unitBodies.push(body);\n                }\n                else\n                    owned.issue = true;\n            }\n            owned.snapshot();\n        };\n        const xhrInfo = new WeakMap();\n        const wrappedOpen = function (method, url, ...rest) { xhrInfo.set(this, { method, url: String(url) }); return Reflect.apply(originals.open, this, [method, url, ...rest]); };\n        const wrappedSend = function (...args) {\n            const info = xhrInfo.get(this);\n            const request = info ? remember(info.method, info.url) : null;\n            if (request) {\n                const target = this;\n                const listener = () => { try {\n                    finish(request, target.status, target.responseType === '' || target.responseType === 'text' ? target.responseText : null, true, target.responseURL);\n                }\n                catch {\n                    finish(request, 0, null, false);\n                } };\n                target.addEventListener('loadend', listener, { once: true });\n                owned.listeners.push({ target, listener });\n            }\n            try {\n                return Reflect.apply(originals.send, this, args);\n            }\n            catch (error) {\n                if (request) {\n                    request.failed = true;\n                    finish(request, 0, null, false);\n                }\n                throw error;\n            }\n        };\n        const wrappedFetch = function (...args) {\n            let request = null;\n            try {\n                const [resource, options] = args;\n                request = remember(options?.method || (resource instanceof Request ? resource.method : 'GET'), resource instanceof Request ? resource.url : String(resource));\n            }\n            catch {\n                owned.issue = true;\n            }\n            let promise;\n            try {\n                promise = Reflect.apply(originals.fetch, this, args);\n            }\n            catch (error) {\n                if (request)\n                    finish(request, 0, null, false);\n                throw error;\n            }\n            if (request)\n                void promise.then(async (response) => {\n                    if (owned.closed)\n                        return;\n                    const reader = response.clone().body?.getReader();\n                    if (!reader) {\n                        finish(request, response.status, '', true, response.url);\n                        return;\n                    }\n                    const decoder = new TextDecoder();\n                    let body = '';\n                    let complete = false;\n                    try {\n                        while (!owned.closed) {\n                            const chunk = await reader.read();\n                            if (chunk.done) {\n                                body += decoder.decode();\n                                complete = body.length < limit;\n                                break;\n                            }\n                            body += decoder.decode(chunk.value, { stream: true });\n                            if (body.length >= limit)\n                                break;\n                        }\n                    }\n                    finally {\n                        void reader.cancel().catch(() => { });\n                    }\n                    finish(request, response.status, body, complete, response.url);\n                }, () => finish(request, 0, null, false)).catch(() => { owned.issue = true; });\n            return promise;\n        };\n        owned.hooksIntact = () => globalThis.fetch === wrappedFetch && globalThis.XMLHttpRequest.prototype.open === wrappedOpen && globalThis.XMLHttpRequest.prototype.send === wrappedSend;\n        owned.dispose = () => {\n            if (owned.closed)\n                return;\n            owned.closed = true;\n            if (owned.timer !== null)\n                clearTimeout(owned.timer);\n            owned.observer?.disconnect();\n            owned.resourceObserver?.disconnect();\n            for (const { target, listener } of owned.listeners)\n                target.removeEventListener('loadend', listener);\n            try {\n                if (globalThis.fetch === wrappedFetch)\n                    globalThis.fetch = originals.fetch;\n                else\n                    owned.cleanupFailed = true;\n                if (originals.open) {\n                    const proto = globalThis.XMLHttpRequest.prototype;\n                    if (proto.open === wrappedOpen)\n                        proto.open = originals.open;\n                    else\n                        owned.cleanupFailed = true;\n                    if (proto.send === wrappedSend)\n                        proto.send = originals.send;\n                    else\n                        owned.cleanupFailed = true;\n                }\n            }\n            catch {\n                owned.cleanupFailed = true;\n            }\n        };\n        const clean = (value) => String(value || '').replace(/\\s/g, '');\n        const classify = (table) => {\n            const headers = Array.from(table.querySelectorAll('.el-table__header th')).map(el => clean(el.textContent));\n            if (headers.includes(knowledge.failureHeader))\n                return 'rejectedChange';\n            if (headers.includes(knowledge.successHeader) && !headers.includes(knowledge.excludedHeader))\n                return 'acceptedChange';\n            return null;\n        };\n        const summary = () => {\n            const candidates = Array.from(document.querySelectorAll('.el-message,.el-message-box__message,.el-notification__content')).map(el => clean(el.textContent)).filter(text => text.includes('导入') && /(?:成功|失败|记录)/.test(text));\n            if (candidates.length !== 1)\n                return null;\n            const text = candidates[0];\n            const success = /(?:成功)(\\d+)/.exec(text) || /(\\d+)(?:条)?(?:记录)?成功/.exec(text);\n            const failure = /(?:失败)(\\d+)/.exec(text) || /(\\d+)(?:条)?(?:记录)?失败/.exec(text);\n            const total = /有(\\d+)条记录/.exec(text) || /共(\\d+)条/.exec(text);\n            if (!success || !failure || !total)\n                return null;\n            return { total: Number(total[1]), success: Number(success[1]), failure: Number(failure[1]) };\n        };\n        const tables = (completion) => {\n            const all = Array.from(document.querySelectorAll('.el-table'));\n            const accepted = all.filter(el => classify(el) === 'acceptedChange');\n            const rejected = all.filter(el => classify(el) === 'rejectedChange');\n            const result = { fresh: owned.acceptedChange > completion && owned.rejectedChange > completion, complete: false, accepted: [], rejected: [] };\n            if (accepted.length !== 1 || rejected.length !== 1 || Array.from(document.querySelectorAll('.el-pagination .btn-next')).some(el => !el.disabled && !el.classList.contains('disabled'))\n                || Array.from(document.querySelectorAll('.el-loading-mask')).some(visible))\n                return result;\n            const version = owned.version;\n            for (const [kind, table] of [['accepted', accepted[0]], ['rejected', rejected[0]]]) {\n                const headers = Array.from(table.querySelectorAll('.el-table__header th')).map(el => clean(el.textContent));\n                const names = headers.flatMap((h, i) => h === knowledge.nameHeader ? [i] : []);\n                const ids = headers.flatMap((h, i) => knowledge.identityHeaders.includes(h) ? [i] : []);\n                const reasons = headers.flatMap((h, i) => h === knowledge.failureHeader ? [i] : []);\n                if (names.length !== 1 || ids.length !== 1 || headers.some(h => !h) || (kind === 'rejected' && reasons.length !== 1))\n                    return result;\n                const rows = Array.from(table.querySelectorAll('.el-table__body-wrapper tbody tr'));\n                for (const row of rows) {\n                    const cells = Array.from(row.querySelectorAll('td')).map(el => (el.textContent || '').trim());\n                    if (cells.length !== headers.length)\n                        return result;\n                    const name = cells[names[0]];\n                    const certificateNumber = cells[ids[0]].trim().toUpperCase();\n                    if (!name || !/^\\d{17}[\\dX]$/.test(certificateNumber) || (kind === 'rejected' && !cells[reasons[0]]))\n                        return result;\n                    result[kind].push({ name, certificateNumber });\n                }\n                if (!rows.length && !table.querySelector('.el-table__empty-block'))\n                    return result;\n            }\n            result.complete = version === owned.version;\n            return result;\n        };\n        owned.snapshot = () => {\n            if (owned.cache)\n                return owned.cache;\n            const active = owned.requests.filter(r => r.check && r.owned);\n            const response = active.length === 1 ? active[0] : null;\n            const resources = response ? owned.resources.filter(r => r.name === response.url && r.startTime >= (owned.selectedAt ?? 0)) : [];\n            const resource = resources.length === 1 ? resources[0] : null;\n            const completion = resource && resource.responseEnd > resource.startTime ? resource.responseEnd : null;\n            const interference = owned.issue || owned.requests.some(r => r.check && !r.owned && r.complete && owned.selectedAt !== null)\n                || (owned.selectedAt !== null && owned.resources.some(r => r.startTime < (owned.selectedAt ?? 0) && r.responseEnd >= (completion ?? owned.selectedAt ?? 0)))\n                || (owned.selectedAt !== null && owned.resources.filter(r => r.startTime >= (owned.selectedAt ?? 0)).length !== active.length)\n                || resources.length > 1;\n            const snapshot = { requestCount: active.length, pending: active.filter(r => !r.complete).length, interference,\n                ...(response ? { response: { requestId: response.id, responseRequestId: response.id, method: response.method, url: response.responseUrl || response.url, status: response.status, complete: response.complete && completion !== null, body: response.body } } : {}),\n                ...(completion !== null ? { tables: tables(completion) } : {}), ...(owned.summary && owned.summaryAt > (owned.selectedAt ?? 0) ? { summary: owned.summary } : {}) };\n            return snapshot;\n        };\n        try {\n            if (!native(originals.fetch) || !native(originals.open) || !native(originals.send) || typeof PerformanceObserver !== 'function')\n                throw new Error('capture-unsupported');\n            globalThis.fetch = wrappedFetch;\n            globalThis.XMLHttpRequest.prototype.open = wrappedOpen;\n            globalThis.XMLHttpRequest.prototype.send = wrappedSend;\n            owned.observer = new MutationObserver(records => {\n                if (owned.closed || owned.selectedAt === null)\n                    return;\n                for (const record of records) {\n                    const element = record.target.nodeType === 1 ? record.target : record.target.parentElement;\n                    const table = element?.closest('.el-table');\n                    const region = element?.closest('tbody,.el-table__empty-block');\n                    if (table && region) {\n                        const key = classify(table);\n                        if (key) {\n                            owned[key] = performance.now();\n                            owned.version++;\n                        }\n                    }\n                    for (const added of record.addedNodes) {\n                        if (added.nodeType !== 1)\n                            continue;\n                        const addedElement = added;\n                        for (const candidate of [addedElement, ...addedElement.querySelectorAll('.el-table')]) {\n                            const t = candidate.matches('.el-table') ? candidate : candidate.matches('tbody,.el-table__body-wrapper,.el-table__empty-block') ? candidate.closest('.el-table') : null;\n                            const key = t ? classify(t) : null;\n                            if (key) {\n                                owned[key] = performance.now();\n                                owned.version++;\n                            }\n                        }\n                    }\n                }\n                const selector = '.el-message,.el-message-box__message,.el-notification__content';\n                const summaryChanged = records.some(record => { const el = record.target.nodeType === 1 ? record.target : record.target.parentElement; return el?.closest(selector) || Array.from(record.addedNodes).some(node => node.nodeType === 1 && (node.matches(selector) || node.querySelector(selector))); });\n                if (summaryChanged) {\n                    const current = summary();\n                    if (current) {\n                        owned.summary = current;\n                        owned.summaryAt = performance.now();\n                    }\n                }\n            });\n            owned.observer.observe(document.documentElement, { subtree: true, childList: true, characterData: true });\n            owned.resourceObserver = new PerformanceObserver(list => { if (owned.closed)\n                return; for (const entry of list.getEntries()) {\n                if (checkPath(entry.name)) {\n                    if (owned.resources.length >= 1000)\n                        owned.issue = true;\n                    else\n                        owned.resources.push({ name: entry.name, startTime: entry.startTime, responseEnd: entry.responseEnd });\n                }\n            } });\n            owned.resourceObserver.observe({ type: 'resource', buffered: true });\n            owned.coverage = true;\n        }\n        catch {\n            owned.coverage = false;\n            owned.issue = true;\n            owned.dispose();\n        }\n        if (!owned.closed)\n            owned.timer = setTimeout(() => { owned.cache = owned.snapshot(); owned.expired = true; owned.dispose(); }, input.windowMs);\n    }\n    if (state.documentToken !== documentToken())\n        return refusal('stale_observation', 'the import document changed');\n    if (input.mode === 'set_file') {\n        if (state.closed || !state.coverage || state.issue || state.fileGrantId !== null)\n            return refusal('not_operable', 'the import window is unavailable or already consumed');\n        if (!state.hooksIntact())\n            return refusal('not_operable', 'the observation hook changed');\n        if (input.target.documentToken !== documentToken())\n            return refusal('stale_observation', 'the file target document changed');\n        const target = elementOf(input.target.elementRef);\n        const container = target?.closest('.el-upload');\n        const candidates = container ? Array.from(container.querySelectorAll('input.el-upload__input[type=\"file\"]')) : [];\n        const all = Array.from(document.querySelectorAll('input.el-upload__input[type=\"file\"]'));\n        const file = input.file;\n        const active = Array.from(document.querySelectorAll('[role=\"tab\"],.el-tabs__item')).filter(el => el.classList.contains('is-active') || el.getAttribute('aria-selected') === 'true');\n        if (!target || !operable(target) || textOf(target).replace(/\\s/g, '') !== knowledge.uploadLabel || candidates.length !== 1 || all.length !== 1 || candidates[0] !== all[0]\n            || candidates[0].disabled || !active.some(el => textOf(el).replace(/\\s/g, '') === tabs[file.kind]) || active.some(el => Object.values(tabs).includes(textOf(el).replace(/\\s/g, '')) && textOf(el).replace(/\\s/g, '') !== tabs[file.kind]))\n            return refusal('not_operable', 'the unique file input or active business tab is not proven');\n        const unitIds = new Set();\n        const legalIds = new Set();\n        const record = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);\n        for (const text of state.unitBodies) {\n            try {\n                const body = JSON.parse(text);\n                if (!record(body) || !record(body.map) || !Array.isArray(body.map.data))\n                    continue;\n                for (const row of body.map.data) {\n                    if (!record(row))\n                        continue;\n                    for (const scope of [row, row.unitDTO, row.unitExtensionDTO, ...(Array.isArray(row.unitInsuranceDTOList) ? row.unitInsuranceDTOList : [])]) {\n                        if (!record(scope))\n                            continue;\n                        if (typeof scope.unitId === 'string')\n                            unitIds.add(scope.unitId.trim().toUpperCase());\n                        for (const key of ['socialCreditCode', 'unifiedSocialCreditCode', 'uscc']) {\n                            const value = scope[key];\n                            if (typeof value === 'string')\n                                legalIds.add(value.trim().toUpperCase());\n                        }\n                    }\n                }\n            }\n            catch {\n                return refusal('not_operable', 'the unit observation is unreadable');\n            }\n        }\n        if (state.unitPending !== 0 || unitIds.size === 0 || legalIds.size === 0 || [...unitIds].some(id => id !== file.expectedIdentity.unitId) || [...legalIds].some(id => id !== file.expectedIdentity.legalIdentity))\n            return refusal('not_operable', 'both current identity anchors must match before selection');\n        const node = candidates[0], selectedState = state;\n        return materialize(node, file, { mime: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', digest: false, inputComposed: true, changeComposed: true,\n            recheck: () => !node.isConnected || elementOf(input.target.elementRef) !== target || document.querySelectorAll('input.el-upload__input[type=\"file\"]').length !== 1 || registry().importState !== selectedState || selectedState.closed ? refusal('revoked', 'file authorization changed before selection') : undefined,\n            beforeAssign: () => {\n                selectedState.fileGrantId = file.fileGrantId;\n                selectedState.selectedNode = node;\n                selectedState.selectedAt = performance.now();\n                selectedState.acceptedChange = -1;\n                selectedState.rejectedChange = -1;\n                selectedState.summary = null;\n                selectedState.summaryAt = -1;\n                if (selectedState.timer !== null)\n                    clearTimeout(selectedState.timer);\n                selectedState.timer = setTimeout(() => { selectedState.cache = selectedState.snapshot(); selectedState.expired = true; selectedState.dispose(); }, input.windowMs);\n            } });\n    }\n    const collected = state.snapshot();\n    if (!state.closed && collected.response?.complete && collected.tables?.fresh && collected.tables?.complete && collected.summary) {\n        state.cache = collected;\n        state.dispose();\n    }\n    const evidence = { unitBodies: state.unitBodies, unitPending: state.unitPending, coverage: state.coverage, closed: state.closed, expired: state.expired, cleanupFailed: state.cleanupFailed, fileGrantId: state.fileGrantId, facts: collected };\n    return { ok: true, value: { documentToken: documentToken(), privateImport: evidence } };\n}";

// ---- src/pagecode.ts ----
/** Fixed program builders serialize only JSON arguments into compiled TypeScript functions. */

const SENSITIVE_QUERY_NAMES = Object.freeze([
    'token', 'access_token', 'id_token', 'refresh_token', 'code', 'key', 'api_key',
    'secret', 'client_secret', 'password', 'passwd', 'pwd', 'session', 'sessionid',
    'auth', 'authorization', 'sig', 'signature', 'credential', 'otp',
]);
/** @returns Shared runtime initialization for fixed program consumers. */
function prelude() { return `const runtime=(${PAGE_RUNTIME_SOURCE})();const {REGISTRY,SENSITIVE_QUERY,registry,mintToken,mintRef,elementOf,visible,operable,isPasswordField,isHiddenField,tagOf,roleOf,labelOf,textOf,valueOf,stateOf,describe,safeUrl,documentToken}=runtime;`; }
/** @returns Identity program for the current document. */
function identityProgram() { return `(function(){${prelude()}return (${PAGE_IDENTITY_SOURCE})(runtime);})()`; }
/** @param maxChars - text budget. @param maxNodes - node budget. @returns Bounded observation program. */
function observeProgram(maxChars, maxNodes, options) { return `(function(){${prelude()}return (${PAGE_OBSERVE_SOURCE})(runtime,${JSON.stringify(maxChars)},${JSON.stringify(maxNodes)},${JSON.stringify(options ?? {})});})()`; }
/** @param query - validated locator. @param limit - maximum returned matches. @returns Fixed locator program. */
function findProgram(query, limit) { return `(function(){${prelude()}return (${PAGE_FIND_SOURCE})(runtime,${JSON.stringify(query)},${JSON.stringify(limit)});})()`; }
/** @param input - validated page action and reference. @returns One fixed action without retries. */
function actProgram(input) { return `(function(){${prelude()}return (${PAGE_ACTION_SOURCE})(runtime,${JSON.stringify(input)},(${PAGE_POLICY_SOURCE}),(${PAGE_FILE_SOURCE}));})()`; }
/** @param input - validated document condition and relative timeout. @returns Fixed DOM wait program. */
function waitProgram(input) { return `(function(){${prelude()}return (${PAGE_WAIT_SOURCE})(runtime,${JSON.stringify(input)});})()`; }
/**
 * Redact a URL for display and logging.
 *
 * Query parameter values whose names look sensitive are replaced; user
 * information never survives.
 * @param {string} raw - URL as reported by the page.
 * @returns {string} redacted URL, or a placeholder when it cannot be parsed.
 */
function redactUrl(raw) {
    try {
        const url = new URL(raw);
        for (const name of [...url.searchParams.keys()]) {
            if (SENSITIVE_QUERY_NAMES.includes(name.toLowerCase()))
                url.searchParams.set(name, '[redacted]');
        }
        url.username = '';
        url.password = '';
        return url.href;
    }
    catch {
        return '[invalid-url]';
    }
}
/**
 * Whether a URL query carries a value this plugin must not echo.
 * @param {string} raw - URL.
 * @returns {boolean} true when at least one sensitive parameter is present.
 */
function hasSensitiveQuery(raw) {
    try {
        const url = new URL(raw);
        return [...url.searchParams.keys()].some(name => SENSITIVE_QUERY_NAMES.includes(name.toLowerCase()));
    }
    catch {
        return false;
    }
}

// ---- src/import-rules.ts ----
/** Beijing import facts and pure judgments, independent of navigation and I/O. */
// Code-owned safety policy; local definitions cannot override these values.
const IMPORT_ORIGIN = 'https://fuwu.rsj.beijing.gov.cn';
const IMPORT_DATA = Object.freeze({
    "checkPaths": {
        "add": "/zhrs/api4/ggfw-server-yltc/CommonBusiness/ThreeInOneExcelCheck",
        "modify": "/zhrs/api4/ggfw-server-yltc/CommonBusiness/ThreeInOneModifyExcelCheck",
        "reduce": "/zhrs/api4/ggfw-server-yltc/CommonBusiness/ThreeInOneExcelCheck"
    },
    "unitPathSuffixes": [
        "/unitsearch/queryunitinfo",
        "/unitinfo/unitinfoshareddataquery"
    ],
    "readNavigationLabels": [
        "在职职工管理",
        "（增减员）",
        "批量导入",
        "单位信息",
        "单位信息变更",
        "返回工作台"
    ],
    "resultTabs": [
        "信息录入成功",
        "信息录入失败"
    ],
    "uploadLabel": "上传申报信息",
    "successHeader": "电子劳动合同",
    "failureHeader": "失败原因",
    "excludedHeader": "员工类型",
    "nameHeader": "姓名",
    "identityHeaders": [
        "证件号码",
        "证件号",
        "社会保障号码",
        "社会保障号",
        "身份证号码",
        "身份证号"
    ],
    "dismissLabels": [
        "确定",
        "关闭",
        "Close"
    ],
    "stopBoundary": "import_confirmed"
});
const FILE_LIMIT = 10 * 1024 * 1024;
const BODY_LIMIT = 200_000;
const IMPORT_TABS = Object.freeze({ "add": "批量增员", "modify": "批量修改", "reduce": "批量减员" });
const IMPORT_PATHS = Object.freeze(IMPORT_DATA.checkPaths);
/** @param {unknown} value - JSON candidate. @returns {value is Record<string, unknown>} plain object. */
function record(value) { return value !== null && typeof value === 'object' && !Array.isArray(value); }
/** @param {string} value - identity token. @returns {string} normalized token. */
function identityToken(value) { return value.normalize('NFKC').trim().replace(/^\[|\]$/g, '').replace(/\s/g, '').toUpperCase(); }
/** @param {unknown} raw - user-entered scope. @returns {ImportScope} validated independent scope. */
function importScope(raw) {
    if (!record(raw) || Object.keys(raw).some(key => !['kind', 'unitId', 'legalIdentity', 'firstRow', 'lastRow'].includes(key)))
        throw new Error('import-scope-invalid');
    if (raw.kind !== 'add' && raw.kind !== 'modify' && raw.kind !== 'reduce')
        throw new Error('import-kind-invalid');
    if (typeof raw.unitId !== 'string' || !/^[A-Za-z0-9-]{1,64}$/.test(raw.unitId) || /^pending/i.test(raw.unitId))
        throw new Error('import-unit-unenforceable');
    if (typeof raw.legalIdentity !== 'string' || !/^[A-Za-z0-9]{18}$/.test(raw.legalIdentity))
        throw new Error('import-legal-identity-invalid');
    if (typeof raw.firstRow !== 'number' || typeof raw.lastRow !== 'number' || !Number.isSafeInteger(raw.firstRow) || !Number.isSafeInteger(raw.lastRow)
        || raw.firstRow < 2 || raw.lastRow < raw.firstRow || raw.lastRow > 1_048_576)
        throw new Error('import-row-range-invalid');
    return Object.freeze({ kind: raw.kind, unitId: identityToken(raw.unitId), legalIdentity: identityToken(raw.legalIdentity), firstRow: raw.firstRow, lastRow: raw.lastRow });
}
/** @param {unknown} raw - own unit-info response. @returns {Identity} private typed anchors. */
function extractIdentity(raw) {
    const unitIds = new Set();
    const legalIdentities = new Set();
    if (!record(raw) || !record(raw.map) || !Array.isArray(raw.map.data))
        return { unitIds: [], legalIdentities: [] };
    for (const row of raw.map.data) {
        if (!record(row))
            continue;
        const scopes = [row, row.unitDTO, row.unitExtensionDTO, ...(Array.isArray(row.unitInsuranceDTOList) ? row.unitInsuranceDTOList : [])];
        for (const scope of scopes) {
            if (!record(scope))
                continue;
            if (typeof scope.unitId === 'string' && scope.unitId.trim() && scope.unitId.length <= 64)
                unitIds.add(identityToken(scope.unitId));
            for (const key of ['socialCreditCode', 'unifiedSocialCreditCode', 'uscc']) {
                if (typeof scope[key] === 'string' && /^[A-Za-z0-9]{18}$/.test(scope[key]))
                    legalIdentities.add(identityToken(scope[key]));
            }
        }
    }
    return { unitIds: [...unitIds], legalIdentities: [...legalIdentities] };
}
/** @param {Identity} actual - observed anchors. @param {ImportScope} expected - scope. @returns {string} verified, mismatch or unverified. */
function judgeIdentity(actual, expected) {
    if (actual.unitIds.some(value => identityToken(value) !== expected.unitId) || actual.legalIdentities.some(value => identityToken(value) !== expected.legalIdentity))
        return 'mismatch';
    return actual.unitIds.length > 0 && actual.legalIdentities.length > 0 ? 'verified' : 'unverified';
}
/** @param {Person[]} people - private rows. @returns {Set<string> | undefined} unique complete personnel keys. */
function personKeys(people) {
    const keys = new Set();
    const certificates = new Set();
    for (const row of people) {
        if (!row || typeof row.name !== 'string' || !row.name.trim() || typeof row.certificateNumber !== 'string' || !/^\d{17}[\dX]$/.test(row.certificateNumber))
            return undefined;
        const key = JSON.stringify([row.name.trim(), row.certificateNumber]);
        if (keys.has(key) || certificates.has(row.certificateNumber))
            return undefined;
        keys.add(key);
        certificates.add(row.certificateNumber);
    }
    return keys;
}
/** @param {ImportScope} scope - approved scope. @param {Person[]} input - fixed file rows. @param {ImportFacts} facts - same-run observations. @returns {{ verdict: string, reason: string, serverAcceptance: string, rowValidation: string, importBatch: string, counts?: { planned: number, accepted: number, rejected: number } }} safe judgment. */
function judgeImport(scope, input, facts) {
    /** @param {string} reason - finite reason. @param {string} [verdict] - judgment. @returns {ReturnType<typeof judgeImport>} verdict. */
    const fail = (reason, verdict = 'unknown') => ({ verdict, reason, serverAcceptance: verdict === 'rejected' ? 'violated' : 'unknown', rowValidation: 'unknown', importBatch: verdict === 'rejected' ? 'violated' : 'unknown' });
    const response = facts.response;
    if (facts.interference || facts.requestCount !== 1 || facts.pending !== 0 || !response || response.requestId !== response.responseRequestId)
        return fail('request-not-uniquely-owned');
    let url;
    try {
        url = new URL(response.url);
    }
    catch {
        return fail('endpoint-invalid');
    }
    if (url.origin !== IMPORT_ORIGIN || url.pathname !== IMPORT_PATHS[scope.kind] || response.method !== 'POST')
        return fail('endpoint-kind-mismatch');
    if (!response.complete || response.body.length >= BODY_LIMIT || response.status < 200 || response.status >= 300)
        return fail('response-incomplete');
    let body;
    try {
        body = JSON.parse(response.body);
    }
    catch {
        return fail('response-not-json');
    }
    if (!record(body) || (typeof body.appcode !== 'string' && typeof body.appcode !== 'number'))
        return fail('envelope-invalid');
    if (String(body.appcode) !== '0')
        return fail('server-rejected', 'rejected');
    if (!record(body.map) || !Array.isArray(body.map.data) || body.map.data.length === 0 || body.map.data.length > 10_000)
        return fail('rows-incomplete');
    const accepted = [];
    const rejected = [];
    for (const row of body.map.data) {
        if (!record(row) || typeof row.name !== 'string' || row.name.length > 256 || typeof row.certificateNumber !== 'string'
            || typeof row.errorMessage !== 'string' || row.errorMessage.length > 4000)
            return fail('row-invalid');
        if (row.validateStatus != null && !['string', 'number'].includes(typeof row.validateStatus))
            return fail('row-status-invalid');
        if (row.validateStatus != null && (String(row.validateStatus).trim().length === 0 || String(row.validateStatus).length > 64))
            return fail('row-status-invalid');
        if (String(row.validateStatus).trim() === '0' && !row.errorMessage.trim())
            return fail('row-status-contradiction', 'rejected');
        const person = { name: row.name.trim(), certificateNumber: row.certificateNumber.trim().toUpperCase() };
        (row.errorMessage.trim() ? rejected : accepted).push(person);
    }
    if (!personKeys([...accepted, ...rejected]))
        return fail('duplicate-or-invalid-personnel', 'rejected');
    if (rejected.length)
        return { ...fail('row-rejected', 'rejected'), serverAcceptance: 'satisfied', rowValidation: 'violated', counts: { planned: input.length, accepted: accepted.length, rejected: rejected.length } };
    const tables = facts.tables;
    const summary = facts.summary;
    if (!tables?.complete || !tables.fresh || !summary)
        return { ...fail('result-not-fresh-complete'), serverAcceptance: 'satisfied' };
    const sets = [personKeys(input), personKeys(accepted), personKeys(tables.accepted)];
    if (sets.some(set => !set || set.size !== input.length) || sets.some(set => set && [...set].some(key => !sets[0]?.has(key)))
        || tables.rejected.length !== 0 || summary.failure !== 0 || summary.success !== input.length || summary.total !== input.length
        || input.length !== scope.lastRow - scope.firstRow + 1)
        return { ...fail('input-result-conflict'), serverAcceptance: 'satisfied' };
    return { verdict: 'import_confirmed', reason: 'fresh-complete-matching', serverAcceptance: 'satisfied', rowValidation: 'satisfied', importBatch: 'satisfied', counts: { planned: input.length, accepted: accepted.length, rejected: 0 } };
}

// ---- src/import-page.ts ----
/** Fixed passive observer and one-file assignment compiled from TypeScript. */


/** @param input - validated owner, mode and relative lifetime. @returns Self-contained passive observation program. */
function importProgram(input) {
    const config = { origin: IMPORT_ORIGIN, paths: IMPORT_PATHS, tabs: IMPORT_TABS, knowledge: IMPORT_DATA, limit: BODY_LIMIT };
    return `(function(){const runtime=(${PAGE_RUNTIME_SOURCE})();return (${PASSIVE_IMPORT_SOURCE})(runtime,${JSON.stringify(input)},${JSON.stringify(config)},(${PAGE_FILE_SOURCE}));})()`;
}

// ---- src/client-runtime.ts ----
/** Plugin-owned browser transport. The optional panel only observes this runtime. */






const ROUTES = Object.freeze({ hello: '/api/browser-flow/hello', poll: '/api/browser-flow/poll', result: '/api/browser-flow/result', invalidate: '/api/browser-flow/invalidate', task: '/api/browser-flow/task', files: '/api/browser-flow/files', status: '/api/browser-flow/status' });
const POLL_INTERVAL_MS = 700;
const PAGE_CODE = Object.freeze({
    identity: identityProgram(),
    import: input => importProgram(input),
    observe: (maxChars, maxNodes, options) => observeProgram(maxChars, maxNodes, options),
    find: (query, limit) => findProgram(query, limit),
    act: input => actProgram(input),
    wait: input => waitProgram(input),
});
const CORE = Object.freeze({ WEBVIEW_SELECTOR, programFor, identityOf, classifyResult, classifyThrow, hostSupportsPageControl });
function untilAborted(work, signal) {
    if (!signal)
        return work;
    return new Promise((resolve, reject) => {
        const abort = () => reject(signal.reason);
        signal.addEventListener('abort', abort, { once: true });
        if (signal.aborted)
            abort();
        work.then(resolve, reject).finally(() => signal.removeEventListener('abort', abort));
    });
}
/** No timers, network requests or DOM changes occur until the owning plugin starts it. */
function createBrowserRuntime(options = {}) {
    const core = options.core ?? CORE, pageCode = options.pageCode ?? PAGE_CODE, now = options.now ?? (() => performance.now());
    const supported = () => core.hostSupportsPageControl(options.carrier ?? globalThis.dshDesktop);
    const sessions = new Map(), probing = new WeakSet();
    const elements = options.elements ?? (() => typeof document === 'undefined' ? [] : [...document.querySelectorAll(core.WEBVIEW_SELECTOR)]);
    // Only unconfirmed stops survive removal of a Session's DOM and transport.
    const retiredStops = new Map();
    let running = false, suspended = false, lifecycle = 0, timer;
    const scopeKey = (scope) => JSON.stringify([scope.profileId, scope.taskId, scope.ownerSessionId, scope.scopeRevision, scope.runId, scope.workflowRef]);
    const runtimeError = (code, message) => ({ ok: false, error: { code, message } });
    const current = (row, life, generation) => running && !suspended && lifecycle === life && row.generation === generation && sessions.get(row.view.sessionId) === row;
    const isStopped = (row, scope) => row.stoppedRuns.has(scopeKey(scope));
    const publish = (row, patch = {}) => {
        row.view = { ...row.view, ...patch };
        for (const listener of row.listeners)
            listener(row.view);
    };
    const rowFor = (sessionId) => {
        let row = sessions.get(sessionId);
        if (!row) {
            const bytes = new Uint8Array(16);
            if (globalThis.crypto?.getRandomValues)
                globalThis.crypto.getRandomValues(bytes);
            else
                for (let i = 0; i < bytes.length; i++)
                    bytes[i] = Math.floor(Math.random() * 256);
            row = { instanceId: Array.from(bytes, b => b.toString(16).padStart(2, '0')).join(''), generation: 1,
                view: { sessionId, supported: supported(), connected: false, liveAgent: false, pages: [], definitions: [], stopped: false },
                listeners: new Set(), stoppedRuns: retiredStops.get(sessionId) ?? new Set(), operations: 0, revising: false, announced: false, controller: new AbortController(), lostConnection: false, mutationVersion: 0 };
            retiredStops.delete(sessionId);
            sessions.set(sessionId, row);
        }
        return row;
    };
    const wire = async (route, body, signal) => {
        const envelope = { protocolVersion: PROTOCOL_VERSION, ...body };
        if (options.transport)
            return decodePanelReply(await untilAborted(options.transport(route, envelope), signal));
        const response = await fetch(route, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(envelope), credentials: 'same-origin', keepalive: route === ROUTES.hello, signal });
        try {
            return decodePanelReply(await response.json());
        }
        catch {
            return runtimeError('protocol_violation', `Host answered ${String(response.status)} without valid JSON`);
        }
    };
    const identityEnvelope = (row) => ({ instanceId: row.instanceId, connectionGeneration: row.generation, sessionId: row.view.sessionId });
    const elementFor = (row, lease, partition) => {
        const matches = elements().filter(element => {
            const id = core.identityOf(element);
            return id.sessionId === row.view.sessionId && id.lease === lease && (partition === undefined || id.partition === partition);
        });
        return matches.length === 1 ? matches[0] : undefined;
    };
    const disposeObserver = (row, binding) => {
        if (!binding?.importOwner || !pageCode.import || !binding.element.isConnected)
            return;
        const life = lifecycle;
        const report = (failed) => {
            if (!failed || lifecycle !== life || !row.view.task || !sameRunScope(row.view.task.task, binding.task))
                return;
            publish(row, { cleanupError: { code: 'observer_cleanup_failed', message: 'Page observer cleanup is unconfirmed; the task cannot be treated as fully verified.' } });
        };
        try {
            void binding.element.executeJavaScript(pageCode.import({ mode: 'dispose', owner: binding.importOwner }), false).then(value => {
                report(!isRecord(value) || value.ok !== true || !isRecord(value.value) || value.value.cleanupFailed === true);
            }, () => report(true));
        }
        catch {
            report(true);
        }
    };
    const clearBinding = (row) => {
        disposeObserver(row, row.bound);
        row.bound = undefined;
        publish(row, { binding: undefined });
    };
    const invalidate = async (row, binding, live, event) => {
        if (row.bound === binding)
            clearBinding(row);
        try {
            await wire(ROUTES.invalidate, { ...identityEnvelope(row), lease: binding.lease, event: event ?? navigationEvent(binding.url, live?.url), ...(live ? { documentToken: live.documentToken } : {}) });
        }
        catch { /* Reconnection fences an unavailable transport. */ }
    };
    const pageGroups = () => {
        const groups = new Map();
        if (supported())
            for (const element of elements()) {
                const id = core.identityOf(element);
                if (!element.isConnected || !id.lease || !id.sessionId || id.sessionId.length > 200)
                    continue;
                const group = groups.get(id.sessionId);
                if (group)
                    group.push(element);
                else
                    groups.set(id.sessionId, [element]);
            }
        return groups;
    };
    const discover = async (row, guests, life, generation) => {
        const pages = [];
        for (const element of guests) {
            if (!current(row, life, generation))
                break;
            const identity = core.identityOf(element);
            if (!element.isConnected || identity.sessionId !== row.view.sessionId || !identity.lease)
                continue;
            let probe;
            if (probing.has(element))
                continue;
            probing.add(element);
            try {
                const read = element.executeJavaScript(pageCode.identity, false).finally(() => probing.delete(element));
                probe = await untilAborted(read, AbortSignal.any([row.controller.signal, AbortSignal.timeout(POLL_INTERVAL_MS)]));
            }
            catch {
                continue;
            }
            if (!current(row, life, generation))
                break;
            if (!isRecord(probe) || probe.ok !== true || !isRecord(probe.value) || typeof probe.value.url !== 'string' || typeof probe.value.title !== 'string' || typeof probe.value.documentToken !== 'string')
                continue;
            if (!probe.value.url || probe.value.url.length > 4000 || !probe.value.documentToken || probe.value.documentToken.length > 200)
                continue;
            const after = core.identityOf(element);
            if (!element.isConnected || after.sessionId !== identity.sessionId || after.lease !== identity.lease || after.partition !== identity.partition)
                continue;
            if (pages.length >= 200)
                break;
            pages.push({ ...identity, url: probe.value.url, title: probe.value.title.slice(0, 4000), documentToken: probe.value.documentToken });
        }
        return pages;
    };
    const adoptBinding = (row, binding) => {
        if (!binding || isStopped(row, binding.task) || binding.task.ownerSessionId !== row.view.sessionId || binding.connectionGeneration !== row.generation || !row.view.task || !sameRunScope(binding.task, row.view.task.task) || ['cancelled', 'completed', 'handed_off', 'read_only'].includes(row.view.task.state)) {
            if (row.bound)
                clearBinding(row);
            return;
        }
        const element = elementFor(row, binding.lease, binding.partition);
        const page = row.view.pages.find(p => p.lease === binding.lease && p.partition === binding.partition && p.documentToken === binding.documentToken);
        if (!element || !page || !element.isConnected) {
            if (row.bound)
                clearBinding(row);
            return;
        }
        const held = row.bound;
        if (held && held.controlLeaseId === binding.controlLeaseId && held.connectionGeneration === binding.connectionGeneration && held.epoch === binding.epoch && held.documentToken === binding.documentToken && held.element === element && sameRunScope(held.task, binding.task)) {
            // nextSequence is captured before the Host takes this batch. Never reset a consumed sequence.
            held.origins = binding.origins;
            held.pagePolicy = binding.pagePolicy;
        }
        else {
            disposeObserver(row, held);
            row.bound = { ...binding, origins: [...binding.origins], element, url: page.url, expectedSequence: binding.nextSequence };
        }
        publish(row, { binding: { ...binding }, stopped: false });
    };
    const execute = async (row, command, batchReceivedAt, life) => {
        const binding = row.bound;
        if (isStopped(row, command.task))
            return { outcome: 'failed', error: { code: 'stopped_locally', message: 'Dispatch is paused for this run. Retry stopping the task or hand it off.' } };
        if (!binding)
            return { outcome: 'failed', error: { code: 'page_unavailable', message: 'this Session has no current page binding' } };
        const rejected = refuseCommand(command, binding, row.generation);
        if (rejected)
            return rejected;
        binding.expectedSequence += 1;
        const parsed = validateCommand({ ...command, kind: 'command' });
        if (!parsed.ok)
            return { outcome: 'failed', error: { code: 'protocol_violation', message: parsed.reason } };
        const stillCurrent = () => current(row, life, command.connectionGeneration) && row.bound === binding && !isStopped(row, command.task) && command.epoch === binding.epoch && binding.element.isConnected && elementFor(row, binding.lease, binding.partition) === binding.element;
        const element = elementFor(row, binding.lease, binding.partition);
        if (element !== binding.element || !element?.isConnected) {
            await invalidate(row, binding, undefined, 'page_replaced');
            return { outcome: 'failed', error: { code: 'page_replaced', message: 'the page was replaced; observe the current page again' } };
        }
        const remaining = () => typeof command.budgetMs === 'number' ? command.budgetMs - (now() - batchReceivedAt) : undefined;
        if ((remaining() ?? 1) <= 0)
            return { outcome: 'dropped', error: { code: 'deadline_exceeded', message: 'the command expired before execution' } };
        let live;
        const commandSignal = AbortSignal.any([row.controller.signal, AbortSignal.timeout(Math.max(1, Math.ceil(remaining() ?? 15_000)))]);
        try {
            live = await untilAborted(element.executeJavaScript(pageCode.identity, false), commandSignal);
        }
        catch {
            return { outcome: 'failed', error: { code: 'page_unavailable', message: 'Could not verify the document before dispatch.' } };
        }
        if (!stillCurrent())
            return { outcome: 'failed', error: { code: 'revoked', message: 'the task or page binding changed before execution' } };
        if (elementFor(row, binding.lease, binding.partition) !== element || !element.isConnected) {
            await invalidate(row, binding, undefined, 'page_replaced');
            return { outcome: 'failed', error: { code: 'page_replaced', message: 'the page was replaced; observe again' } };
        }
        if (!isRecord(live) || live.ok !== true || !isRecord(live.value) || typeof live.value.url !== 'string' || typeof live.value.documentToken !== 'string')
            return { outcome: 'failed', error: { code: 'page_unavailable', message: 'the current document could not be read' } };
        let permitted = false;
        try {
            const url = new URL(live.value.url);
            permitted = ['http:', 'https:'].includes(url.protocol) && (binding.origins.length === 0 || binding.origins.includes(url.origin));
        }
        catch { /* Invalid addresses are outside browser task scope. */ }
        const observed = { lease: binding.lease, partition: binding.partition, sessionId: row.view.sessionId, tabId: binding.tabId, url: live.value.url, title: '', documentToken: live.value.documentToken };
        if (!permitted) {
            await invalidate(row, binding, observed, 'cross_origin_navigation');
            return { outcome: 'failed', error: { code: 'task_scope_mismatch', message: 'the current page is outside the task site scope' } };
        }
        if (live.value.documentToken !== binding.documentToken) {
            await invalidate(row, binding, observed);
            return { outcome: 'failed', error: { code: 'stale_observation', message: 'the document changed; observe it again' } };
        }
        const allowance = remaining();
        if (allowance !== undefined && allowance <= 0)
            return { outcome: 'dropped', error: { code: 'deadline_exceeded', message: 'the command expired before execution' } };
        const op = allowance === undefined ? command.op : capToBudget(command.op, allowance);
        if (op.file) {
            try {
                const bytes = Uint8Array.from(atob(op.file.base64), ch => ch.charCodeAt(0));
                const digest = Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)), b => b.toString(16).padStart(2, '0')).join('');
                if (digest !== op.file.sha256)
                    return { outcome: 'failed', error: { code: 'invalid_request', message: 'file transfer hash mismatch' } };
            }
            catch {
                return { outcome: 'failed', error: { code: 'invalid_request', message: 'file transfer verification failed' } };
            }
            if (!stillCurrent())
                return { outcome: 'failed', error: { code: 'revoked', message: 'the task changed while verifying the file' } };
            if ((remaining() ?? 1) <= 0)
                return { outcome: 'dropped', error: { code: 'deadline_exceeded', message: 'the file command expired before execution' } };
        }
        if (op.importOwner)
            binding.importOwner = String(op.importOwner);
        let source;
        try {
            source = core.programFor(pageCode, op);
        }
        catch {
            return { outcome: 'failed', error: { code: 'unsupported', message: 'this page operation is unavailable' } };
        }
        if (!stillCurrent())
            return { outcome: 'failed', error: { code: 'revoked', message: 'the task stopped before page execution' } };
        try {
            return core.classifyResult(await untilAborted(element.executeJavaScript(source, op.kind === 'act'), commandSignal));
        }
        catch (error) {
            return core.classifyThrow(error);
        }
    };
    const pollSession = (row, guests) => {
        if (row.polling)
            return row.polling;
        if (!running || suspended)
            return Promise.resolve();
        const life = lifecycle;
        const work = async () => {
            if (row.lostConnection) {
                row.lostConnection = false;
                row.generation += 1;
                clearBinding(row);
            }
            const generation = row.generation, mutationVersion = row.mutationVersion;
            try {
                const pages = await discover(row, guests, life, generation);
                if (!current(row, life, generation))
                    return;
                publish(row, { pages, supported: supported() });
                const held = row.bound;
                if (held) {
                    const live = row.view.pages.find(page => page.lease === held.lease && page.partition === held.partition);
                    if (!live)
                        await invalidate(row, held, undefined, 'page_destroyed');
                    else if (elementFor(row, held.lease, held.partition) !== held.element)
                        await invalidate(row, held, live, 'page_replaced');
                    else if (live.documentToken !== held.documentToken)
                        await invalidate(row, held, live);
                }
                if (!current(row, life, generation))
                    return;
                row.announced = true;
                const reply = await wire(ROUTES.poll, { ...identityEnvelope(row), pages: row.view.pages }, row.controller.signal);
                if (!current(row, life, generation))
                    return;
                if (!reply.ok || reply.value.protocolVersion !== PROTOCOL_VERSION) {
                    row.lostConnection = !!reply.ok || reply.error.code === 'connection_stale';
                    clearBinding(row);
                    publish(row, { connected: false, liveAgent: false, error: reply.error ?? { code: 'protocol_violation', message: 'reload the matching Host and Client' } });
                    return;
                }
                const task = mutationVersion === row.mutationVersion
                    ? isTaskSummary(reply.value.task) && reply.value.task.task.ownerSessionId === row.view.sessionId ? reply.value.task : undefined
                    : row.view.task;
                const changedScope = !!row.view.task && (!task || !sameRunScope(row.view.task.task, task.task));
                let taskProposal = row.view.taskProposal, taskBinding = row.view.taskBinding;
                if (mutationVersion === row.mutationVersion) {
                    taskBinding = reply.value.taskBinding ?? (task ? 'bound' : 'absent');
                    const proposal = reply.value.taskProposal;
                    if (task || proposal?.state === 'failed' && proposal.proposalId === row.confirming?.proposal.proposalId
                        || row.confirming && reply.value.agent && reply.value.agent.instance !== row.confirming.agent)
                        row.confirming = undefined;
                    taskProposal = task ? undefined : row.confirming?.proposal ?? proposal ?? undefined;
                }
                publish(row, { task, taskProposal, taskBinding, definitions: reply.value.definitions ?? [], connected: true, liveAgent: reply.value.agent?.id === row.view.sessionId, agent: reply.value.agent ?? undefined, error: undefined, ...(changedScope ? { cleanupError: undefined } : {}), stopped: !!task && isStopped(row, task.task) });
                adoptBinding(row, reply.value.binding);
                // This Session pumps batches serially; tombstones never outlive this response.
                const dropped = new Set(reply.value.dropped ?? []);
                const batchReceivedAt = now();
                for (const command of reply.value.commands ?? []) {
                    if (!current(row, life, generation))
                        break;
                    if (dropped.has(command.id))
                        continue;
                    const outcome = await execute(row, command, batchReceivedAt, life);
                    if (!current(row, life, generation))
                        break;
                    await wire(ROUTES.result, { kind: 'result', ...identityEnvelope(row), task: command.task, id: command.id, leaseId: command.leaseId, connectionGeneration: command.connectionGeneration, epoch: command.epoch, sequence: command.sequence, ...outcome });
                }
            }
            catch (error) {
                if (current(row, life, generation)) {
                    row.lostConnection = true;
                    clearBinding(row);
                    publish(row, { connected: false, liveAgent: false, error: { code: 'connection_lost', message: error instanceof Error ? error.message : 'the Host connection is unavailable' } });
                }
            }
        };
        const pending = work().finally(() => { if (row.polling === pending)
            row.polling = undefined; });
        row.polling = pending;
        return pending;
    };
    const disconnect = (row) => {
        if (row.announced) {
            // Retire the Host inventory as well as its binding. An older poll arriving
            // late cannot re-advertise a Guest after this connection generation.
            row.generation += 1;
            row.announced = false;
            void wire(ROUTES.hello, { kind: 'hello', sessionId: row.view.sessionId, connectionGeneration: row.generation,
                panel: { instanceId: row.instanceId, pages: [] } }).catch(() => { });
        }
        row.controller.abort();
        clearBinding(row);
        row.polling = undefined;
        row.lostConnection = true;
        publish(row, { connected: false, liveAgent: false });
    };
    const schedule = () => {
        const groups = pageGroups(), work = [];
        for (const id of groups.keys())
            rowFor(id);
        for (const [id, row] of sessions) {
            if (groups.has(id) || row.listeners.size || row.operations) {
                work.push(pollSession(row, groups.get(id) ?? []));
            }
            else {
                const task = row.view.task;
                if (!task && row.stoppedRuns.size)
                    retiredStops.set(id, row.stoppedRuns);
                if (task && isStopped(row, task.task) && !['cancelled', 'handed_off', 'completed'].includes(task.state)) {
                    retiredStops.set(id, new Set([scopeKey(task.task)]));
                }
                sessions.delete(id);
                disconnect(row);
            }
        }
        return work;
    };
    const refresh = async () => { if (running)
        await Promise.all(schedule()); };
    const ensureSession = async (sessionId) => {
        if (!running)
            return;
        const row = rowFor(sessionId);
        row.operations += 1;
        try {
            await pollSession(row, pageGroups().get(sessionId) ?? []);
        }
        finally {
            row.operations -= 1;
        }
    };
    const operate = async (row, route, operation, fields) => {
        const sessionId = row.view.sessionId, life = lifecycle;
        const mutationVersion = route === ROUTES.task ? ++row.mutationVersion : row.mutationVersion;
        const scope = row.view.task?.task;
        const revisionPause = operation === 'revise' && scope && !isStopped(row, scope) ? scope : undefined;
        if (route === ROUTES.task && ['cancel', 'finish', 'revise'].includes(operation)) {
            if (scope)
                row.stoppedRuns.add(scopeKey(scope));
            clearBinding(row);
            publish(row, { stopped: true });
        }
        if (!running || suspended)
            return runtimeError('connection_stale', 'Browser Flow is not enabled');
        // A stop acts locally before waiting for network or an in-flight page attempt.
        const deadline = AbortSignal.any([row.controller.signal, AbortSignal.timeout(15_000)]);
        const generation = row.generation;
        if (mutationVersion !== row.mutationVersion)
            return runtimeError('connection_stale', 'a newer task operation superseded this request');
        try {
            const body = { ...identityEnvelope(row), ...(route === ROUTES.task ? { taskOperation: operation } : { fileOperation: operation }), ...fields };
            let reply = await wire(route, body, deadline);
            if (!reply.ok && reply.error.code === 'connection_stale' && !row.view.connected && current(row, life, generation)) {
                const registered = await wire(ROUTES.hello, { kind: 'hello', ...identityEnvelope(row), panel: { instanceId: row.instanceId, pages: [] } }, deadline);
                if (!registered.ok)
                    return registered;
                row.announced = true;
                if (!current(row, life, generation) || mutationVersion !== row.mutationVersion)
                    return runtimeError('connection_stale', 'the task connection changed');
                reply = await wire(route, body, deadline);
            }
            if (!current(row, life, generation))
                return runtimeError('connection_stale', 'the Session connection changed during this operation');
            if (!reply.ok && revisionPause && mutationVersion === row.mutationVersion
                && ['invalid_request', 'task_busy', 'awaiting_user', 'task_write_blocked', 'task_read_only', 'task_scope_mismatch'].includes(reply.error.code)) {
                const confirmed = await wire(ROUTES.task, { ...identityEnvelope(row), taskOperation: 'open', task: revisionPause }, deadline);
                if (current(row, life, generation) && mutationVersion === row.mutationVersion && confirmed.ok && isTaskSummary(confirmed.value)
                    && sameRunScope(confirmed.value.task, revisionPause) && ['active', 'awaiting_user', 'write_blocked'].includes(confirmed.value.state)) {
                    row.mutationVersion += 1;
                    row.stoppedRuns.delete(scopeKey(revisionPause));
                    publish(row, { task: confirmed.value, stopped: false });
                }
            }
            if (reply.ok && (operation === 'check-proposal' || operation === 'edit-proposal') && mutationVersion === row.mutationVersion && reply.value.taskBinding === 'absent') {
                row.mutationVersion += 1;
                row.confirming = undefined;
                publish(row, { taskProposal: reply.value.taskProposal ?? undefined, taskBinding: 'absent' });
            }
            if (reply.ok && mutationVersion === row.mutationVersion && isTaskSummary(reply.value) && reply.value.task.ownerSessionId === sessionId) {
                row.mutationVersion += 1;
                const changedScope = !!row.view.task && !sameRunScope(row.view.task.task, reply.value.task);
                row.confirming = undefined;
                publish(row, { task: reply.value, taskBinding: 'bound', taskProposal: undefined, ...(changedScope ? { cleanupError: undefined } : {}), stopped: isStopped(row, reply.value.task) });
            }
            if (reply.ok && route === ROUTES.files) {
                if (mutationVersion === row.mutationVersion && reply.value.binding)
                    adoptBinding(row, reply.value.binding);
                void ensureSession(sessionId);
            }
            return reply;
        }
        catch {
            return runtimeError('connection_lost', 'the Host connection is unavailable');
        }
    };
    const request = async (sessionId, route, operation, fields) => {
        const row = rowFor(sessionId);
        const confirming = route === ROUTES.task && operation === 'create' && typeof fields.proposalId === 'string';
        if (route === ROUTES.task && row.confirming && (operation === 'create' || operation === 'dismiss-proposal'))
            return runtimeError('proposal_busy', 'Check the current task while confirmation is pending');
        const proposal = row.view.taskProposal;
        if (confirming) {
            if (!proposal || proposal.proposalId !== fields.proposalId || proposal.state !== 'pending')
                return runtimeError('proposal_expired', 'Read the current proposal');
            row.confirming = { proposal: { ...proposal, state: 'confirming', nextAction: 'check_creation' }, agent: row.view.agent?.instance };
            publish(row, { taskProposal: row.confirming.proposal });
        }
        const revising = route === ROUTES.task && operation === 'revise';
        if (revising && row.revising)
            return runtimeError('task_busy', 'a scope revision is already pending');
        if (revising)
            row.revising = true;
        row.operations += 1;
        try {
            const reply = await operate(row, route, operation, fields);
            if (confirming && !reply.ok && row.confirming?.proposal.proposalId === fields.proposalId) {
                if (['connection_lost', 'protocol_violation', 'internal', 'proposal_busy', 'connection_stale'].includes(reply.error.code)) {
                    return runtimeError('proposal_result_pending', 'Check the current task before creating another');
                }
                row.confirming = undefined;
                publish(row, { taskProposal: proposal });
            }
            if (reply.ok && operation === 'dismiss-proposal' && row.view.taskProposal?.proposalId === fields.proposalId) {
                row.mutationVersion += 1;
                publish(row, { taskProposal: undefined });
            }
            return reply;
        }
        finally {
            row.operations -= 1;
            if (revising)
                row.revising = false;
        }
    };
    const hide = () => {
        suspended = true;
        lifecycle += 1;
        for (const row of sessions.values())
            disconnect(row);
    };
    const show = () => {
        if (!suspended || !running)
            return;
        suspended = false;
        for (const row of sessions.values())
            row.controller = new AbortController();
        schedule();
    };
    const stop = () => {
        if (!running)
            return;
        running = false;
        suspended = false;
        lifecycle += 1;
        if (typeof window !== 'undefined') {
            window.removeEventListener('pagehide', hide);
            window.removeEventListener('pageshow', show);
        }
        if (timer !== undefined) {
            clearInterval(timer);
            timer = undefined;
        }
        for (const row of sessions.values())
            disconnect(row);
    };
    return {
        start() { if (!running) {
            running = true;
            lifecycle += 1;
            if (typeof window !== 'undefined') {
                window.addEventListener('pagehide', hide);
                window.addEventListener('pageshow', show);
            }
            for (const row of sessions.values())
                row.controller = new AbortController();
            schedule();
            timer = setInterval(() => { schedule(); }, options.pollIntervalMs ?? POLL_INTERVAL_MS);
        } return stop; }, stop, refresh, ensureSession,
        snapshot: sessionId => rowFor(sessionId).view,
        subscribe(sessionId, listener) { const row = rowFor(sessionId); row.listeners.add(listener); listener(row.view); void ensureSession(sessionId); return () => { row.listeners.delete(listener); }; },
        task: (sessionId, operation, fields = {}) => request(sessionId, ROUTES.task, operation, fields),
        file: (sessionId, operation, fields = {}) => request(sessionId, ROUTES.files, operation, fields),
    };
}

// ---- src/panel.ts ----
const NS = 'browserFlow';
const COPY = Object.freeze({
    zh: {
        stateProposal: '待确认', stateUnavailable: '无法读取任务绑定',
        taskBindingUnavailable: '无法读取本会话的任务绑定；请修复任务存储后重新打开面板，不能当作未绑定处理。',
        taskCreated: '任务已创建', delivery_unknown: '任务已创建；请在会话核对通知结果。', delivery_manual: '任务已创建，请返回会话继续。', delivery_notified: '任务已创建，已通知 Agent。', delivery_running: 'Agent 正在执行此任务。', proposalChanged: '提案已变更，请核对当前版本。', proposalCriteria: '完成条件', proposalConstraints: '任务限制（文本提示）', sessionPages: '本会话的普通网页', saveProposal: '保存修改', addItem: '添加一项', removeItem: '移除', proposalCheck: '核对创建结果', proposalTitle: 'Agent 提议的任务', proposalNotice: '请核对任务目标、范围和完成条件。', proposalConfirmingNotice: '正在确认创建结果；请等待面板刷新或核对本会话任务。', proposalFailedNotice: '任务创建失败；请核对本会话任务，不会自动重试。', proposalGoal: '目标', proposalOrigins: '允许的源站', proposalExpires: '有效期至', proposalConfirm: '确认并开始', proposalDismiss: '忽略', proposalConfirming: '正在创建…', proposalFailed: '创建失败，请核对本会话任务；不会自动重试。', proposalResultPending: '创建结果待确认；请等待面板刷新或核对本会话任务。', proposalExpired: '提案已过期，请让 Agent 重新提交。',
        "stateActive": "进行中", "stateReadOnly": "只读记录", "stateBlocked": "写操作已阻断", "stateCancelled": "已取消", "stateCompleted": "目标已达成（Agent 判断）", "stateHandedOff": "已交接", "stateUnknown": "无法识别的状态", "stateUnbound": "未绑定", "pageAvailable": "可用页面", "pageBound": "当前执行页面", "pagesTitle": "会话页面", "pageTarget": "页面详情", "pageAddress": "完整地址", "agentUnavailable": "暂无 Agent", "taskActions": "任务操作", "editTask": "编辑目标与范围", "cancelEdit": "取消编辑", "reloadDraft": "重新加载当前任务", "draftChanged": "任务范围已变化。请重新加载当前任务后编辑。", "operationFailed": "操作未完成。请查看下方诊断详情，并核对当前连接和任务状态。", "unknownStateHint": "无法识别任务状态，请配套重载 Host 和 Client。当前仅允许安全读取、停止和交接。", "working": "处理中…", "fileReview": "请确认文件摘要", "fileSize": "文件大小", "fileRows": "解析数据行数", "fileDigest": "SHA-256", "detailsTitle": "详情与诊断", "taskId": "任务标识", "taskScope": "范围版本", "goalRequired": "请填写任务目标。", "originsRequired": "请填写完整的 HTTP(S) 源站，以逗号分隔；不包含路径。", "definitionRequired": "此本地定义不可用，请重新选择。", "workflowRequired": "请为所选定义选择有效的操作说明。",
        resumeTask: '核对新输入并继续', userInput: '新提供的人工输入', waitingUser: '等待用户', taskReadOnly: '旧任务记录只读；请使用新会话开始新任务。',
        taskTitle: '当前任务', taskGoal: '目标', taskOrigins: '任务源站范围（可选，以逗号分隔）', taskDefinition: '本地任务定义', taskGeneric: '通用任务', taskWorkflow: '操作说明', createTask: '创建并绑定任务', openTask: '打开本会话任务', reviseTask: '修订目标与范围', cancelTask: '取消任务', finishTask: '结束并人工交接', invalidReply: 'Host 响应无效，请配套重载 Host 和 Client',
        taskMissing: '创建或打开当前会话任务。插件会自动发现本会话的 Browser 页面。', taskBlocked: '此任务的写结果未知或日志不可用：仅允许读取、停止及人工交接。',
        title: 'Browser Flow', connected: '已连接',
        empty: '当前会话没有 Browser 页面。请在右侧打开网页。',
        stopTask: '停止任务', automaticMode: '插件已启用 · 自动连接页面',
        noAgent: '该会话当前没有运行的 Agent；先让该会话的 Agent 运行一次。',
        disconnected: '未连接宿主。',
        error: '失败',
        privacy: '页面文本会送入当前 Agent 会话；已识别的敏感字段不会回显。',
        limit: '仅支持主文档 DOM；不支持截图、跨域 iframe、canvas 表格与隐藏页面输入。',
        unsupportedHost: '该宿主不支持同页控制：Web 端的 Browser 是跨域 iframe，无法执行页面程序。',
        stopHint: '停止任务后不再执行页面操作；页面与登录状态保留。',
        guideDescription: '查看任务、页面和执行证据',
        genericFileTitle: '任务文件', genericFileHint: '选择并确认本任务使用的文件。Agent 根据实际页面理解字段和步骤；确认不表示业务已完成。', genericFilePath: '本地文件完整路径', genericFileBoundary: '使用确认的文件快照执行一次选择；后续操作仍受任务范围和证据检查约束。',
        importTitle: '北京社保导入',
        importHint: '指定本地文件后核对摘要；确认只允许一次选文件及站点校验，最终提交仍由你完成。',
        file_path: '本地 XLSX 完整路径', file_unitId: '预期单位编号', file_legalIdentity: '统一社会信用代码', file_firstRow: '数据起始行', file_lastRow: '数据结束行', file_kind: '业务类型',
        file_add: '批量增员', file_modify: '批量修改', file_reduce: '批量减员',
        stoppedLocally: '此运行已在本机停止派发。可重试停止任务，或将任务交接。', filePage: '目标页面', choosePage: '选择目标页面',
        prepareFile: '读取并核对文件', confirmFile: '使用此文件快照', fileConfirmed: '文件已确认', rows: '行', bytes: '字节',
        stopBoundary: '停止于 import_confirmed；不保存待办、不最终提交。',
        cleanupFailed: '页面观察器清理尚未确认；本次运行不能记为完整通过。',
        pageAlias: '页面标识',
        session: '会话',
        agentInstance: 'Agent 实例',
    },
    en: {
        stateProposal: 'Awaiting confirmation', stateUnavailable: 'Task binding unavailable',
        taskBindingUnavailable: 'The task binding could not be read. Repair task storage and reopen the panel; do not treat this as unbound.',
        taskCreated: 'Task created', delivery_unknown: 'Task created. Check the notification in the session.', delivery_manual: 'Task created. Continue in the session.', delivery_notified: 'Task created. Agent notified.', delivery_running: 'The Agent is working on this task.', proposalChanged: 'The proposal changed. Review the current version.', proposalCriteria: 'Completion criteria', proposalConstraints: 'Task constraints (instructions)', sessionPages: 'Ordinary pages in this session', saveProposal: 'Save changes', addItem: 'Add item', removeItem: 'Remove', proposalCheck: 'Check creation result', proposalTitle: 'Agent-proposed task', proposalNotice: 'Review the goal, scope and completion criteria.', proposalConfirmingNotice: 'The creation result is pending. Wait for the next refresh or check this session’s task.', proposalFailedNotice: 'Task creation failed. Check this session’s task; it will not retry automatically.', proposalGoal: 'Goal', proposalOrigins: 'Allowed origins', proposalExpires: 'Valid until', proposalConfirm: 'Confirm and start', proposalDismiss: 'Dismiss', proposalConfirming: 'Creating…', proposalFailed: 'Task creation failed. Check this session’s task; it will not retry automatically.', proposalResultPending: 'The creation result is pending. Wait for the next refresh or check this session’s task.', proposalExpired: 'This proposal expired. Ask the Agent to submit it again.',
        "stateActive": "In progress", "stateReadOnly": "Read-only history", "stateBlocked": "Writes blocked", "stateCancelled": "Cancelled", "stateCompleted": "Goals met (Agent assessment)", "stateHandedOff": "Handed off", "stateUnknown": "Unrecognized state", "stateUnbound": "Not bound", "pageAvailable": "Available", "pageBound": "Current page", "pagesTitle": "Session pages", "pageTarget": "Page details", "pageAddress": "Full address", "agentUnavailable": "No Agent", "taskActions": "Task actions", "editTask": "Edit goal and scope", "cancelEdit": "Cancel editing", "reloadDraft": "Reload current task", "draftChanged": "The task scope changed. Reload the current task before editing.", "operationFailed": "The operation did not complete. Review the diagnostics below and check the connection and task state.", "unknownStateHint": "Unrecognized task state. Reload the paired Host and Client. Only safe reads, stopping and handoff remain available.", "working": "Working\u2026", "fileReview": "Confirm the file summary", "fileSize": "File size", "fileRows": "Parsed data rows", "fileDigest": "SHA-256", "detailsTitle": "Details and diagnostics", "taskId": "Task ID", "taskScope": "Scope revision", "goalRequired": "Enter a task goal.", "originsRequired": "Enter full HTTP(S) origins separated by commas, without paths.", "definitionRequired": "This local definition is unavailable. Select it again.", "workflowRequired": "Select valid instructions for this definition.",
        resumeTask: 'Check new input and resume', userInput: 'New user input', waitingUser: 'Awaiting user', taskReadOnly: 'Legacy history is read-only; start new work in a new Session.',
        taskTitle: 'Current task', taskGoal: 'Goal', taskOrigins: 'Task site scope (optional, comma separated)', taskDefinition: 'Local definition', taskGeneric: 'Generic task', taskWorkflow: 'Instructions', createTask: 'Create and bind task', openTask: 'Open this session’s task', reviseTask: 'Revise goal and scope', cancelTask: 'Cancel task', finishTask: 'End and hand off', invalidReply: 'Host response is invalid; reload the paired Host and Client', taskMissing: 'Create or open this Session’s task. The plugin discovers its Browser pages automatically.', taskBlocked: 'Unknown write or unavailable log: only read, stop and hand off.',
        title: 'Browser Flow', connected: 'Connected',
        empty: 'This Session has no Browser page. Open a page in the right sidebar.',
        stopTask: 'Stop task', automaticMode: 'Plugin enabled · automatic page connection',
        noAgent: 'This session has no running Agent; let the session\'s Agent run once.',
        disconnected: 'Not connected to the Host.',
        error: 'Failure',
        privacy: 'Page text is sent to the current Agent session; recognized sensitive fields are never echoed.',
        limit: 'Main-document DOM only; no screenshots, cross-origin frames, canvas tables or hidden-page input.',
        unsupportedHost: 'This host cannot control the same page: the Web Browser is a cross-origin iframe, so page programs cannot run.',
        stopHint: 'Stopping a task ends its page operations while keeping the page and login state.',
        guideDescription: 'Review the task, pages and execution evidence',
        pageAlias: 'Page id',
        session: 'Session',
        agentInstance: 'Agent instance',
        genericFileTitle: 'Task file', genericFileHint: 'Select and confirm this task’s file. The Agent discovers fields and steps from observations; confirmation does not prove business completion.', genericFilePath: 'Full local file path', genericFileBoundary: 'Uses the confirmed file snapshot for one selection. Later operations still follow task scope and evidence checks.',
        importTitle: 'Beijing import',
        importHint: 'Review the local file summary. Confirmation permits one file selection and site validation; final submission remains yours.',
        file_path: 'Full local XLSX path', file_unitId: 'Expected unit number', file_legalIdentity: 'Unified social credit code', file_firstRow: 'First data row', file_lastRow: 'Last data row', file_kind: 'Business type',
        file_add: 'Batch add', file_modify: 'Batch modify', file_reduce: 'Batch reduce',
        stoppedLocally: 'Dispatch is paused locally. Retry stopping this task or hand it off.', filePage: 'Target page', choosePage: 'Select a page',
        prepareFile: 'Read and review file', confirmFile: 'Use this file snapshot', fileConfirmed: 'File confirmed', rows: 'rows', bytes: 'bytes',
        stopBoundary: 'Stop at import_confirmed; do not save pending records or submit.',
        cleanupFailed: 'Page observer cleanup is unconfirmed; this run cannot qualify as complete.',
    },
});
/** Rendering or opening this panel never starts the browser capability. */
function createPanel({ React, t, ui, runtime }) {
    const h = React.createElement;
    return function Panel(props) {
        const sessionId = props.sessionId;
        if (typeof props.useTabInfo === 'function')
            props.useTabInfo();
        const [snapshot, setSnapshot] = React.useState(() => runtime.snapshot(sessionId));
        const [proposalDraft, setProposalDraft] = React.useState(undefined);
        const [taskForm, setTaskForm] = React.useState({ goal: '', origins: '', definitionId: '', workflowRef: '' });
        const [fileForm, setFileForm] = React.useState({ path: '', kind: 'add', unitId: '', legalIdentity: '', firstRow: '2', lastRow: '2' });
        const [filePreview, setFilePreview] = React.useState(undefined);
        const [editing, setEditing] = React.useState(undefined);
        const [moreOpen, setMoreOpen] = React.useState(false), [detailsOpen, setDetailsOpen] = React.useState(false);
        const [pageDetails, setPageDetails] = React.useState([]), [fieldErrors, setFieldErrors] = React.useState({});
        const [operationError, setOperationError] = React.useState(undefined);
        const [pendingAction, setPendingAction] = React.useState(undefined), [userInput, setUserInput] = React.useState('');
        const [uiOwner, setUiOwner] = React.useState(sessionId);
        const uiSession = React.useRef(sessionId), uiGeneration = React.useRef(0), operationVersion = React.useRef(0), mounted = React.useRef(true), fileBinding = React.useRef(undefined);
        if (uiSession.current !== sessionId) {
            uiSession.current = sessionId;
            uiGeneration.current += 1;
        }
        React.useEffect(() => {
            mounted.current = true;
            const unsubscribe = runtime.subscribe(sessionId, setSnapshot);
            return () => { mounted.current = false; uiGeneration.current += 1; unsubscribe(); };
        }, [runtime, sessionId]);
        React.useEffect(() => {
            setUiOwner(sessionId);
            setProposalDraft(undefined);
            setTaskForm({ goal: '', origins: '', definitionId: '', workflowRef: '' });
            setFileForm({ path: '', kind: 'add', unitId: '', legalIdentity: '', firstRow: '2', lastRow: '2' });
            setEditing(undefined);
            setMoreOpen(false);
            setDetailsOpen(false);
            setPageDetails([]);
            setFieldErrors({});
            setOperationError(undefined);
            setPendingAction(undefined);
            setFilePreview(undefined);
            setUserInput('');
            fileBinding.current = undefined;
        }, [sessionId]);
        const bindingIdentity = () => {
            const binding = runtime.snapshot(sessionId).binding;
            return binding ? JSON.stringify([binding.task, binding.controlLeaseId, binding.epoch, binding.documentToken]) : undefined;
        };
        const bindingStamp = snapshot.sessionId === sessionId && snapshot.binding ? JSON.stringify([snapshot.binding.task, snapshot.binding.controlLeaseId, snapshot.binding.epoch, snapshot.binding.documentToken]) : undefined;
        React.useEffect(() => {
            if (fileBinding.current !== undefined && fileBinding.current !== bindingStamp) {
                fileBinding.current = undefined;
                setFilePreview(undefined);
            }
        }, [bindingStamp]);
        const begin = (key) => { const token = ++operationVersion.current; setPendingAction(key); setOperationError(undefined); return token; };
        const current = (owner) => mounted.current && uiGeneration.current === owner;
        const finish = (token, owner) => { if (current(owner) && operationVersion.current === token)
            setPendingAction(undefined); };
        const edit = () => {
            const task = runtime.snapshot(sessionId).task;
            if (!task)
                return;
            setEditing(task.task);
            setTaskForm({ goal: task.goal, origins: task.origins.join(', '), definitionId: '', workflowRef: task.task.workflowRef });
            setFieldErrors({});
        };
        const cancelEdit = () => { setEditing(undefined); setFieldErrors({}); };
        const taskOperation = async (operation) => {
            const target = runtime.snapshot(sessionId).task;
            if (operation === 'revise' && (!editing || !target || !sameRunScope(editing, target.task))) {
                setFieldErrors({ goal: t('draftChanged') });
                return;
            }
            const origins = taskForm.origins.split(',').map(value => value.trim()).filter(Boolean);
            if (operation === 'create' || operation === 'revise') {
                const errors = {};
                if (!taskForm.goal.trim())
                    errors.goal = t('goalRequired');
                if (operation === 'create' && taskForm.definitionId) {
                    const definition = runtime.snapshot(sessionId).definitions.find(item => item.id === taskForm.definitionId);
                    if (!definition)
                        errors.definitionId = t('definitionRequired');
                    else if (!definition.workflows.some(item => item.id === taskForm.workflowRef))
                        errors.workflowRef = t('workflowRequired');
                }
                else if (target?.adapter === 'generic' || operation === 'create') {
                    if (origins.some(origin => { try {
                        const url = new URL(origin);
                        return !['http:', 'https:'].includes(url.protocol) || url.origin !== origin;
                    }
                    catch {
                        return true;
                    } }))
                        errors.origins = t('originsRequired');
                }
                setFieldErrors(errors);
                if (Object.keys(errors).length)
                    return;
            }
            const owner = uiGeneration.current, token = begin(operation === 'cancel' ? 'stop-task' : 'task-' + operation);
            const fields = {
                ...(operation === 'create' ? { spec: { goal: taskForm.goal, ...(taskForm.definitionId ? { definitionId: taskForm.definitionId, workflowRef: taskForm.workflowRef } : { origins }) } } : {}),
                ...(operation === 'revise' ? { task: editing, spec: { goal: taskForm.goal, ...(target?.adapter === 'generic' ? { origins } : {}) } } : {}),
                ...(operation === 'resume' ? { task: target?.task, waitId: target?.active_context?.waiting?.id, userInput } : {}),
                ...(['cancel', 'finish'].includes(operation) ? { task: target?.task } : {}),
            };
            try {
                const reply = await runtime.task(sessionId, operation, fields);
                if (!current(owner))
                    return;
                if (!reply.ok) {
                    setOperationError(reply.error);
                    return;
                }
                if (operation === 'resume')
                    setUserInput('');
                if (operation === 'revise')
                    cancelEdit();
            }
            catch {
                if (current(owner))
                    setOperationError({ code: 'connection_lost', message: t('disconnected') });
            }
            finally {
                finish(token, owner);
            }
        };
        const proposalOperation = async (operation, expectedId) => {
            const proposal = runtime.snapshot(sessionId).taskProposal;
            if (!proposal || proposal.proposalId !== expectedId) {
                setOperationError({ code: 'proposal_expired', message: t('proposalChanged') });
                return;
            }
            if (proposal.state === 'confirming' && operation !== 'check')
                return;
            if (operation === 'edit') {
                setProposalDraft({ proposalId: proposal.proposalId, goal: proposal.goal, criteria: [...proposal.criteria ?? []], origins: [...proposal.origins], constraints: [...proposal.constraints ?? []] });
                return;
            }
            if (operation === 'cancel-edit') {
                setProposalDraft(undefined);
                return;
            }
            if (operation === 'save' && proposalDraft?.proposalId !== proposal.proposalId)
                return;
            const owner = uiGeneration.current, token = begin('proposal-' + operation);
            try {
                const reply = await runtime.task(sessionId, operation === 'confirm' ? 'create' : operation === 'check' ? 'check-proposal' : operation === 'save' ? 'edit-proposal' : 'dismiss-proposal', { proposalId: proposal.proposalId, ...(operation === 'save' && proposalDraft ? { spec: { goal: proposalDraft.goal, criteria: proposalDraft.criteria, origins: proposalDraft.origins, constraints: proposalDraft.constraints } } : {}) });
                if (!current(owner) || operationVersion.current !== token || runtime.snapshot(sessionId).task)
                    return;
                if (reply.ok)
                    setProposalDraft(undefined);
                if (!reply.ok)
                    setOperationError(reply.error.code === 'proposal_result_pending' ? { ...reply.error, message: t('proposalResultPending') } : reply.error);
            }
            finally {
                finish(token, owner);
            }
        };
        const fileOperation = async (operation) => {
            const task = runtime.snapshot(sessionId).task;
            if (!task || !['generic', 'legacy_import'].includes(task.fileMode ?? ''))
                return;
            const owner = uiGeneration.current, token = begin(operation === 'prepare' ? 'prepare-file' : 'confirm-file');
            try {
                const pageId = operation === 'confirm' ? filePreview?.pageId : fileForm.pageId;
                const reply = await runtime.file(sessionId, operation, { task: task.task, ...(pageId ? { pageId } : {}), ...(operation === 'prepare' ? { path: fileForm.path, ...(task.fileMode === 'generic' ? {} : { scope: { kind: fileForm.kind, unitId: fileForm.unitId, legalIdentity: fileForm.legalIdentity, firstRow: Number(fileForm.firstRow), lastRow: Number(fileForm.lastRow) } }) } : { fileGrantId: filePreview?.fileGrantId }) });
                const fresh = runtime.snapshot(sessionId);
                if (!current(owner) || operationVersion.current !== token || !fresh.task || !sameRunScope(fresh.task.task, task.task) || fresh.stopped)
                    return;
                if (!reply.ok) {
                    if (pageId && ['page_unavailable', 'page_ambiguous', 'stale_observation', 'task_scope_mismatch'].includes(reply.error.code)) {
                        setFileForm(form => ({ ...form, pageId: undefined }));
                        setFilePreview(undefined);
                        fileBinding.current = undefined;
                    }
                    setOperationError(reply.error);
                    return;
                }
                if (operation === 'prepare') {
                    if (!isFilePreview(reply.value)) {
                        setOperationError({ code: 'protocol_violation', message: t('invalidReply') });
                        return;
                    }
                    fileBinding.current = bindingIdentity();
                    setFilePreview(reply.value);
                }
                else if (filePreview)
                    setFilePreview({ ...filePreview, confirmed: true });
            }
            catch {
                if (current(owner))
                    setOperationError({ code: 'connection_lost', message: t('disconnected') });
            }
            finally {
                finish(token, owner);
            }
        };
        const owned = uiOwner === sessionId && snapshot.sessionId === sessionId, task = owned ? snapshot.task : undefined;
        return renderPanelView({ h, ui, t, model: {
                sessionId, supported: snapshot.supported, connected: owned && snapshot.connected, liveAgent: owned && snapshot.liveAgent, agent: owned ? snapshot.agent : undefined, error: owned ? (task && operationError?.code === 'proposal_result_pending' ? undefined : operationError) ?? snapshot.error ?? (snapshot.cleanupError ? { ...snapshot.cleanupError, message: t('cleanupFailed') } : undefined) : undefined,
                task, proposalDraft: owned ? proposalDraft : undefined, taskProposal: owned ? snapshot.taskProposal : null, taskBinding: owned ? snapshot.taskBinding : undefined, pages: owned ? snapshot.pages : [], boundPage: owned ? snapshot.binding?.lease : undefined, stopped: owned && snapshot.stopped, busy: owned && pendingAction !== undefined, pending: owned ? pendingAction : undefined,
                taskForm: owned ? taskForm : { goal: '', origins: '', definitionId: '', workflowRef: '' }, fileForm: owned ? fileForm : { path: '', kind: 'add', unitId: '', legalIdentity: '', firstRow: '2', lastRow: '2' }, filePreview: owned ? filePreview : undefined, definitions: owned ? snapshot.definitions : [], userInput: owned ? userInput : '',
                editing: owned ? editing : undefined, moreOpen: owned && moreOpen, detailsOpen: owned && detailsOpen, pageDetails: owned ? pageDetails : [], errors: owned ? fieldErrors : {},
            }, actions: {
                task: operation => { void taskOperation(operation); }, changeProposal: setProposalDraft, proposal: (operation, id) => { void proposalOperation(operation, id); }, stop: () => { void taskOperation('cancel'); }, edit, cancelEdit, reloadDraft: edit,
                toggleMore: () => setMoreOpen(value => !value), toggleDetails: () => setDetailsOpen(value => !value), togglePage: lease => setPageDetails(value => value.includes(lease) ? value.filter(item => item !== lease) : [...value, lease]),
                changeTask: (key, value) => { setFieldErrors(errors => ({ ...errors, [key]: '' })); setTaskForm(form => ({ ...form, [key]: value, ...(key === 'definitionId' ? { workflowRef: runtime.snapshot(sessionId).definitions.find(item => item.id === value)?.workflows[0]?.id ?? '' } : {}) })); },
                changeFile: (key, value) => { setFilePreview(undefined); fileBinding.current = undefined; setFileForm(form => ({ ...form, [key]: value })); }, changeUserInput: setUserInput, file: operation => { void fileOperation(operation); },
            } });
    };
}

// ---- src/panel-ui.ts ----
function component(value) {
    return typeof value === 'function' || value !== null && typeof value === 'object' && '$$typeof' in value && typeof value.$$typeof === 'symbol';
}
/** @param React - shared renderer. @param platform - actual frozen platform module. @returns Typed render functions, refusing missing shared controls. */
function createPanelUi(React, platform) {
    if (platform === null || typeof platform !== 'object' || !('Button' in platform) || !component(platform.Button) || !('Input' in platform) || !component(platform.Input) || !('Tag' in platform) || !component(platform.Tag) || !('StateDot' in platform) || !component(platform.StateDot) || !('DisclosureRow' in platform) || !component(platform.DisclosureRow))
        throw new Error('Browser Flow requires the matching Host UI primitives; reload the paired Client');
    const { Button, Input, Tag, StateDot, DisclosureRow } = platform, h = React.createElement;
    return {
        button: (props, ...children) => h(Button, { type: 'button', size: 'sm', variant: 'outline', ...props, 'data-browser-flow-ui': 'button' }, ...children),
        input: props => h(Input, { ...props, 'data-browser-flow-ui': 'input' }),
        tag: (tone, text) => h(Tag, { tone }, text),
        dot: state => h(StateDot, { state }),
        disclosure: ({ children, ...props }) => h(DisclosureRow, { icon: null, expandable: true, expandOnRowClick: true, ...props }, children),
    };
}
/** @param effect - owning plugin effect registration. @param css - bundled, root-scoped stylesheet. @returns Styles are removed with the plugin and never installed during module evaluation. */
function installPanelStyles(effect, css) {
    effect(() => {
        const tag = document.createElement('style');
        tag.dataset.plugin = '@negentropy/dsh-browser-flow';
        tag.textContent = css;
        document.head.appendChild(tag);
        return () => tag.remove();
    }, 'browser-flow: panel styles');
}

// ---- src/client.ts ----
/**
 * Browser Flow panel — the client bundle entry.
 *
 * `scripts/build-client.ts` inlines `src/panel.ts`, `src/pagecode.ts` and
 * `src/clientcore.ts` into the shipped `lib/client.js`, the lazy-CJS factory
 * the Harness browser loads. The panel is a normal ES module so the tests can
 * import it; the build only removes the module syntax and folds the imports in.
 *
 * The panel registers one Sidebar tab type plus its body and title. That is the
 * only additive panel seat: `rightbar` and `rightbar.session` are single-kind
 * and already occupied, and a second same-priority registration throws.
 */



/** Package name: also the loader row id and the tab type id. */
const PLUGIN_ID = '@negentropy/dsh-browser-flow';
/** Tab kind opened through `ctx.sidebarRight.openTab`. */
const TAB_KIND = 'browser-flow';
/**
 * Register the panel's locale, tab type, body and title.
 *
 * A tab type only appears in the right sidebar through its `guide` entries: the
 * pane seeds its default page from `tabs.guide()`, and a type that omits `guide`
 * stays off the guide page entirely. Registering the type alone is therefore
 * invisible — the mistake this file used to make — so the guide entry is part of
 * the same registration.
 *
 * Every registration is an effect, so unloading the plugin removes the UI with
 * it; nothing is registered at module scope.
 * @param {ClientContext} ctx - client root context.
 * @param {import('./panel.ts').ReactLike} React - platform React instance.
 * @param primitives - matching Host controls from the frozen platform module.
 * @param css - bundled, panel-scoped stylesheet owned by this plugin instance.
 * @returns {void}
 */
function registerPanel(ctx, React, primitives, css) {
    const t = ctx.locale.bind(NS), ui = createPanelUi(React, primitives), runtime = createBrowserRuntime();
    installPanelStyles(ctx.effect.bind(ctx), css);
    ctx.effect(() => runtime.start(), 'browser-flow: browser runtime');
    ctx.effect(() => ctx.locale.register(NS, COPY), 'browser-flow: copy');
    ctx.effect(() => ctx.sidebarRightTabs.register({
        id: PLUGIN_ID,
        kind: TAB_KIND,
        multiple: false,
        keepMounted: true,
        title: () => t('title'),
        guide: [{
                id: 'open',
                order: 60,
                title: () => t('title'),
                description: () => t('guideDescription'),
            }],
    }), 'browser-flow: tab type');
    const Panel = createPanel({ React, t, ui, runtime });
    ctx.slots.inject('sidebar.right.pane.tab', () => ctx.slots.register({
        name: 'sidebar.right.pane.tab',
        key: PLUGIN_ID,
        locale: NS,
    }, Panel));
    ctx.slots.inject('sidebar.right.pane.tab.title', () => ctx.slots.register({
        name: 'sidebar.right.pane.tab.title',
        key: PLUGIN_ID,
    }, () => t('title')));
}

    Object.assign(exports, {
      inject: ['slots', 'locale', 'sidebarRightTabs'],
      apply: function (ctx) { registerPanel(ctx, react, primitives, panelCss) },
    })
    return module.exports
  },
})
