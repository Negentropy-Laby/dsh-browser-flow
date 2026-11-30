import assert from 'node:assert/strict'
import {existsSync} from 'node:fs'
import {mkdtemp, readdir, rm} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join, dirname,resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {it} from 'node:test'
import {BrowserFlowService} from '../src/index.ts'
import {resolveConfig} from '../src/config.ts'
import type {TaskProposalAccepted} from '../src/task-proposal.ts'
import type {BindingRead} from '../src/task-store.ts'
import {hostPort} from './helpers/ports.ts'

async function fixture(t: import('node:test').TestContext) {
  const root = await mkdtemp(join(tmpdir(), 'bf-proposal-service-'))
  const agent = {id: 'session-1', session: {id: 'session-1'}}
  const agents = new Map([[agent.id, agent]])
  const tools = new Map<string, import('../src/tools.ts').ToolDefinition>()
  const ctx = hostPort({
    profileContext: {name: 'test', home: join(root, 'home')},
    agents: {get: (id: string) => agents.get(id)},
    tools: {register(definition: import('../src/tools.ts').ToolDefinition) {
      tools.set(definition.name, definition)
      return () => tools.delete(definition.name)
    }},
    logger: {info() {}, warn() {}, error() {}},
  })
  const service = new BrowserFlowService(ctx, resolveConfig({localTasksDir: join(root, 'tasks')}))
  service.start()
  t.after(async () => { await service.close(); await rm(root, {recursive: true, force: true}) })
  return {root, agent, agents, tools, service,ctx}
}

function request(route: string, body: object) {
  return new Request('http://127.0.0.1:62231' + route, {
    method: 'POST',
    headers: {'content-type': 'application/json'},
    body: JSON.stringify({protocolVersion: 5, ...body}),
  })
}

function pauseBinding(service: BrowserFlowService) {
  const original = service.tasks.readBinding.bind(service.tasks)
  let finish: ((value: BindingRead) => void) | undefined
  service.tasks.readBinding = () => new Promise<BindingRead>(resolve => { finish = resolve })
  return {
    release() { finish?.({kind: 'absent'}) },
    restore() { service.tasks.readBinding = original },
  }
}

