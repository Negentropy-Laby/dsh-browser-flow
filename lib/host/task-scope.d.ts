export type TaskId = string & {
    readonly __browserTaskId: "TaskId";
};
export type ProfileId = string & {
    readonly __browserProfileId: "ProfileId";
};
export type RunId = string & {
    readonly __browserRunId: "RunId";
};
export type TaskScope = {
    profileId: ProfileId;
    taskId: TaskId;
    ownerSessionId: string;
    scopeRevision: number;
};
export type RunScope = TaskScope & {
    runId: RunId;
    workflowRef: string;
};
/** Stable Host identity bytes; changing this field order changes existing IDs. */
export declare function runIdentity(run: RunScope): readonly [ProfileId, TaskId, string, number, RunId, string];
/** Go's Scope struct field order for the separate direct-IPC fallback encoding. */
export declare function orderedRunScope(run: RunScope): RunScope;
/** Browser Flow v3 task and run identifiers, shared by Host and Client. */
/** @param {unknown} value - JSON value. @returns {value is Record<string, unknown>} object. */
/** @param {unknown} value - scope from disk/wire. @returns {value is TaskScope} validated public identifiers. */
export declare function validTaskScope(value: unknown): value is TaskScope;
/** @param {unknown} value - run scope. @returns {value is RunScope} complete run identity. */
export declare function validRunScope(value: unknown): value is RunScope;
/** @param {TaskScope} left - one scope. @param {TaskScope} right - another scope. @returns {boolean} exact task ownership/revision. */
export declare function sameTaskScope(left: TaskScope, right: TaskScope): boolean;
/** @param {RunScope} left - one run. @param {RunScope} right - another run. @returns {boolean} exact task/run. */
export declare function sameRunScope(left: RunScope, right: RunScope): boolean;
/** Host capability; a workflow name alone never selects file authority. */
export type FileMode = 'generic' | 'legacy_import' | 'none';
export declare function taskFileMode(m: {
    schemaVersion?: number;
    adapter: string;
    workflowRef: string;
}): FileMode;
/** Generations with goal-linked intents and evidence freshness checks. */
export declare const hasGoalLinks: (version: unknown) => version is 4 | 3;
