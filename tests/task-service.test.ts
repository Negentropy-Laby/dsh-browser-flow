import {expectFailure,expectOk,expectRecord} from './helpers/assertions.ts'
import assert from 'node:assert/strict'
import { it } from 'node:test'
import { taskHost } from './helpers/task-host.ts'

it('lists candidate metadata before task creation and requires a bound task for page access',async t=>{
  const env=await taskHost(t)
  await env.hello('a')
  assert.equal(expectFailure((await env.tool('a','browser_observe'))).code,'task_not_bound')
  const candidates=expectRecord(expectOk(await env.tool('a','browser_tabs')))
  assert.deepEqual(candidates.pages,[{pageId:'guest-a',title:'',url:'https://a.example'}])
  assert.equal(candidates.currentPageId,null)
  assert.equal(env.service.state.leaseCount(),0)
  assert.equal(expectFailure(env.bind('a')).code,'task_not_bound')
  const created=await env.task('a')
  assert.equal(created.status,200)
  const view=await env.tool('a','browser_observe',{view:'task'})
  assert.equal(view.ok,true)
  assert.equal(expectRecord(view.value).goal,'Private task a')
  assert.equal(expectRecord(expectRecord(view.value).task).taskId,created.body.value.task.taskId)
  assert.equal(env.service.state.leaseCount(),0,'task knowledge reads do not bind a Browser page')
  assert.equal(env.bind('a').ok,true,'the enabled plugin may bind the discovered page without user authorization')
})
it('never rebinds a Session, leaks another task, or binds an out-of-scope page',async t=>{
  const env=await taskHost(t)
  const a=(await env.task('a')).body.value.task
  const b=(await env.task('b')).body.value.task
  assert.equal((await env.task('a')).body.error.code,'task_bound')
  const wrong=await env.post('task',{instanceId:'panel-a',connectionGeneration:1,sessionId:'session-a',taskOperation:'revise',task:b,spec:{goal:'Foreign edit must fail'}})
  assert.equal(wrong.body.error.code,'task_not_bound')
  assert.equal(JSON.stringify(wrong.body).includes('Private task b'),false)
  const own=await env.bind('a')
  assert.equal(own.ok,true)
  await env.post('hello',{kind:'hello',connectionGeneration:1,sessionId:'session-b',panel:{instanceId:'panel-b',pages:[{...env.page('b'),url:'https://a.example/outside'}]}})
  assert.equal(expectFailure(env.bind('b','guest-b')).code,'task_scope_mismatch')
})
it('binds immutable task/run identities to commands and refuses forged or missing receipt identities',async t=>{
  const env=await taskHost(t)
  const a=(await env.task('a')).body.value.task
  const b=(await env.task('b')).body.value.task
  await env.bind('a')
  const pending=env.tool('a','browser_observe')
  const polled=await env.post('poll',{instanceId:'panel-a',connectionGeneration:1,sessionId:'session-a',pages:[env.page('a')]})
  const command=polled.body.value.commands[0]
  assert.deepEqual(command.task,a)
  const receipt={kind:'result',id:command.id,leaseId:command.leaseId,task:a,instanceId:'panel-a',connectionGeneration:1,epoch:command.epoch,sequence:command.sequence,outcome:'ok',payload:{documentToken:'doc-a',nodes:[]}}
  assert.equal((await env.post('result',{...receipt,task:undefined})).status,400)
  assert.equal((await env.post('result',{...receipt,task:b})).status,409)
  assert.equal((await env.post('result',receipt)).status,200)
  const outcome=await pending
  assert.equal(outcome.ok,true)
  assert.deepEqual(expectRecord(outcome.value).task,a)
  assert.ok(!JSON.stringify(outcome).includes(b.taskId))
})
it('revising a task revokes page control; release remains independent of task storage',async t=>{
  const env=await taskHost(t)
  const a=(await env.task('a')).body.value.task
  await env.bind('a')
  const revised=await env.post('task',{instanceId:'panel-a',connectionGeneration:1,sessionId:'session-a',taskOperation:'revise',task:a,spec:{goal:'New goal'}})
  assert.equal(revised.status,200)
  assert.equal(env.service.leaseOf(expectOk(env.service.resolveCaller({agent:env.agents.get('session-a')}))).ok,false)
  await env.bind('a')
  env.service.tasks.openTask=()=>{throw new Error('disk failure')}
  assert.equal(expectRecord(expectOk((await env.tool('a','browser_release')))).pageRetained,true)
  assert.equal(env.service.leaseOf(expectOk(env.service.resolveCaller({agent:env.agents.get('session-a')}))).ok,false)
})

it('returns the full bounded goal so an edit cannot truncate the current task',async t=>{
  const env=await taskHost(t),goal='长'.repeat(2000)
  const created=await env.task('a',{goal,origins:['https://a.example']})
  assert.equal(created.body.value.goal,goal)
  const polled=await env.post('poll',{instanceId:'panel-a',connectionGeneration:1,sessionId:'session-a',pages:[]})
  assert.equal(polled.body.value.task.goal,goal)
})

for(const variant of ['omitted','empty'] as const)it(`the first page observation binds an unrestricted generic task with ${variant} origins`,async t=>{
  const env=await taskHost(t)
  const created=await env.task('a',{goal:'Explore this Session',...(variant==='empty'?{origins:[]}:{})})
  assert.equal(created.status,200);assert.deepEqual(created.body.value.origins,[])
  assert.equal(env.service.state.leaseCount(),0)
  const pending=env.tool('a','browser_observe',{view:'page'})
  const polled=await env.post('poll',{instanceId:'panel-a',connectionGeneration:1,sessionId:'session-a',pages:[env.page('a')]})
  const command=polled.body.value.commands[0]
  assert.ok(command,'the first read must dispatch without a page approval request')
  assert.deepEqual(polled.body.value.binding.origins,[])
  assert.equal((await env.post('result',{kind:'result',id:command.id,leaseId:command.leaseId,task:command.task,instanceId:'panel-a',connectionGeneration:1,epoch:command.epoch,sequence:command.sequence,outcome:'ok',payload:{documentToken:'doc-a',nodes:[]}})).status,200)
  assert.equal((await pending).ok,true)
  assert.equal(env.service.state.leaseCountForSession('session-a'),1)
})
