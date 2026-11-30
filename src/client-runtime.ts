import type {TaskProposalView,TaskBindingState} from './protocol.ts'
/** Plugin-owned browser transport. The optional panel only observes this runtime. */
import {
  WEBVIEW_SELECTOR, capToBudget, classifyResult, classifyThrow, hostSupportsPageControl,
  identityOf, navigationEvent, programFor, refuseCommand,
} from './clientcore.ts'
import {actProgram,findProgram,identityProgram,observeProgram,waitProgram} from './pagecode.ts'
import {importProgram} from './import-page.ts'
import {decodePanelReply,isTaskSummary} from './client-wire.ts'
import type {AgentSummary,BrowserBinding,DefinitionOption,PanelCommand,PanelError,PanelReply,TaskSummary} from './client-wire.ts'
import {isRecord,PROTOCOL_VERSION,validateCommand} from './protocol.ts'
import {sameRunScope} from './task-scope.ts'
import type {RunScope} from './task-scope.ts'
import type {PagePrograms} from './clientcore.ts'

export interface GuestElement extends HTMLElement {executeJavaScript(source:string,userGesture?:boolean):Promise<unknown>}
export interface DiscoveredPage {lease:string;partition:string;sessionId:string;tabId:string;url:string;title:string;documentToken:string}
export const ROUTES=Object.freeze({hello:'/api/browser-flow/hello',poll:'/api/browser-flow/poll',result:'/api/browser-flow/result',invalidate:'/api/browser-flow/invalidate',task:'/api/browser-flow/task',files:'/api/browser-flow/files',status:'/api/browser-flow/status'})
export const POLL_INTERVAL_MS=700
export const PAGE_CODE:PagePrograms=Object.freeze({
  identity:identityProgram(),
  import:input=>importProgram(input as import('./page/input.ts').ImportInput),
  observe:(maxChars,maxNodes,options)=>observeProgram(maxChars,maxNodes,options),
  find:(query,limit)=>findProgram(query as {by:'text'|'attr'|'role';value:string;name?:string},limit),
  act:input=>actProgram(input as import('./page/input.ts').PageActionInput),
  wait:input=>waitProgram(input as import('./page/input.ts').PageWaitInput),
})
export const CORE=Object.freeze({WEBVIEW_SELECTOR,programFor,identityOf,classifyResult,classifyThrow,hostSupportsPageControl})
export type ClientHelpers=typeof CORE
export interface BrowserRuntimeSnapshot {
  sessionId:string;supported:boolean;connected:boolean;liveAgent:boolean;pages:DiscoveredPage[]
  task?:TaskSummary;taskBinding?:TaskBindingState;taskProposal?:TaskProposalView;agent?:AgentSummary;definitions:DefinitionOption[];binding?:BrowserBinding;error?:PanelError;cleanupError?:PanelError;stopped:boolean
}
interface RuntimeBinding extends BrowserBinding {element:GuestElement;url:string;expectedSequence:number;importOwner?:string}
interface RuntimeSession {
  instanceId:string;generation:number;view:BrowserRuntimeSnapshot;bound?:RuntimeBinding
  confirming?:{proposal:TaskProposalView;agent?:string};listeners:Set<(value:BrowserRuntimeSnapshot)=>void>;stoppedRuns:Set<string>
  operations:number; revising:boolean; announced:boolean; controller:AbortController; lostConnection:boolean;mutationVersion:number;polling?:Promise<void>
}
export interface BrowserRuntimeOptions {
  core?:ClientHelpers;pageCode?:PagePrograms;carrier?:object
  elements?:()=>GuestElement[];sessionIds?:()=>string[]
  transport?:(route:string,body:Record<string,unknown>)=>Promise<unknown>
  now?:()=>number;pollIntervalMs?:number
}
export interface BrowserRuntime {
  start():()=>void;stop():void;refresh():Promise<void>;ensureSession(sessionId:string):Promise<void>
  snapshot(sessionId:string):BrowserRuntimeSnapshot
  subscribe(sessionId:string,listener:(value:BrowserRuntimeSnapshot)=>void):()=>void
  task(sessionId:string,operation:string,fields?:Record<string,unknown>):Promise<PanelReply>
  file(sessionId:string,operation:'prepare'|'confirm',fields?:Record<string,unknown>):Promise<PanelReply>
}

