import { hasGoalLinks } from "./task-scope.js";
/** Host safety facts plus optional Go projections. This module contains no graph algorithm. */
import { isExploration, seedExploration, explorationState } from "./task-exploration.js";
import { taskFacts, taskCoverage } from "./task-facts.js";
import { eventResourceDescriptor } from "./task-resources.js";
import { record } from "./graph/protocol.js";
import { validRunScope } from "./task-scope.js";
export function constraintSources(task) {
    return {
        dispatch: { owner: 'host', origins: task.manifest.origins, checks: ['session_and_run', 'page_identity', 'task_scope', 'human_wait', 'pending_or_unknown_write'] },
        conditions: { hostChecked: taskFacts(task).criteria.filter(c => c.source === 'code_verified').map(c => c.id), agentAuthored: { operation: 'check_evidence', evaluatedBy: 'host' } },
        hints: { owner: 'agent', text: task.manifest.constraints },
    };
}
/** Select linked work for unresolved goals before including recent history. */
function goalFocus(task, budget) {
    const state = explorationState(task);
    const unverified = new Set(task.unverifiedGoals);
    const goals = [...state.nodes.values()].filter(n => n.kind === 'goal' && (n.state !== 'met' || unverified.has(n.id)));
    const links = new Map();
    for (const edge of state.edges) {
        if (edge.relation === 'serves_goal' || edge.relation === 'proves') {
            const related = links.get(edge.to) ?? [];
            related.push(edge.from);
            links.set(edge.to, related);
        }
    }
    const yields = new Map();
    for (const node of state.nodes.values()) {
        if (node.kind !== 'fact' || typeof node.data.intent_id !== 'string')
            continue;
        const facts = yields.get(node.data.intent_id) ?? [];
        facts.push(node.id);
        yields.set(node.data.intent_id, facts);
    }
    const items = [];
    const focus = { total: goals.length, items, query: 'list_goals', truncated: goals.length > 0 };
    for (const goal of goals) {
        const linked = links.get(goal.id) ?? [];
        const directions = linked.filter(id => state.nodes.get(id)?.kind === 'intent');
        const ready = directions.filter(id => ['running', 'open', 'blocked'].includes(state.nodes.get(id).state));
        const evidence = new Set();
        for (const id of linked) {
            const fact = state.nodes.get(id);
            if (fact?.kind === 'fact')
                evidence.add(id);
        }
        for (const direction of directions)
            for (const id of yields.get(direction) ?? [])
                evidence.add(id);
        const direct = [...evidence];
        for (const factId of direct) {
            const refs = state.nodes.get(factId)?.data.evidence_refs;
            if (Array.isArray(refs))
                for (const ref of refs)
                    if (typeof ref === 'string')
                        evidence.add(ref);
        }
        const item = { id: goal.id, text: String(goal.data.text).slice(0, 120), directions: (ready.length ? ready : directions).slice(0, 3), evidence: [...evidence].slice(0, 4), details: goal.id };
        items.push(item);
        if (JSON.stringify(focus).length > budget) {
            item.text = '';
            item.directions.length = Math.min(1, item.directions.length);
            item.evidence.length = Math.min(1, item.evidence.length);
            if (JSON.stringify(focus).length > budget) {
                items.pop();
                break;
            }
        }
    }
    focus.truncated = items.length < goals.length;
    return focus;
}
/** @param {import('./task-store.ts').TaskData} task - opened task. @param {import('./graph/protocol.ts').GraphConfig} config - resolved graph limits. @returns {import('./graph/protocol.ts').GraphInput} safe replay input without original assets or physical paths. */
export function graphInput(task, config) {
    const run = { ...task.manifest.scope, runId: task.manifest.runId, workflowRef: task.manifest.workflowRef }, facts = taskFacts(task);
    const semantic = (change) => ({ nodes: change.nodes.map(n => ({ id: n.id, kind: n.kind, source: n.source, data: { state: n.state, ...(n.kind === 'intent' ? { priority: Number(n.data.priority) } : {}), ...(n.kind === 'fact' ? { confidence: String(n.data.confidence) } : {}), ...(n.kind === 'goal' ? { mandatory: n.data.mandatory === true } : {}) } })), edges: change.edges, updates: change.updates, round: change.round, completed: change.completed });
    const events = task.events.map(event => {
        const row = event.data, declared = (event.type === 'created' || event.type === 'revise') && row.manifest && typeof row.manifest === 'object' ? row.manifest : undefined;
        const scope = declared ? { ...declared.scope, runId: declared.runId, workflowRef: declared.workflowRef } : validRunScope(row.run) ? row.run : run;
        const safe = { seq: event.seq, hash: event.hash, type: event.type, run: scope };
        if (declared) {
            safe.goal = declared.goal.slice(0, 4000);
            if (isExploration(declared))
                safe.semantic = semantic(seedExploration(declared));
        }
        if (event.type === 'exploration')
            safe.semantic = semantic(row.changes);
        if (event.type === 'asset') {
            safe.id = String(row.id);
            safe.kind = String(row.kind);
            safe.source = String(row.source);
            safe.resource = eventResourceDescriptor(event, scope);
            if (row.kind === 'page' && row.data && typeof row.data === 'object' && 'documentToken' in row.data && typeof row.data.documentToken === 'string')
                safe.documentToken = row.data.documentToken.slice(0, 200);
        }
        if (event.type === 'attempt') {
            safe.id = String(row.attemptId);
            safe.action = String(row.action);
            if (typeof row.intentId === 'string')
                safe.intentId = row.intentId;
        }
        if (event.type === 'receipt') {
            safe.id = String(row.attemptId);
            safe.outcome = String(row.outcome);
        }
        if (event.type === 'edge') {
            safe.id = String(row.id);
            safe.from = String(row.from);
            safe.to = String(row.to);
            safe.relation = String(row.relation);
        }
        return safe;
    });
    const protectedRefs = new Set([task.pendingWrite ?? '']);
    if (facts.proofRef) {
        protectedRefs.add(facts.proofRef);
        const proof = task.checkedProofs?.get(facts.proofRef)?.value;
        for (const key of ['attemptId', 'fileRef', 'resultRef', 'pageRef'])
            if (proof && typeof proof[key] === 'string')
                protectedRefs.add(proof[key]);
    }
    for (const e of events)
        for (const n of e.semantic?.nodes ?? [])
            if (n.data.state === 'origin')
                protectedRefs.add(n.id);
    if (isExploration(task.manifest)) {
        const state = explorationState(task);
        for (const n of state.nodes.values())
            if (n.state === 'origin' || state.edges.some(e => e.from === n.id && e.relation === 'proves'))
                protectedRefs.add(n.id);
    }
    protectedRefs.delete('');
    return { ...(task.unverifiedGoals?.length ? { unverifiedGoals: task.unverifiedGoals } : {}), ...(isExploration(task.manifest) ? { exploration: true } : {}), scope: run, version: events.length, tailHash: events.at(-1)?.hash ?? '', goal: task.manifest.goal.slice(0, 4000), constraints: task.manifest.constraints, criteria: facts.criteria, events, protected: [...protectedRefs].sort(), proofRef: facts.proofRef ?? '', proofSeq: facts.sourceSeq ?? 0, coldRounds: config.graphColdRounds, minGroup: config.graphMinGroup, liveDocumentToken: task.liveDocumentToken ?? '' };
}
/** @param {import('./task-store.ts').TaskData} task - current Host data. @param {number} budget - optional display budget. @param {Record<string,unknown>|undefined} derived - validated Go view. @param {string} reason - component status. @param {boolean} writable - current durable writer availability. @param {string} [projectionId] - kernel-versioned safe input identity. @returns {Record<string,unknown>} five-module view with Host authority over safety and criteria. */
export function taskView(task, budget, derived, reason, writable, projectionId, cleanup) {
    const facts = taskFacts(task), scope = task.manifest.scope;
    const state = task.readOnly ? 'read_only' : task.blocked || task.unhealthy ? 'write_blocked' : task.waiting && task.state === 'active' ? 'awaiting_user' : task.state;
    const sources = task.events.slice(-8).map(event => ({ seq: event.seq, hash: event.hash, type: event.type }));
    const waiting = task.state === 'active' && task.waiting ? { id: task.waiting.id, kind: task.waiting.kind, owner: 'user', source: 'model_declared', reason: task.waiting.reason, resumeCondition: task.waiting.resumeCondition } : null;
    const unknown = task.events.filter(event => event.type === 'receipt' && event.data.outcome === 'unknown_outcome').map(event => event.data.attemptId);
    const focus = hasGoalLinks(task.manifest.schemaVersion) ? goalFocus(task, Math.floor(budget / 2)) : undefined;
    const active = { ...(focus ? { goalFocus: focus } : {}), pageControl: task.liveDocumentToken ? 'bound' : 'unavailable', waiting, waitingRef: waiting ? 'waiting' : null, taskId: scope.taskId, contextVersion: task.events.length, state, goal: task.manifest.goal.slice(0, 1000), writeBlocked: !!task.readOnly || task.blocked || task.unhealthy || !writable, logHealthy: !task.unhealthy, businessVerdict: facts.verdict, sourceSeq: facts.sourceSeq,
        storage: { schemaVersion: task.manifest.schemaVersion ?? null, readOnly: !!task.readOnly, issue: task.storageIssue ?? null }, evidenceIssues: task.evidenceIssues ?? [], unmetCriteria: facts.criteria.filter(row => row.status !== 'passed').map(row => row.id), criteriaRef: 'criteria', coverageRef: 'coverage', coverage: ((c) => ({ total: c.total, verified: c.verified, unverified: c.unverified, ratio: c.ratio }))(taskCoverage(task, facts)), currentRun: task.manifest.runId, pendingAttempts: task.pendingWrite ? [task.pendingWrite] : [], unknownOutcomes: unknown, sources,
        graph: { status: derived ? 'ready' : 'unavailable', reason, ...(projectionId ? { projectionId } : {}), ...(cleanup ? { cleanup } : {}), kernelVersion: '6' }, complete: false };
    const procedural = (derived?.procedural_law_index ?? {}), technical = { ...(derived?.technical_law_index ?? {}) }, graph = (derived?.knowledge_graph ?? {}), selection = { ...(derived?.active_context ?? {}) };
    const pageAssets = (value) => Array.isArray(value) ? value.map(row => record(row) && row.kind === 'page' ? { ...row, validity: task.liveDocumentToken && row.documentToken === task.liveDocumentToken ? 'current_bound_document' : 'historical' } : row) : value;
    if (technical.assets !== undefined)
        technical.assets = pageAssets(technical.assets);
    if (selection.recentAssets !== undefined)
        selection.recentAssets = pageAssets(selection.recentAssets);
    const history = task.events.filter(event => ['waiting', 'wait_requested', 'wait_resolved'].includes(event.type)).slice(-4).map(event => ({ sourceSeq: event.seq, type: event.type }));
    const value = { basic_law_index: { events: task.events.length, healthy: !task.unhealthy, recent: sources }, procedural_law_index: { ...procedural, goal: { text: task.manifest.goal, source: 'user_declared' }, constraints: task.manifest.constraints, ...(hasGoalLinks(task.manifest.schemaVersion) ? { constraintSources: constraintSources(task) } : {}), criteria: facts.criteria, waiting: waiting ? [waiting] : [], historicalWaiting: history }, technical_law_index: technical, knowledge_graph: graph, active_context: { ...selection, ...active, complete: !!derived && selection.complete === true } };
    if (JSON.stringify(value).length <= budget)
        return value;
    const compact = { basic_law_index: { events: task.events.length, healthy: !task.unhealthy }, procedural_law_index: { details: 'goal', criteriaRef: 'criteria' }, technical_law_index: { details: 'graph' }, knowledge_graph: { details: 'graph', views: graph.views, digestCount: graph.digestCount ?? 0 }, active_context: { ...active, goal: active.goal.slice(0, 40), waiting: waiting ? { ...waiting, reason: waiting.reason.slice(0, 80), resumeCondition: waiting.resumeCondition.slice(0, 80) } : null, sources: [], unmetCriteria: active.unmetCriteria.slice(0, 2), unmetCount: active.unmetCriteria.length, unknownOutcomes: unknown.slice(0, 2), unknownCount: unknown.length, evidenceIssues: active.evidenceIssues.slice(0, 2), evidenceIssueCount: active.evidenceIssues.length, truncated: true, complete: false } };
    if (focus) {
        compact.knowledge_graph.views = { assets: { details: 'graph:assets' }, exploration: { details: 'graph:exploration' } };
        const active = compact.active_context;
        if (JSON.stringify({ ...compact, active_context: { ...active, goalFocus: undefined } }).length + 90 > budget) {
            active.goal = '';
            active.unmetCriteria = [];
            active.evidenceIssues = [];
            active.unknownOutcomes = [];
            if (active.waiting)
                active.waiting = { ...active.waiting, reason: '', resumeCondition: '' };
        }
        const used = JSON.stringify(compact).length - JSON.stringify(focus).length;
        compact.active_context.goalFocus = goalFocus(task, Math.max(0, budget - used));
    }
    return compact;
}
