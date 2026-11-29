/** JSON response decoding for the panel's existing authenticated routes. */
import {isRecord,validateCommand,PROTOCOL_VERSION,type CommandEnvelope,type TaskProposalView,type TaskBindingState} from './protocol.ts'
import type {PageOperation} from './clientcore.ts'
import {validRunScope,type RunScope} from './task-scope.ts'
import type {PagePolicy} from './page/input.ts'

export interface PageChoice {pageId:string;title:string;url:string}
export interface PanelError {code:string;message:string;pages?:PageChoice[]}
export interface TaskSummary extends Record<string,unknown> {
  fileMode?:import('./task-scope.ts').FileMode;task:RunScope;state:string;goal:string;adapter:string;writeBlocked:boolean;origins:string[];contextVersion?:number
  active_context?:{waiting?:{id:string;reason:string;resumeCondition:string}|null}
}
export interface DefinitionOption {id:string;workflows:{id:string;description:string}[]}
export interface AgentSummary {id:string;instance:string;boundLeaseCount?:number;controlLeaseIds?:string[]}
export interface FilePreview {pageId?:string;fileGrantId:string;path:string;sha256:string;bytes:number;rows:number;kind:string;confirmed?:boolean}
/** Host-issued execution identity, established automatically for a browser operation. */
export interface BrowserBinding {
  task:RunScope;controlLeaseId:string;lease:string;partition:string;tabId:string;documentToken:string
  epoch:number;nextSequence:number;connectionGeneration:number;origins:string[];pagePolicy?:PagePolicy
}
export interface PanelValue extends Record<string,unknown> {
  protocolVersion?:number;generation?:number;task?:RunScope|TaskSummary|null;taskBinding?:TaskBindingState;taskProposal?:TaskProposalView|null
  commands?:PanelCommand[];dropped?:string[];controls?:string[];definitions?:DefinitionOption[];agent?:AgentSummary|null
  controlLeaseId?:string;epoch?:number;documentToken?:string;nextSequence?:number;origins?:string[];pagePolicy?:PagePolicy
  binding?:BrowserBinding|null
  affected?:{controlLeaseId:string;state:string;epoch:number}[]
}
export type PanelCommand=Omit<CommandEnvelope,'op'|'kind'> & {op:PageOperation;budgetMs?:number}
export type PanelReply={ok:true;value:PanelValue;error?:undefined}|{ok:false;error:PanelError;value?:undefined}
const strings=(value:unknown):value is string[]=>Array.isArray(value)&&value.every(item=>typeof item==='string')
function validBrowserBinding(value:unknown):value is BrowserBinding {
  return isRecord(value)&&validRunScope(value.task)&&['controlLeaseId','lease','partition','tabId','documentToken'].every(key=>typeof value[key]==='string')
    &&['epoch','nextSequence','connectionGeneration'].every(key=>typeof value[key]==='number'&&Number.isSafeInteger(value[key])&&value[key]>=0)
    &&strings(value.origins)&&(value.pagePolicy===undefined||isRecord(value.pagePolicy)&&typeof value.pagePolicy.adapter==='string'&&typeof value.pagePolicy.workflow==='string')
}
/** @param value - route data. @returns Whether it is an exact HTTP(S) origin. */
const isOrigin=(value:unknown):value is string=>{
  if(typeof value!=='string'||value.length===0||value.length>512)return false
  try{const url=new URL(value);return (url.protocol==='http:'||url.protocol==='https:')&&url.origin===value&&!url.username&&!url.password}catch{return false}
}
/** @param value - panel proposal shape. @returns Whether every displayed field is bounded and valid. */
export function isTaskProposal(value:unknown):value is TaskProposalView {
  if(!isRecord(value)||typeof value.proposalId!=='string'||!/^proposal-[a-f0-9-]{36}$/.test(value.proposalId))return false
  if(typeof value.goal!=='string'||value.goal.length===0||value.goal.length>2000||value.goal.trim().length===0)return false
  if(!Array.isArray(value.origins)||value.origins.length===0||value.origins.length>16||!value.origins.every(isOrigin)||new Set(value.origins).size!==value.origins.length)return false
  if(typeof value.expiresAt!=='string'||value.expiresAt.length>40||Number.isNaN(Date.parse(value.expiresAt)))return false
  if(typeof value.state!=='string'||!['pending','confirming','failed'].includes(value.state))return false
  if(value.error!==undefined&&(!isRecord(value.error)||typeof value.error.code!=='string'||typeof value.error.message!=='string'))return false
  return true
}
/** @param value - route data. @returns Whether it contains the task fields displayed by the panel. */
export function isTaskSummary(value:unknown):value is TaskSummary {
  if(!isRecord(value)||!validRunScope(value.task)||typeof value.state!=='string'||typeof value.goal!=='string'||typeof value.adapter!=='string'||typeof value.writeBlocked!=='boolean')return false
  if(!strings(value.origins)||(value.adapter!=='generic'&&value.origins.length===0)||value.origins.some(origin=>{try{return new URL(origin).origin!==origin||!['http:','https:'].includes(new URL(origin).protocol)}catch{return true}}))return false
  if(value.fileMode!==undefined&&!['generic','legacy_import','none'].includes(String(value.fileMode)))return false
  if(value.contextVersion!==undefined&&(typeof value.contextVersion!=='number'||!Number.isSafeInteger(value.contextVersion)||value.contextVersion<0))return false
  if(value.active_context!==undefined){
    if(!isRecord(value.active_context))return false
    const wait=value.active_context.waiting
    if(wait!==undefined&&wait!==null&&(!isRecord(wait)||typeof wait.id!=='string'||typeof wait.reason!=='string'||typeof wait.resumeCondition!=='string'))return false
  }
  return true
}
/** @param value - private panel preview. @returns Whether all displayed file fields are present. */
export function isFilePreview(value:unknown):value is FilePreview {
  return isRecord(value)&&['fileGrantId','path'].every(key=>typeof value[key]==='string'&&value[key].length>0)&&typeof value.sha256==='string'&&/^[a-f0-9]{64}$/.test(value.sha256)&&typeof value.kind==='string'&&['add','modify','reduce','generic'].includes(value.kind)&&typeof value.bytes==='number'&&Number.isSafeInteger(value.bytes)&&value.bytes>0&&typeof value.rows==='number'&&Number.isSafeInteger(value.rows)&&value.rows>=0&&(value.confirmed===undefined||typeof value.confirmed==='boolean')
}
/** @param raw - untrusted response JSON. @returns A decoded reply or a visible protocol refusal. */
export function decodePanelReply(raw:unknown):PanelReply {
  const invalid:PanelReply={ok:false,error:{code:'protocol_violation',message:'Host response fields are invalid; reload the paired Host and Client'}}
  if(!isRecord(raw))return invalid
  if(raw.ok!==true){
    if(!isRecord(raw.error)||typeof raw.error.code!=='string'||typeof raw.error.message!=='string')return invalid
    const {code,message,details}=raw.error
    const choices=code==='page_ambiguous'&&isRecord(details)?details.pages:undefined
    if(choices!==undefined&&(!Array.isArray(choices)||!choices.every(p=>isRecord(p)&&typeof p.pageId==='string'&&typeof p.title==='string'&&typeof p.url==='string')))return invalid
    return {ok:false,error:{code,message,...(Array.isArray(choices)?{pages:choices.map(({pageId,title,url})=>({pageId,title,url}))}:{})}}
  }
  const value=raw.value
  if(!isRecord(value)||value.pageId!==undefined&&typeof value.pageId!=='string')return invalid
  for(const key of ['protocolVersion','generation','epoch','nextSequence'])if(value[key]!==undefined&&(typeof value[key]!=='number'||!Number.isSafeInteger(value[key])))return invalid
  if(value.protocolVersion!==undefined&&value.protocolVersion!==PROTOCOL_VERSION)return invalid
  for(const key of ['controlLeaseId','documentToken'])if(value[key]!==undefined&&typeof value[key]!=='string')return invalid
  for(const key of ['dropped','controls','origins'])if(value[key]!==undefined&&!strings(value[key]))return invalid
  if(value.taskBinding!==undefined&&(typeof value.taskBinding!=='string'||!['absent','bound','unavailable'].includes(value.taskBinding)))return invalid
  if(value.taskProposal!==undefined&&value.taskProposal!==null&&!isTaskProposal(value.taskProposal))return invalid
  if(value.task!==undefined&&value.task!==null&&!validRunScope(value.task)&&!isTaskSummary(value.task))return invalid
  if(value.binding!==undefined&&value.binding!==null&&!validBrowserBinding(value.binding))return invalid
  if(value.commands!==undefined&&(!Array.isArray(value.commands)||!value.commands.every(command=>isRecord(command)&&validateCommand({...command,kind:'command'}).ok&&(command.budgetMs===undefined||(typeof command.budgetMs==='number'&&Number.isFinite(command.budgetMs)&&command.budgetMs>=0)))))return invalid
  if(value.definitions!==undefined&&(!Array.isArray(value.definitions)||!value.definitions.every(row=>isRecord(row)&&typeof row.id==='string'&&Array.isArray(row.workflows)&&row.workflows.every(workflow=>isRecord(workflow)&&typeof workflow.id==='string'&&typeof workflow.description==='string'))))return invalid
  if(value.affected!==undefined&&(!Array.isArray(value.affected)||!value.affected.every(row=>isRecord(row)&&typeof row.controlLeaseId==='string'&&typeof row.state==='string'&&typeof row.epoch==='number')))return invalid
  if(value.agent!==undefined&&value.agent!==null&&(!isRecord(value.agent)||typeof value.agent.instance!=='string'||typeof value.agent.id!=='string'||(value.agent.boundLeaseCount!==undefined&&(typeof value.agent.boundLeaseCount!=='number'||!Number.isSafeInteger(value.agent.boundLeaseCount)||value.agent.boundLeaseCount<0))||(value.agent.controlLeaseIds!==undefined&&!strings(value.agent.controlLeaseIds))))return invalid
  if(value.pagePolicy!==undefined&&(!isRecord(value.pagePolicy)||typeof value.pagePolicy.adapter!=='string'||typeof value.pagePolicy.workflow!=='string'||(value.pagePolicy.kind!==undefined&&(typeof value.pagePolicy.kind!=='string'||!['add','modify','reduce'].includes(value.pagePolicy.kind)))))return invalid
  return {ok:true,value:value as PanelValue}
}
