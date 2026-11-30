import type { RequestHistory, RequestSource } from './request-source.ts';
import { type Result, type TaskProposalView } from './protocol.ts';
import { type ProposalSpec } from './task-spec.ts';
import type { TaskAccess } from './task-store.ts';
/** One Agent proposal before the user confirms it. */
export type TaskProposalInput = ProposalSpec;
/** The proposal's public wire representation, bounded for the panel. */
export interface TaskProposalAccepted extends ProposalSpec {
    proposalId: string;
    expiresAt: string;
    status: 'awaiting_user_confirmation';
    nextAction: 'await_review' | 'check_creation';
}
export declare function proposalInputIssue(value: unknown): string | undefined;
/**
 * Bounded in-memory proposals. Nothing here writes task storage or grants page
 * control; confirmation invokes the TaskStore's existing atomic create path.
 */
export declare class TaskProposalStore {
    private readonly entries;
    private readonly bySession;
    private readonly ttlMs;
    private readonly limit;
    private readonly now;
    private readonly wallNow;
    /**
     * @param options - TTL, record limit, monotonic TTL clock and calendar clock.
     */
    constructor(options: {
        ttlMs: number;
        limit: number;
        now: () => number;
        wallNow?: () => number;
    });
    /**
     * Create or return the one pending proposal for a Session.
     * @param sessionId - verified caller Session.
     * @param agentToken - exact live Agent instance token.
     * @param input - validated goal and origins.
     * @returns Proposal identity, or a named refusal.
     */
    propose(sessionId: string, agentToken: string, input: TaskProposalInput, source?: RequestSource): Result<TaskProposalAccepted>;
    /**
     * Read the proposal visible to one exact Agent instance.
     * @param sessionId - panel Session.
     * @param agentToken - current live Agent token.
     * @returns Pending/confirming/failed view, or null when none applies.
     */
    view(sessionId: string, agentToken: string): TaskProposalView | null;
    /** Replace only the exact pending proposal reviewed by this Agent and Session. */
    edit(sessionId: string, agentToken: string, proposalId: string, spec: ProposalSpec): Result<TaskProposalView>;
    /** Fence a confirmation that has not started. A confirming operation already owns creation. */
    reconcile(sessionId: string, agentToken: string, proposalId: string): TaskProposalView | null;
    private replaceId;
    /**
     * Confirm one proposal and create the task exactly once.
     * @param sessionId - current panel Session.
     * @param agentToken - exact live Agent token.
     * @param proposalId - proposal selected by its original text.
     * @param create - existing TaskStore create operation.
     * @returns Created task, an already-created result, or a refusal.
     */
    confirm(sessionId: string, agentToken: string, proposalId: string, create: (spec: TaskProposalInput, history: RequestHistory) => Promise<TaskAccess>): Promise<Result<string>>;
    /**
     * Dismiss one pending proposal without touching a task or page control.
     * @param sessionId - current panel Session.
     * @param proposalId - exact proposal.
     * @returns Dismissal receipt.
     */
    dismiss(sessionId: string, proposalId: string): Result<{
        dismissed: true;
    }>;
    /** Remove expired proposals and retained results. */
    prune(): void;
    /** Drop every proposal when the Host unloads. */
    clear(): void;
    /** @param sessionId - panel Session. @returns Current entry, if any. */
    private currentFor;
    /** @param entry - stored proposal. @returns Public accepted representation. */
    private accepted;
    /** @param entry - stored proposal. @returns void */
    private remove;
    /** Evict the oldest retained terminal record when the hard limit is reached. */
    private makeRoom;
}
