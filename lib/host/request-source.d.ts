import { type ProposalSpec } from './task-spec.ts';
export interface RequestSource {
    sessionId: string;
    messageId: string;
    rpcId: string;
    seq: number;
}
export interface UserRequest {
    source: RequestSource;
    text?: string;
}
export interface ProposalVersion {
    proposalId: string;
    spec: ProposalSpec;
}
export interface RequestHistory {
    source: RequestSource | null;
    versions: ProposalVersion[];
}
/** Select the single owner RPC message admitted to the turn containing this exact tool call. */
export declare function resolveRequest(sessionId: string, callId: string | undefined, events: readonly unknown[]): UserRequest | undefined;
/** Check the ownership and bounded snapshots recovered from a task journal. */
export declare function validRequestHistory(value: unknown, sessionId: string, direct?: boolean): value is RequestHistory;
