/** The next task-level action shared by model tools and the panel. */
export type NextAction='propose_task'|'await_review'|'check_creation'|'read_task'|'continue_task'|'wait_user'|'continue_session'|'check_session'|'new_session'|'blocked'
export interface Guidance {nextAction:NextAction; reason?:string}

export function proposalGuidance(state?:'pending'|'confirming'|'failed',code?:string):Guidance {
  if(state==='failed')return {nextAction:'blocked',reason:code??'task_storage_failed'}
  if(state==='confirming')return {nextAction:'check_creation'}
  return {nextAction:state==='pending'?'await_review':'propose_task'}
}

export function taskGuidance(state:string,delivery:string|undefined,read:boolean,block?:string):Guidance {
  if(block)return {nextAction:'blocked',reason:block}
  if(['completed','cancelled','handed_off','read_only'].includes(state))return {nextAction:'new_session'}
  if(state==='awaiting_user')return {nextAction:'wait_user'}
  if(state!=='active')return {nextAction:'blocked',reason:state}
  if(read)return {nextAction:'continue_task'}
  if(delivery==='manual')return {nextAction:'continue_session'}
  if(delivery==='unknown')return {nextAction:'check_session'}
  return {nextAction:'read_task'}
}
