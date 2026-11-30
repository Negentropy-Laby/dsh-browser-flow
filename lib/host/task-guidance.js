export function proposalGuidance(state, code) {
    if (state === 'failed')
        return { nextAction: 'blocked', reason: code ?? 'task_storage_failed' };
    if (state === 'confirming')
        return { nextAction: 'check_creation' };
    return { nextAction: state === 'pending' ? 'await_review' : 'propose_task' };
}
export function taskGuidance(state, delivery, read, block) {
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
