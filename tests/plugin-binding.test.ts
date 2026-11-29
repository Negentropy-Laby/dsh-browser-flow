import {test} from 'node:test'
import {deferred} from './helpers/deferred.ts'
import assert from 'node:assert/strict'
import {mkdtemp,rm,writeFile} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {BrowserFlowService,type FetchRoute,type HostContext,type LiveAgent} from '../src/index.ts'
import {resolveConfig} from '../src/config.ts'
import {createControlState} from '../src/state.ts'
import {PROTOCOL_VERSION} from '../src/protocol.ts'

const signal=()=>new AbortController().signal
const page=(id:string,origin='https://one.test')=>({lease:'guest-'+id,partition:'partition-'+id,documentToken:'doc-'+id,tabId:'tab-'+id,url:origin+'/page',title:'Page '+id})

async function fixture(t:import('node:test').TestContext,initial=[page('a')],generic=false,origins:string[]=[]){
  const root=await mkdtemp(join(tmpdir(),'bf-plugin-binding-'))
  const agents=new Map<string,LiveAgent>([['session-a',{id:'session-a'}],['session-b',{id:'session-b'}]])
  const routes=new Map<string,FetchRoute>()
  const contextHost:HostContext={profileContext:{name:'test',home:join(root,'home')},agents:{get:id=>agents.get(id)},
    tools:{register:()=>()=>{}},connection:{fetch:{register:route=>{routes.set(route.path,route);return()=>routes.delete(route.path)}}},inject:(_dependencies,callback)=>callback(contextHost)}
  let service=new BrowserFlowService(contextHost,resolveConfig({localTasksDir:root}))
  service.start()
  t.after(async()=>{await service.close();await rm(root,{recursive:true,force:true})})
  const post=async(path:string,body:Record<string,unknown>)=>{
    const route=routes.get('/api/browser-flow/'+path)
    assert.ok(route,'registered route '+path)
    const response=await route.fetch(new Request('http://host.test',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({protocolVersion:PROTOCOL_VERSION,...body})}))
    return await response.json()
  }
  const context={instanceId:'runtime-a',connectionGeneration:1,sessionId:'session-a'}
  let pages=initial
  assert.equal((await post('hello',{kind:'hello',connectionGeneration:1,sessionId:'session-a',panel:{instanceId:'runtime-a',pages}})).ok,true)
  const created=await post('task',{...context,taskOperation:'create',spec:{goal:'Inspect the requested pages',...(generic?{}:{workflowRef:'generic'}),origins}})
  assert.equal(created.ok,true,JSON.stringify(created))
  const caller=()=>{
    const result=service.resolveCaller({agent:agents.get('session-a')})
    assert.equal(result.ok,true)
    if(!result.ok)throw new Error('missing caller')
    return result.value
  }
  let queued=deferred()
  const watchQueue=()=>{
    const run=service.state.run
    service.state.run=(...args)=>{
      const result=run(...args)
      queued.resolve()
      return result
    }
  }
  watchQueue()
  const poll=()=>post('poll',{...context,pages})
  const take=async(pending:Promise<object>)=>{
    await Promise.race([queued.promise,pending.then(result=>{throw new Error('page call settled before delivery: '+JSON.stringify(result))})])
    queued=deferred()
    const result=await poll()
    assert.equal(result.ok,true,JSON.stringify(result))
    assert.equal(result.value.commands.length,1)
    return result.value
  }
  const settle=async(batch:Record<string,any>,payload:Record<string,unknown>)=>{
    const command=batch.commands[0]
    assert.equal((await post('result',{kind:'result',instanceId:context.instanceId,task:command.task,id:command.id,leaseId:command.leaseId,
      connectionGeneration:command.connectionGeneration,epoch:command.epoch,sequence:command.sequence,outcome:'ok',payload})).ok,true)
  }
  const observe=async(pageId?:string)=>{
    const pending=service.observe(caller(),signal(),'page',pageId?{ref:'',offset:0,pageId}:undefined)
    const batch=await take(pending)
    await settle(batch,{documentToken:batch.binding.documentToken,text:'Observed page',nodes:[]})
    const result=await pending
    assert.equal(result.ok,true,JSON.stringify(result))
    return batch
  }
  const reopen=async()=>{
    await service.close()
    service=new BrowserFlowService(contextHost,resolveConfig({localTasksDir:root}))
    service.start()
    watchQueue()
    assert.equal((await post('hello',{kind:'hello',connectionGeneration:1,sessionId:'session-a',panel:{instanceId:'runtime-a',pages}})).ok,true)
  }
  return {root,get service(){return service},agents,routes,context,caller,post,poll,take,settle,observe,reopen,setPages:(next:typeof pages)=>{pages=next}}
}

