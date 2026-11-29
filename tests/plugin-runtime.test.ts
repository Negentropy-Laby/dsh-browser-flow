import assert from 'node:assert/strict'
import {test} from 'node:test'
import {createBrowserRuntime,ROUTES} from '../src/client-runtime.ts'
import type {GuestElement} from '../src/client-runtime.ts'
import type {BrowserBinding,PanelCommand,TaskSummary} from '../src/client-wire.ts'
import type {PagePrograms} from '../src/clientcore.ts'
import {PROTOCOL_VERSION} from '../src/protocol.ts'
import {TASK,runScope} from './helpers/task-scope.ts'

const runtimePrograms:PagePrograms={identity:'identity',observe:()=> 'observe',find:()=> 'find',act:()=> 'act',wait:()=> 'wait',import:input=> (input as {mode:string}).mode==='dispose'?'dispose-observer':'import-observer'}
const runtimeTask:TaskSummary={task:TASK,state:'active',adapter:'generic',fileMode:'generic',goal:'Synthetic browser task',origins:[],writeBlocked:false}
const runtimeBinding:BrowserBinding={task:TASK,lease:'guest-1',partition:'part-1',tabId:'tab-1',documentToken:'doc-1',controlLeaseId:'binding-1',connectionGeneration:1,epoch:0,nextSequence:0,origins:[]}
const runtimeCommand=(id:string,sequence:number,patch:Partial<PanelCommand>={}):PanelCommand=>({protocolVersion:PROTOCOL_VERSION,task:TASK,id,leaseId:'binding-1',connectionGeneration:1,epoch:0,sequence,deadlineAt:10000,budgetMs:10000,op:{kind:'observe',maxChars:200,maxNodes:20},...patch})
function runtimeGuest(session='session-1',lease='guest-1'){
  const state={session,document:'doc-1',connected:true,programs:[] as string[],before:undefined as undefined|((program:string)=>Promise<void>),response:undefined as undefined|((program:string)=>unknown)}
  const element={
    get isConnected(){return state.connected},
    getAttribute:(name:string)=>name==='name'?lease:name==='partition'?'part-1':null,
    closest:(selector:string)=>selector==='[data-sidebar-right-session]'?(state.session?{getAttribute:()=>state.session}:null):selector==='[data-sidebar-right-tab]'?{getAttribute:()=> 'tab-1'}:null,
    async executeJavaScript(program:string){
      state.programs.push(program);await state.before?.(program)
      return state.response?.(program)??{ok:true,value:{url:'https://synthetic.test/page',title:'Synthetic',documentToken:state.document,nodes:[]}}
    },
  } as unknown as GuestElement
  return {state,element}
}
function runtimeDeferred<T>(){
  let resolve!:(value:T)=>void
  const promise=new Promise<T>(done=>{resolve=done})
  return {promise,resolve}
}
function runtimeReply(binding:BrowserBinding|null=null,commands:PanelCommand[]=[],task:TaskSummary=runtimeTask){
  return {ok:true,value:{protocolVersion:PROTOCOL_VERSION,task,binding,commands,dropped:[] as string[],definitions:[],agent:{id:'session-1',instance:'agent-1'}}}
}

test('plugin runtime discovers and polls before any panel is rendered, with strict Session markers',{timeout:5000},async t=>{
  const first=runtimeGuest(),second=runtimeGuest('session-2','guest-2'),unmarked=runtimeGuest('','guest-unmarked')
  const sent:{route:string;body:Record<string,unknown>}[]=[]
  const runtime=createBrowserRuntime({carrier:{protocolVersion:1},pageCode:runtimePrograms,elements:()=>[first.element,second.element,unmarked.element],sessionIds:()=>[],pollIntervalMs:60000,
    transport:async(route,body)=>{sent.push({route,body});return runtimeReply()}})
  t.after(()=>runtime.stop())
  runtime.start();await runtime.refresh()
  const polls=sent.filter(row=>row.route===ROUTES.poll)
  assert.deepEqual(polls.map(row=>row.body.sessionId).sort(),['session-1','session-2'])
  for(const poll of polls){const pages=poll.body.pages as {sessionId:string;lease:string}[];assert.equal(pages.length,1);assert.equal(pages[0].sessionId,poll.body.sessionId)}
  assert.equal(unmarked.state.programs.length,0,'an unmarked guest is not even probed')
  assert.equal(sent.some(row=>/authorize|revoke/.test(row.route)),false)
  assert.equal(runtime.snapshot('session-1').connected,true)
})