it('proposes without task storage writes, polls the proposal, then creates only after panel confirmation', async t => {
  const {root, agent, tools, service} = await fixture(t)
  const propose = tools.get('browser_task_propose')
  assert.ok(propose)
  const proposed = await propose.execute(
    {goal: 'Read the acceptance page', origins: ['https://example.test']},
    {agent, signal: new AbortController().signal},
  ) as {ok: boolean; value?: TaskProposalAccepted; error?: {code: string}}
  assert.equal(proposed.ok, true, JSON.stringify(proposed))
  if (!proposed.ok || !proposed.value) return
  assert.equal(proposed.value.status, 'awaiting_user_confirmation')
  assert.equal(existsSync(join(root, 'tasks')), false)
  assert.deepEqual(await service.tasks.readBinding('session-1'), {kind: 'absent'})

  const hello = await service.handleHello(request('/api/browser-flow/hello', {
    kind: 'hello', connectionGeneration: 1, sessionId: 'session-1',
    panel: {instanceId: 'panel-1', pages: [{lease: 'guest-1', partition: 'part-1', url: 'https://example.test/a', documentToken: 'doc-1', tabId: 'tab-1'}]},
  }))
  assert.equal(hello.status, 200)
  const polled = await service.handlePoll(request('/api/browser-flow/poll', {
    instanceId: 'panel-1', connectionGeneration: 1, sessionId: 'session-1',
    pages: [{lease: 'guest-1', partition: 'part-1', url: 'https://example.test/a', documentToken: 'doc-1', tabId: 'tab-1'}],
  }))
  const polledBody = await polled.json() as {ok: boolean; value: {taskBinding: string; taskProposal: {proposalId: string; goal: string} | null}}
  assert.equal(polled.status, 200)
  assert.equal(polledBody.value.taskBinding, 'absent')
  assert.equal(polledBody.value.taskProposal?.goal, 'Read the acceptance page')
  assert.equal(existsSync(join(root, 'tasks')), false)

  const tampered = await service.handleTask(request('/api/browser-flow/task', {
    instanceId: 'panel-1', connectionGeneration: 1, sessionId: 'session-1',
    taskOperation: 'create', proposalId: proposed.value.proposalId,
    spec: {goal: 'Modified by the client', origins: ['https://evil.example']},
  }))
  assert.equal(tampered.status, 400)
  assert.equal(existsSync(join(root, 'tasks')), false)

  const [confirmed, concurrent] = await Promise.all([
    service.handleTask(request('/api/browser-flow/task', {
      instanceId: 'panel-1', connectionGeneration: 1, sessionId: 'session-1',
      taskOperation: 'create', proposalId: proposed.value.proposalId,
    })),
    service.handleTask(request('/api/browser-flow/task', {
      instanceId: 'panel-1', connectionGeneration: 1, sessionId: 'session-1',
      taskOperation: 'create', proposalId: proposed.value.proposalId,
    })),
  ])
  const confirmedBody = await confirmed.json() as {ok: boolean; value: {goal: string; task: {ownerSessionId: string; taskId: string}}}
  const concurrentBody = await concurrent.json() as {ok: boolean; value: {task: {taskId: string}}}
  assert.equal(confirmed.status, 200, JSON.stringify(confirmedBody))
  assert.equal(concurrent.status, 200, JSON.stringify(concurrentBody))
  assert.equal(confirmedBody.ok, true)
  assert.equal(confirmedBody.value.goal, 'Read the acceptance page')
  assert.equal(confirmedBody.value.task.ownerSessionId, 'session-1')
  assert.equal(concurrentBody.value.task.taskId, confirmedBody.value.task.taskId)
  const current=service.tasks.current('session-1')
  assert.ok(current)
  const taskDir=service.tasks.openTask(current).dir
  assert.equal(existsSync(join(taskDir,'manifest.json')),true)
  assert.equal(existsSync(join(taskDir,'basic_law_index','events.jsonl')),true)
  assert.equal((await readdir(dirname(taskDir))).filter(name=>name.startsWith('task-')).length,1)
  assert.equal((await readdir(join(service.tasks.runtime!,'registry'))).filter(name=>name.endsWith('.json')).length,1)
  assert.deepEqual(await service.tasks.readBinding('session-1').then(result => result.kind), 'bound')

  const retry = await service.handleTask(request('/api/browser-flow/task', {
    instanceId: 'panel-1', connectionGeneration: 1, sessionId: 'session-1',
    taskOperation: 'create', proposalId: proposed.value.proposalId,
  }))
  const retryBody = await retry.json() as {ok: boolean; value: {task: {taskId: string}}}
  assert.equal(retry.status, 200)
  assert.equal(retryBody.value.task.taskId, confirmedBody.value.task.taskId)

  const afterPoll = await service.handlePoll(request('/api/browser-flow/poll', {
    instanceId: 'panel-1', connectionGeneration: 1, sessionId: 'session-1',
    pages: [{lease: 'guest-1', partition: 'part-1', url: 'https://example.test/a', documentToken: 'doc-1', tabId: 'tab-1'}],
  }))
  const afterBody = await afterPoll.json() as {value: {taskBinding: string; taskProposal: unknown; binding: unknown}}
  assert.equal(afterBody.value.taskBinding, 'bound')
  assert.equal(afterBody.value.taskProposal, null)
  assert.equal(afterBody.value.binding, null)

  const duplicate = await propose.execute(
    {goal: 'Another task', origins: ['https://example.test']},
    {agent, signal: new AbortController().signal},
  )
  assert.equal(duplicate.ok, false)
  if (!duplicate.ok) assert.equal(duplicate.error.code, 'task_bound')
})

