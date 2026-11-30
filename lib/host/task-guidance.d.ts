/** The next task-level action shared by model tools and the panel. */
export type NextAction = 'propose_task' | 'await_review' | 'check_creation' | 'read_task' | 'continue_task' | 'wait_user' | 'continue_session' | 'check_session' | 'new_session' | 'blocked';
export interface Guidance {
    nextAction: NextAction;
    reason?: string;
}
export declare function proposalGuidance(state?: 'pending' | 'confirming' | 'failed', code?: string): Guidance;
export declare function taskGuidance(state: string, delivery: string | undefined, read: boolean, block?: string): Guidance;
