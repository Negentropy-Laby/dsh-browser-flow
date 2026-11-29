/** Exact task-scope origins. Only definition-free generic tasks may omit this restriction. */
export function validOrigins(value, allowEmpty = false) {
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
export function validConditions(value) {
    return Array.isArray(value) && value.length <= 32 && value.every(item => typeof item === 'string' && item.length > 0 && item.length <= 1000);
}
/** Validate generic exploration fields before either displaying or saving a proposal. */
export function validProposalFields(value) {
    return typeof value.goal === 'string' && !!value.goal.trim() && value.goal.length <= 2000
        && validOrigins(value.origins === undefined ? [] : value.origins, true)
        && (value.criteria === undefined || validConditions(value.criteria) && value.criteria.every(item => !!item.trim()))
        && (value.constraints === undefined || validConditions(value.constraints));
}