it('dismisses a proposal without creating a task', async t => {
  const {root, agent, tools, service} = await fixture(t)
  const proposed = await tools.get('browser_task_propose')!.execute(
    {goal: 'Dismiss me', origins: ['https://example.test']},
    {agent, signal: new AbortController().signal},
  ) as {ok: boolean; value?: TaskProposalAccepted; error?: {code: string}}
  assert.equal(proposed.ok, true)
  if (!proposed.ok || !proposed.value) return
  await service.handleHello(request('/api/browser-flow/hello', {
    kind: 'hello', connectionGeneration: 1, sessionId: 'session-1',
    panel: {instanceId: 'panel-1', pages: []},
  }))
  const dismissed = await service.handleTask(request('/api/browser-flow/task', {
    instanceId: 'panel-1', connectionGeneration: 1, sessionId: 'session-1',
    taskOperation: 'dismiss-proposal', proposalId: proposed.value?.proposalId,
  }))
  assert.equal(dismissed.status, 200)
  assert.equal(existsSync(join(root, 'tasks')), false)
  assert.equal(await service.tasks.readBinding('session-1').then(result => result.kind), 'absent')
})

it('rechecks the live Agent and panel generation after the binding read', async t => {
  const {root, agent, agents, tools, service} = await fixture(t)
  const proposed = await tools.get('browser_task_propose')!.execute(
    {goal: 'Identity check', origins: ['https://example.test']},
    {agent, signal: new AbortController().signal},
  ) as {ok: boolean; value?: TaskProposalAccepted}
  assert.equal(proposed.ok, true)
  if (!proposed.ok || !proposed.value) return
  await service.handleHello(request('/api/browser-flow/hello', {
    kind: 'hello', connectionGeneration: 1, sessionId: 'session-1',
    panel: {instanceId: 'panel-1', pages: []},
  }))
  const paused = pauseBinding(service)
  t.after(paused.restore)
  const pending = service.handleTask(request('/api/browser-flow/task', {
    instanceId: 'panel-1', connectionGeneration: 1, sessionId: 'session-1',
    taskOperation: 'create', proposalId: proposed.value.proposalId,
  }))
  await new Promise<void>(resolve => setImmediate(resolve))
  agents.set('session-1', {id: 'session-1', session: {id: 'session-1'}})
  paused.release()
  const replaced = await pending
  const body = await replaced.json() as {ok: boolean; error: {code: string}}
  assert.equal(replaced.status, 409)
  assert.equal(body.error.code, 'agent_replaced')
  assert.equal(existsSync(join(root, 'tasks')), false)

  const later = await service.handleHello(request('/api/browser-flow/hello', {
    kind: 'hello', connectionGeneration: 2, sessionId: 'session-1',
    panel: {instanceId: 'panel-1', pages: []},
  }))
  assert.equal(later.status, 200)
  const stale = await service.handleTask(request('/api/browser-flow/task', {
    instanceId: 'panel-1', connectionGeneration: 1, sessionId: 'session-1',
    taskOperation: 'create', proposalId: proposed.value.proposalId,
  }))
  const staleBody = await stale.json() as {ok: boolean; error: {code: string}}
  assert.equal(stale.status, 409)
  assert.equal(staleBody.error.code, 'connection_stale')
  assert.equal(existsSync(join(root, 'tasks')), false)
})