test('the first poll binding executes its batch and repeated binding snapshots never reset consumed sequence',{timeout:5000},async t=>{
  const guest=runtimeGuest(),sent:{route:string;body:Record<string,unknown>}[]=[]
  let response=runtimeReply(runtimeBinding,[runtimeCommand('first',0)])
  const runtime=createBrowserRuntime({carrier:{protocolVersion:1},pageCode:runtimePrograms,elements:()=>[guest.element],sessionIds:()=>[],pollIntervalMs:60000,
    transport:async(route,body)=>{sent.push({route,body});return route===ROUTES.poll?response:{ok:true,value:{}}}})
  t.after(()=>runtime.stop());runtime.start();await runtime.refresh()
  assert.equal(sent.find(row=>row.route===ROUTES.result)?.body.outcome,'ok')
  response=runtimeReply(runtimeBinding,[runtimeCommand('duplicate-sequence',0),runtimeCommand('second',1)])
  await runtime.refresh()
  const results=sent.filter(row=>row.route===ROUTES.result)
  assert.equal(results.find(row=>row.body.id==='duplicate-sequence')?.body.outcome,'failed')
  assert.equal(results.find(row=>row.body.id==='second')?.body.outcome,'ok')
  assert.equal(guest.state.programs.filter(program=>program==='observe').length,2)
})

test('a detached binding stays detached during polling and a later Host binding works without a UI action',{timeout:5000},async t=>{
  const guest=runtimeGuest();let response=runtimeReply(runtimeBinding,[runtimeCommand('before-detach',0)])
  const runtime=createBrowserRuntime({carrier:{protocolVersion:1},pageCode:runtimePrograms,elements:()=>[guest.element],sessionIds:()=>[],pollIntervalMs:60000,
    transport:async(route)=>route===ROUTES.poll?response:{ok:true,value:{}}})
  t.after(()=>runtime.stop());runtime.start();await runtime.refresh()
  response=runtimeReply();await runtime.refresh();await runtime.refresh()
  assert.equal(runtime.snapshot('session-1').binding,undefined)
  assert.equal(guest.state.programs.filter(program=>program==='observe').length,1)
  response=runtimeReply({...runtimeBinding,controlLeaseId:'binding-2'},[runtimeCommand('new-observation',0,{leaseId:'binding-2'})])
  await runtime.refresh()
  assert.equal(runtime.snapshot('session-1').binding?.controlLeaseId,'binding-2')
  assert.equal(guest.state.programs.filter(program=>program==='observe').length,2)
})

test('cancel stops locally and a late active poll cannot revive the task or execute its batch',{timeout:5000},async t=>{
  const guest=runtimeGuest(),entered=runtimeDeferred<void>(),late=runtimeDeferred<unknown>(),sent:{route:string;body:Record<string,unknown>}[]=[]
  let delay=false
  const runtime=createBrowserRuntime({carrier:{protocolVersion:1},pageCode:runtimePrograms,elements:()=>[guest.element],sessionIds:()=>[],pollIntervalMs:60000,
    transport:async(route,body)=>{
      sent.push({route,body})
      if(route===ROUTES.task)return {ok:true,value:{...runtimeTask,state:'cancelled'}}
      if(route===ROUTES.poll&&delay){entered.resolve();return late.promise}
      return route===ROUTES.poll?runtimeReply(runtimeBinding):{ok:true,value:{}}
    }})
  t.after(()=>runtime.stop());runtime.start();await runtime.refresh()
  delay=true;const pending=runtime.refresh();await entered.promise
  const cancel=runtime.task('session-1','cancel',{task:TASK})
  assert.equal(runtime.snapshot('session-1').binding,undefined,'local dispatch stops before cancellation finishes')
  assert.equal((await cancel).ok,true)
  late.resolve(runtimeReply(runtimeBinding,[runtimeCommand('late-command',0)]));await pending
  assert.equal(runtime.snapshot('session-1').task?.state,'cancelled')
  assert.equal(runtime.snapshot('session-1').stopped,true)
  assert.equal(runtime.snapshot('session-1').binding,undefined)
  assert.equal(guest.state.programs.includes('observe'),false)
  assert.equal(sent.find(row=>row.body.id==='late-command')?.body.outcome,'failed')
})

