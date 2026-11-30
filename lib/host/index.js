import { proposalGuidance, taskGuidance } from "./task-guidance.js";
import { resolveRequest } from "./request-source.js";
import { FileGrantCollection } from "./file-grants.js";
import { taskAsset } from "./task-exploration.js";
import { taskFileMode } from "./task-scope.js";
import { pageIdentity, fileIdentity, eventResourceDescriptor } from "./task-resources.js";
/**
 * The browser-flow Host service and plugin entry.
 *
 * Responsibilities:
 *
 * - Mint a non-persistent `agentInstanceToken` for every live Agent object the
 *   plugin sees, so two Agents of the same Session are distinguishable (E06:
 *   the Harness exposes no `runId`).
 * - Own the control state machine (`src/state.ts`).
 * - Serve the panel channel as exact routes on the existing authenticated
 *   `/api` connection (`ctx.connection.fetch.register`), which is the mechanism
 *   this Host version actually loads for external plugins.
 * - Register the seven tools and answer them through the same state machine, so
 *   the model path and the panel path cannot diverge.
 *
 * The plugin registers no `ctx.browserUse` and modifies no Host source.
 *
 * @module @negentropy/dsh-browser-flow
 */
import { pagePolicy, navigationVerdict } from "./task-adapters.js";
import { TaskStore, TaskError } from "./task-store.js";
import { TaskProposalStore, proposalInputIssue } from "./task-proposal.js";
import { sameRunScope } from "./task-scope.js";
import { createHash, randomUUID } from 'node:crypto';
import { Config, resolveConfig } from "./config.js";
import { PROTOCOL_VERSION, ROUTE_PREFIX, failure, success, validateHello, validateResult } from "./protocol.js";
import { join } from 'node:path';
import { EXPLORATION_GUIDE } from "./exploration-instructions.js";
import { GenericFiles } from "./generic-files.js";
import { isExploration, explorationOverview } from "./task-exploration.js";
import { ImportFiles } from "./import-files.js";
import { importScope, extractIdentity, judgeIdentity, judgeImport } from "./import-rules.js";
import { decodeImportEvidence } from "./import-evidence.js";
import { createControlState, monotonicNow } from "./state.js";
import { redactUrl } from "./pagecode.js";
import { createTools } from "./tools.js";
import { isRecord } from "./protocol.js";
import { GraphWorkers } from "./graph/worker.js";
import { taskView } from "./task-projections.js";
import { tasksRoot, listDefinitions, definitionSkills, definitionRef } from "./task-definitions.js";
export { Config };
export const name = 'browser-flow';
/** Required Host services: tool registration and the Agent registry. */
export const inject = ['tools', 'agents'];
/**
 * A short stable digest of one instance token.
 *
 * The panel shows this to distinguish the live Agent instance. The token itself
 * never leaves the Host; a 32-bit digest is
 * enough to tell two instances apart and cannot be used to address one.
 * @param {string} token - the plugin-minted instance token.
 * @returns {string} eight hexadecimal characters.
 */