it('rejects a confirmation whose panel generation changed during the binding read', async t => {
  const {root, agent, tools, service} = await fixture(t)
  const proposed = await tools.get('browser_task_propose')!.execute(
    {goal: 'Generation check', origins: ['https://example.test']},
    {agent, signal: new AbortController().signal},
  ) as {ok: boolean; value?: TaskProposalAccepted}
  assert.equal(proposed.ok, true)
  if (!proposed.ok || !proposed.value) return
  await service.handleHello(request('/api/browser-flow/hello', {
    kind: 'hello', connectionGeneration: 1, sessionId: 'session-1',
    panel: {instanceId: 'panel-1', pages: []},
  }))
  const paused = pauseBinding(service)
  t.after(paused.restore)
  const pending = service.handleTask(request('/api/browser-flow/task', {
    instanceId: 'panel-1', connectionGeneration: 1, sessionId: 'session-1',
    taskOperation: 'create', proposalId: proposed.value.proposalId,
  }))
  await new Promise<void>(resolve => setImmediate(resolve))
  assert.equal((await service.handleHello(request('/api/browser-flow/hello', {
    kind: 'hello', connectionGeneration: 2, sessionId: 'session-1',
    panel: {instanceId: 'panel-1', pages: []},
  }))).status, 200)
  paused.release()
  const response = await pending
  const body = await response.json() as {error: {code: string}}
  assert.equal(response.status, 409)
  assert.equal(body.error.code, 'connection_stale')
  assert.equal(existsSync(join(root, 'tasks')), false)
})

it('drains a pending proposal and clears it before unload resolves', async t => {
  const {root, agent, tools, service} = await fixture(t)
  const paused = pauseBinding(service)
  t.after(paused.restore)
  const propose = tools.get('browser_task_propose')!
  const pending = propose.execute(
    {goal: 'Unload race', origins: ['https://example.test']},
    {agent, signal: new AbortController().signal},
  ) as Promise<{ok: boolean; error?: {code: string}}>
  await new Promise<void>(resolve => setImmediate(resolve))
  const closing = service.close()
  paused.release()
  const result = await pending
  await closing
  assert.equal(result.ok, false)
  assert.equal(result.error?.code, 'connection_stale')
  assert.equal(existsSync(join(root, 'tasks')), false)
  const after = await propose.execute(
    {goal: 'After unload', origins: ['https://example.test']},
    {agent, signal: new AbortController().signal},
  ) as {ok: boolean; error?: {code: string}}
  assert.equal(after.ok, false)
  assert.equal(after.error?.code, 'connection_stale')
})


it('polls the current Agent proposal after a binding read spans replacement', async t => {
  const {agent, agents, service} = await fixture(t)
  const old = service.proposals.propose(agent.id, service.tokenOf(agent), {goal: 'Old', origins: ['https://example.test']})
  assert.ok(old.ok)
  const paused = pauseBinding(service)
  t.after(paused.restore)
  const pending = service.handlePoll(request('/api/browser-flow/poll', {
    instanceId: 'panel-1', connectionGeneration: 1, sessionId: agent.id, pages: [],
  }))
  await new Promise<void>(resolve => setImmediate(resolve))
  const replacement = {id: agent.id, session: {id: agent.id}}
  agents.set(agent.id, replacement)
  const fresh = service.proposals.propose(agent.id, service.tokenOf(replacement), {goal: 'New Agent proposal', origins: ['https://example.test']})
  assert.ok(fresh.ok)
  paused.release()
  const response = await pending
  assert.equal(response.status, 200)
  const body = await response.json() as {value: {taskProposal: {proposalId: string}}}
  assert.equal(body.value.taskProposal.proposalId, fresh.value.proposalId)
  assert.equal(service.proposals.view(agent.id, service.tokenOf(replacement))?.proposalId, fresh.value.proposalId)
})

async function proposalPanel(t: import('node:test').TestContext) {
  const env = await fixture(t)
  const {agent, tools, service} = env
  const tool = tools.get('browser_task_propose')!
  const panel = {instanceId:'panel-1', connectionGeneration:1, sessionId:agent.id}
  const hello = await service.handleHello(request('/api/browser-flow/hello', {
    ...panel, kind:'hello', panel:{instanceId:panel.instanceId,pages:[]},
  }))
  assert.equal(hello.status, 200)
  const post = async (taskOperation:string, fields:Record<string,unknown>) =>
    (await service.handleTask(request('/api/browser-flow/task',{...panel,taskOperation,...fields}))).json()
  const propose = (goal:string, signal=new AbortController().signal) => tool.execute({goal,origins:['https://example.test']},{agent,signal})
  return {...env,post,propose}
}