test('cancel during the final identity read prevents entering the page program',{timeout:5000},async t=>{
  const guest=runtimeGuest(),entered=runtimeDeferred<void>(),identity=runtimeDeferred<void>()
  let response=runtimeReply(runtimeBinding),reads=0
  const runtime=createBrowserRuntime({carrier:{protocolVersion:1},pageCode:runtimePrograms,elements:()=>[guest.element],sessionIds:()=>[],pollIntervalMs:60000,
    transport:async(route)=>route===ROUTES.poll?response:route===ROUTES.task?{ok:true,value:{...runtimeTask,state:'cancelled'}}:{ok:true,value:{}}})
  t.after(()=>runtime.stop());runtime.start();await runtime.refresh()
  guest.state.before=async program=>{if(program==='identity'&&++reads===2){entered.resolve();await identity.promise}}
  response=runtimeReply(runtimeBinding,[runtimeCommand('cancel-during-preflight',0)])
  const pending=runtime.refresh();await entered.promise
  await runtime.task('session-1','cancel',{task:TASK});identity.resolve();await pending
  assert.equal(guest.state.programs.includes('observe'),false)
})

test('file input creates no page-permission request and adopts the Host automatic binding',{timeout:5000},async t=>{
  const guest=runtimeGuest(),sent:{route:string;body:Record<string,unknown>}[]=[];let binding:BrowserBinding|null=null
  const runtime=createBrowserRuntime({carrier:{protocolVersion:1},pageCode:runtimePrograms,elements:()=>[guest.element],sessionIds:()=>[],pollIntervalMs:60000,
    transport:async(route,body)=>{
      sent.push({route,body})
      if(route===ROUTES.files){binding=runtimeBinding;return {ok:true,value:{fileGrantId:'file-1',path:'/synthetic/input.json',sha256:'a'.repeat(64),bytes:20,rows:1,kind:'generic'}}}
      return route===ROUTES.poll?runtimeReply(binding):{ok:true,value:{}}
    }})
  t.after(()=>runtime.stop());runtime.start();await runtime.refresh()
  const answer=await runtime.file('session-1','prepare',{task:TASK,path:'/synthetic/input.json'})
  assert.equal(answer.ok,true)
  const request=sent.find(row=>row.route===ROUTES.files)!
  assert.equal(request.body.fileOperation,'prepare')
  for(const key of ['lease','partition','documentToken'])assert.equal(key in request.body,false)
  await runtime.refresh()
  assert.equal(runtime.snapshot('session-1').binding?.controlLeaseId,runtimeBinding.controlLeaseId)
})

test('an idle Session can create its task without an open page and plugin stop ends polling',{timeout:5000},async t=>{
  const sent:{route:string;body:Record<string,unknown>}[]=[]
  const runtime=createBrowserRuntime({carrier:{protocolVersion:1},pageCode:runtimePrograms,elements:()=>[],sessionIds:()=>[],pollIntervalMs:60000,
    transport:async(route,body)=>{sent.push({route,body});return route===ROUTES.task?{ok:true,value:runtimeTask}:runtimeReply()}})
  t.after(()=>runtime.stop());runtime.start();await runtime.ensureSession('session-1')
  const answer=await runtime.task('session-1','create',{spec:{goal:'Synthetic browser task',origins:[]}})
  assert.equal(answer.ok,true)
  assert.equal((sent.find(row=>row.route===ROUTES.poll)?.body.pages as unknown[]).length,0)
  runtime.stop();const count=sent.length;await runtime.refresh();assert.equal(sent.length,count)
})