test('plugin route contract binds on first observe without a page approval operation',async t=>{
  const h=await fixture(t)
  assert.deepEqual([...h.routes.keys()].map(path=>path.split('/').at(-1)).sort(),['files','hello','invalidate','poll','result','status','task'])
  assert.equal((await h.poll()).value.binding,null)
  const first=await h.observe()
  assert.equal(first.binding.lease,'guest-a')
  assert.equal(first.binding.nextSequence,first.commands[0].sequence)
  assert.equal(first.binding.nextSequence,0)
  const unchanged=h.service.ensureBinding(h.caller())
  assert.equal(unchanged.ok,true)
  if(!unchanged.ok)return
  assert.equal(unchanged.value.id,first.binding.controlLeaseId)
  assert.equal(unchanged.value.epoch,first.binding.epoch)
  const second=await h.observe()
  assert.equal(second.binding.controlLeaseId,first.binding.controlLeaseId)
  assert.equal(second.binding.nextSequence,1)
  assert.equal(second.commands[0].sequence,1)
})

test('release is not undone by polling and the next observation binds automatically',async t=>{
  const h=await fixture(t),first=await h.observe()
  assert.equal(h.service.release(h.caller()).ok,true)
  assert.equal((await h.poll()).value.binding,null)
  assert.equal((await h.poll()).value.binding,null)
  const refused=await h.service.act(h.caller(),{action:'click',documentToken:'doc-a',elementRef:'element-a'},signal())
  assert.equal(refused.ok,false)
  if(!refused.ok)assert.equal(refused.error.code,'stale_observation')
  const next=await h.observe()
  assert.notEqual(next.binding.controlLeaseId,first.binding.controlLeaseId)
  assert.equal(h.service.release(h.caller()).ok,true)
  assert.deepEqual(h.service.release(h.caller()),{ok:true,value:{released:[],pageRetained:true}})
})

test('multiple pages need a pageId and remain isolated from another Session',async t=>{
  const h=await fixture(t,[page('a'),page('b')])
  const ambiguous=h.service.ensureBinding(h.caller())
  assert.equal(ambiguous.ok,false)
  if(!ambiguous.ok)assert.equal(ambiguous.error.code,'page_ambiguous')
  assert.equal((await h.poll()).value.binding,null)
  const first=await h.observe('guest-b')
  assert.equal(first.binding.lease,'guest-b')
  const next=await h.observe()
  assert.equal(next.binding.lease,'guest-b')
  await h.post('hello',{kind:'hello',connectionGeneration:1,sessionId:'session-b',panel:{instanceId:'runtime-b',pages:[page('foreign')]}})
  const foreign=h.service.ensureBinding(h.caller(),'guest-foreign')
  assert.equal(foreign.ok,false)
  if(!foreign.ok)assert.equal(foreign.error.code,'page_unavailable')
  const selected=h.service.ensureBinding(h.caller(),'guest-a')
  assert.equal(selected.ok,true)
  const stale=await h.service.act(h.caller(),{action:'click',documentToken:'doc-b',elementRef:'old-element'},signal())
  assert.equal(stale.ok,false)
  if(!stale.ok)assert.equal(stale.error.code,'stale_observation')
})