it('cancels a model proposal while reading the binding and admits the next request', async t => {
  const {service,propose} = await proposalPanel(t)
  const gate = pauseBinding(service), stop = new AbortController()
  const first = propose('Obsolete request',stop.signal)
  await new Promise<void>(resolve=>setImmediate(resolve))
  stop.abort(); gate.release();gate.restore()
  assert.equal((await first).ok,false)
  assert.equal((await propose('Current request')).ok,true)
})

it('reconciliation fences a late create and returns the revised task on retry', async t => {
  const {post,propose,service} = await proposalPanel(t)
  const reply = await propose('Review task')
  assert.ok(reply.ok)
  const original = (reply.value as TaskProposalAccepted).proposalId
  const reconciled = await post('check-proposal',{proposalId:original})
  assert.ok(reconciled.ok,JSON.stringify(reconciled))
  const proposalId = reconciled.value.taskProposal.proposalId
  assert.notEqual(proposalId,original)
  assert.equal((await post('create',{proposalId:original})).ok,false)
  const created = await post('create',{proposalId})
  assert.ok(created.ok)
  const access = service.tasks.current('session-1')!
  await service.tasks.revise(access,{goal:'Updated task'})
  const retry = await post('create',{proposalId})
  assert.ok(retry.ok,JSON.stringify(retry))
  assert.equal(retry.value.goal,'Updated task')
  assert.equal(retry.value.task.taskId,created.value.task.taskId)
})

it('reviews the complete specification and rejects the superseded draft', async t=>{
  const {tools,agent,service,post}=await proposalPanel(t)
  const result=await tools.get('browser_task_propose')!.execute({goal:'Read current page',criteria:['Find total'],constraints:['Read only']},{agent,signal:new AbortController().signal})
  assert.ok(result.ok)
  const id=(result.value as TaskProposalAccepted).proposalId
  const edited=await post('edit-proposal',{proposalId:id,spec:{goal:'Read current page',criteria:['Verify total'],constraints:['Read only']}})
  assert.ok(edited.ok)
  assert.equal((await post('create',{proposalId:id})).ok,false)
  assert.ok((await post('create',{proposalId:edited.value.taskProposal.proposalId})).ok)
  const manifest=service.tasks.openTask(service.tasks.current(agent.id)!).manifest
  assert.deepEqual(manifest.criteria,['Verify total'])
  assert.deepEqual(manifest.constraints,['Read only'])
  assert.deepEqual(manifest.origins,[])
})

it('lists only redacted current-session metadata before binding a task',async t=>{
  const {service,agent,tools}=await proposalPanel(t)
  for(const [sessionId,leases] of [[agent.id,['one','two']],['other',['foreign']]] as const){
    const panel={instanceId:'runtime-'+sessionId,pages:leases.map(lease=>({lease,partition:'p',tabId:lease,url:'https://example.test/list?private=1',documentToken:'doc',title:lease}))}
    assert.equal((await service.handleHello(request('/api/browser-flow/hello',{kind:'hello',connectionGeneration:1,sessionId,panel}))).status,200)
  }
  const result=await tools.get('browser_tabs')!.execute({},{agent,signal:new AbortController().signal})
  assert.ok(result.ok)
  const pages=(result.value as {pages:Record<string,unknown>[]}).pages
  assert.deepEqual(pages.map(page=>page.pageId).sort(),['one','two'])
  for(const page of pages){assert.deepEqual(Object.keys(page).sort(),['pageId','title','url']);assert.ok(!String(page.url).includes('private'))}
  assert.equal((await service.tasks.readBinding(agent.id)).kind,'absent')
})

