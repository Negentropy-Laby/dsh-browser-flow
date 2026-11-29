import { randomUUID } from 'node:crypto';
import { failure, success } from "./protocol.js";
import { validOrigins } from "./task-definitions.js";
const RESULT_RETENTION_MS = 120_000;
const MAX_GOAL = 2_000;
/** @param value - candidate input. @returns Why a proposal input is invalid, or undefined. */
export function proposalInputIssue(value) {
    if (typeof value !== 'object' || value === null || Array.isArray(value))
        return 'proposal must be an object';
    if (Object.keys(value).some(key => key !== 'goal' && key !== 'origins'))
        return 'proposal accepts only goal and origins';
    const { goal, origins } = value;
    if (typeof goal !== 'string' || goal.length === 0 || goal.length > MAX_GOAL || goal.trim().length === 0) {
        return `goal must be non-empty text of at most ${String(MAX_GOAL)} characters`;
    }
    if (!validOrigins(origins))
        return 'origins must contain 1-16 unique exact HTTP(S) origins';
    return undefined;
}
/** @param left - stored origins. @param right - proposed origins. @returns Whether both describe the same exact origin set. */
function sameOrigins(left, right) {
    if (left.length !== right.length)
        return false;
    const sortedLeft = [...left].sort();
    const sortedRight = [...right].sort();
    return sortedLeft.every((origin, index) => origin === sortedRight[index]);
}
/** @param error - failure from task creation. @returns Stable code and message. */
function failureOf(error) {
    if (typeof error === 'object' && error !== null && typeof error.code === 'string') {
        return {
            code: error.code,
            message: typeof error.message === 'string'
                ? error.message
                : 'task creation failed',
        };
    }
    return { code: 'task_storage_failed', message: 'task creation outcome is unknown; correct storage before retrying' };
}
/**
 * Bounded in-memory proposals. Nothing here writes task storage or grants page
 * control; confirmation invokes the TaskStore's existing atomic create path.
 */