test('plugin stop during discovery prevents probing another guest or starting a poll',{timeout:5000},async t=>{
  const first=runtimeGuest(),second=runtimeGuest('session-1','guest-2'),entered=runtimeDeferred<void>(),pendingIdentity=runtimeDeferred<void>()
  const sent:string[]=[]
  first.state.before=async()=>{entered.resolve();await pendingIdentity.promise}
  const runtime=createBrowserRuntime({carrier:{protocolVersion:1},pageCode:runtimePrograms,elements:()=>[first.element,second.element],sessionIds:()=>[],pollIntervalMs:60000,
    transport:async route=>{sent.push(route);return runtimeReply()}})
  t.after(()=>runtime.stop());runtime.start();const pending=runtime.refresh();await entered.promise
  runtime.stop();pendingIdentity.resolve();await pending
  assert.equal(first.state.programs.length,1)
  assert.equal(second.state.programs.length,0)
  assert.deepEqual(sent,[])
})

test('dropped commands are skipped before execution and their IDs can be reused after a new binding',{timeout:5000},async t=>{
  const guest=runtimeGuest(),sent:{route:string;body:Record<string,unknown>}[]=[]
  let response=runtimeReply(runtimeBinding,[runtimeCommand('reused-id',0)])
  response.value.dropped=['reused-id']
  const runtime=createBrowserRuntime({carrier:{protocolVersion:1},pageCode:runtimePrograms,elements:()=>[guest.element],sessionIds:()=>[],pollIntervalMs:60000,
    transport:async(route,body)=>{sent.push({route,body});return route===ROUTES.poll?response:{ok:true,value:{}}}})
  t.after(()=>runtime.stop());runtime.start();await runtime.refresh()
  assert.equal(guest.state.programs.includes('observe'),false)
  assert.equal(sent.some(row=>row.route===ROUTES.result),false)
  response=runtimeReply();await runtime.refresh()
  response=runtimeReply({...runtimeBinding,controlLeaseId:'binding-2'},[runtimeCommand('reused-id',0,{leaseId:'binding-2'})]);await runtime.refresh()
  assert.equal(guest.state.programs.filter(program=>program==='observe').length,1)
  assert.equal(sent.find(row=>row.route===ROUTES.result)?.body.outcome,'ok')
})

test('a poll begun while cancellation is pending cannot replace the completed cancellation reply',{timeout:5000},async t=>{
  const guest=runtimeGuest(),taskEntered=runtimeDeferred<void>(),pollEntered=runtimeDeferred<void>(),taskAnswer=runtimeDeferred<unknown>(),pollAnswer=runtimeDeferred<unknown>()
  let delayed=false
  const runtime=createBrowserRuntime({carrier:{protocolVersion:1},pageCode:runtimePrograms,elements:()=>[guest.element],sessionIds:()=>[],pollIntervalMs:60000,
    transport:async route=>{
      if(route===ROUTES.task){taskEntered.resolve();return taskAnswer.promise}
      if(route===ROUTES.poll&&delayed){pollEntered.resolve();return pollAnswer.promise}
      return route===ROUTES.poll?runtimeReply(runtimeBinding):{ok:true,value:{}}
    }})
  t.after(()=>runtime.stop());runtime.start();await runtime.refresh()
  const cancelling=runtime.task('session-1','cancel',{task:TASK});await taskEntered.promise
  delayed=true;const polling=runtime.refresh();await pollEntered.promise
  taskAnswer.resolve({ok:true,value:{...runtimeTask,state:'cancelled'}});await cancelling
  pollAnswer.resolve(runtimeReply(runtimeBinding,[runtimeCommand('old-command',0)]));await polling
  assert.equal(runtime.snapshot('session-1').task?.state,'cancelled')
  assert.equal(runtime.snapshot('session-1').binding,undefined)
  assert.equal(guest.state.programs.includes('observe'),false)
})