function instanceDigest(token) {
    let hash = 0x811c9dc5;
    for (let index = 0; index < token.length; index += 1) {
        hash ^= token.charCodeAt(index);
        hash = Math.imul(hash, 0x01000193) >>> 0;
    }
    return hash.toString(16).padStart(8, '0');
}
/** The Host service: control state plus the panel channel. */
export class BrowserFlowService {
    graph;
    ctx;
    config;
    tasks;
    proposals;
    importFiles;
    genericFiles;
    fileGrants;
    definitionMenu;
    taskTransitions = new Map();
    instanceTokens;
    now;
    state;
    tools;
    disposers;
    idleTimer;
    closed;
    pending;
    closing;
    /**
     * @param {HostContext} ctx - Host plugin context.
     * @param {import('./config.ts').BrowserFlowConfig} config - resolved config.
     * @param {GraphWorkers} [graph] - derived graph service; defaults to the packaged helper.
     */
    constructor(ctx, config, graph = new GraphWorkers(config)) {
        this.graph = graph;
        this.ctx = ctx;
        this.config = config;
        const profile = ctx.get ? ctx.get('profileContext', false) : ctx.profileContext;
        this.tasks = new TaskStore(tasksRoot(config.localTasksDir, profile), profile, config.commandBudgetMs, graph, config);
        this.importFiles = new ImportFiles(undefined);
        this.genericFiles = new GenericFiles();
        this.fileGrants = new FileGrantCollection([this.importFiles, this.genericFiles]);
        this.instanceTokens = new WeakMap();
        this.now = monotonicNow;
        this.proposals = new TaskProposalStore({ ttlMs: config.taskProposalTtlMs, limit: config.taskProposalLimit, now: () => this.now() });
        this.state = createControlState({ now: () => this.now() });
        this.tasks.controlDocument = access => {
            const sessionId = access.scope.ownerSessionId, agent = this.ctx.agents?.get(sessionId);
            const held = agent && this.leaseOf({ agent, sessionId, agentInstanceToken: this.tokenOf(agent) });
            return held?.ok && held.value.task && sameRunScope(held.value.task, access.run) ? held.value.documentToken : undefined;
        };
        this.tools = new Map();
        this.disposers = [];
        this.idleTimer = undefined;
        this.closed = false;
        this.pending = new Set();
        this.closing = undefined;
    }
    /** @param {() => Promise<object>} operation - admitted operation including its final durable record. @returns  terminal result; shutdown drains it before storage closes. */
    own(operation) {
        if (this.closed)
            return Promise.resolve(failure('connection_stale', 'the service was unloaded; control is suspended'));
        let pending;
        try {
            pending = operation();
        }
        catch (error) {
            pending = Promise.reject(error);
        }
        this.pending.add(pending);
        return pending.finally(() => this.pending.delete(pending));
    }
    /** @param  lease - live lease. @returns {string} immutable comparison for every asynchronous resumption. */
    leaseStamp(lease) { return JSON.stringify([lease.task, lease.id, lease.epoch, lease.documentToken, lease.connectionInstanceId, lease.connectionGeneration]); }
    /** @param {ResolvedCaller} caller - original Agent. @param {import('./task-store.ts').TaskAccess} access - original task/run. @param  lease - original lease. @param {string} stamp - captured binding. @param {boolean} [write] - enforce task write admission. @returns {void} no changed binding is allowed to reach a guest. */
    assertCurrent(caller, access, lease, stamp, write = true) {
        this.tasks.openTask(access, write);
        if (this.closed || this.taskTransitions.has(caller.sessionId) || this.ctx.agents?.get(caller.sessionId) !== caller.agent || lease.state !== 'active' || this.state.leaseFor(caller.agent, caller.agentInstanceToken, caller.sessionId) !== lease || !this.leaseOf(caller).ok || this.leaseStamp(lease) !== stamp)
            throw new TaskError('revoked', 'the task or page binding changed during the operation; no new page dispatch is permitted');
    }
    /**
     * Token for one live Agent object, minted on first sight.
     * @param {object} agent - live Agent object.
     * @returns {string} opaque token; never persisted.
     */
    tokenOf(agent) {
        let token = this.instanceTokens.get(agent);
        if (token === undefined) {
            token = `agent-${randomUUID()}`;
            this.instanceTokens.set(agent, token);
        }
        return token;
    }
    /**
     * Resolve the caller of one tool invocation to its exact live Agent.
     *
     * The registered object must be the calling object and the Session must
     * match; comparing Session ids alone is not enough (E06).
     * @param {ToolExec} exec - tool execution context.
     * @returns  caller verdict.
     */
    resolveCaller(exec) {
        const agent = exec?.agent;
        if (agent === undefined || agent === null) {
            return failure('no_live_agent', 'this tool runs only inside an Agent turn; start the Session\'s Agent first');
        }
        const sessionId = agent.id;
        if (typeof sessionId !== 'string' || sessionId.length === 0) {
            return failure('no_live_agent', 'the calling Agent has no Session identity');
        }
        const registered = this.ctx.agents?.get(sessionId);
        if (registered !== agent) {
            return failure('agent_mismatch', 'the calling Agent is not the registered live Agent for this Session');
        }
        return success({ agent, sessionId, agentInstanceToken: this.tokenOf(agent), ...(exec.rootCallId || exec.callId ? { callId: exec.rootCallId ?? exec.callId } : {}) });
    }
    /**
     * Propose a task for explicit user confirmation in the panel.
     *
     * A standalone owner request for the sole current document may start a
     * read-only inspection. All other requests use the editable proposal.
     * @param caller - exact live caller.
     * @param input - model-supplied goal and origins.
     * @returns Proposal identity, or a named refusal.
     */
    async proposeTask(caller, input, signal) {
        return this.own(() => this.proposeOwned(caller, input, signal));
    }
    /**
     * Admitted proposal work, drained by shutdown, that rechecks both the live
     * Agent and unload state after the binding read before touching memory.
     * @param caller - exact live caller.
     * @param input - model-supplied goal and origins.
     * @returns Proposal identity, or a named refusal.
     */
    async proposeOwned(caller, input, signal) {
        if (signal?.aborted)
            return failure('deadline_exceeded', 'task proposal was cancelled');
        if (this.closed)
            return failure('connection_stale', 'the browser control service was unloaded');
        const issue = proposalInputIssue(input);
        if (issue !== undefined)
            return failure('invalid_request', issue);
        const live = this.ctx.agents?.get(caller.sessionId);
        if (live !== caller.agent)
            return failure('agent_mismatch', 'the calling Agent is no longer the registered live Agent for this Session');
        const value = structuredClone(input);
        let binding;
        try {
            binding = await this.tasks.readBinding(caller.sessionId);
        }
        catch (error) {
            void error;
            return failure('task_unavailable', 'task storage could not be checked; correct it before proposing a task');
        }
        if (signal?.aborted)
            return failure('deadline_exceeded', 'task proposal was cancelled');
        if (this.closed)
            return failure('connection_stale', 'the browser control service was unloaded');
        if (this.ctx.agents?.get(caller.sessionId) !== caller.agent)
            return failure('agent_mismatch', 'the calling Agent is no longer the registered live Agent for this Session');
        const request = this.originalRequest(caller);
        if (binding.kind === 'bound') {
            const existing = this.tasks.current(caller.sessionId);
            const data = existing && this.tasks.openTask(existing);
            if (existing && data?.state === 'active' && data.manifest.directPage && request?.source.messageId === data.manifest.requestHistory?.source?.messageId
                && value.goal.trim() === data.manifest.goal && !value.constraints?.length && !value.criteria?.length
                && !value.origins?.some(origin => !data.manifest.origins.includes(origin))) {
                return success({ status: 'started', nextAction: 'read_task', task: existing.run });
            }
            return failure('task_bound', 'use browser_observe(view=task) for this Session’s current task; start a new Session for a separate task');
        }
        if (binding.kind === 'unavailable') {
            return failure('task_unavailable', binding.message);
        }
        try {
            const started = await this.startReadOnly(caller, signal, request, value);
            if (started)
                return success({ status: 'started', nextAction: 'read_task', task: started.run });
        }
        catch (error) {
            return this.taskFailure(error);
        }
        return this.proposals.propose(caller.sessionId, caller.agentInstanceToken, {
            ...value, origins: value.origins ?? [],
        }, request?.source);
    }
    originalRequest(caller) {
        const session = caller.agent.session;
        return session?.id === caller.sessionId && caller.callId ? resolveRequest(caller.sessionId, caller.callId, session.snapshotEvents?.() ?? []) : undefined;
    }
    pageKey(connection, page) {
        return createHash('sha256').update(JSON.stringify([connection.instanceId, connection.generation, page.lease, page.partition, page.documentToken])).digest('hex');
    }
    onlyPage(sessionId) {
        this.state.expireIdleConnections(this.config.connectionIdleMs);
        const pages = this.routingConnections(sessionId).flatMap(connection => connection.pages.flatMap(page => {
            if (connection.retiredDocuments?.has(page.lease))
                return [];
            try {
                const url = new URL(page.url);
                return ['https:', 'http:'].includes(url.protocol) && !url.username && !url.password ? [{ origin: url.origin, key: this.pageKey(connection, page) }] : [];
            }
            catch {
                return [];
            }
        }));
        return pages.length === 1 ? pages[0] : undefined;
    }
    async startReadOnly(caller, signal, request = this.originalRequest(caller), input) {
        const goal = request?.text?.trim();
        if (!request || !goal || !/^(?:(?:请)?核对当前页面[。！]?|(?:please )?(?:check|inspect) the current page[.!]?)$/iu.test(goal))
            return;
        const page = this.onlyPage(caller.sessionId);
        if (!page || input && (input.goal.trim() !== goal || input.constraints?.length || input.criteria?.length || input.origins?.some(origin => origin !== page.origin)))
            return;
        const admit = () => !this.closed && !signal?.aborted && this.ctx.agents?.get(caller.sessionId) === caller.agent
            && !this.proposals.view(caller.sessionId, caller.agentInstanceToken) && this.onlyPage(caller.sessionId)?.key === page.key
            && this.originalRequest(caller)?.source.messageId === request.source.messageId;
        if (!admit())
            return;
        return this.tasks.create(caller.sessionId, { goal, origins: [page.origin], criteria: [goal] }, undefined, { source: request.source, versions: [] }, { page: page.key, admit });
    }
    /**
     * Confirm one panel-visible proposal using its original stored text.
     * @param sessionId - current panel Session.
     * @param agentToken - exact live Agent token.
     * @param proposalId - proposal selected in the panel.
     * @returns Task capability created exactly once, or a refusal.
     */
    async confirmTaskProposal(sessionId, agentToken, proposalId) {
        const agent = this.ctx.agents?.get(sessionId);
        const receipt = await this.proposals.confirm(sessionId, agentToken, proposalId, async (spec, history) => {
            const access = await this.tasks.create(sessionId, spec, proposalId, history);
            await this.tasks.deliverProposal(access, () => {
                if (this.closed || this.taskTransitions.has(sessionId) || !agent?.followup || this.ctx.agents?.get(sessionId) !== agent || this.tokenOf(agent) !== agentToken)
                    return false;
                const message = { id: randomUUID(), role: 'user', source: { kind: 'user' }, content: [{ type: 'text', text: 'Browser Flow: the user confirmed this task and requested execution. First read browser_observe(view="task"). Continue in this Session, follow its constraints and report evidence for each completion criterion.' }] };
                agent.followup(message);
                return true;
            });
            return access;
        });
        if (!receipt.ok) {
            if (receipt.error.code === 'proposal_expired' && (await this.tasks.readBinding(sessionId)).kind === 'bound') {
                const current = await this.tasks.forSession(sessionId);
                if (this.tasks.openTask(current).proposalStart?.proposalId === proposalId)
                    return success(current);
            }
            return receipt;
        }
        const access = await this.tasks.forSession(sessionId);
        if (access.scope.taskId !== receipt.value)
            return failure('task_scope_mismatch', 'the Session binding changed after confirmation');
        return success(access);
    }
    /**
     * Dismiss one pending proposal without changing a task or page grant.
     * @param sessionId - current panel Session.
     * @param proposalId - proposal selected in the panel.
     * @returns Dismissal receipt, or a refusal.
     */
    dismissTaskProposal(sessionId, proposalId) {
        return this.proposals.dismiss(sessionId, proposalId);
    }
    /** @param {ResolvedCaller} caller - exact live caller. @param {boolean} [write] - page mutation or file grant. @returns {import('./task-store.ts').TaskAccess} current task capability. */
    taskOf(caller, write = false) {
        const access = this.tasks.current(caller.sessionId);
        if (!access)
            throw new TaskError('task_not_bound', 'use browser_observe(view=task) to recover this Session’s task, or browser_task_propose to offer a task for confirmation');
        this.tasks.openTask(access, write);
        return access;
    }
    /** @param {unknown} error - expected task failure or unexpected defect. @returns {ReturnType<typeof failure>} sanitized failure. */
    taskFailure(error) {
        if (error instanceof TaskError)
            return failure(error.code, error.message);
        this.ctx.logger?.error?.('browser-flow: task operation failed; dependent writes remain disabled');
        return failure('task_storage_failed', 'task operation could not be recorded; release the page and hand off');
    }
    readRuns = new WeakMap();
    guidance(access) {
        const data = this.tasks.openTask(access), agent = this.ctx.agents?.get(access.scope.ownerSessionId);
        const block = data.unhealthy ? 'task_storage_failed' : data.blocked ? 'unknown_outcome' : !data.readOnly && !this.tasks.writable ? 'task_unavailable' : undefined;
        return taskGuidance(data.readOnly ? 'read_only' : data.waiting && data.state === 'active' ? 'awaiting_user' : data.state, data.proposalStart?.runId === access.run.runId ? data.proposalStart.state : undefined, !!agent && this.readRuns.get(agent) === access.run.runId, block);
    }
    /** @param {import('./task-store.ts').TaskAccess} access - verified task. @param {boolean} [withGraph] - explicitly request derived graph computation. @param {AbortSignal} [signal] - caller cancellation. @returns {Promise<object>} logged task summary. */
    async taskSummary(access, withGraph = false, signal = undefined) {
        const data = this.tasks.openTask(access);
        data.liveDocumentToken = this.tasks.controlDocument?.(access);
        const budget = Math.max(1800, Math.floor(this.config.observeMaxChars * 3 / 4));
        const view = withGraph ? await this.tasks.view(access, budget, signal) : taskView(data, budget, undefined, 'not_requested', this.tasks.writable, undefined, this.graph.cleanup(access.scope.taskId));
        const exploration = isExploration(data.manifest) ? explorationOverview(data, undefined, undefined, (id, refs) => this.tasks.checkPassed(data, id, refs)) : undefined;
        const workflow = data.snapshot?.definition.workflows.find(row => row.id === data.manifest.workflowRef);
        const resources = workflow ? [...workflow.instructions, ...workflow.resources].map(definitionRef) : [];
        const instructions = (workflow?.instructions ?? []).map(name => ({ name, ref: definitionRef(name), text: data.snapshot?.files[name] ?? '' }));
        if (isExploration(data.manifest))
            instructions.push({ name: 'exploration', ref: 'exploration:guide', text: EXPLORATION_GUIDE });
        const instructionBudget = Math.floor(this.config.observeMaxChars / 2 / Math.max(1, instructions.length));
        const start = data.proposalStart;
        const actor = this.ctx.agents?.get(access.scope.ownerSessionId);
        if (start && actor?.status !== 'running')
            start.observedBy = undefined;
        const delivery = start?.runId === access.run.runId ? (start.state === 'notified' && actor && start.observedBy === actor ? 'running' : start.state) : undefined;
        return { ...(data.manifest.directPage ? { accessMode: 'current_document_read_only' } : {}), ...this.guidance(access), requestSource: data.manifest.requestHistory?.source ?? null, requestHistoryRef: data.manifest.requestHistory ? 'request:history' : null, ...(delivery ? { proposalDelivery: delivery } : {}), task: access.run, state: data.readOnly ? 'read_only' : data.blocked ? 'write_blocked' : data.waiting && data.state === 'active' ? 'awaiting_user' : data.state, contextVersion: data.events.length, goal: data.manifest.goal, origins: data.manifest.origins, adapter: data.manifest.adapter, fileMode: taskFileMode(data.manifest),
            definition: data.manifest.definitionId ? { id: data.manifest.definitionId, version: data.manifest.definitionVersion, digest: data.manifest.definitionDigest } : null,
            workflow: workflow ? { id: workflow.id, stopBoundary: workflow.stopBoundary } : null,
            ...(exploration ? { exploration, assetCoverage: exploration.assetCoverage, usage: 'Read graph_overview; add_intent; claim_intent; observe/act; check_evidence; record_fact; finish_intent; prove_goal. Intent is an exploration direction, not a click. Business interpretation is Agent-authored.' } : {}),
            instructions: instructions.map(row => ({ ...row, text: row.text.slice(0, instructionBudget), complete: row.text.length <= instructionBudget })), resources,
            ...view,
            businessVerdict: view.active_context.businessVerdict,
            writeBlocked: !!data.readOnly || data.blocked || data.unhealthy || !this.tasks.writable, logHealthy: !data.unhealthy };
    }
    /** @param {ResolvedCaller} caller - tool caller. @param  result - owned canonical result. @returns  task identity/state attached without reading any other task. */
    annotate(caller, result) {
        try {
            const access = this.taskOf(caller);
            const data = this.tasks.openTask(access);
            const guidance = !result.ok && ['task_storage_failed', 'task_unavailable', 'unknown_outcome', 'connection_stale', 'agent_mismatch'].includes(result.error.code)
                ? { nextAction: 'blocked', reason: result.error.code } : this.guidance(access);
            return result.ok ? success({ ...guidance, ...result.value, task: access.run, taskState: data.readOnly ? 'read_only' : data.blocked ? 'write_blocked' : data.waiting && data.state === 'active' ? 'awaiting_user' : data.state, contextVersion: data.events.length })
                : { ...result, ...guidance, task: access.run, taskState: data.readOnly ? 'read_only' : data.blocked ? 'write_blocked' : data.waiting && data.state === 'active' ? 'awaiting_user' : data.state, contextVersion: data.events.length };
        }
        catch {
            const pending = this.proposals.view(caller.sessionId, caller.agentInstanceToken);
            const code = result.ok ? undefined : result.error.code;
            const guidance = code && ['task_unavailable', 'task_storage_failed', 'agent_mismatch', 'connection_stale'].includes(code)
                ? { nextAction: 'blocked', reason: code } : proposalGuidance(pending?.state, pending?.error?.code);
            return result.ok ? success({ ...guidance, ...result.value }) : { ...result, ...guidance };
        }
    }
    /** Resolve an existing routing binding; writes and waits never acquire one. */
    leaseOf(caller) {
        const lease = this.state.leaseFor(caller.agent, caller.agentInstanceToken, caller.sessionId);
        if (lease === undefined)
            return failure('stale_observation', 'no current page binding; observe the page before acting or waiting');
        const connection = this.state.connectionsFor(caller.sessionId).find(connection => connection.instanceId === lease.connectionInstanceId && connection.generation === lease.connectionGeneration);
        const page = connection?.pages.find(page => page.lease === lease.lease && page.partition === lease.partition);
        if (!page || connection?.retiredDocuments?.has(page.lease) || page.documentToken !== lease.documentToken)
            return failure('stale_observation', 'the page binding changed; observe the current page');
        if (lease.task) {
            const access = this.tasks.current(caller.sessionId);
            if (!access || !sameRunScope(access.run, lease.task))
                return failure('stale_observation', 'observe the current task page');
            try {
                this.tasks.assertPage(access, page.url);
                this.assertDirectPage(access, connection, page);
            }
            catch (error) {
                return this.taskFailure(error);
            }
        }
        return success(lease);
    }
    assertDirectPage(access, connection, page) {
        const key = this.tasks.openTask(access).manifest.directPage;
        if (key && key !== this.pageKey(connection, page))
            throw new TaskError('task_scope_mismatch', 'this read-only task is limited to its original page and document');
    }
    /** Hide superseded reports of the same guest or restored sidebar tab. */
    routingConnections(sessionId) {
        const connections = this.state.connectionsFor(sessionId);
        const freshAfter = this.now() - Math.min(this.config.commandBudgetMs / 2, this.config.connectionIdleMs / 2, 3_000);
        const freshPages = connections.filter(connection => connection.lastSeen >= freshAfter).flatMap(connection => connection.pages);
        return connections.map(connection => connection.lastSeen >= freshAfter ? connection : {
            ...connection, pages: connection.pages.filter(old => !freshPages.some(live => live.lease === old.lease || old.tabId && live.tabId === old.tabId))
        });
    }
    /** Page reads and explicit file inputs select a target while the plugin is loaded. */
    ensureBinding(caller, pageId) {
        try {
            if (this.closed)
                return failure('connection_stale', 'the Browser Flow plugin is not running');
            if (this.taskTransitions.has(caller.sessionId))
                return failure('task_busy', 'the task lifecycle is changing; read its current state before continuing');
            if (this.ctx.agents?.get(caller.sessionId) !== caller.agent)
                return failure('agent_mismatch', 'the calling Agent is no longer current for this Session');
            if (pageId !== undefined && (typeof pageId !== 'string' || !pageId || pageId.length > 200))
                return failure('invalid_request', 'pageId must identify a page returned by browser_tabs');
            const access = this.taskOf(caller), data = this.tasks.openTask(access);
            if (data.state !== 'active')
                return failure('task_write_blocked', 'this task has ended; read its task history or start another task');
            this.state.expireIdleConnections(this.config.connectionIdleMs);
            this.state.retireLeasesOfReplacedAgents(caller.sessionId, caller.agent);
            const held = this.state.leaseFor(caller.agent, caller.agentInstanceToken, caller.sessionId);
            const candidates = new Map(), conflicts = new Set();
            const freshAfter = this.now() - Math.min(this.config.commandBudgetMs / 2, this.config.connectionIdleMs / 2, 3_000);
            for (const connection of this.routingConnections(caller.sessionId))
                for (const page of connection.pages) {
                    if (connection.retiredDocuments?.has(page.lease))
                        continue;
                    const prior = candidates.get(page.lease);
                    if (conflicts.has(page.lease))
                        continue;
                    if (prior && prior.page.partition !== page.partition) {
                        conflicts.add(page.lease);
                        candidates.delete(page.lease);
                        continue;
                    }
                    const isHeld = connection.lastSeen >= freshAfter && held?.connectionInstanceId === connection.instanceId && held.connectionGeneration === connection.generation && held.lease === page.lease;
                    const priorHeld = prior && prior.connection.lastSeen >= freshAfter && held?.connectionInstanceId === prior?.connection.instanceId && held?.connectionGeneration === prior?.connection.generation && held?.lease === page.lease;
                    if (!prior || isHeld || !priorHeld && (connection.lastSeen > prior.connection.lastSeen || connection.lastSeen === prior.connection.lastSeen && connection.instanceId < prior.connection.instanceId))
                        candidates.set(page.lease, { connection, page });
                }
            const inScope = (candidate) => {
                try {
                    this.tasks.assertPage(access, candidate.page.url);
                    this.assertDirectPage(access, candidate.connection, candidate.page);
                    return true;
                }
                catch (error) {
                    if (error instanceof TaskError && error.code === 'task_scope_mismatch')
                        return false;
                    throw error;
                }
            };
            let selected = pageId === undefined && held?.task && sameRunScope(held.task, access.run) ? candidates.get(held.lease) : pageId === undefined ? undefined : candidates.get(pageId);
            if (pageId !== undefined && conflicts.has(pageId))
                return failure('page_ambiguous', 'the selected page identifier refers to different physical guests');
            if (pageId !== undefined && !selected)
                return failure('page_unavailable', 'the requested page is not available in this Session');
            if (pageId === undefined && selected && !inScope(selected))
                selected = undefined;
            if (!selected) {
                const eligible = [...candidates.values()].filter(inScope);
                if (!eligible.length && conflicts.size)
                    return failure('page_ambiguous', 'the available page identifiers refer to different physical guests');
                if (eligible.length === 0)
                    return failure('page_unavailable', 'no current Browser page is available within this task scope');
                if (eligible.length > 1)
                    return failure('page_ambiguous', 'select a pageId from browser_tabs and observe that page', { pages: eligible.map(({ page }) => ({ pageId: page.lease, tabId: page.tabId ?? page.lease, url: redactUrl(page.url), title: page.title ?? '' })) });
                selected = eligible[0];
            }
            this.tasks.assertPage(access, selected.page.url);
            const { connection, page } = selected;
            this.assertDirectPage(access, connection, page);
            const bound = this.state.bindPage({ task: access.run, sessionId: caller.sessionId, agent: caller.agent, agentInstanceToken: caller.agentInstanceToken,
                connectionInstanceId: connection.instanceId, connectionGeneration: connection.generation, lease: page.lease, partition: page.partition, documentToken: page.documentToken, tabId: page.tabId });
            this.fileGrants.prune();
            if (!bound.ok)
                return bound;
            const binding = this.state.leaseFor(caller.agent, caller.agentInstanceToken, caller.sessionId);
            if (!binding)
                return failure('page_unavailable', 'the selected page binding is unavailable');
            binding.evidenceRoot = join(data.dir, 'evidence', access.run.runId);
            return success(binding);
        }
        catch (error) {
            return this.taskFailure(error);
        }
    }
    /** Snapshot before taking commands, so the Client starts at the next unconsumed sequence. */
    panelBinding(instanceId, generation, sessionId) {
        const agent = this.ctx.agents?.get(sessionId), access = this.tasks.current(sessionId);
        const held = agent && this.leaseOf({ agent, sessionId, agentInstanceToken: this.tokenOf(agent) });
        const binding = held?.ok ? held.value : undefined;
        if (!agent || !access || !binding || !binding.task || !sameRunScope(binding.task, access.run)
            || binding.connectionInstanceId !== instanceId || binding.connectionGeneration !== generation)
            return null;
        const data = this.tasks.openTask(access);
        if (data.state !== 'active')
            return null;
        return { task: access.run, controlLeaseId: binding.id, lease: binding.lease, partition: binding.partition, tabId: binding.tabId,
            documentToken: binding.documentToken, epoch: binding.epoch, nextSequence: binding.nextSequence, connectionGeneration: generation, origins: data.manifest.origins,
            ...(pagePolicy(data.manifest, binding.importKind) ? { pagePolicy: pagePolicy(data.manifest, binding.importKind) } : {}) };
    }
    /**
     * List the pages available to this Session without creating a binding.
     * @param {ResolvedCaller} caller - resolved caller.
     * @returns  page list.
     */
    listTabs(caller) {
        const task = this.tasks.current(caller.sessionId);
        const connections = this.routingConnections(caller.sessionId);
        if (connections.length === 0) {
            return failure('page_unavailable', 'the Browser Flow runtime has not discovered a Browser page for this Session');
        }
        // One page is one guest lease. A Session can have several live panels (a
        // reopened tab, a second window), and each may report the same guests, so the
        // list is keyed by lease rather than concatenated: a duplicate entry would
        // present the same physical page twice with different control leases.
        const byLease = new Map();
        for (const connection of connections) {
            const listed = this.state.listPages(connection.instanceId, connection.generation);
            if (!listed.ok)
                continue;
            for (const page of listed.value.pages) {
                if (!connection.pages.some(candidate => candidate.lease === page.lease))
                    continue;
                const existing = byLease.get(page.lease);
                // Prefer the current binding when several connections report one guest.
                if (existing !== undefined && existing.bound === true && page.bound !== true)
                    continue;
                byLease.set(page.lease, { ...page, url: redactUrl(page.url) });
            }
        }
        if (!task) {
            const pages = [...byLease.values()].flatMap(({ pageId, title, url }) => {
                try {
                    const address = new URL(url);
                    return ['https:', 'http:'].includes(address.protocol) ? [{ pageId, title, url: address.origin }] : [];
                }
                catch {
                    return [];
                }
            });
            return success({ sessionId: caller.sessionId, pages, currentPageId: null, bindingMode: 'plugin' });
        }
        const lease = this.leaseOf(caller);
        const generic = lease.ok ? this.genericFiles.current(lease.value) : undefined;
        const file = lease.ok ? this.importFiles.current(lease.value) : undefined;
        return success({ sessionId: caller.sessionId, pages: [...byLease.values()], bindingMode: 'plugin', currentPageId: lease.ok ? lease.value.lease : null,
            ...(generic ? { fileGrant: { state: generic.state, kind: 'generic', format: generic.format, sha256: generic.sha256, ...(generic.assetRef ? { assetRef: generic.assetRef } : {}), ...(generic.state === 'confirmed' ? { fileGrantId: generic.id } : {}) } } : {}),
            ...(file ? { fileGrant: { state: file.state, kind: file.scope.kind, sha256: file.sha256, rows: file.input.people.length, boundary: 'import_confirmed', ...(file.state === 'confirmed' ? { fileGrantId: file.id } : {}) } } : {}) });
    }
    /**
     * Dispatch one page operation through the caller's lease.
     * @param {ResolvedCaller} caller - resolved caller.
     * @param  op - validated operation payload.
     * @param {AbortSignal} signal - caller cancellation.
     * @param {number} [startedAt] - original Host monotonic admission time, before durable/file work.
     * @param {string} [writeAttemptId] - internal task-owned durable attempt required for writes.
     * @returns  validated dynamic page result or structured refusal.
     */
    async dispatch(caller, op, signal, startedAt = this.now(), writeAttemptId = undefined) {
        if (this.closed)
            return failure('connection_stale', 'the browser control service was unloaded');
        let access;
        try {
            access = this.taskOf(caller, op.kind === 'act');
        }
        catch (error) {
            return this.taskFailure(error);
        }
        const lease = this.leaseOf(caller);
        if (!lease.ok)
            return lease;
        if (op.kind === 'act' && (!writeAttemptId || this.tasks.openTask(access).pendingWrite !== writeAttemptId))
            return failure('invalid_request', 'writes must enter through the task-owned action path');
        if (op.kind === 'act')
            this.tasks.assertReady(access);
        const originalStamp = this.leaseStamp(lease.value);
        if (!lease.value.task || !sameRunScope(access.run, lease.value.task))
            return failure('task_scope_mismatch', 'the page binding belongs to another task revision; observe the current page');
        if (op.target?.documentToken !== undefined && op.target.documentToken !== lease.value.documentToken)
            return failure('stale_observation', 'the target belongs to an earlier document; observe the current page');
        const remaining = this.config.commandBudgetMs - (this.now() - startedAt);
        if (remaining <= 0 || signal?.aborted)
            return failure('deadline_exceeded', 'the total command budget expired before delivery');
        const deadline = new AbortController();
        const timer = setTimeout(() => deadline.abort(), remaining);
        let completion;
        try {
            const cancellation = signal === undefined ? deadline.signal : AbortSignal.any([signal, deadline.signal]);
            const policy = pagePolicy(this.tasks.openTask(access).manifest, lease.value.importKind);
            const operation = this.state.run(lease.value, { ...op, ...(policy ? { pagePolicy: policy } : {}) }, { ...this.config, commandBudgetMs: remaining }, cancellation);
            completion = operation;
            this.pending.add(operation);
            const outcome = await operation;
            if (!outcome.ok)
                return outcome;
            try {
                this.assertCurrent(caller, access, lease.value, originalStamp, false);
            }
            catch (error) {
                return op.kind === 'act' ? failure('unknown_outcome', 'The page answered after the task or binding changed. Check the result before another write.') : this.taskFailure(error);
            }
            if (op.view === 'bjrsj_import') {
                const processing = this.importObservation(caller, lease.value, outcome.value);
                this.pending.add(processing);
                try {
                    return await processing;
                }
                finally {
                    this.pending.delete(processing);
                }
            }
            const redacted = this.redactResult(outcome.value ?? {});
            if (op.kind === 'observe') {
                redacted.contextOnly = false;
                redacted.documentToken = lease.value.documentToken;
                try {
                    const pageRef = await this.tasks.asset(access, 'page', { ...redacted, observationScope: { view: op.view ?? 'page', target: op.target?.elementRef ?? null }, documentToken: lease.value.documentToken, resourceIdentity: pageIdentity(access.run, lease.value, 'observation') }, 'host', { persistOriginal: isExploration(this.tasks.openTask(access).manifest) });
                    redacted.assetRef = pageRef;
                    const event = taskAsset(this.tasks.openTask(access), pageRef, true);
                    redacted.resourceRef = eventResourceDescriptor(event, access.run).id;
                    const judged = navigationVerdict(this.tasks.openTask(access).manifest, redacted);
                    if (judged.verdict === 'entry_reached' && !this.tasks.openTask(access).blocked) {
                        const proofRef = await this.tasks.proof(access, { schemaVersion: 1, kind: 'navigation', run: access.run, pageRef });
                        await this.tasks.relate(access, proofRef, pageRef, 'observed_on');
                        const verified = await this.tasks.verdict(access, judged, proofRef);
                        redacted.navigation = verified === judged.verdict ? judged : { verdict: 'unverified', reason: 'task-evidence-unverified' };
                    }
                }
                catch (error) {
                    return success({ ...redacted, recording: 'failed', writeBlocked: true });
                }
            }
            try {
                this.assertCurrent(caller, access, lease.value, originalStamp, false);
            }
            catch (error) {
                return op.kind === 'act' ? failure('unknown_outcome', 'The page answered after the task or binding changed. Check the result before another write.') : this.taskFailure(error);
            }
            return success(redacted);
        }
        finally {
            clearTimeout(timer);
            if (completion !== undefined)
                this.pending.delete(completion);
        }
    }
    /**
     * Redact URLs inside one page result before it reaches a model.
     * @param  value - page result.
     * @returns  redacted copy.
     */
    redactResult(value) {
        const copy = { ...value };
        delete copy.privateImport;
        delete copy.file;
        for (const key of ['assetRef', 'resourceRef', 'resourceIdentity', 'original'])
            delete copy[key];
        if (typeof copy.url === 'string')
            copy.url = redactUrl(copy.url);
        for (const key of ['matches', 'nodes']) {
            if (!Array.isArray(copy[key]))
                continue;
            copy[key] = copy[key].map(item => (typeof item?.href === 'string' ? { ...item, href: redactUrl(item.href) } : item));
        }
        return copy;
    }
    /**
     * Observe the current Session page.
     * @param {ResolvedCaller} caller - resolved caller.
     * @param {AbortSignal} signal - cancellation.
     * @param {string} [view] - page, scoped import evidence or task.
     * @param {{ref:string,offset:number,projectionId?:string}} [detail] - task detail only.
     * @returns  observation.
     */
    observe(caller, signal, view, detail) { return this.own(() => this.observeOwned(caller, signal, view, detail)); }
    /** @param {ResolvedCaller} caller - actual caller. @param {AbortSignal} signal - cancellation. @param {string} [view] - fixed view. @param {{ref:string,offset:number,projectionId?:string}} [detail] - task-local continuation. @returns  owned observation. */
    async observeOwned(caller, signal, view, detail) {
        if ((view === 'task' || view === 'page' || !view) && !detail && !this.tasks.current(caller.sessionId)) {
            try {
                if ((await this.tasks.readBinding(caller.sessionId)).kind === 'absent')
                    await this.startReadOnly(caller, signal);
            }
            catch (error) {
                return this.taskFailure(error);
            }
        }
        if (view === 'file') {
            try {
                const access = await this.tasks.forSession(caller.sessionId);
                if (!detail?.ref)
                    throw new TaskError('invalid_request', 'file snapshot ref required');
                return success(await this.tasks.fileView(access, detail.ref, detail.offset, this.config.observeMaxChars, detail.projectionId));
            }
            catch (error) {
                return this.taskFailure(error);
            }
        }
        if (view === 'task') {
            try {
                const access = await this.tasks.forSession(caller.sessionId);
                const start = this.tasks.openTask(access).proposalStart;
                if (start?.runId === access.run.runId && this.ctx.agents?.get(caller.sessionId) === caller.agent)
                    start.observedBy = caller.agent;
                if (detail?.query)
                    return success(await this.tasks.queryExploration(access, detail.query, this.config.observeMaxChars));
                if (detail?.ref)
                    return success(await this.tasks.detail(access, detail.ref, detail.offset, this.config.observeMaxChars, detail.projectionId));
                const summary = await this.taskSummary(access, true, signal);
                if (this.ctx.agents?.get(caller.sessionId) !== caller.agent)
                    return failure('agent_mismatch', 'the Agent changed while reading the task');
                this.readRuns.set(caller.agent, access.run.runId);
                return success({ ...summary, ...this.guidance(access) });
            }
            catch (error) {
                return this.taskFailure(error);
            }
        }
        if (signal?.aborted)
            return failure('deadline_exceeded', 'the observation was cancelled before page selection');
        const binding = this.ensureBinding(caller, detail?.pageId);
        if (!binding.ok)
            return binding;
        if (view === 'bjrsj_import') {
            const held = this.leaseOf(caller);
            if (!held.ok)
                return Promise.resolve(held);
            if (!this.importFiles.current(held.value))
                return Promise.resolve(failure('invalid_request', 'prepare a scoped file in the panel before observing import evidence'));
            return this.dispatch(caller, { kind: 'observe', maxChars: this.config.observeMaxChars, maxNodes: this.config.observeMaxNodes, view, ...this.importMetadata(held.value) }, signal);
        }
        return this.dispatch(caller, {
            kind: 'observe', maxChars: this.config.observeMaxChars, maxNodes: this.config.observeMaxNodes, ...(view === 'table' || view === 'region' ? { view, ...(detail?.elementRef ? { target: { documentToken: detail.documentToken, elementRef: detail.elementRef } } : {}) } : {}),
        }, signal);
    }
    /**
     * Locate elements on the current Session page.
     * @param {ResolvedCaller} caller - resolved caller.
     * @param  query - `{ by, value, name? }`.
     * @param {AbortSignal} signal - cancellation.
     * @returns  single match or structured ambiguity.
     */
    async find(caller, query, signal) {
        if (signal?.aborted)
            return failure('deadline_exceeded', 'the lookup was cancelled before page selection');
        const binding = this.ensureBinding(caller);
        if (!binding.ok)
            return binding;
        const outcome = await this.dispatch(caller, { kind: 'find', query, limit: this.config.findMaxMatches }, signal);
        if (!outcome.ok)
            return outcome;
        const value = outcome.value;
        const matches = Array.isArray(value.matches) ? value.matches : [];
        if (!matches.every(isRecord))
            return failure('internal', 'page find returned malformed matches');
        if (value.ambiguous === true || matches.length > 1) {
            const count = matches.length > 1 ? String(matches.length) : 'multiple';
            return failure('ambiguous_match', `${count} elements match this query; narrow it`, {
                documentToken: value.documentToken,
                matches: matches.map(match => ({
                    elementRef: match.elementRef, tag: match.tag, label: match.label, text: match.text,
                })),
            });
        }
        if (matches.length === 0) {
            return failure('not_found', 'no element matches this query', { documentToken: value.documentToken });
        }
        return success({ documentToken: value.documentToken, match: matches[0] });
    }
    /**
     * Dispatch one action on one element.
     * @param {ResolvedCaller} caller - resolved caller.
     * @param  input - action input.
     * @param {AbortSignal} signal - cancellation.
     * @returns  dispatch receipt.
     */
    act(caller, input, signal) { return this.own(() => this.actOwned(caller, input, signal)); }
    /** @param {ResolvedCaller} caller - live caller. @param  input - validated action. @param {AbortSignal} signal - cancellation. @returns  durable write result, with unknowns latched before returning. */
    async actOwned(caller, input, signal) {
        const startedAt = this.now();
        let access;
        // Semantic acknowledgement replay is a read. Store gates only new requests.
        try {
            access = this.taskOf(caller, input.action !== 'explore');
        }
        catch (error) {
            return this.taskFailure(error);
        }
        if (input.action === 'explore') {
            if (signal?.aborted)
                return failure('deadline_exceeded', 'exploration command was cancelled');
            try {
                return success(await this.tasks.explore(access, input.explore, input.requestId, input.expectedVersion, (completed) => {
                    if (this.ctx.agents?.get(caller.sessionId) !== caller.agent)
                        throw new TaskError('agent_mismatch', 'Agent changed while preparing the exploration command');
                    if (completed) {
                        this.state.revoke({ sessionId: caller.sessionId }, 'all task goals proved');
                        this.fileGrants.prune();
                    }
                }));
            }
            catch (error) {
                return this.taskFailure(error);
            }
        }
        if (input.action === 'await_user') {
            if (signal?.aborted)
                return failure('deadline_exceeded', 'the task declaration was cancelled');
            try {
                const waiting = await this.tasks.declareWait(access, input.wait);
                if (this.ctx.agents?.get(caller.sessionId) !== caller.agent)
                    return failure('agent_mismatch', 'the Agent was replaced while recording this declaration');
                return success({ wait: waiting });
            }
            catch (error) {
                return this.taskFailure(error);
            }
        }
        try {
            this.tasks.assertReady(access);
        }
        catch (error) {
            return this.taskFailure(error);
        }
        const held = this.leaseOf(caller);
        if (!held.ok)
            return held;
        const lease = held.value;
        if (input.documentToken !== lease.documentToken)
            return failure('stale_observation', 'the target belongs to an earlier document; observe the current page');
        const stamp = this.leaseStamp(lease);
        let attempt;
        let result;
        let dispatchEntered = false;
        try {
            this.assertCurrent(caller, access, lease, stamp);
            attempt = await this.tasks.beginAttempt(access, input.action);
            const contextRef = await this.tasks.pageContext(access, lease);
            await this.tasks.relate(access, attempt, contextRef, 'observed_on');
            this.assertCurrent(caller, access, lease, stamp);
            if (this.now() - startedAt >= this.config.commandBudgetMs || signal?.aborted)
                throw new TaskError('deadline_exceeded', 'the command expired during durable preparation; no page command was delivered');
            const entry = this.importFiles.current(lease);
            let file;
            const mode = taskFileMode(this.tasks.openTask(access).manifest), generic = mode === 'generic' ? this.genericFiles.current(lease) : undefined;
            if (input.action === 'set_file') {
                if (mode === 'none' || mode === 'generic' && !generic)
                    throw new TaskError('not_authorized', 'this task has no confirmed file capability');
                if (!generic && (!entry?.identityVerified || entry.id !== input.fileGrantId))
                    throw new TaskError('not_authorized', 'a confirmed file and both current identity anchors are required');
                try {
                    file = generic ? await this.genericFiles.dispatch(lease, String(input.fileGrantId)) : await this.importFiles.dispatch(lease, String(input.fileGrantId));
                }
                catch {
                    throw new TaskError('not_authorized', 'the selected file input, source or snapshot changed; do not retry implicitly');
                }
                if (generic?.assetRef)
                    await this.tasks.relate(access, attempt, generic.assetRef, 'selected_from');
                if (entry?.assetRef)
                    await this.tasks.relate(access, attempt, entry.assetRef, 'selected_from');
                this.assertCurrent(caller, access, lease, stamp);
            }
            dispatchEntered = true;
            const dispatched = await this.dispatch(caller, {
                kind: 'act',
                action: input.action,
                target: { documentToken: input.documentToken, elementRef: input.elementRef },
                ...(held.value.importKind ? this.importMetadata(held.value) : {}),
                ...(file ? { file, fileMode: mode } : {}),
                ...(input.value === undefined ? {} : { value: input.value }),
                ...(input.checked === undefined ? {} : { checked: input.checked }),
            }, signal, startedAt, attempt);
            if (file && entry) {
                entry.selectionAttemptId = attempt;
                entry.selectionAcknowledged = dispatched.ok === true && dispatched.value?.action === 'set_file' && dispatched.value?.dispatched === true && dispatched.value?.fileGrantId === entry.id;
            }
            result = dispatched;
        }
        catch (error) {
            result = dispatchEntered ? failure('unknown_outcome', 'write completion could not be established; do not retry') : this.taskFailure(error);
        }
        if (attempt) {
            try {
                await this.tasks.receipt(access, attempt, (result && !result.ok && result.error.code === 'unknown_outcome') ? 'unknown_outcome' : result?.ok ? 'executed' : 'not_executed', input.action === 'set_file' ? { fileGrantId: input.fileGrantId } : {});
            }
            catch (error) {
                return this.taskFailure(error);
            }
        }
        return result;
    }
    /** @param  lease - exact live lease; the control store owns its dynamic metadata. @returns {object} fixed scope and lifetime for the Client. */
    importMetadata(lease) {
        return { importScope: { kind: lease.importKind }, importOwner: JSON.stringify([lease.task, lease.id, lease.epoch, lease.connectionInstanceId, lease.connectionGeneration]), windowMs: this.config.importWindowMs };
    }
    /** @param {ResolvedCaller} caller - original caller. @param  lease - exact lease. @param  value - wire value validated below. @returns {Promise<object>} safe domain judgment; raw evidence stays private. */
    async importObservation(caller, lease, value) {
        const entry = this.importFiles.current(lease);
        if (!entry || this.ctx.agents?.get(caller.sessionId) !== caller.agent)
            return failure('revoked', 'import binding changed during observation');
        try {
            this.importFiles.assertLive(entry, lease);
            if (value?.documentToken !== lease.documentToken)
                throw new Error('document-mismatch');
            const evidence = decodeImportEvidence(value.privateImport);
            const anchors = { unitIds: new Set(), legalIdentities: new Set() };
            for (const body of evidence.unitBodies) {
                const actual = extractIdentity(JSON.parse(body));
                for (const id of actual.unitIds)
                    anchors.unitIds.add(id);
                for (const id of actual.legalIdentities)
                    anchors.legalIdentities.add(id);
            }
            const identity = judgeIdentity({ unitIds: [...anchors.unitIds], legalIdentities: [...anchors.legalIdentities] }, entry.scope);
            entry.identityVerified = identity === 'verified' && evidence.coverage && !evidence.closed && evidence.unitPending === 0;
            const judged = entry.state === 'consumed' && entry.selectionAcknowledged && evidence.fileGrantId === entry.id && evidence.coverage
                ? judgeImport(entry.scope, entry.input.people, evidence.facts)
                : { verdict: 'not_dispatched', reason: 'selection-not-proven', serverAcceptance: 'unknown', rowValidation: 'unknown', importBatch: 'unknown' };
            const qualified = judged.verdict === 'import_confirmed' && identity === 'verified' && evidence.unitPending === 0 && evidence.closed && !evidence.cleanupFailed;
            const result = { ...judged, ...(judged.verdict === 'import_confirmed' && !qualified ? { verdict: 'unknown', reason: 'identity-or-cleanup-unconfirmed', businessJudgment: judged } : {}), identity, cleanupStatus: evidence.cleanupFailed ? 'failed' : evidence.closed ? 'complete' : 'pending', evidenceStatus: 'recorded', qualified };
            await this.importFiles.write(entry, 'observation-' + randomUUID() + '.json', { evidence, result });
            this.importFiles.assertLive(entry, lease);
            if (this.ctx.agents?.get(caller.sessionId) !== caller.agent)
                return failure('revoked', 'import binding changed during observation');
            const access = this.taskOf(caller);
            if (!lease.task || !sameRunScope(access.run, lease.task))
                throw new TaskError('revoked', 'import task/run changed');
            const resultRef = await this.tasks.asset(access, 'import_result', { ...result }, 'code_verified');
            await this.tasks.relate(access, resultRef, await this.tasks.pageContext(access, lease), 'observed_on');
            if (entry?.assetRef)
                await this.tasks.relate(access, resultRef, entry.assetRef, 'validated_by');
            if (result.qualified) {
                const proofRef = await this.tasks.proof(access, { schemaVersion: 1, kind: 'import', run: access.run, scope: entry.scope, documentToken: lease.documentToken, fileRef: entry.assetRef, resultRef, fileGrantId: entry.id, attemptId: entry.selectionAttemptId, evidence, files: [await this.tasks.artifact(access, entry.snapshot, 'snapshot'), await this.tasks.artifact(access, join(entry.runDir, 'dispatch.json'), 'dispatch')] });
                if (entry.selectionAttemptId)
                    await this.tasks.relate(access, entry.selectionAttemptId, resultRef, 'yields');
                await this.tasks.relate(access, proofRef, resultRef, 'derived_from');
                if (await this.tasks.verdict(access, { verdict: result.verdict, qualified: true }, proofRef) !== 'import_confirmed') {
                    result.verdict = 'unknown';
                    result.qualified = false;
                    result.reason = 'task-evidence-unverified';
                }
            }
            else
                await this.tasks.append(access, 'business_verdict', { verdict: result.verdict, qualified: false, source: 'code_verified', run: access.run, resultRef });
            this.importFiles.assertLive(entry, lease);
            return success({ documentToken: lease.documentToken, import: result });
        }
        catch {
            return failure('invalid_request', 'private import evidence could not be validated or recorded');
        }
    }
    /**
     * Wait for one listed condition.
     * @param {ResolvedCaller} caller - resolved caller.
     * @param {object} input - wait input.
     * @param {AbortSignal} signal - cancellation.
     * @returns  wait result.
     */
    wait(caller, input, signal) {
        const fields = input;
        return this.own(async () => {
            try {
                const access = this.taskOf(caller);
                const data = this.tasks.openTask(access);
                if (!data.unhealthy && this.tasks.writable)
                    await this.tasks.append(access, 'waiting', { condition: fields.condition, source: 'host', run: access.run });
            }
            catch (error) {
                return this.taskFailure(error);
            }
            return this.dispatch(caller, {
                kind: 'wait',
                condition: fields.condition,
                target: { documentToken: fields.documentToken, elementRef: fields.elementRef },
                timeoutMs: fields.timeoutMs,
                ...(fields.text === undefined ? {} : { text: fields.text }),
            }, signal);
        });
    }
    /**
     * Detach this caller's control. The page is untouched.
     * @param {ResolvedCaller} caller - resolved caller.
     * @returns {object} release receipt.
     */
    release(caller) {
        const lease = this.state.leaseFor(caller.agent, caller.agentInstanceToken, caller.sessionId);
        if (lease === undefined)
            return success({ released: [], pageRetained: true });
        const revoked = this.state.revoke({ controlLeaseId: lease.id }, 'released by the Agent');
        this.fileGrants.prune();
        if (!revoked.ok)
            return revoked;
        return success({ released: revoked.value.revoked, pageRetained: true });
    }
    /**
     * Register the panel routes and the seven tools.
     *
     * The routes are registered through `ctx.inject(['connection'], ...)`, not a
     * synchronous `ctx.get('connection')`: in the real Host composition the
     * connection service mounts after this plugin, and a synchronous read at
     * `apply` time returns `undefined` and silently drops the channel. Injection
     * defers registration until the service exists and withdraws it with it.
     * @returns {void}
     */
    start() {
        for (const definition of createTools(this, this.config)) {
            const named = (definition);
            this.tools.set(named.name, definition);
            this.disposers.push((this.ctx.tools?.register(definition)));
        }
        const disposed = this.ctx.on?.('agent/disposed', ({ agent }) => {
            const lease = this.state.leaseFor(agent, this.tokenOf(agent), agent.id);
            if (lease)
                this.state.revoke({ controlLeaseId: lease.id }, 'the owning Agent was disposed');
            this.fileGrants.prune();
        });
        if (disposed)
            this.disposers.push(disposed);
        this.ctx.inject?.(['connection'], scope => this.registerRoutes(scope));
        this.ctx.inject?.(['subprocess'], scope => {
            if (scope.subprocess && !this.closed) {
                const detach = this.graph.attach(scope.subprocess);
                scope.effect?.(() => detach, 'browser-flow: graph provider');
            }
        });
    }
    /**
     * Register the exact `/api/browser-flow/*` routes on the authenticated connection.
     * @param {HostContext} scope - the context carrying the `connection` service.
     * @returns {void}
     */
    registerRoutes(scope) {
        const connection = scope.connection;
        const fetch = connection?.fetch;
        if (fetch === undefined || typeof fetch.register !== 'function') {
            scope.logger?.warn?.('browser-flow: the connection service has no fetch registry; the panel channel is unavailable');
            return;
        }
        const routes = [
            { path: `${ROUTE_PREFIX}/hello`, method: 'POST', handler: (request) => this.handleHello(request) },
            { path: `${ROUTE_PREFIX}/poll`, method: 'POST', handler: (request) => this.handlePoll(request) },
            { path: `${ROUTE_PREFIX}/result`, method: 'POST', handler: (request) => this.handleResult(request) },
            { path: `${ROUTE_PREFIX}/invalidate`, method: 'POST', handler: (request) => this.handleInvalidate(request) },
            { path: `${ROUTE_PREFIX}/task`, method: 'POST', handler: (request) => this.handleTask(request) },
            { path: `${ROUTE_PREFIX}/files`, method: 'POST', handler: (request) => this.handleFiles(request) },
            { path: `${ROUTE_PREFIX}/status`, method: 'GET', handler: (request) => this.handleStatus(request) },
        ];
        for (const route of routes) {
            const registered = fetch.register({
                path: route.path,
                methods: [route.method],
                requestBody: 'buffered',
                fetch: async (request) => {
                    try {
                        if (this.closed)
                            return Response.json(failure('connection_stale', 'the browser control service was unloaded'), { status: 409 });
                        return await route.handler(request);
                    }
                    catch (error) {
                        if (error instanceof TaskError)
                            return Response.json(this.taskFailure(error), { status: 409 });
                        this.ctx.logger?.error?.(`browser-flow: ${route.path} failed: ${error instanceof Error ? error.message : String(error)}`);
                        return Response.json(failure('internal', 'the Host could not complete this request'), { status: 500 });
                    }
                },
            });
            if (typeof registered === 'function')
                this.disposers.push(registered);
        }
    }
    /**
     * Read one JSON request body.
     * @param {Request} request - request.
     * @returns {Promise<unknown>} parsed body, or undefined when unparseable.
     */
    async bodyOf(request) {
        try {
            return await request.json();
        }
        catch {
            return undefined;
        }
    }
    /**
     * `POST /hello`: register one panel connection.
     * @param {Request} request - request.
     * @returns {Promise<Response>} verdict.
     */
    async handleHello(request) {
        const hello = validateHello(await this.bodyOf(request));
        if (!hello.ok)
            return Response.json(failure('protocol_violation', hello.reason), { status: 400 });
        const registered = this.state.registerConnection(hello.hello);
        this.fileGrants.prune();
        if (!registered.ok)
            return Response.json(registered, { status: 409 });
        return Response.json(success({
            protocolVersion: PROTOCOL_VERSION,
            generation: registered.value.generation,
            capabilities: {
                observe: true, find: true, act: true, wait: true, release: true, taskProposal: true,
                screenshot: 'unsupported', crossFrame: 'unsupported', visual: 'unsupported',
            },
            tools: [...this.tools.keys()],
        }));
    }
    /**
     * `POST /poll`: take pending commands and refresh the page list.
     * @param {Request} request - request.
     * @returns {Promise<Response>} commands.
     */
    async handlePoll(request) {
        const raw = await this.bodyOf(request);
        if (typeof raw !== 'object' || raw === null) {
            return Response.json(failure('protocol_violation', 'poll body must be an object'), { status: 400 });
        }
        const body = raw;
        if (body.protocolVersion !== PROTOCOL_VERSION)
            return Response.json(failure('protocol_violation', `Host and Client must both reload with protocol v${PROTOCOL_VERSION}`), { status: 400 });
        const { instanceId, connectionGeneration, sessionId, pages } = body;
        if (typeof instanceId !== 'string' || typeof sessionId !== 'string' || !(typeof connectionGeneration === 'number' && Number.isSafeInteger(connectionGeneration))) {
            return Response.json(failure('protocol_violation', 'poll requires instanceId, sessionId and connectionGeneration'), { status: 400 });
        }
        const hello = validateHello({
            kind: 'hello', protocolVersion: PROTOCOL_VERSION, connectionGeneration, sessionId,
            panel: { instanceId, pages },
        });
        if (!hello.ok)
            return Response.json(failure('protocol_violation', hello.reason), { status: 400 });
        const registered = this.state.registerConnection(hello.hello);
        if (!registered.ok)
            return Response.json(registered, { status: 409 });
        let task = this.tasks.current(sessionId);
        const durable = task ? undefined : await this.tasks.readBinding(sessionId);
        let taskBinding = durable?.kind ?? 'bound';
        if (!task && durable?.kind === 'bound') {
            try {
                task = await this.tasks.forSession(sessionId);
            }
            catch {
                taskBinding = 'unavailable';
            }
        }
        const summary = task ? await this.taskSummary(task) : null;
        if (this.closed || !this.state.connectionsFor(sessionId).some(c => c.instanceId === instanceId && c.generation === connectionGeneration))
            return Response.json(failure('connection_stale', 'the runtime connection changed during the task read'), { status: 409 });
        const live = this.ctx.agents?.get(sessionId);
        if (live)
            this.state.retireLeasesOfReplacedAgents(sessionId, live);
        const agent = live ? { id: sessionId, instance: instanceDigest(this.tokenOf(live)) } : null;
        const taskProposal = taskBinding === 'absent' && live ? this.proposals.view(sessionId, this.tokenOf(live)) : null;
        this.fileGrants.prune();
        // Polling mirrors an existing binding; it never restores one after release.
        // Capture sequence before takeCommands increments it for this exact batch.
        const binding = this.panelBinding(instanceId, connectionGeneration, sessionId);
        const taken = binding ? this.state.takeCommands(instanceId, connectionGeneration, this.config) : success({ commands: [], dropped: [] });
        if (!taken.ok)
            return Response.json(taken, { status: 409 });
        if (!this.definitionMenu || this.now() - this.definitionMenu.at >= this.config.pollWaitMs) {
            this.definitionMenu = { at: this.now(), items: listDefinitions(this.tasks.root).map(item => ({ id: item.definition.id, workflows: item.definition.workflows.map(row => ({ id: row.id, description: row.description })) })) };
        }
        return Response.json(success({ task: summary, taskBinding, taskProposal, ...(task ? this.guidance(task) : taskBinding === 'unavailable' ? { nextAction: 'blocked', reason: 'task_unavailable' } : proposalGuidance(taskProposal?.state, taskProposal?.error?.code)),
            definitions: this.definitionMenu.items,
            protocolVersion: PROTOCOL_VERSION, commands: taken.value.commands, dropped: taken.value.dropped, agent, binding }));
    }
    /**
     * `POST /result`: settle one dispatched command.
     * @param {Request} request - request.
     * @returns {Promise<Response>} settlement.
     */
    async handleResult(request) {
        const result = validateResult(await this.bodyOf(request));
        if (!result.ok)
            return Response.json(failure('protocol_violation', result.reason), { status: 400 });
        const settled = this.state.settle(result.result, this.config);
        return Response.json(settled, { status: settled.ok ? 200 : 409 });
    }
    /**
     * `POST /invalidate`: report a page lifecycle change.
     * @param {Request} request - request.
     * @returns {Promise<Response>} applied invalidations.
     */
    async handleInvalidate(request) {
        const raw = await this.bodyOf(request);
        if (typeof raw !== 'object' || raw === null) {
            return Response.json(failure('protocol_violation', 'invalidate body must be an object'), { status: 400 });
        }
        const body = raw;
        if (body.protocolVersion !== PROTOCOL_VERSION)
            return Response.json(failure('protocol_violation', 'invalidate requires protocol v' + PROTOCOL_VERSION), { status: 400 });
        const { instanceId, connectionGeneration, lease, event, documentToken } = body;
        if (typeof instanceId !== 'string' || typeof lease !== 'string' || typeof event !== 'string'
            || !(typeof connectionGeneration === 'number' && Number.isSafeInteger(connectionGeneration))) {
            return Response.json(failure('protocol_violation', 'invalidate requires instanceId, connectionGeneration, lease and event'), { status: 400 });
        }
        if (documentToken !== undefined && typeof documentToken !== 'string') {
            return Response.json(failure('protocol_violation', 'documentToken must be a string when present'), { status: 400 });
        }
        const applied = this.state.reportInvalidation(instanceId, connectionGeneration, lease, event, documentToken);
        this.fileGrants.prune();
        return Response.json(applied, { status: applied.ok ? 200 : 409 });
    }
    /** Validate one request against its registered Session connection. */
    async panelRequest(request) {
        const body = await this.bodyOf(request);
        if (!isRecord(body))
            return failure('protocol_violation', 'request body must be an object');
        const { instanceId, connectionGeneration, sessionId } = body;
        if (body.protocolVersion !== PROTOCOL_VERSION)
            return failure('protocol_violation', `reload Host and Client together with protocol v${PROTOCOL_VERSION}`);
        if (typeof instanceId !== 'string' || typeof sessionId !== 'string' || typeof connectionGeneration !== 'number' || !Number.isSafeInteger(connectionGeneration))
            return failure('invalid_request', 'provide instanceId, connectionGeneration and sessionId');
        const connected = this.state.connectionsFor(sessionId).some(connection => connection.instanceId === instanceId && connection.generation === connectionGeneration);
        if (!connected)
            return failure('connection_stale', 'the request requires this Session current runtime connection');
        return success({ body, instanceId, connectionGeneration, sessionId });
    }
    /** Task lifecycle and user input, independent of automatic page binding. */
    async handleTask(request) {
        const result = await this.own(() => this.taskOwned(request)).catch(error => this.taskFailure(error));
        return result instanceof Response ? result : Response.json(result, { status: 409 });
    }
    async taskOwned(request) {
        const parsed = await this.panelRequest(request);
        if (!parsed.ok)
            return Response.json(parsed, { status: 409 });
        const { body, sessionId } = parsed.value;
        if (Object.keys(body).some(key => !['protocolVersion', 'instanceId', 'connectionGeneration', 'sessionId', 'taskOperation', 'task', 'spec', 'waitId', 'userInput', 'proposalId'].includes(key))
            || typeof body.taskOperation !== 'string' || !['create', 'open', 'revise', 'cancel', 'finish', 'resume', 'dismiss-proposal', 'check-proposal', 'edit-proposal'].includes(body.taskOperation))
            return Response.json(failure('invalid_request', 'provide one supported task operation'), { status: 400 });
        if (body.proposalId !== undefined) {
            if (body.waitId !== undefined || body.userInput !== undefined)
                return Response.json(failure('invalid_request', 'a proposal accepts no waiting input'), { status: 400 });
            if (typeof body.proposalId !== 'string' || !/^proposal-[a-f0-9-]{36}$/.test(body.proposalId))
                return Response.json(failure('invalid_request', 'proposalId is invalid'), { status: 400 });
            if (body.taskOperation === 'dismiss-proposal') {
                if (body.spec !== undefined || body.task !== undefined)
                    return Response.json(failure('invalid_request', 'dismiss-proposal accepts no task specification'), { status: 400 });
                const dismissed = this.dismissTaskProposal(sessionId, body.proposalId);
                return Response.json(dismissed, { status: dismissed.ok ? 200 : 409 });
            }
            if (body.taskOperation !== 'create' && body.taskOperation !== 'check-proposal' && body.taskOperation !== 'edit-proposal')
                return Response.json(failure('invalid_request', 'a proposal can only be confirmed with taskOperation create or dismissed'), { status: 400 });
            if (body.spec !== undefined && body.taskOperation !== 'edit-proposal' || body.task !== undefined)
                return Response.json(failure('invalid_request', 'proposal confirmation uses the stored original; supply no spec or task'), { status: 400 });
            const liveAgent = this.ctx.agents?.get(sessionId);
            if (!liveAgent)
                return Response.json(failure('no_live_agent', 'this Session has no live Agent; start the Session Agent, then confirm the proposal'), { status: 409 });
            const binding = await this.tasks.readBinding(sessionId);
            if (this.closed)
                return Response.json(failure('connection_stale', 'the browser control service was unloaded'), { status: 409 });
            if (!this.state.connectionsFor(sessionId).some(c => c.instanceId === body.instanceId && c.generation === body.connectionGeneration))
                return Response.json(failure('connection_stale', 'the panel connection changed while the task binding was checked; confirm again'), { status: 409 });
            const currentAgent = this.ctx.agents?.get(sessionId);
            if (currentAgent !== liveAgent)
                return Response.json(failure('agent_replaced', 'the live Agent changed while the task binding was checked; retry from the current Agent'), { status: 409 });
            if (binding.kind === 'unavailable')
                return Response.json(failure('task_unavailable', binding.message), { status: 409 });
            if (body.taskOperation === 'edit-proposal') {
                const issue = proposalInputIssue(body.spec);
                if (issue)
                    return Response.json(failure('invalid_request', issue), { status: 400 });
                if (binding.kind === 'bound' || this.tasks.current(sessionId))
                    return Response.json(failure('task_bound', 'open the current task'), { status: 409 });
                const spec = body.spec;
                const edited = this.proposals.edit(sessionId, this.tokenOf(currentAgent), body.proposalId, { ...spec, origins: spec.origins ?? [] });
                return Response.json(edited.ok ? success({ taskBinding: 'absent', taskProposal: edited.value, ...proposalGuidance('pending') }) : edited, { status: edited.ok ? 200 : 409 });
            }
            if (body.taskOperation === 'check-proposal') {
                const proposal = this.proposals.reconcile(sessionId, this.tokenOf(currentAgent), body.proposalId);
                const current = this.tasks.current(sessionId);
                if (current || binding.kind === 'bound')
                    return Response.json(success(await this.taskSummary(current ?? await this.tasks.forSession(sessionId))));
                if (proposal?.state !== 'confirming' || proposal.proposalId !== body.proposalId) {
                    return Response.json(success({ taskBinding: 'absent', taskProposal: proposal, ...proposalGuidance(proposal?.state, proposal?.error?.code) }));
                }
            }
            const confirmed = await this.confirmTaskProposal(sessionId, this.tokenOf(currentAgent), body.proposalId);
            if (!confirmed.ok)
                return Response.json(confirmed, { status: 409 });
            return Response.json(success(await this.taskSummary(confirmed.value)));
        }
        if (['dismiss-proposal', 'check-proposal', 'edit-proposal'].includes(body.taskOperation))
            return Response.json(failure('invalid_request', 'supply the current proposalId'), { status: 400 });
        if (body.taskOperation === 'create') {
            const binding = await this.tasks.readBinding(sessionId);
            if (binding.kind === 'unavailable')
                return Response.json(failure('task_unavailable', binding.message), { status: 409 });
        }
        // Stop routing before disk access, including a request with stale task scope.
        const transition = ['revise', 'cancel', 'finish'].includes(body.taskOperation);
        if (transition) {
            this.taskTransitions.set(sessionId, (this.taskTransitions.get(sessionId) ?? 0) + 1);
            this.state.revoke({ sessionId }, 'task scope or lifecycle changed');
            this.fileGrants.prune();
        }
        try {
            const access = body.taskOperation === 'create' ? await this.tasks.create(sessionId, body.spec) : await this.tasks.forSession(sessionId, body.task);
            let current = access;
            if (body.taskOperation === 'revise')
                current = await this.tasks.revise(access, body.spec);
            else if (body.taskOperation === 'cancel' || body.taskOperation === 'finish') {
                await this.tasks.end(access, body.taskOperation === 'cancel' ? 'cancelled' : 'handed_off');
                if (this.tasks.openTask(access).readOnly)
                    return Response.json(success({ ...await this.taskSummary(access), handoff: 'read_only', historicalLifecycleUnchanged: true }));
            }
            else if (body.taskOperation === 'resume') {
                // Old journals can retain this wait kind. A current automatic binding
                // satisfies the historical input without recreating a page approval UI.
                const agent = this.ctx.agents?.get(sessionId);
                if (this.tasks.openTask(access).waiting?.kind === 'page_authorization') {
                    if (!agent)
                        return Response.json(failure('no_live_agent', 'this Session has no live Agent'), { status: 409 });
                    const binding = this.ensureBinding({ agent, sessionId, agentInstanceToken: this.tokenOf(agent) });
                    if (!binding.ok)
                        return Response.json(binding, { status: 409 });
                    await this.tasks.noteWaitInput(access, 'page_authorization', this.leaseStamp(binding.value));
                }
                await this.tasks.resumeWait(access, body.waitId, body.userInput, (kind, inputRef) => {
                    const live = this.ctx.agents?.get(sessionId);
                    if (!live)
                        return false;
                    const held = this.state.leaseFor(live, this.tokenOf(live), sessionId);
                    if (!held || held.state !== 'active' || !held.task || !sameRunScope(held.task, access.run))
                        return false;
                    if (kind === 'page_authorization')
                        return this.leaseStamp(held) === inputRef;
                    const entry = this.genericFiles.current(held) ?? this.importFiles.current(held);
                    return !!entry && entry.id === inputRef && (kind !== 'file_confirmation' || entry.state === 'confirmed');
                });
            }
            return Response.json(success(await this.taskSummary(current)));
        }
        catch (error) {
            return Response.json(this.taskFailure(error), { status: 409 });
        }
        finally {
            if (transition) {
                const remaining = (this.taskTransitions.get(sessionId) ?? 1) - 1;
                if (remaining)
                    this.taskTransitions.set(sessionId, remaining);
                else
                    this.taskTransitions.delete(sessionId);
            }
        }
    }
    /** Explicit file input; no browser/page approval operation exists. */
    async handleFiles(request) {
        const result = await this.own(() => this.filesOwned(request));
        return result instanceof Response ? result : Response.json(result, { status: 409 });
    }
    async filesOwned(request) {
        const parsed = await this.panelRequest(request);
        if (!parsed.ok)
            return Response.json(parsed, { status: 409 });
        const { body, sessionId } = parsed.value;
        if (Object.keys(body).some(key => !['protocolVersion', 'instanceId', 'connectionGeneration', 'sessionId', 'task', 'fileOperation', 'path', 'scope', 'fileGrantId', 'pageId'].includes(key))
            || !['prepare', 'confirm'].includes(String(body.fileOperation)) || body.pageId !== undefined && typeof body.pageId !== 'string')
            return Response.json(failure('invalid_request', 'provide one supported file input operation'), { status: 400 });
        const agent = this.ctx.agents?.get(sessionId);
        if (!agent)
            return Response.json(failure('no_live_agent', 'this Session has no live Agent'), { status: 409 });
        try {
            const access = await this.tasks.forSession(sessionId, body.task);
            this.tasks.openTask(access, true);
            const caller = { agent, sessionId, agentInstanceToken: this.tokenOf(agent) }, binding = this.ensureBinding(caller, body.pageId);
            if (!binding.ok)
                return Response.json(binding, { status: 409 });
            const held = binding.value, mode = taskFileMode(this.tasks.openTask(access).manifest);
            if (mode === 'none')
                return Response.json(failure('task_scope_mismatch', 'this task does not support file preparation'), { status: 409 });
            if (mode === 'generic' && body.scope !== undefined)
                throw new TaskError('invalid_request', 'generic file preparation takes no business scope');
            const scope = mode === 'legacy_import' && body.fileOperation === 'prepare' ? importScope(body.scope) : undefined;
            if (scope)
                held.importKind = scope.kind;
            const stamp = this.leaseStamp(held), files = mode === 'generic' ? this.genericFiles : this.importFiles;
            const attempt = await this.tasks.beginAttempt(access, body.fileOperation === 'prepare' ? 'prepare_file' : 'confirm_file');
            let preview;
            try {
                this.assertCurrent(caller, access, held, stamp);
                if (body.fileOperation === 'prepare') {
                    preview = mode === 'generic' ? await this.genericFiles.prepare(held, body.path) : await this.importFiles.prepare(held, body.path, scope);
                    this.assertCurrent(caller, access, held, stamp);
                    let entry;
                    if (mode === 'generic') {
                        const e = this.genericFiles.current(held);
                        if (!e)
                            throw new Error('file-grant-missing');
                        entry = e;
                        e.assetRef = await this.tasks.asset(access, 'file', { sha256: e.sha256, bytes: e.bytes, format: e.format, original: await this.tasks.artifact(access, e.snapshot, 'original'), resourceIdentity: fileIdentity(access.run, e.path) });
                        preview = { ...preview, assetRef: e.assetRef };
                    }
                    else {
                        const e = this.importFiles.current(held);
                        if (!e)
                            throw new Error('file-grant-missing');
                        entry = e;
                        e.assetRef = await this.tasks.asset(access, 'file', { sha256: e.sha256, bytes: e.bytes.length, rows: e.input.people.length, kind: e.scope.kind, resourceIdentity: fileIdentity(access.run, e.path) }, 'code_verified');
                    }
                    await this.tasks.relate(access, attempt, entry.assetRef, 'yields');
                    await this.tasks.noteWaitInput(access, 'file_input', entry.id);
                }
                else {
                    if (typeof body.fileGrantId !== 'string')
                        throw new TaskError('invalid_request', 'file grant ID required');
                    files.confirm(held, body.fileGrantId);
                    await this.tasks.noteWaitInput(access, 'file_confirmation', body.fileGrantId);
                    preview = { confirmed: true, fileGrantId: body.fileGrantId, boundary: mode === 'generic' ? 'selected_file_only' : 'import_confirmed' };
                }
                this.assertCurrent(caller, access, held, stamp);
            }
            finally {
                await this.tasks.receipt(access, attempt, 'not_dispatched');
            }
            return Response.json(success({ ...preview, pageId: held.lease, binding: this.panelBinding(held.connectionInstanceId, held.connectionGeneration, sessionId) }));
        }
        catch (error) {
            if (error instanceof TaskError)
                return Response.json(this.taskFailure(error), { status: 409 });
            const reason = error instanceof Error && /^[a-z][a-z0-9-]{0,100}$/.test(error.message) ? error.message : 'file-preparation-failed';
            return Response.json(failure('invalid_request', reason), { status: 409 });
        }
    }
    /**
     * `GET /status`: page and routing state for the runtime.
     * @param {Request} request - request.
     * @returns {Promise<Response>} status.
     */
    async handleStatus(request) {
        const url = new URL(request.url);
        const instanceId = url.searchParams.get('instanceId');
        const generation = Number(url.searchParams.get('connectionGeneration'));
        const sessionId = url.searchParams.get('sessionId');
        if (instanceId === null || !Number.isSafeInteger(generation) || sessionId === null) {
            return Response.json(failure('invalid_request', 'status requires instanceId, connectionGeneration and sessionId'), { status: 400 });
        }
        if (!this.state.connectionsFor(sessionId).some(connection => connection.instanceId === instanceId && connection.generation === generation))
            return Response.json(failure('connection_stale', 'status requires this Session current runtime connection'), { status: 409 });
        const listed = this.state.listPages(instanceId, generation);
        const agent = this.ctx.agents?.get(sessionId);
        return Response.json(success({
            liveAgent: agent != null,
            ...(listed.ok ? listed.value : { pages: [] }),
        }));
    }
    /**
     * Expire abandoned panel connections so a closed panel cannot hold a lease.
     * @returns {void}
     */
    startIdleSweep() {
        const interval = Math.max(1_000, Math.floor(this.config.connectionIdleMs / 4));
        const timer = setInterval(() => {
            if (this.closed)
                return;
            this.state.expireIdleConnections(this.config.connectionIdleMs);
            this.fileGrants.prune();
            this.proposals.prune();
        }, interval);
        timer.unref?.();
        this.idleTimer = () => {
            clearInterval(timer);
            return Promise.resolve();
        };
    }
    /**
     * Release everything this plugin acquired.
     * @returns {Promise<void>} completion.
     */
    close() {
        if (this.closing !== undefined)
            return this.closing;
        this.closed = true;
        this.closing = (async () => {
            this.state.close();
            const graphClosed = this.graph.close().then(() => true, () => false);
            const filesClosed = this.fileGrants.close();
            // Every admitted operation owns a terminal result. Clear proposals only
            // after those operations settle so unload cannot resurrect one.
            await Promise.allSettled([...this.pending]);
            this.proposals.clear();
            await filesClosed;
            await this.tasks.close();
            const graphClean = await graphClosed;
            for (const dispose of [...this.disposers].reverse()) {
                try {
                    await dispose();
                }
                catch (error) {
                    this.ctx.logger?.error?.(`browser-flow: cleanup failed: ${error instanceof Error ? error.message : String(error)}`);
                }
            }
            this.disposers.length = 0;
            await this.idleTimer?.();
            if (!graphClean)
                throw new Error('browser-flow: graph cleanup failed');
        })();
        return this.closing;
    }
}
/**
 * Plugin entry: validate config, create the service, register tools and routes.
 * @param {object} ctx - Host plugin context.
 * @param {unknown} config - raw plugin config.
 * @returns {Promise<void>} after registration.
 */
export async function apply(ctx, config) {
    const resolved = resolveConfig(config);
    const service = new BrowserFlowService(ctx, resolved);
    service.start();
    service.startIdleSweep();
    ctx.effect?.(() => async () => { await service.close(); }, 'browser-flow: service');
    ctx.inject?.(['skills'], scope => {
        if (scope.skills !== undefined) {
            const definitions = listDefinitions(tasksRoot(resolved.localTasksDir, (ctx.get ? ctx.get('profileContext', false) : ctx.profileContext)), id => ctx.logger?.warn?.(`browser-flow: unavailable local definition ${id}`));
            for (const definition of definitions)
                for (const skill of definitionSkills(definition))
                    scope.skills.register(skill);
        }
    });
    ctx.logger?.info?.('browser-flow: ready (plugin-level browser capability; screenshots and cross-frame access are unsupported)');
}
export { monotonicNow };