it('sends one normal follow-up only after a durable task exists and keeps retries read-only',async t=>{
  const {agent,post,propose,service}=await proposalPanel(t)
  const deliveries:string[]=[]
  Object.assign(agent,{followup(message:{role:string;content:{text:string}[]}) {
    assert.equal(message.role,'user')
    const access=service.tasks.current(agent.id)!
    assert.ok(existsSync(join(service.tasks.openTask(access).dir,'proposal-start.json')))
    deliveries.push(message.content[0].text)
  }})
  const result=await propose('Check the evidence')
  assert.ok(result.ok)
  const proposalId=(result.value as TaskProposalAccepted).proposalId
  const replies=await Promise.all([post('create',{proposalId}),post('create',{proposalId})])
  assert.ok(replies.every(reply=>reply.ok&&reply.value.proposalDelivery==='notified'))
  assert.equal(deliveries.length,1)
  assert.match(deliveries[0],/browser_observe/)
  const access=service.tasks.current(agent.id)!
  await service.tasks.revise(access,{newRun:true})
  assert.ok((await post('create',{proposalId})).ok)
  assert.equal(deliveries.length,1)
})

it('recovers an uncertain delivery after restart without starting another turn',async t=>{
  const {agent,post,propose,service,root,ctx}=await proposalPanel(t)
  let calls=0
  Object.assign(agent,{followup(){calls++;throw new Error('unknown delivery result')}})
  const reply=await propose('Recover the task');assert.ok(reply.ok)
  const proposalId=(reply.value as TaskProposalAccepted).proposalId
  const created=await post('create',{proposalId})
  assert.equal(created.value.proposalDelivery,'unknown')
  await service.close()
  const restored=new BrowserFlowService(ctx,resolveConfig({localTasksDir:join(root,'tasks')}))
  restored.start()
  try{
    assert.equal((await restored.handleHello(request('/api/browser-flow/hello',{kind:'hello',sessionId:agent.id,connectionGeneration:2,panel:{instanceId:'restored',pages:[]}}))).status,200)
    const retry=await restored.handleTask(request('/api/browser-flow/task',{sessionId:agent.id,instanceId:'restored',connectionGeneration:2,taskOperation:'create',proposalId}))
    const body=await retry.json()
    assert.ok(body.ok,JSON.stringify(body))
    assert.equal(body.value.task.taskId,created.value.task.taskId)
    assert.equal(body.value.proposalDelivery,'unknown')
    assert.equal(calls,1)
  }finally{await restored.close()}
})

it('returns a usable task when the live Host has no wake method',async t=>{
  const {post,propose}=await proposalPanel(t)
  const result=await propose('Manual continuation');assert.ok(result.ok)
  const proposalId=(result.value as TaskProposalAccepted).proposalId
  const reply=await post('create',{proposalId})
  assert.equal(reply.value.proposalDelivery,'manual')
  assert.equal(reply.value.state,'active')
})

const loopSource=resolve(process.env.DSH_CHECKOUT??'../deepseek-harness','packages/core/agent-loop/src/agent.ts')
for(const phase of ['idle','running'])it(`the selected Harness queues a proposal follow-up on the next turn while ${phase}`,{skip:!existsSync(loopSource)},async t=>{
  const {agent,post,propose}=await proposalPanel(t)
  const {ReactLoopAgent}=await import(pathToFileURL(loopSource).href)
  const insertions:{target:string;messages:{role:string;id:string;content:{type:string;text:string}[]}[]}[]=[]
  let wakes=0
  const receiver={
    phase:{kind:phase,abort:new AbortController()},send:ReactLoopAgent.prototype.send,
    inbox:{splice(target:string,_index:number,_remove:number,messages:typeof insertions[number]['messages']){insertions.push({target,messages})}},
    wakeDriver(){wakes++},
  }
  Object.assign(agent,{followup:ReactLoopAgent.prototype.followup.bind(receiver)})
  const result=await propose('Inspect current page');assert.ok(result.ok)
  const receipt=await post('create',{proposalId:(result.value as TaskProposalAccepted).proposalId})
  assert.equal(receipt.value.proposalDelivery,'notified')
  assert.equal(wakes,1)
  assert.equal(insertions.length,1);assert.equal(insertions[0].target,'next-turn')
  assert.equal(insertions[0].messages.length,1)
  const [message]=insertions[0].messages
  assert.equal(message.role,'user');assert.match(message.id,/^[a-f0-9-]{36}$/)
  assert.equal(message.content[0].type,'text');assert.match(message.content[0].text,/browser_observe/)
})

