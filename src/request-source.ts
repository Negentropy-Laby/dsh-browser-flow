import {isRecord} from './object.ts'
import {validProposalFields, type ProposalSpec} from './task-spec.ts'

export interface RequestSource {
  sessionId: string
  messageId: string
  rpcId: string
  seq: number
}
export interface UserRequest {source:RequestSource; text?:string}
export interface ProposalVersion {proposalId:string; spec:ProposalSpec}
export interface RequestHistory {source:RequestSource|null; versions:ProposalVersion[]}

const identifier = (value:unknown): value is string => typeof value==='string' && value.length>0 && value.length<=200

/** Select the single owner RPC message admitted to the turn containing this exact tool call. */
export function resolveRequest(sessionId:string, callId:string|undefined, events:readonly unknown[]):UserRequest|undefined {
  if(!callId)return
  let seenCall=false
  let request:UserRequest|undefined
  for(let i=events.length-1;i>=0;i--){
    const event=events[i]
    if(!isRecord(event)||!isRecord(event.data))return
    const data=event.data
    if(event.type==='turn/end')return
    if(event.type==='turn/start')return seenCall?request:undefined
    if(event.type==='tool/call'&&data.callId===callId){seenCall=true;continue}
    if(event.type!=='user/message')continue
    const source=data.source
    if(!isRecord(source))return
    if(['runtime-context','skill-catalog','time-context'].includes(String(source.kind)))continue
    if(!seenCall||request||source.kind!=='user'||source.principal!==undefined||!identifier(source.rpcId)
      ||data.role!=='user'||!identifier(data.id)||typeof event.seq!=='number'||!Number.isSafeInteger(event.seq)||event.seq<0)return
    const content=data.content
    const part=Array.isArray(content)&&content.length===1?content[0]:undefined
    request={source:{sessionId,messageId:data.id,rpcId:source.rpcId,seq:event.seq},
      ...(isRecord(part)&&part.type==='text'&&typeof part.text==='string'?{text:part.text}:{})}
  }
}

/** Check the ownership and bounded snapshots recovered from a task journal. */
export function validRequestHistory(value:unknown,sessionId:string,direct=false):value is RequestHistory {
  if(!isRecord(value)||!Array.isArray(value.versions)||(direct?value.versions.length!==0:value.versions.length<1)||value.versions.length>33)return false
  const source=value.source
  return (source===null||isRecord(source)&&source.sessionId===sessionId&&identifier(source.messageId)&&identifier(source.rpcId)
    &&Number.isSafeInteger(source.seq)&&Number(source.seq)>=0)
    &&value.versions.every(row=>isRecord(row)&&identifier(row.proposalId)&&isRecord(row.spec)&&validProposalFields(row.spec)&&Array.isArray(row.spec.origins))
}