test('observer cleanup failures remain visible without delaying local task cancellation',{timeout:5000},async t=>{
  for(const failure of ['reported','rejected','synchronous'] as const){
    const guest=runtimeGuest(),normalExecute=guest.element.executeJavaScript.bind(guest.element)
    guest.element.executeJavaScript=(source,userGesture)=>{
      if(source==='dispose-observer'){
        if(failure==='synchronous')throw new Error('synthetic cleanup failure')
        if(failure==='rejected')return Promise.reject(new Error('synthetic cleanup failure'))
        return Promise.resolve({ok:true,value:{cleanupFailed:true}})
      }
      return normalExecute(source,userGesture)
    }
    const observation=runtimeCommand('start-observer',0,{op:{kind:'observe',maxChars:200,maxNodes:20,view:'bjrsj_import',importScope:{kind:'add'},importOwner:'synthetic-owner',windowMs:1000}})
    const runtime=createBrowserRuntime({carrier:{protocolVersion:1},pageCode:runtimePrograms,elements:()=>[guest.element],sessionIds:()=>[],pollIntervalMs:60000,
      transport:async route=>route===ROUTES.poll?runtimeReply(runtimeBinding,[observation]):route===ROUTES.task?{ok:true,value:{...runtimeTask,state:'cancelled'}}:{ok:true,value:{}}})
    t.after(()=>runtime.stop());runtime.start();await runtime.refresh()
    assert.equal(guest.state.programs.includes('import-observer'),true)
    const cancellation=runtime.task('session-1','cancel',{task:TASK})
    assert.equal(runtime.snapshot('session-1').binding,undefined)
    await cancellation;await new Promise<void>(done=>setImmediate(done))
    assert.equal(runtime.snapshot('session-1').task?.state,'cancelled')
    assert.equal(runtime.snapshot('session-1').cleanupError?.code,'observer_cleanup_failed',failure)
    runtime.stop()
  }
})

test('a late observer cleanup cannot overwrite a different run',{timeout:5000},async t=>{
  const guest=runtimeGuest(),cleanupEntered=runtimeDeferred<void>(),cleanupAnswer=runtimeDeferred<unknown>(),normalExecute=guest.element.executeJavaScript.bind(guest.element)
  guest.element.executeJavaScript=(source,userGesture)=>{
    if(source==='dispose-observer'){cleanupEntered.resolve();return cleanupAnswer.promise}
    return normalExecute(source,userGesture)
  }
  const nextTask:TaskSummary={...runtimeTask,task:runScope({...TASK,runId:'run-00000000-0000-4000-8000-000000000003'})}
  const observation=runtimeCommand('start-observer',0,{op:{kind:'observe',maxChars:200,maxNodes:20,view:'bjrsj_import',importScope:{kind:'add'},importOwner:'synthetic-owner',windowMs:1000}})
  const runtime=createBrowserRuntime({carrier:{protocolVersion:1},pageCode:runtimePrograms,elements:()=>[guest.element],sessionIds:()=>[],pollIntervalMs:60000,
    transport:async(route,body)=>route===ROUTES.poll?runtimeReply(runtimeBinding,[observation]):route===ROUTES.task?{ok:true,value:body.taskOperation==='create'?nextTask:{...runtimeTask,state:'cancelled'}}:{ok:true,value:{}}})
  t.after(()=>runtime.stop());runtime.start();await runtime.refresh()
  await runtime.task('session-1','cancel',{task:TASK});await cleanupEntered.promise
  assert.equal(runtime.snapshot('session-1').binding,undefined,'cleanup never delays cancellation')
  await runtime.task('session-1','create',{spec:{goal:'Another synthetic task'}})
  cleanupAnswer.resolve({ok:true,value:{cleanupFailed:true}});await new Promise<void>(done=>setImmediate(done))
  assert.equal(runtime.snapshot('session-1').task?.task.runId,nextTask.task.runId)
  assert.equal(runtime.snapshot('session-1').cleanupError,undefined)
})

