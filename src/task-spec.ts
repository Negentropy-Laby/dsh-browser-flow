/** Exact task-scope origins. Only definition-free generic tasks may omit this restriction. */
export function validOrigins(value: unknown, allowEmpty = false) : value is string[] {
  return Array.isArray(value) && (allowEmpty || value.length > 0) && value.length <= 16 && value.every(item => {
    if (typeof item !== 'string' || item.length>512) return false
    try { const url = new URL(item); return ['http:', 'https:'].includes(url.protocol) && url.origin === item && !url.username && !url.password } catch { return false }
  }) && new Set(value).size === value.length
}

export interface ProposalSpec {
  goal: string
  origins: string[]
  criteria?: string[]
  constraints?: string[]
}

/** Text lists accepted by task persistence, including released task manifests. */
export function validConditions(value:unknown):value is string[] {
  return Array.isArray(value)&&value.length<=32&&value.every(item=>typeof item==='string'&&item.length>0&&item.length<=1000)
}

/** Validate generic exploration fields before either displaying or saving a proposal. */
export function validProposalFields(value:Record<string,unknown>):boolean {
  return typeof value.goal==='string'&&!!value.goal.trim()&&value.goal.length<=2000
    &&validOrigins(value.origins===undefined?[]:value.origins,true)
    &&(value.criteria===undefined||validConditions(value.criteria)&&value.criteria.every(item=>!!item.trim()))
    &&(value.constraints===undefined||validConditions(value.constraints))
}