export class TaskProposalStore {
    entries = new Map();
    bySession = new Map();
    ttlMs;
    limit;
    now;
    wallNow;
    /**
     * @param options - TTL, record limit, monotonic TTL clock and calendar clock.
     */
    constructor(options) {
        this.ttlMs = options.ttlMs;
        this.limit = options.limit;
        this.now = options.now;
        this.wallNow = options.wallNow ?? (() => Date.now());
    }
    /**
     * Create or return the one pending proposal for a Session.
     * @param sessionId - verified caller Session.
     * @param agentToken - exact live Agent instance token.
     * @param input - validated goal and origins.
     * @returns Proposal identity, or a named refusal.
     */
    propose(sessionId, agentToken, input) {
        this.prune();
        const currentId = this.bySession.get(sessionId);
        if (currentId !== undefined) {
            const current = this.entries.get(currentId);
            if (current !== undefined && current.agentToken !== agentToken) {
                if (current.state === 'confirming')
                    return failure('proposal_busy', 'task creation is in progress; inspect the Session task before proposing again');
                this.remove(current);
            }
            else if (current !== undefined && (current.state === 'dismissed' || current.state === 'failed'))
                this.remove(current);
            else if (current !== undefined && current.state !== 'created') {
                if (current.goal === input.goal && sameOrigins(current.origins, input.origins)) {
                    return success(this.accepted(current));
                }
                return failure('proposal_pending', 'a different task proposal is already awaiting user confirmation');
            }
        }
        this.makeRoom();
        if (this.entries.size >= this.limit) {
            return failure('proposal_limit', 'the proposal capacity is full; ask the user to confirm or dismiss the current proposal');
        }
        const at = this.now();
        const wallAt = this.wallNow();
        const entry = {
            proposalId: `proposal-${randomUUID()}`,
            sessionId,
            agentToken,
            goal: input.goal,
            origins: [...input.origins],
            createdAt: at,
            expiresAt: at + this.ttlMs,
            displayExpiresAt: wallAt + this.ttlMs,
            state: 'pending',
        };
        this.entries.set(entry.proposalId, entry);
        this.bySession.set(sessionId, entry.proposalId);
        return success(this.accepted(entry));
    }
    /**
     * Read the proposal visible to one exact Agent instance.
     * @param sessionId - panel Session.
     * @param agentToken - current live Agent token.
     * @returns Pending/confirming/failed view, or null when none applies.
     */
    view(sessionId, agentToken) {
        this.prune();
        const entry = this.currentFor(sessionId);
        if (entry === undefined || entry.agentToken !== agentToken) {
            if (entry !== undefined && entry.state !== 'confirming')
                this.remove(entry);
            return null;
        }
        if (entry.state === 'created' || entry.state === 'dismissed')
            return null;
        return {
            proposalId: entry.proposalId,
            goal: entry.goal,
            origins: [...entry.origins],
            expiresAt: new Date(entry.displayExpiresAt).toISOString(),
            state: entry.state,
            ...(entry.error === undefined ? {} : { error: { ...entry.error } }),
        };
    }
    /** Fence a confirmation that has not started. A confirming operation already owns creation. */
    reconcile(sessionId, agentToken, proposalId) {
        const view = this.view(sessionId, agentToken);
        if (view?.proposalId === proposalId && view.state === 'pending') {
            const entry = this.entries.get(proposalId);
            this.entries.delete(proposalId);
            entry.proposalId = `proposal-${randomUUID()}`;
            this.entries.set(entry.proposalId, entry);
            this.bySession.set(sessionId, entry.proposalId);
            return { ...view, proposalId: entry.proposalId };
        }
        return view;
    }
    /**
     * Confirm one proposal and create the task exactly once.
     * @param sessionId - current panel Session.
     * @param agentToken - exact live Agent token.
     * @param proposalId - proposal selected by its original text.
     * @param create - existing TaskStore create operation.
     * @returns Created task, an already-created result, or a refusal.
     */
    async confirm(sessionId, agentToken, proposalId, create) {
        this.prune();
        const entry = this.entries.get(proposalId);
        if (entry === undefined || entry.sessionId !== sessionId) {
            return failure('proposal_expired', 'this task proposal is no longer available; ask the Agent to submit it again');
        }
        if (entry.agentToken !== agentToken) {
            if (entry.state !== 'confirming')
                this.remove(entry);
            return failure('agent_replaced', 'the task proposal belongs to a previous Agent instance; ask the Agent to propose it again');
        }
        if (entry.state === 'created' && entry.taskId !== undefined)
            return success(entry.taskId);
        if (entry.state === 'failed')
            return failure(entry.error?.code ?? 'task_storage_failed', entry.error?.message ?? 'task creation failed');
        if (entry.state === 'confirming') {
            return entry.operation === undefined ? failure('proposal_busy', 'task creation is already in progress') : entry.operation;
        }
        if (entry.state !== 'pending')
            return failure('proposal_expired', 'this task proposal is no longer available');
        if (this.now() >= entry.expiresAt) {
            this.remove(entry);
            return failure('proposal_expired', 'this task proposal expired; ask the Agent to submit it again');
        }
        entry.state = 'confirming';
        const operation = Promise.resolve()
            .then(() => create({ goal: entry.goal, origins: [...entry.origins] }))
            .then((access) => {
            entry.state = 'created';
            entry.taskId = access.scope.taskId;
            entry.expiresAt = this.now() + RESULT_RETENTION_MS;
            entry.displayExpiresAt = this.wallNow() + RESULT_RETENTION_MS;
            entry.operation = undefined;
            if (this.bySession.get(entry.sessionId) === entry.proposalId)
                this.bySession.delete(entry.sessionId);
            return success(access.scope.taskId);
        }, (error) => {
            const refused = failureOf(error);
            entry.state = 'failed';
            entry.error = refused;
            entry.expiresAt = this.now() + RESULT_RETENTION_MS;
            entry.displayExpiresAt = this.wallNow() + RESULT_RETENTION_MS;
            entry.operation = undefined;
            return failure(refused.code, refused.message);
        });
        entry.operation = operation;
        return operation;
    }
    /**
     * Dismiss one pending proposal without touching a task or page control.
     * @param sessionId - current panel Session.
     * @param proposalId - exact proposal.
     * @returns Dismissal receipt.
     */
    dismiss(sessionId, proposalId) {
        this.prune();
        const entry = this.entries.get(proposalId);
        if (entry === undefined || entry.sessionId !== sessionId) {
            return failure('proposal_expired', 'this task proposal is no longer available');
        }
        if (entry.state === 'confirming' || entry.state === 'created') {
            return failure('proposal_busy', 'task creation already started; verify the task instead of dismissing it');
        }
        this.remove(entry);
        return success({ dismissed: true });
    }
    /** Remove expired proposals and retained results. */
    prune() {
        const at = this.now();
        for (const entry of [...this.entries.values()]) {
            if (entry.state === 'confirming')
                continue;
            if (at < entry.expiresAt)
                continue;
            this.remove(entry);
        }
    }
    /** Drop every proposal when the Host unloads. */
    clear() {
        this.entries.clear();
        this.bySession.clear();
    }
    /** @param sessionId - panel Session. @returns Current entry, if any. */
    currentFor(sessionId) {
        const id = this.bySession.get(sessionId);
        return id === undefined ? undefined : this.entries.get(id);
    }
    /** @param entry - stored proposal. @returns Public accepted representation. */
    accepted(entry) {
        return {
            proposalId: entry.proposalId,
            goal: entry.goal,
            origins: [...entry.origins],
            expiresAt: new Date(entry.displayExpiresAt).toISOString(),
            status: 'awaiting_user_confirmation',
        };
    }
    /** @param entry - stored proposal. @returns void */
    remove(entry) {
        this.entries.delete(entry.proposalId);
        if (this.bySession.get(entry.sessionId) === entry.proposalId)
            this.bySession.delete(entry.sessionId);
    }
    /** Evict the oldest retained terminal record when the hard limit is reached. */
    makeRoom() {
        if (this.entries.size < this.limit)
            return;
        const terminal = [...this.entries.values()]
            .filter(entry => entry.state !== 'pending' && entry.state !== 'confirming')
            .sort((left, right) => left.createdAt - right.createdAt);
        while (this.entries.size >= this.limit && terminal.length > 0) {
            const entry = terminal.shift();
            if (entry !== undefined && entry.state !== 'confirming')
                this.remove(entry);
        }
    }
}