test('a rejected revision releases only its own pause after a fresh confirmation of the same run',async t=>{
  const guest=runtimeGuest(),original=runtimeReply(runtimeBinding)
  const validation={ok:false,error:{code:'invalid_request',message:'duplicate origins'}}
  let operation='reject',next=original
  const readback=runtimeDeferred<unknown>(),entered=runtimeDeferred<void>()
  const runtime=createBrowserRuntime({carrier:{protocolVersion:1},pageCode:runtimePrograms,elements:()=>[guest.element],pollIntervalMs:60000,
    transport:async(route,body)=>{
      if(route===ROUTES.poll)return next
      if(route!==ROUTES.task)return {ok:true,value:{}}
      if(body.taskOperation==='open'){if(operation==='delay'){entered.resolve();return readback.promise}return {ok:true,value:runtimeTask}}
      if(body.taskOperation==='cancel')return {ok:false,error:{code:'connection_lost',message:'outcome unknown'}}
      if(operation==='unknown')throw Error('lost revision response')
      return validation
    }})
  t.after(()=>runtime.stop());runtime.start();await runtime.refresh()
  const revise=()=>runtime.task('session-1','revise',{task:TASK,spec:{origins:['https://one.test','https://one.test']}})
  assert.equal((await revise()).error?.code,'invalid_request')
  assert.equal(runtime.snapshot('session-1').stopped,false)
  assert.equal(runtime.snapshot('session-1').binding,undefined)
  next=runtimeReply({...runtimeBinding,controlLeaseId:'fresh'},[runtimeCommand('fresh-read',0,{leaseId:'fresh'})])
  await runtime.refresh()
  assert.ok(guest.state.programs.includes('observe'))
  operation='delay'
  const changing=revise();await entered.promise
  assert.equal((await revise()).error?.code,'task_busy')
  await runtime.task('session-1','cancel',{task:TASK})
  readback.resolve({ok:true,value:runtimeTask});await changing
  assert.equal(runtime.snapshot('session-1').stopped,true)
  operation='unknown';await revise();await runtime.refresh()
  assert.equal(runtime.snapshot('session-1').binding,undefined)
})

for(const stalled of ['identity','poll'] as const){
  test('a stalled '+stalled+' in another Session leaves this Session available', {timeout:3000},async t=>{
    const blocked=runtimeGuest('session-2','guest-2'),healthy=runtimeGuest()
    const gate=runtimeDeferred<void>(),started=runtimeDeferred<void>()
    const pause=async()=>{started.resolve();await gate.promise}
    if(stalled==='identity')blocked.state.before=pause
    let sequence=0
    const runtime=createBrowserRuntime({carrier:{protocolVersion:1},pageCode:runtimePrograms,elements:()=>[blocked.element,healthy.element],sessionIds:()=>[],pollIntervalMs:60000,
      transport:async(route,body)=>{
        if(route!==ROUTES.poll)return {ok:true,value:{}}
        if(body.sessionId==='session-2'){if(stalled==='poll')await pause();return runtimeReply()}
        return runtimeReply(runtimeBinding,[runtimeCommand('read-'+sequence,sequence++)])
      }})
    t.after(()=>{runtime.stop();gate.resolve()})
    runtime.start();await started.promise
    await runtime.ensureSession('session-1');await runtime.ensureSession('session-1')
    assert.ok(healthy.state.programs.filter(s=>s==='observe').length>=2)
  })
}

