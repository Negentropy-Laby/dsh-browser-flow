/** Exact task-scope origins. Only definition-free generic tasks may omit this restriction. */
export declare function validOrigins(value: unknown, allowEmpty?: boolean): value is string[];
export interface ProposalSpec {
    goal: string;
    origins: string[];
    criteria?: string[];
    constraints?: string[];
}
/** Text lists accepted by task persistence, including released task manifests. */
export declare function validConditions(value: unknown): value is string[];
/** Validate generic exploration fields before either displaying or saving a proposal. */
export declare function validProposalFields(value: Record<string, unknown>): boolean;