it('keeps a created task usable when its Agent is replaced before notification',async t=>{
  const {service,agents,agent,propose,post}=await proposalPanel(t)
  const send=()=>assert.fail('a replaced Agent must never be notified')
  Object.assign(agent,{followup:send})
  const original=service.tasks.deliverProposal.bind(service.tasks)
  service.tasks.deliverProposal=(access,notify)=>{
    agents.set(agent.id,{...agent,session:{id:agent.id}})
    return original(access,notify)
  }
  const result=await propose('Keep task ownership');assert.ok(result.ok)
  const reply=await post('create',{proposalId:(result.value as TaskProposalAccepted).proposalId})
  assert.ok(reply.ok);assert.equal(reply.value.proposalDelivery,'manual')
})

it('does not release a pending confirmation while storage cannot be checked',async t=>{
  const {service,post,propose}=await proposalPanel(t)
  const result=await propose('Read');assert.ok(result.ok)
  const proposalId=(result.value as TaskProposalAccepted).proposalId
  const read=service.tasks.readBinding.bind(service.tasks)
  service.tasks.readBinding=async()=>({kind:'unavailable',message:'private storage unavailable'})
  try{assert.equal((await post('check-proposal',{proposalId})).error.code,'task_unavailable')}
  finally{service.tasks.readBinding=read}
  assert.notEqual((await post('check-proposal',{proposalId})).value.taskProposal.proposalId,proposalId)
})

function sourceTurn(text:string,callId='call-1') {
  return [
    {type:'turn/start',seq:1,data:{}},
    {type:'user/message',seq:2,data:{id:'message-1',role:'user',source:{kind:'user',rpcId:'request-1'},content:[{type:'text',text}]}},
    {type:'tool/call',seq:3,data:{callId}},
  ]
}

it('pins a direct inspection to its original document and refuses file grants and revisions after restart',async t=>{
  const {agent,ctx,root,tools,service}=await proposalPanel(t)
  Object.assign(agent.session,{snapshotEvents:()=>sourceTurn('核对当前页面')})
  const page={lease:'guest-1',partition:'part-1',url:'https://example.test/a',documentToken:'doc-1'}
  const poll=(pages:typeof page[])=>service.handlePoll(request('/api/browser-flow/poll',{sessionId:agent.id,instanceId:'panel-1',connectionGeneration:1,pages}))
  await poll([page])
  const exec={agent,callId:'call-1',signal:new AbortController().signal}
  const tool=tools.get('browser_task_propose')!
  const replies=await Promise.all([1,2].map(()=>tool.execute({goal:'核对当前页面'},exec)))
  assert.ok(replies.every(r=>r.ok),JSON.stringify(replies))
  const access=service.tasks.current(agent.id)!,manifest=service.tasks.openTask(access).manifest
  const repeated=await tool.execute({goal:'核对当前页面'},exec)
  assert.ok(repeated.ok);assert.equal((repeated.value as {task:{taskId:string}}).task.taskId,access.scope.taskId)
  assert.equal(manifest.schemaVersion,4)
  assert.equal(manifest.requestHistory?.source?.messageId,'message-1')
  assert.deepEqual(manifest.criteria,['核对当前页面'])
  const caller=service.resolveCaller(exec);assert.ok(caller.ok)
  assert.ok(service.ensureBinding(caller.value).ok)
  await assert.rejects(service.tasks.beginAttempt(access,'click'),{code:'task_read_only'})
  await assert.rejects(service.tasks.beginAttempt(access,'prepare_file'),{code:'task_read_only'})
  await assert.rejects(service.tasks.revise(access,{goal:'Upload instead'}),{code:'task_read_only'})
  await poll([{...page,documentToken:'doc-2'}])
  assert.equal(service.ensureBinding(caller.value,page.lease).ok,false)
  assert.equal((await service.taskSummary(access)).fileMode,'none')
  await service.close()
  const reopened=new BrowserFlowService(ctx,resolveConfig({localTasksDir:join(root,'tasks')}))
  try{
    const recovered=await reopened.tasks.forSession(agent.id)
    assert.equal(reopened.tasks.openTask(recovered).manifest.directPage,manifest.directPage)
    await assert.rejects(reopened.tasks.beginAttempt(recovered,'upload'),{code:'task_read_only'})
  }finally{await reopened.close()}
})