test('cross-origin navigation retires old references and a fresh read needs no approval',async t=>{
  const h=await fixture(t),first=await h.observe()
  await h.post('invalidate',{instanceId:'runtime-a',connectionGeneration:1,lease:'guest-a',event:'cross_origin_navigation',documentToken:'doc-next'})
  h.setPages([{...page('a','https://two.test'),documentToken:'doc-next'}])
  assert.equal((await h.poll()).value.binding,null)
  const next=await h.observe()
  assert.equal(next.binding.documentToken,'doc-next')
  assert.notEqual(next.binding.controlLeaseId,first.binding.controlLeaseId)
  const stale=await h.service.act(h.caller(),{action:'click',documentToken:'doc-a',elementRef:'element-a'},signal())
  assert.equal(stale.ok,false)
  if(!stale.ok)assert.equal(stale.error.code,'stale_observation')
})

test('a replacement Agent gets a new binding while the old Agent cannot bind',async t=>{
  const h=await fixture(t),old=h.caller(),first=await h.observe()
  h.agents.set('session-a',{id:'session-a'})
  const stale=h.service.ensureBinding(old)
  assert.equal(stale.ok,false)
  if(!stale.ok)assert.equal(stale.error.code,'agent_mismatch')
  const next=await h.observe()
  assert.notEqual(next.binding.controlLeaseId,first.binding.controlLeaseId)
})

test('an out-of-scope previous target yields to the sole current candidate',async t=>{
  const h=await fixture(t,[page('a'),page('b')],false,['https://one.test'])
  await h.observe('guest-a')
  h.setPages([{...page('a','https://outside.test'),documentToken:'doc-outside'},page('b')])
  await h.poll()
  const next=await h.observe()
  assert.equal(next.binding.lease,'guest-b')
})

test('releasing a delivered write persists unknown outcome across automatic rebinding',async t=>{
  const h=await fixture(t)
  await h.observe()
  const action=h.service.act(h.caller(),{action:'click',documentToken:'doc-a',elementRef:'element-a'},signal())
  await h.take(action)
  h.service.release(h.caller())
  const result=await action
  assert.equal(result.ok,false)
  if(!result.ok)assert.equal(result.error.code,'unknown_outcome')
  await h.observe()
  const retry=await h.service.act(h.caller(),{action:'click',documentToken:'doc-a',elementRef:'element-a'},signal())
  assert.equal(retry.ok,false)
  if(!retry.ok)assert.equal(retry.error.code,'task_write_blocked')
  assert.equal((await h.poll()).value.commands.length,0)
})

test('task cancellation blocks new binding during its durable transition',async t=>{
  const h=await fixture(t)
  await h.observe()
  const original=h.service.tasks.end.bind(h.service.tasks)
  let enter!:()=>void,finish!:()=>void
  const entered=new Promise<void>(resolve=>{enter=resolve}),barrier=new Promise<void>(resolve=>{finish=resolve})
  h.service.tasks.end=async(...args)=>{enter();await barrier;return original(...args)}
  const stopping=h.post('task',{...h.context,taskOperation:'cancel'})
  await entered
  const during=h.service.ensureBinding(h.caller())
  assert.equal(during.ok,false)
  if(!during.ok)assert.equal(during.error.code,'task_busy')
  finish()
  assert.equal((await stopping).ok,true)
  assert.equal((await h.poll()).value.binding,null)
  const ended=h.service.ensureBinding(h.caller())
  assert.equal(ended.ok,false)
  if(!ended.ok)assert.equal(ended.error.code,'task_write_blocked')
})

test('file input prepares and confirms without a preceding browser or page approval',async t=>{
  const h=await fixture(t,[page('a')],true),path=join(h.root,'input.json')
  await writeFile(path,'{"items":["one"]}\n')
  assert.equal((await h.poll()).value.binding,null)
  const prepared=await h.post('files',{...h.context,fileOperation:'prepare',path})
  assert.equal(prepared.ok,true,JSON.stringify(prepared))
  assert.equal((await h.poll()).value.binding.lease,'guest-a')
  const confirmed=await h.post('files',{...h.context,fileOperation:'confirm',fileGrantId:prepared.value.fileGrantId})
  assert.equal(confirmed.ok,true,JSON.stringify(confirmed))
  assert.equal(confirmed.value.confirmed,true)
})