function untilAborted<T>(work:Promise<T>,signal?:AbortSignal):Promise<T> {
  if(!signal)return work
  return new Promise((resolve,reject)=>{
    const abort=()=>reject(signal.reason)
    signal.addEventListener('abort',abort,{once:true})
    if(signal.aborted)abort()
    work.then(resolve,reject).finally(()=>signal.removeEventListener('abort',abort))
  })
}

/** No timers, network requests or DOM changes occur until the owning plugin starts it. */
export function createBrowserRuntime(options:BrowserRuntimeOptions={}):BrowserRuntime {
  const core=options.core??CORE,pageCode=options.pageCode??PAGE_CODE,now=options.now??(()=>performance.now())
  const supported=()=>core.hostSupportsPageControl(options.carrier??(globalThis as typeof globalThis&{dshDesktop?:object}).dshDesktop)
  const sessions=new Map<string,RuntimeSession>(),probing=new WeakSet<GuestElement>()
  const elements=options.elements??(()=>typeof document==='undefined'?[]:[...document.querySelectorAll<GuestElement>(core.WEBVIEW_SELECTOR)])
  // Only unconfirmed stops survive removal of a Session's DOM and transport.
  const retiredStops=new Map<string,Set<string>>()
  let running=false,suspended=false,lifecycle=0,timer:ReturnType<typeof setInterval>|undefined
  const scopeKey=(scope:RunScope)=>JSON.stringify([scope.profileId,scope.taskId,scope.ownerSessionId,scope.scopeRevision,scope.runId,scope.workflowRef])
  const runtimeError=(code:string,message:string):PanelReply=>({ok:false,error:{code,message}})
  const current=(row:RuntimeSession,life:number,generation:number)=>running&&!suspended&&lifecycle===life&&row.generation===generation&&sessions.get(row.view.sessionId)===row
  const isStopped=(row:RuntimeSession,scope:RunScope)=>row.stoppedRuns.has(scopeKey(scope))
  const publish=(row:RuntimeSession,patch:Partial<BrowserRuntimeSnapshot>={})=>{
    row.view={...row.view,...patch}
    for(const listener of row.listeners)listener(row.view)
  }
  const rowFor=(sessionId:string)=>{
    let row=sessions.get(sessionId)
    if(!row){
      const bytes=new Uint8Array(16)
      if(globalThis.crypto?.getRandomValues)globalThis.crypto.getRandomValues(bytes)
      else for(let i=0;i<bytes.length;i++)bytes[i]=Math.floor(Math.random()*256)
      row={instanceId:Array.from(bytes,b=>b.toString(16).padStart(2,'0')).join(''),generation:1,
        view:{sessionId,supported:supported(),connected:false,liveAgent:false,pages:[],definitions:[],stopped:false},
        listeners:new Set(),stoppedRuns:retiredStops.get(sessionId)??new Set(),operations:0,revising:false,announced:false,controller:new AbortController(),lostConnection:false,mutationVersion:0}
      retiredStops.delete(sessionId)
      sessions.set(sessionId,row)
    }
    return row
  }
  const wire=async(route:string,body:Record<string,unknown>,signal?:AbortSignal):Promise<PanelReply>=>{
    const envelope={protocolVersion:PROTOCOL_VERSION,...body}
    if(options.transport)return decodePanelReply(await untilAborted(options.transport(route,envelope),signal))
    const response=await fetch(route,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(envelope),credentials:'same-origin',keepalive:route===ROUTES.hello,signal})
    try{return decodePanelReply(await response.json())}catch{return runtimeError('protocol_violation',`Host answered ${String(response.status)} without valid JSON`)}
  }
  const identityEnvelope=(row:RuntimeSession)=>({instanceId:row.instanceId,connectionGeneration:row.generation,sessionId:row.view.sessionId})
  const elementFor=(row:RuntimeSession,lease:string,partition?:string)=>{
    const matches=elements().filter(element=>{
      const id=core.identityOf(element)
      return id.sessionId===row.view.sessionId&&id.lease===lease&&(partition===undefined||id.partition===partition)
    })
    return matches.length===1?matches[0]:undefined
  }
  const disposeObserver=(row:RuntimeSession,binding:RuntimeBinding|undefined)=>{
    if(!binding?.importOwner||!pageCode.import||!binding.element.isConnected)return
    const life=lifecycle
    const report=(failed:boolean)=>{
      if(!failed||lifecycle!==life||!row.view.task||!sameRunScope(row.view.task.task,binding.task))return
      publish(row,{cleanupError:{code:'observer_cleanup_failed',message:'Page observer cleanup is unconfirmed; the task cannot be treated as fully verified.'}})
    }
    try{
      void binding.element.executeJavaScript(pageCode.import({mode:'dispose',owner:binding.importOwner}),false).then(value=>{
        report(!isRecord(value)||value.ok!==true||!isRecord(value.value)||value.value.cleanupFailed===true)
      },()=>report(true))
    }catch{report(true)}
  }
  const clearBinding=(row:RuntimeSession)=>{
    disposeObserver(row,row.bound);row.bound=undefined
    publish(row,{binding:undefined})
  }
  const invalidate=async(row:RuntimeSession,binding:RuntimeBinding,live?:DiscoveredPage,event?:string)=>{
    if(row.bound===binding)clearBinding(row)
    try{await wire(ROUTES.invalidate,{...identityEnvelope(row),lease:binding.lease,event:event??navigationEvent(binding.url,live?.url),...(live?{documentToken:live.documentToken}:{})})}catch{/* Reconnection fences an unavailable transport. */}
  }
  const pageGroups=()=>{
    const groups=new Map<string,GuestElement[]>()
    if(supported())for(const element of elements()){
      const id=core.identityOf(element)
      if(!element.isConnected||!id.lease||!id.sessionId||id.sessionId.length>200)continue
      const group=groups.get(id.sessionId)
      if(group)group.push(element)
      else groups.set(id.sessionId,[element])
    }
    return groups
  }
  const discover=async(row:RuntimeSession,guests:GuestElement[],life:number,generation:number)=>{
    const pages:DiscoveredPage[]=[]
    for(const element of guests){
      if(!current(row,life,generation))break
      const identity=core.identityOf(element)
      if(!element.isConnected||identity.sessionId!==row.view.sessionId||!identity.lease)continue
      let probe:unknown
      if(probing.has(element))continue
      probing.add(element)
      try{
        const read=element.executeJavaScript(pageCode.identity,false).finally(()=>probing.delete(element))
        probe=await untilAborted(read,AbortSignal.any([row.controller.signal,AbortSignal.timeout(POLL_INTERVAL_MS)]))
      }catch{continue}
      if(!current(row,life,generation))break
      if(!isRecord(probe)||probe.ok!==true||!isRecord(probe.value)||typeof probe.value.url!=='string'||typeof probe.value.title!=='string'||typeof probe.value.documentToken!=='string')continue
      if(!probe.value.url||probe.value.url.length>4000||!probe.value.documentToken||probe.value.documentToken.length>200)continue
      const after=core.identityOf(element)
      if(!element.isConnected||after.sessionId!==identity.sessionId||after.lease!==identity.lease||after.partition!==identity.partition)continue
      if(pages.length>=200)break
      pages.push({...identity,url:probe.value.url,title:probe.value.title.slice(0,4000),documentToken:probe.value.documentToken})
    }
    return pages
  }
  const adoptBinding=(row:RuntimeSession,binding:BrowserBinding|null|undefined)=>{
    if(!binding||isStopped(row,binding.task)||binding.task.ownerSessionId!==row.view.sessionId||binding.connectionGeneration!==row.generation||!row.view.task||!sameRunScope(binding.task,row.view.task.task)||['cancelled','completed','handed_off','read_only'].includes(row.view.task.state)){
      if(row.bound)clearBinding(row)
      return
    }
    const element=elementFor(row,binding.lease,binding.partition)
    const page=row.view.pages.find(p=>p.lease===binding.lease&&p.partition===binding.partition&&p.documentToken===binding.documentToken)
    if(!element||!page||!element.isConnected){if(row.bound)clearBinding(row);return}
    const held=row.bound
    if(held&&held.controlLeaseId===binding.controlLeaseId&&held.connectionGeneration===binding.connectionGeneration&&held.epoch===binding.epoch&&held.documentToken===binding.documentToken&&held.element===element&&sameRunScope(held.task,binding.task)){
      // nextSequence is captured before the Host takes this batch. Never reset a consumed sequence.
      held.origins=binding.origins;held.pagePolicy=binding.pagePolicy
    }else{
      disposeObserver(row,held)
      row.bound={...binding,origins:[...binding.origins],element,url:page.url,expectedSequence:binding.nextSequence}
    }
    publish(row,{binding:{...binding},stopped:false})
  }
  const execute=async(row:RuntimeSession,command:PanelCommand,batchReceivedAt:number,life:number)=>{
    const binding=row.bound
    if(isStopped(row,command.task))return {outcome:'failed',error:{code:'stopped_locally',message:'Dispatch is paused for this run. Retry stopping the task or hand it off.'}}
    if(!binding)return {outcome:'failed',error:{code:'page_unavailable',message:'this Session has no current page binding'}}
    const rejected=refuseCommand(command,binding,row.generation)
    if(rejected)return rejected
    binding.expectedSequence+=1
    const parsed=validateCommand({...command,kind:'command'})
    if(!parsed.ok)return {outcome:'failed',error:{code:'protocol_violation',message:parsed.reason}}
    const stillCurrent=()=>current(row,life,command.connectionGeneration)&&row.bound===binding&&!isStopped(row,command.task)&&command.epoch===binding.epoch&&binding.element.isConnected&&elementFor(row,binding.lease,binding.partition)===binding.element
    const element=elementFor(row,binding.lease,binding.partition)
    if(element!==binding.element||!element?.isConnected){await invalidate(row,binding,undefined,'page_replaced');return {outcome:'failed',error:{code:'page_replaced',message:'the page was replaced; observe the current page again'}}}
    const remaining=()=>typeof command.budgetMs==='number'?command.budgetMs-(now()-batchReceivedAt):undefined
    if((remaining()??1)<=0)return {outcome:'dropped',error:{code:'deadline_exceeded',message:'the command expired before execution'}}
    let live:unknown
    const commandSignal=AbortSignal.any([row.controller.signal,AbortSignal.timeout(Math.max(1,Math.ceil(remaining()??15_000)))])
    try{live=await untilAborted(element.executeJavaScript(pageCode.identity,false),commandSignal)}catch{return {outcome:'failed',error:{code:'page_unavailable',message:'Could not verify the document before dispatch.'}}}
    if(!stillCurrent())return {outcome:'failed',error:{code:'revoked',message:'the task or page binding changed before execution'}}
    if(elementFor(row,binding.lease,binding.partition)!==element||!element.isConnected){await invalidate(row,binding,undefined,'page_replaced');return {outcome:'failed',error:{code:'page_replaced',message:'the page was replaced; observe again'}}}
    if(!isRecord(live)||live.ok!==true||!isRecord(live.value)||typeof live.value.url!=='string'||typeof live.value.documentToken!=='string')return {outcome:'failed',error:{code:'page_unavailable',message:'the current document could not be read'}}
    let permitted=false
    try{const url=new URL(live.value.url);permitted=['http:','https:'].includes(url.protocol)&&(binding.origins.length===0||binding.origins.includes(url.origin))}catch{/* Invalid addresses are outside browser task scope. */}
    const observed={lease:binding.lease,partition:binding.partition,sessionId:row.view.sessionId,tabId:binding.tabId,url:live.value.url,title:'',documentToken:live.value.documentToken}
    if(!permitted){await invalidate(row,binding,observed,'cross_origin_navigation');return {outcome:'failed',error:{code:'task_scope_mismatch',message:'the current page is outside the task site scope'}}}
    if(live.value.documentToken!==binding.documentToken){await invalidate(row,binding,observed);return {outcome:'failed',error:{code:'stale_observation',message:'the document changed; observe it again'}}}
    const allowance=remaining()
    if(allowance!==undefined&&allowance<=0)return {outcome:'dropped',error:{code:'deadline_exceeded',message:'the command expired before execution'}}
    const op=allowance===undefined?command.op:capToBudget(command.op,allowance)
    if(op.file){
      try{
        const bytes=Uint8Array.from(atob(op.file.base64),ch=>ch.charCodeAt(0))
        const digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('')
        if(digest!==op.file.sha256)return {outcome:'failed',error:{code:'invalid_request',message:'file transfer hash mismatch'}}
      }catch{return {outcome:'failed',error:{code:'invalid_request',message:'file transfer verification failed'}}}
      if(!stillCurrent())return {outcome:'failed',error:{code:'revoked',message:'the task changed while verifying the file'}}
      if((remaining()??1)<=0)return {outcome:'dropped',error:{code:'deadline_exceeded',message:'the file command expired before execution'}}
    }
    if(op.importOwner)binding.importOwner=String(op.importOwner)
    let source:string
    try{source=core.programFor(pageCode,op)}catch{return {outcome:'failed',error:{code:'unsupported',message:'this page operation is unavailable'}}}
    if(!stillCurrent())return {outcome:'failed',error:{code:'revoked',message:'the task stopped before page execution'}}
    try{return core.classifyResult(await untilAborted(element.executeJavaScript(source,op.kind==='act'),commandSignal))}catch(error){return core.classifyThrow(error)}
  }
  const pollSession=(row:RuntimeSession,guests:GuestElement[]):Promise<void>=>{
    if(row.polling)return row.polling
    if(!running||suspended)return Promise.resolve()
    const life=lifecycle
    const work=async()=>{
      if(row.lostConnection){row.lostConnection=false;row.generation+=1;clearBinding(row)}
      const generation=row.generation,mutationVersion=row.mutationVersion
      try{
        const pages=await discover(row,guests,life,generation)
        if(!current(row,life,generation))return
        publish(row,{pages,supported:supported()})
        const held=row.bound
        if(held){
          const live=row.view.pages.find(page=>page.lease===held.lease&&page.partition===held.partition)
          if(!live)await invalidate(row,held,undefined,'page_destroyed')
          else if(elementFor(row,held.lease,held.partition)!==held.element)await invalidate(row,held,live,'page_replaced')
          else if(live.documentToken!==held.documentToken)await invalidate(row,held,live)
        }
        if(!current(row,life,generation))return
        row.announced=true
        const reply=await wire(ROUTES.poll,{...identityEnvelope(row),pages:row.view.pages},row.controller.signal)
        if(!current(row,life,generation))return
        if(!reply.ok||reply.value.protocolVersion!==PROTOCOL_VERSION){
          row.lostConnection=!!reply.ok||reply.error.code==='connection_stale';clearBinding(row);publish(row,{connected:false,liveAgent:false,error:reply.error??{code:'protocol_violation',message:'reload the matching Host and Client'}});return
        }
        const task=mutationVersion===row.mutationVersion
          ? isTaskSummary(reply.value.task)&&reply.value.task.task.ownerSessionId===row.view.sessionId?reply.value.task:undefined
          : row.view.task
        const changedScope=!!row.view.task&&(!task||!sameRunScope(row.view.task.task,task.task))
        let taskProposal=row.view.taskProposal,taskBinding=row.view.taskBinding
        if(mutationVersion===row.mutationVersion){
          taskBinding=reply.value.taskBinding??(task?'bound':'absent')
          const proposal=reply.value.taskProposal
          if(task||proposal?.state==='failed'&&proposal.proposalId===row.confirming?.proposal.proposalId
              ||row.confirming&&reply.value.agent&&reply.value.agent.instance!==row.confirming.agent)row.confirming=undefined
          taskProposal=task?undefined:row.confirming?.proposal??proposal??undefined
        }
        publish(row,{task,taskProposal,taskBinding,definitions:reply.value.definitions??[],connected:true,liveAgent:reply.value.agent?.id===row.view.sessionId,agent:reply.value.agent??undefined,error:undefined,...(changedScope?{cleanupError:undefined}:{}),stopped:!!task&&isStopped(row,task.task)})
        adoptBinding(row,reply.value.binding)
        // This Session pumps batches serially; tombstones never outlive this response.
        const dropped=new Set(reply.value.dropped??[])
        const batchReceivedAt=now()
        for(const command of reply.value.commands??[]){
          if(!current(row,life,generation))break
          if(dropped.has(command.id))continue
          const outcome=await execute(row,command,batchReceivedAt,life)
          if(!current(row,life,generation))break
          await wire(ROUTES.result,{kind:'result',...identityEnvelope(row),task:command.task,id:command.id,leaseId:command.leaseId,connectionGeneration:command.connectionGeneration,epoch:command.epoch,sequence:command.sequence,...outcome})
        }
      }catch(error){
        if(current(row,life,generation)){row.lostConnection=true;clearBinding(row);publish(row,{connected:false,liveAgent:false,error:{code:'connection_lost',message:error instanceof Error?error.message:'the Host connection is unavailable'}})}
      }
    }
    const pending=work().finally(()=>{if(row.polling===pending)row.polling=undefined})
    row.polling=pending
    return pending
  }
  const disconnect=(row:RuntimeSession)=>{
    if(row.announced){
      // Retire the Host inventory as well as its binding. An older poll arriving
      // late cannot re-advertise a Guest after this connection generation.
      row.generation+=1
      row.announced=false
      void wire(ROUTES.hello,{kind:'hello',sessionId:row.view.sessionId,connectionGeneration:row.generation,
        panel:{instanceId:row.instanceId,pages:[]}}).catch(()=>{})
    }
    row.controller.abort()
    clearBinding(row)
    row.polling=undefined
    row.lostConnection=true
    publish(row,{connected:false,liveAgent:false})
  }
  const schedule=()=>{
    const groups=pageGroups(),work:Promise<void>[]=[]
    for(const id of groups.keys())rowFor(id)
    for(const [id,row] of sessions){
      if(groups.has(id)||row.listeners.size||row.operations){
        work.push(pollSession(row,groups.get(id)??[]))
      }else{
        const task=row.view.task
        if(!task&&row.stoppedRuns.size)retiredStops.set(id,row.stoppedRuns)
        if(task&&isStopped(row,task.task)&&!['cancelled','handed_off','completed'].includes(task.state)){
          retiredStops.set(id,new Set([scopeKey(task.task)]))
        }
        sessions.delete(id)
        disconnect(row)
      }
    }
    return work
  }
  const refresh=async()=>{if(running)await Promise.all(schedule())}
  const ensureSession=async(sessionId:string)=>{
    if(!running)return
    const row=rowFor(sessionId)
    row.operations+=1
    try{await pollSession(row,pageGroups().get(sessionId)??[])}
    finally{row.operations-=1}
  }
  const operate=async(row:RuntimeSession,route:string,operation:string,fields:Record<string,unknown>):Promise<PanelReply>=>{
    const sessionId=row.view.sessionId,life=lifecycle
    const mutationVersion=route===ROUTES.task?++row.mutationVersion:row.mutationVersion
    const scope=row.view.task?.task
    const revisionPause=operation==='revise'&&scope&&!isStopped(row,scope)?scope:undefined
    if(route===ROUTES.task&&['cancel','finish','revise'].includes(operation)){
      if(scope)row.stoppedRuns.add(scopeKey(scope))
      clearBinding(row);publish(row,{stopped:true})
    }
    if(!running||suspended)return runtimeError('connection_stale','Browser Flow is not enabled')
    // A stop acts locally before waiting for network or an in-flight page attempt.
    const deadline=AbortSignal.any([row.controller.signal,AbortSignal.timeout(15_000)])
    const generation=row.generation
    if(mutationVersion!==row.mutationVersion)return runtimeError('connection_stale','a newer task operation superseded this request')
    try{
      const body={...identityEnvelope(row),...(route===ROUTES.task?{taskOperation:operation}:{fileOperation:operation}),...fields}
      let reply=await wire(route,body,deadline)
      if(!reply.ok&&reply.error.code==='connection_stale'&&!row.view.connected&&current(row,life,generation)){
        const registered=await wire(ROUTES.hello,{kind:'hello',...identityEnvelope(row),panel:{instanceId:row.instanceId,pages:[]}},deadline)
        if(!registered.ok)return registered
        row.announced=true
        if(!current(row,life,generation)||mutationVersion!==row.mutationVersion)return runtimeError('connection_stale','the task connection changed')
        reply=await wire(route,body,deadline)
      }
      if(!current(row,life,generation))return runtimeError('connection_stale','the Session connection changed during this operation')
      if(!reply.ok&&revisionPause&&mutationVersion===row.mutationVersion
          &&['invalid_request','task_busy','awaiting_user','task_write_blocked','task_read_only','task_scope_mismatch'].includes(reply.error.code)){
        const confirmed=await wire(ROUTES.task,{...identityEnvelope(row),taskOperation:'open',task:revisionPause},deadline)
        if(current(row,life,generation)&&mutationVersion===row.mutationVersion&&confirmed.ok&&isTaskSummary(confirmed.value)
            &&sameRunScope(confirmed.value.task,revisionPause)&&['active','awaiting_user','write_blocked'].includes(confirmed.value.state)){
          row.mutationVersion+=1
          row.stoppedRuns.delete(scopeKey(revisionPause))
          publish(row,{task:confirmed.value,stopped:false})
        }
      }
      if(reply.ok&&(operation==='check-proposal'||operation==='edit-proposal')&&mutationVersion===row.mutationVersion&&reply.value.taskBinding==='absent'){
        row.mutationVersion+=1
        row.confirming=undefined
        publish(row,{taskProposal:reply.value.taskProposal??undefined,taskBinding:'absent'})
      }
      if(reply.ok&&mutationVersion===row.mutationVersion&&isTaskSummary(reply.value)&&reply.value.task.ownerSessionId===sessionId){
        row.mutationVersion+=1
        const changedScope=!!row.view.task&&!sameRunScope(row.view.task.task,reply.value.task)
        row.confirming=undefined
        publish(row,{task:reply.value,taskBinding:'bound',taskProposal:undefined,...(changedScope?{cleanupError:undefined}:{}),stopped:isStopped(row,reply.value.task)})
      }
      if(reply.ok&&route===ROUTES.files){
        if(mutationVersion===row.mutationVersion&&reply.value.binding)adoptBinding(row,reply.value.binding)
        void ensureSession(sessionId)
      }
      return reply
    }catch{return runtimeError('connection_lost','the Host connection is unavailable')}
  }
  const request=async(sessionId:string,route:string,operation:string,fields:Record<string,unknown>)=>{
    const row=rowFor(sessionId)
    const confirming=route===ROUTES.task&&operation==='create'&&typeof fields.proposalId==='string'
    if(route===ROUTES.task&&row.confirming&&(operation==='create'||operation==='dismiss-proposal'))return runtimeError('proposal_busy','Check the current task while confirmation is pending')
    const proposal=row.view.taskProposal
    if(confirming){
      if(!proposal||proposal.proposalId!==fields.proposalId||proposal.state!=='pending')return runtimeError('proposal_expired','Read the current proposal')
      row.confirming={proposal:{...proposal,state:'confirming',nextAction:'check_creation'},agent:row.view.agent?.instance}
      publish(row,{taskProposal:row.confirming.proposal})
    }
    const revising=route===ROUTES.task&&operation==='revise'
    if(revising&&row.revising)return runtimeError('task_busy','a scope revision is already pending')
    if(revising)row.revising=true
    row.operations+=1
    try{
      const reply=await operate(row,route,operation,fields)
      if(confirming&&!reply.ok&&row.confirming?.proposal.proposalId===fields.proposalId){
        if(['connection_lost','protocol_violation','internal','proposal_busy','connection_stale'].includes(reply.error.code)){
          return runtimeError('proposal_result_pending','Check the current task before creating another')
        }
        row.confirming=undefined
        publish(row,{taskProposal:proposal})
      }
      if(reply.ok&&operation==='dismiss-proposal'&&row.view.taskProposal?.proposalId===fields.proposalId){
        row.mutationVersion+=1
        publish(row,{taskProposal:undefined})
      }
      return reply
    }
    finally{
      row.operations-=1
      if(revising)row.revising=false
    }
  }
  const hide=()=>{
    suspended=true;lifecycle+=1
    for(const row of sessions.values())disconnect(row)
  }
  const show=()=>{
    if(!suspended||!running)return
    suspended=false
    for(const row of sessions.values())row.controller=new AbortController()
    schedule()
  }
  const stop=()=>{
    if(!running)return
    running=false;suspended=false;lifecycle+=1
    if(typeof window!=='undefined'){window.removeEventListener('pagehide',hide);window.removeEventListener('pageshow',show)}
    if(timer!==undefined){clearInterval(timer);timer=undefined}
    for(const row of sessions.values())disconnect(row)
  }
  return {
    start(){if(!running){running=true;lifecycle+=1;if(typeof window!=='undefined'){window.addEventListener('pagehide',hide);window.addEventListener('pageshow',show)}for(const row of sessions.values())row.controller=new AbortController();schedule();timer=setInterval(()=>{schedule()},options.pollIntervalMs??POLL_INTERVAL_MS)}return stop},stop,refresh,ensureSession,
    snapshot:sessionId=>rowFor(sessionId).view,
    subscribe(sessionId,listener){const row=rowFor(sessionId);row.listeners.add(listener);listener(row.view);void ensureSession(sessionId);return ()=>{row.listeners.delete(listener)}},
    task:(sessionId,operation,fields={})=>request(sessionId,ROUTES.task,operation,fields),
    file:(sessionId,operation,fields={})=>request(sessionId,ROUTES.files,operation,fields),
  }
}