test('the last Session owner retires polling and a late reply cannot restore its connection',async t=>{
  const guest=runtimeGuest(),gate=runtimeDeferred<unknown>(),entered=runtimeDeferred<void>()
  let elements=[guest.element],ids=['session-1'],delayed=false
  const instances:string[]=[],withdrawals:Record<string,unknown>[]=[]
  const runtime=createBrowserRuntime({carrier:{protocolVersion:1},pageCode:runtimePrograms,elements:()=>elements,sessionIds:()=>ids,pollIntervalMs:60000,
    transport:async(route,body)=>{
      if(route===ROUTES.hello)withdrawals.push(body)
      if(route!==ROUTES.poll)return {ok:true,value:{}}
      instances.push(String(body.instanceId));if(delayed){entered.resolve();return gate.promise}
      return runtimeReply(runtimeBinding)
    }})
  t.after(()=>runtime.stop())
  runtime.start();await runtime.refresh()
  const unsubscribe=runtime.subscribe('session-1',()=>{});await runtime.refresh();unsubscribe()
  delayed=true;const pending=runtime.refresh();await entered.promise
  elements=[];ids=[]
  const retired=runtime.refresh();gate.resolve(runtimeReply(runtimeBinding,[runtimeCommand('expired',0)]))
  await Promise.all([pending,retired])
  const count=instances.length;await runtime.refresh()
  assert.equal(instances.length,count)
  assert.deepEqual(withdrawals,[{protocolVersion:5,kind:'hello',sessionId:'session-1',connectionGeneration:2,panel:{instanceId:instances[0],pages:[]}}])
  assert.equal(guest.state.programs.includes('observe'),false)
  delayed=false;elements=[guest.element];await runtime.refresh()
  assert.notEqual(instances.at(-1),instances[0])
})

test('an unconfirmed revision stays paused through Session retirement and discovery',async t=>{
  const guest=runtimeGuest()
  let visible=true
  const runtime=createBrowserRuntime({carrier:{protocolVersion:1},pageCode:runtimePrograms,elements:()=>visible?[guest.element]:[],sessionIds:()=>[],pollIntervalMs:60000,
    transport:async route=>{
      if(route===ROUTES.task)throw Error('reply lost')
      return route===ROUTES.poll?runtimeReply(runtimeBinding):{ok:true,value:{}}
    }})
  t.after(()=>runtime.stop());runtime.start();await runtime.refresh()
  assert.equal((await runtime.task('session-1','revise',{task:TASK})).error?.code,'connection_lost')
  visible=false;await runtime.refresh()
  visible=true;await runtime.refresh()
  assert.equal(runtime.snapshot('session-1').stopped,true)
  assert.equal(runtime.snapshot('session-1').binding,undefined)
})

test('cancel reaches the Host while the first discovery is still waiting',async t=>{
  const guest=runtimeGuest(),entered=runtimeDeferred<void>(),release=runtimeDeferred<void>(),sent:string[]=[]
  guest.state.before=async()=>{entered.resolve();await release.promise}
  const runtime=createBrowserRuntime({carrier:{protocolVersion:1},elements:()=>[guest.element],pageCode:runtimePrograms,
    transport:async route=>{sent.push(route);return route===ROUTES.task?{ok:true,value:{...runtimeTask,state:'cancelled'}}:runtimeReply()}})
  t.after(()=>{release.resolve();runtime.stop()})
  runtime.start()
  await entered.promise
  assert.equal((await runtime.task('session-1','cancel',{task:TASK})).ok,true)
  assert.deepEqual(sent,[ROUTES.task])
})

test('late Desktop support discovers the guest without granting activation to reads',async t=>{
  const guest=runtimeGuest(),carrier={protocolVersion:0},gestures:boolean[]=[]
  const execute=guest.element.executeJavaScript.bind(guest.element)
  guest.element.executeJavaScript=(source,gesture)=>{gestures.push(gesture===true);return execute(source,gesture)}
  let polls=0
  const runtime=createBrowserRuntime({carrier,pageCode:runtimePrograms,elements:()=>[guest.element],sessionIds:()=>['inactive'],
    transport:async route=>{if(route===ROUTES.poll)polls++;return runtimeReply(runtimeBinding,[runtimeCommand('read',0)])}})
  t.after(()=>runtime.stop())
  runtime.start();await runtime.refresh()
  assert.equal(polls,0)
  carrier.protocolVersion=1
  await runtime.refresh()
  assert.equal(polls,1)
  assert.ok(gestures.length>=3)
  assert.ok(gestures.every(value=>!value))
})