test('a reopened historical page-authorization wait resolves through automatic binding without replay',async t=>{
  const h=await fixture(t,[page('a')],false,['https://one.test'])
  await h.observe()
  const action=h.service.act(h.caller(),{action:'click',documentToken:'doc-a',elementRef:'element-a'},signal())
  const delivered=await h.take(action)
  await h.settle(delivered,{documentToken:'doc-a',action:'click',dispatched:true})
  assert.equal((await action).ok,true)
  const oldAccess=h.service.tasks.current('session-a')!
  const request={kind:'page_authorization',reason:'Historical page input',resumeCondition:'A current page is available'}
  await assert.rejects(h.service.tasks.declareWait(oldAccess,request),{code:'invalid_request'})
  // This represents a record written by the former version. New declarations
  // reject the kind, while the durable decoder continues accepting old records.
  const waitId='wait-00000000-0000-4000-8000-000000000001'
  await h.service.tasks.append(oldAccess,'wait_requested',{...request,id:waitId,owner:'user',source:'model_declared',run:oldAccess.run})
  await h.reopen()
  const opened=await h.post('task',{...h.context,taskOperation:'open'})
  assert.equal(opened.ok,true,JSON.stringify(opened))
  assert.equal(opened.value.state,'awaiting_user')
  const access=h.service.tasks.current('session-a')!,history=h.service.tasks.openTask(access)
  assert.equal(history.waiting?.kind,'page_authorization','the reopened journal decodes the historical dependency')
  const priorEvents=history.events.length,attempts=history.events.filter(event=>event.type==='attempt').length
  assert.equal(attempts,1,'one historical write was acknowledged before the wait')
  const before=await h.poll()
  assert.equal(before.value.binding,null)
  assert.deepEqual(before.value.commands,[])
  assert.equal([...h.routes.keys()].some(path=>/\/(authorize|revoke)$/.test(path)),false)

  const resumed=await h.post('task',{...h.context,taskOperation:'resume',task:access.run,waitId})
  assert.equal(resumed.ok,true,JSON.stringify(resumed))
  assert.equal(resumed.value.state,'active')
  assert.equal(history.waiting,undefined)
  assert.deepEqual(history.events.slice(priorEvents).map(event=>event.type),['wait_input','wait_resolved'])
  assert.equal(history.events.at(-1)?.data.source,'host_verified')
  assert.equal(history.events.filter(event=>event.type==='attempt').length,attempts)
  const after=await h.poll()
  assert.equal(after.value.binding.lease,'guest-a')
  assert.deepEqual(after.value.commands,[],'resolving the historical wait does not replay or enqueue a page command')
})

test('bindPage is idempotent while a command is queued and preserves sequence',async()=>{
  const state=createControlState(),agent={id:'session-a'},guest=page('a')
  state.registerConnection({connectionGeneration:1,sessionId:'session-a',panel:{instanceId:'runtime-a',pages:[guest]}})
  const input={connectionInstanceId:'runtime-a',connectionGeneration:1,sessionId:'session-a',agent,agentInstanceToken:'agent-a',...guest}
  const first=state.bindPage(input)
  assert.equal(first.ok,true)
  const held=state.leaseFor(agent,'agent-a','session-a')!
  const pending=state.run(held,{kind:'observe'},{commandBudgetMs:10000,queueLimit:4})
  assert.deepEqual(state.bindPage(input),first)
  assert.equal(held.inFlight.size,1)
  assert.equal(held.epoch,0)
  const taken=state.takeCommands('runtime-a',1,{commandBudgetMs:10000,queueLimit:4})
  assert.equal(taken.ok,true)
  if(taken.ok)assert.equal(taken.value.commands[0].sequence,0)
  state.close()
  const result=await pending
  assert.equal(result.ok,false)
  if(!result.ok)assert.equal(result.error.code,'unknown_outcome')
})