it('keeps ambiguous targets, expanded goals and compound instructions in review',async t=>{
  const {agent,service,tools}=await proposalPanel(t)
  let message='核对当前页面'
  Object.assign(agent.session,{snapshotEvents:()=>sourceTurn(message)})
  const page={lease:'guest-1',partition:'part-1',url:'https://example.test/a',documentToken:'doc-1'}
  const tool=tools.get('browser_task_propose')!
  for(const [pages,text,goal] of [
    [[page,{...page,lease:'guest-2'}],message,message],
    [[page],message,'Upload the report'],
    [[page],'核对当前页面并上传','核对当前页面'],
  ] as [typeof page[],string,string][]){
    await service.handlePoll(request('/api/browser-flow/poll',{sessionId:agent.id,instanceId:'panel-1',connectionGeneration:1,pages}))
    message=text
    const reply=await tool.execute({goal},{agent,callId:'call-1',signal:new AbortController().signal})
    assert.ok(reply.ok);const value=reply.value as TaskProposalAccepted
    assert.equal(value.nextAction,'await_review')
    assert.ok(service.dismissTaskProposal(agent.id,value.proposalId).ok)
    assert.equal(service.tasks.current(agent.id),undefined)
  }
})

it('recovers the owner message and each reviewed spec from the durable task',async t=>{
  const {agent,ctx,root,tools,service,post}=await proposalPanel(t)
  Object.assign(agent.session,{snapshotEvents:()=>sourceTurn('Review the report')})
  const tool=tools.get('browser_task_propose')!
  const proposed=await tool.execute({goal:'Review report'},{agent,signal:new AbortController().signal,callId:'call-1'})
  assert.ok(proposed.ok)
  const id=(proposed.value as TaskProposalAccepted).proposalId
  const edited=await post('edit-proposal',{proposalId:id,spec:{goal:'Check report totals',criteria:['Read totals']}})
  assert.ok(edited.ok)
  const finalId=edited.value.taskProposal.proposalId
  assert.ok((await post('create',{proposalId:finalId})).ok)
  await service.close()
  const reopened=new BrowserFlowService(ctx,resolveConfig({localTasksDir:join(root,'tasks')}))
  try{
    const access=await reopened.tasks.forSession(agent.id)
    const history=reopened.tasks.openTask(access).manifest.requestHistory
    assert.deepEqual(history?.source,{sessionId:agent.id,messageId:'message-1',rpcId:'request-1',seq:2})
    assert.deepEqual(history?.versions.map(v=>[v.proposalId,v.spec.goal]),[[id,'Review report'],[finalId,'Check report totals']])
    assert.match(JSON.stringify(await reopened.tasks.detail(access,'request:history',0,16000)),/Check report totals/)
  }finally{await reopened.close()}
})

it('never infers an owner request from a synthetic, ambiguous, stale or different call',async()=>{
  const {resolveRequest}=await import('../src/request-source.ts')
  const [start,msg,call]=sourceTurn('Review the report')
  for(const events of [[start,msg,msg,call],[start,call,msg],[start,msg,call,{type:'turn/end',data:{}}],[start,msg,{...call,data:{callId:'another'}}],
    [start,{...msg,data:{...msg.data,source:{kind:'user'}}},call],[start,{...msg,data:{...msg.data,source:{kind:'user',principal:'other',rpcId:'request-1'}}},call]]){
    assert.equal(resolveRequest('session-1','call-1',events),undefined)
  }
})
