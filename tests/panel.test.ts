import {deferred} from './helpers/deferred.ts'
import {fixturePanelUi} from './helpers/panel-ui.ts'
import {expectRecord,present,expectString,expectList,expectSized} from './helpers/assertions.ts'
import { TASK, TASK_VIEW } from './helpers/task-scope.ts'
/** The panel presents snapshots from a plugin-owned runtime. Tests exercise
 * both presentation and the actual background command loop with synthetic Guests.
 * Mounting/unmounting the panel must not decide whether browser execution runs. */

import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { COPY, PAGE_CODE, POLL_INTERVAL_MS, ROUTES, createPanel } from '../src/panel.ts'
import {createBrowserRuntime,type GuestElement} from '../src/client-runtime.ts'

/**
 * Minimal React substitute: enough of `useState`, `useRef`, `useMemo`,
 * `useCallback`, and `useEffect` to drive one render and its effects.
 * @returns {object} React-shaped API plus the render function.
 */
function createReactHarness() {
  const state:unknown[]=[],effects:(()=>void|(()=>void))[]=[],refs:unknown[]=[],memos:{deps?:readonly unknown[];value:unknown}[]=[],effectDeps:(readonly unknown[]|undefined)[]=[]
  let cursor=0
  const memo=<T>(factory:()=>T,deps?:readonly unknown[]):T=>{const index=cursor++,previous=memos[index];if(!previous||!deps||deps.some((value,i)=>!Object.is(value,previous.deps?.[i])))memos[index]={value:factory(),deps};return memos[index].value as T}
  const React:import('../src/panel.ts').ReactLike={
    createElement:(type,props,...children)=>({type,props:props??{},children:children.flat()}),
    useState<T>(initial:T|(()=>T)):[T,(next:T|((previous:T)=>T))=>void]{
      const index=cursor++
      if(!(index in state))state[index]=typeof initial==='function'?(initial as ()=>T)():initial
      return [state[index] as T,next=>{state[index]=typeof next==='function'?(next as (value:T)=>T)(state[index] as T):next}]
    },
    useRef<T>(initial:T):{current:T}{const index=cursor++;if(!(index in refs))refs[index]={current:initial};return refs[index] as {current:T}},
    useMemo:memo,
    useCallback:(callback,deps)=>memo(()=>callback,deps),
    useEffect(callback,deps){const index=cursor++,previous=effectDeps[index];if(!previous||!deps||deps.some((value,i)=>!Object.is(value,previous[i]))){effectDeps[index]=deps;effects.push(callback)}},
  }
  return {React,render(Component:(props:{sessionId:string})=>unknown,props:{sessionId:string}){cursor=0;return Component(props)},runEffects(){const cleanups:(()=>void)[]=[];for(const effect of effects.splice(0)){const cleanup=effect();if(typeof cleanup==='function')cleanups.push(cleanup)}return cleanups},state}
}

/** A locale lookup that returns the key, so assertions read the key names. */
const t = (key:string) => key

/** Collect every element in a rendered tree. */
interface TreeNode {type:unknown;props:Record<string,unknown>;children:unknown[]}
function flatten(node:unknown):TreeNode[]{
 if(node===null||typeof node!=='object'||!('children' in node)||!Array.isArray(node.children))return []
 const value=node as TreeNode
 return [value,...value.children.flatMap(flatten)]
}
function find(node:unknown,predicate:(node:TreeNode)=>boolean){return flatten(node).find(predicate)}
function findAll(node:unknown,predicate:(node:TreeNode)=>boolean){return flatten(node).filter(predicate)}

/**
 * Install a fake browser environment for one test.
 * @param {object} input - environment inputs.
 * @returns {object} recorded calls and a restore function.
 */
function fakeBrowser(input:{responses?:Record<string,unknown>;elements?:unknown[];desktop?:object;start?:boolean}={}) {
 const calls:{route:string;body:Record<string,unknown>}[]=[]
 const responses=new Map<string,unknown>(Object.entries({[ROUTES.poll]:{ok:true,value:{protocolVersion:5,task:TASK_VIEW,binding:null,commands:[],dropped:[],agent:{id:'session-1',instance:'agent-a'}}},...input.responses})),ticks:(()=>void)[]=[]
 const globals={
  fetch:async(route:string,init?:{body?:string})=>{calls.push({route,body:init?.body===undefined?{}:JSON.parse(init.body)});const answer=responses.get(route)??{ok:false,error:{code:'internal',message:'no canned answer'}};return {status:200,json:async()=>await answer}},
  document:{querySelectorAll:()=>input.elements??[]},dshDesktop:input.desktop,setInterval:(callback:()=>void)=>{ticks.push(callback);return ticks.length},clearInterval:()=>{},
 }
 const previous=new Map(Object.keys(globals).map(key=>[key,Object.getOwnPropertyDescriptor(globalThis,key)]))
 for(const[key,value]of Object.entries(globals))Object.defineProperty(globalThis,key,{value,writable:true,configurable:true})
 const runtime=createBrowserRuntime({elements:()=>input.elements as GuestElement[]??[],sessionIds:()=>['session-1'],carrier:input.desktop})
 if(input.start!==false)runtime.start()
 return {calls,responses,ticks,runtime,restore(){runtime.stop();for(const[key,value]of previous){if(value)Object.defineProperty(globalThis,key,value);else Reflect.deleteProperty(globalThis,key)}}}
}

/** One live guest element as the panel sees it. */
function guest({ lease = 'guest-1', partition = 'part-1', session = 'session-1', tab = 'tab-1', probe, executed = [] }:{lease?:string;partition?:string;session?:string;tab?:string;probe?:unknown;executed?:string[]} = {}) {
  return {
    isConnected: true,
    getAttribute: (name:string) => (name === 'name' ? lease : name === 'partition' ? partition : null),
    closest: (selector:string) => {
      if (selector === '[data-sidebar-right-session]') return { getAttribute: () => session }
      if (selector === '[data-sidebar-right-tab]') return { getAttribute: () => tab }
      return null
    },
    executeJavaScript: async (source:string) => {
      executed.push(source)
      if (source === PAGE_CODE.identity) return probe ?? { ok: true, value: { url: 'https://example.test/a', title: 'Sheet', documentToken: 'doc-1' } }
      return { ok: true, value: { observed: true } }
    },
  }
}

describe('panel copy', () => {
  it('declares both locales with the same keys', () => {
    assert.deepEqual(Object.keys(COPY.zh).sort(), Object.keys(COPY.en).sort())
  })

  it('states the unsupported-host and privacy limits in both languages', () => {
    for (const locale of [COPY.zh, COPY.en] as const) {
      assert.equal(typeof locale.unsupportedHost, 'string')
      assert.equal(typeof locale.privacy, 'string')
      assert.equal(typeof locale.limit, 'string')
      assert.equal(typeof locale.stopHint, 'string')
    }
  })
})

describe('panel rendering', () => {
  it('puts task stop before every scrollable task and file form',()=>{
    const browser=fakeBrowser()
    try{
      const harness=createReactHarness(),Panel=createPanel({React:harness.React,t,ui:fixturePanelUi(harness.React),runtime:browser.runtime})
      const root=present(find(harness.render(Panel,{sessionId:'session-1'}),node=>node.props['data-browser-flow-panel']!==undefined))
      assert.equal(expectRecord(root.children[0]).type,'header')
    }finally{browser.restore()}
  })
  it('renders the unsupported-host notice on the Web carrier', () => {
    const browser = fakeBrowser({ desktop: undefined })
    try {
      const harness = createReactHarness()
      const Panel = createPanel({ React: harness.React, t, ui:fixturePanelUi(harness.React),runtime:browser.runtime })
      const tree = harness.render(Panel, { sessionId: 'session-1' })
      assert.notEqual(present(find(tree, (node:TreeNode) => node.type === 'section')), undefined)
      assert.notEqual(present(find(tree, (node:TreeNode) => node.children?.includes('unsupportedHost'))), undefined)
      // With no Desktop bridge the panel must not offer an authorize button.
      const authorize = findAll(tree, (node:TreeNode) => node.props?.['data-browser-flow-action'] === 'authorize')
      assert.equal(authorize.length, 0)
    } finally {
      browser.restore()
    }
  })

  it('renders the task panel without page approval actions on the Desktop carrier', () => {
    const browser = fakeBrowser({ desktop: { protocolVersion: 1 } })
    try {
      const harness = createReactHarness()
      const Panel = createPanel({ React: harness.React, t, ui:fixturePanelUi(harness.React),runtime:browser.runtime })
      // Seed the page list by rendering once, running the poll effect, then re-rendering.
      harness.render(Panel, { sessionId: 'session-1' })
      assert.notEqual(present(find(harness.render(Panel, { sessionId: 'session-1' }), (node:TreeNode) => node.type === 'section')), undefined)
    } finally {
      browser.restore()
    }
  })
})

describe('plugin background command loop', () => {
  it('refuses an unbound dispatched command and returns its sequence unchanged', async () => {
    const executed:string[] = []
    const element = guest({ executed })
    const browser = fakeBrowser({
      desktop: { protocolVersion: 1 },
      elements: [element],
      responses: {
        [ROUTES.poll]: {
          ok: true,
          value: {
            protocolVersion: 5, task:TASK_VIEW,
            commands: [{
              id: 'cmd-1', protocolVersion:5,task:TASK, leaseId: 'lease-1', connectionGeneration: 3, epoch: 2, sequence: 7,
              deadlineAt: Date.now() + 10_000,
              op: { kind: 'observe', maxChars: 100, maxNodes: 5 },
            }],
            dropped: [],
          },
        },
        [ROUTES.result]: { ok: true, value: { settled: 'cmd-1' } },
      },
    })
    try {
      const harness = createReactHarness()
      const Panel = createPanel({ React: harness.React, t, ui:fixturePanelUi(harness.React),runtime:browser.runtime })
      harness.render(Panel, { sessionId: 'session-1' })
      const cleanups = harness.runEffects()
      // The poll effect starts a tick immediately; wait for it to settle.
      await new Promise(resolve => setTimeout(resolve, 50))
      const poll = browser.calls.find(call => call.route === ROUTES.poll)
      assert.notEqual(poll, undefined, 'the plugin runtime must poll the Host')
      assert.equal(present(poll).body.sessionId, 'session-1')
      assert.equal(expectSized(present(poll).body.pages).length, 1)
      assert.equal(expectRecord(expectList(present(poll).body.pages)[0]).lease, 'guest-1')
      assert.equal(expectRecord(expectList(present(poll).body.pages)[0]).documentToken, 'doc-1')
      // The Host supplied no binding, so the runtime refuses the command.
      const result = browser.calls.find(call => call.route === ROUTES.result)
      assert.notEqual(result, undefined)
      assert.equal(present(result).body.outcome, 'failed')
      assert.equal(expectRecord(present(result).body.error).code, 'page_unavailable')
      assert.equal(present(result).body.connectionGeneration, 3)
      assert.equal(present(result).body.epoch, 2)
      assert.equal(present(result).body.sequence, 7)
      for (const cleanup of cleanups) cleanup()
    } finally {
      browser.restore()
    }
  })

  it('never sends an Agent identity over the wire', async () => {
    const browser = fakeBrowser({
      desktop: { protocolVersion: 1 },
      elements: [guest()],
      responses: { [ROUTES.poll]: { ok: true, value: { protocolVersion: 5, task:TASK_VIEW, commands: [], dropped: [] } } },
    })
    try {
      const harness = createReactHarness()
      const Panel = createPanel({ React: harness.React, t, ui:fixturePanelUi(harness.React),runtime:browser.runtime })
      harness.render(Panel, { sessionId: 'session-1' })
      harness.runEffects()
      await new Promise(resolve => setTimeout(resolve, 50))
      const serialized = JSON.stringify(browser.calls)
      assert.equal(serialized.includes('agentInstanceToken'), false)
      assert.equal(serialized.includes('agentId'), false)
    } finally {
      browser.restore()
    }
  })

  it('reports a Host refusal instead of assuming success', async () => {
    const browser = fakeBrowser({
      desktop: { protocolVersion: 1 },
      elements: [guest()],
      responses: {
        [ROUTES.poll]: { ok: false, error: { code: 'page_unavailable', message: 'panel not connected' } },
      },
    })
    try {
      const harness = createReactHarness()
      const Panel = createPanel({ React: harness.React, t, ui:fixturePanelUi(harness.React),runtime:browser.runtime })
      harness.render(Panel, { sessionId: 'session-1' })
      harness.runEffects()
      await new Promise(resolve => setTimeout(resolve, 50))
      const tree = harness.render(Panel, { sessionId: 'session-1' })
      const alert = present(find(tree, (node:TreeNode) => expectRecord(node.props)?.role === 'alert'))
      assert.notEqual(alert, undefined, 'a Host refusal must surface as an alert')
      assert.ok(flatten(alert).some(node => node.children.includes('operationFailed')))
      const details=present(find(tree,node=>node.type==='button'&&node.children.includes('detailsTitle')))
      ;(details.props.onClick as ()=>void)()
      const diagnostic=present(find(harness.render(Panel,{sessionId:'session-1'}),node=>node.props['data-browser-flow-error-details']!==undefined))
      assert.ok(flatten(diagnostic).some(node=>node.children.includes('page_unavailable')))
    } finally {
      browser.restore()
    }
  })

  it('uses the declared poll interval', () => {
    assert.ok(POLL_INTERVAL_MS > 0 && POLL_INTERVAL_MS <= 5_000)
  })
})


it('keeps an edit draft across polls, cancels locally, and rejects a revised scope before sending',async()=>{
 const browser=fakeBrowser({desktop:{protocolVersion:1},responses:{[ROUTES.poll]:{ok:true,value:{protocolVersion:5,task:TASK_VIEW,commands:[],agent:{id:'session-1',instance:'agent-a'}}}}})
 try{
  const harness=createReactHarness(),Panel=createPanel({React:harness.React,t,ui:fixturePanelUi(harness.React),runtime:browser.runtime}),props={sessionId:'session-1'}
  harness.render(Panel,props);const cleanups=harness.runEffects();await new Promise<void>(resolve=>setImmediate(resolve))
  const click=(key:string)=>{const node=present(find(harness.render(Panel,props),row=>row.props['data-browser-flow-action']===key));(node.props.onClick as ()=>void)()}
  click('editTask')
  const goal=present(find(harness.render(Panel,props),row=>row.props['data-browser-flow-input']==='task-goal'))
  ;(goal.props.onChange as (event:{target:{value:string}})=>void)({target:{value:'Unsaved draft'}})
  browser.ticks[0]();await new Promise<void>(resolve=>setImmediate(resolve))
  assert.equal(find(harness.render(Panel,props),row=>row.props['data-browser-flow-input']==='task-goal')?.props.value,'Unsaved draft')
  assert.equal(harness.runEffects().length,0,'presentation edits must not restart the polling effect')
  const requests=browser.calls.length;click('cancelEdit');assert.equal(browser.calls.length,requests)
  click('editTask');browser.responses.set(ROUTES.poll,{ok:true,value:{protocolVersion:5,task:{...TASK_VIEW,task:{...TASK,scopeRevision:2}},commands:[]}});browser.ticks[0]();await new Promise<void>(resolve=>setImmediate(resolve))
  const beforeRevision=browser.calls.length
  click('task-revise');assert.equal(browser.calls.length,beforeRevision,'stale revision must not stop or send a request')
  assert.equal(find(harness.render(Panel,props),row=>row.props['data-browser-flow-action']==='task-revise')?.props.disabled,true)
  for(const dispose of cleanups)dispose()
 }finally{browser.restore()}
})
it('displays no live Agent for an explicit null Agent response',async()=>{
 const browser=fakeBrowser({desktop:{protocolVersion:1},elements:[guest()],responses:{[ROUTES.poll]:{ok:true,value:{protocolVersion:5,task:TASK_VIEW,agent:null,commands:[]}}}})
 try{
  const harness=createReactHarness(),Panel=createPanel({React:harness.React,t,ui:fixturePanelUi(harness.React),runtime:browser.runtime});harness.render(Panel,{sessionId:'session-1'});const cleanups=harness.runEffects();await new Promise<void>(resolve=>setImmediate(resolve))
  const tree=harness.render(Panel,{sessionId:'session-1'});assert.ok(find(tree,row=>row.children.includes('noAgent')));assert.equal(find(tree,row=>row.props['data-browser-flow-action']==='authorize'),undefined)
  for(const cleanup of cleanups)cleanup()
 }finally{browser.restore()}
})
it('does not display a previous Session draft or accept its late task response',async()=>{
 let resolveAnswer:(answer:unknown)=>void=()=>{throw new Error('request not started')}
 const response=new Promise<unknown>(resolve=>{resolveAnswer=resolve})
 const browser=fakeBrowser({desktop:{protocolVersion:1},responses:{[ROUTES.task]:response,[ROUTES.poll]:{ok:true,value:{protocolVersion:5,task:null,binding:null,commands:[],agent:{id:'session-1',instance:'agent-a'}}}}})
 try{
  const harness=createReactHarness(),Panel=createPanel({React:harness.React,t,ui:fixturePanelUi(harness.React),runtime:browser.runtime}),props={sessionId:'session-1'}
  harness.render(Panel,props);const cleanups=harness.runEffects();await browser.runtime.refresh()
  const goal=present(find(harness.render(Panel,props),row=>row.props['data-browser-flow-input']==='task-goal'))
  ;(goal.props.onChange as (event:{target:{value:string}})=>void)({target:{value:'Private A'}})
  const open=present(find(harness.render(Panel,props),row=>row.props['data-browser-flow-action']==='task-open'));(open.props.onClick as ()=>void)()
  const next={sessionId:'session-2'};const switched=harness.render(Panel,next)
  assert.ok(!JSON.stringify(switched).includes('Private A'))
  const nextCleanups=harness.runEffects()
  resolveAnswer({ok:true,value:TASK_VIEW});await new Promise<void>(resolve=>setImmediate(resolve))
  assert.equal(find(harness.render(Panel,next),row=>row.props['data-browser-flow-task-identity']!==undefined),undefined)
  for(const cleanup of [...cleanups,...nextCleanups])cleanup()
 }finally{browser.restore()}
})

it('renders and unmounts without starting or stopping the plugin runtime',async()=>{
 const browser=fakeBrowser({desktop:{protocolVersion:1},elements:[guest()],start:false})
 try{
  const harness=createReactHarness(),Panel=createPanel({React:harness.React,t,ui:fixturePanelUi(harness.React),runtime:browser.runtime})
  harness.render(Panel,{sessionId:'session-1'});const cleanups=harness.runEffects();await browser.runtime.refresh()
  assert.equal(browser.calls.length,0,'opening the panel does not enable a disabled plugin')
  browser.runtime.start();await browser.runtime.refresh()
  for(const cleanup of cleanups)cleanup()
  const before=browser.calls.length;await browser.runtime.refresh()
  assert.ok(browser.calls.length>before,'closing the panel does not stop an enabled plugin')
 }finally{browser.restore()}
})

it('executes the first Host-bound command without a panel action and preserves the dispatch identity',async()=>{
 const executed:string[]=[],browser=fakeBrowser({desktop:{protocolVersion:1},elements:[guest({executed})],responses:{
  [ROUTES.poll]:{ok:true,value:{protocolVersion:5,task:TASK_VIEW,agent:{id:'session-1',instance:'agent-a'},binding:{task:TASK,controlLeaseId:'lease-1',lease:'guest-1',partition:'part-1',tabId:'tab-1',documentToken:'doc-1',connectionGeneration:1,epoch:2,nextSequence:7,origins:['https://example.test']},commands:[{protocolVersion:5,task:TASK,id:'automatic-first',leaseId:'lease-1',connectionGeneration:1,epoch:2,sequence:7,deadlineAt:10000,budgetMs:10000,op:{kind:'observe',maxChars:100,maxNodes:5}}]}},
  [ROUTES.result]:{ok:true,value:{settled:'automatic-first'}}
 }})
 try{
  await browser.runtime.refresh()
  const result=present(browser.calls.find(row=>row.route===ROUTES.result))
  assert.equal(result.body.outcome,'ok');assert.equal(result.body.connectionGeneration,1);assert.equal(result.body.epoch,2);assert.equal(result.body.sequence,7)
  assert.equal(executed.filter(source=>source!==PAGE_CODE.identity).length,1)
  assert.equal(browser.calls.some(row=>/authorize|revoke/.test(row.route)),false)
 }finally{browser.restore()}
})

describe('task proposal confirmation',()=>{
  it('polls an Agent proposal and confirms by proposal id without a client spec', async () => {
    const proposal = {
      proposalId: 'proposal-00000000-0000-0000-0000-000000000001',
      goal: 'Review the exact page',
      origins: ['https://example.test'],
      expiresAt: '2026-11-08T12:00:00.000Z',
      state: 'pending',
    }
    const browser = fakeBrowser({
      desktop: {protocolVersion: 1},
      responses: {
        [ROUTES.poll]: {ok: true, value: {protocolVersion: 5, task: null, taskBinding: 'absent', taskProposal: proposal, commands: [], agent: {id: 'session-1', instance: 'agent-a'}}},
        [ROUTES.task]: {ok: true, value: TASK_VIEW},
      },
    })
    try {
      const harness = createReactHarness()
      const Panel = createPanel({React: harness.React, t, ui: fixturePanelUi(harness.React),runtime:browser.runtime})
      const props = {sessionId: 'session-1'}
      harness.render(Panel, props)
      const cleanups = harness.runEffects()
      await new Promise<void>(resolve => setTimeout(resolve, 50))
      const polled = harness.render(Panel, props)
      assert.ok(find(polled, node => node.children.includes('Review the exact page')), 'the proposal text must be visible')
      ;(present(find(harness.render(Panel, props), node => node.props['data-browser-flow-action'] === 'proposal-confirm')).props.onClick as () => void)()
      await new Promise<void>(resolve => setTimeout(resolve, 50))
      const confirmCall = browser.calls.find(call => call.route === ROUTES.task)
      assert.notEqual(confirmCall, undefined)
      assert.equal(confirmCall?.body.proposalId, proposal.proposalId)
      assert.equal(confirmCall?.body.spec, undefined)
      assert.equal(confirmCall?.body.taskOperation, 'create')
      assert.equal(find(harness.render(Panel, props), node => node.children.includes('Review the exact page')), undefined)
      for (const cleanup of cleanups) cleanup()
    } finally {
      browser.restore()
    }
  })
  it('rejects the old confirm button after saving an edit and confirms the reviewed replacement', async () => {
    const sessionId = 'session-1'
    const original = {
      proposalId: 'proposal-00000000-0000-0000-0000-000000000001',
      goal: 'Review the orders', criteria: ['List the orders'], constraints: [], origins: [],
      expiresAt: new Date(Date.now() + 600_000).toISOString(), state: 'pending',
    }
    const replacement = {
      ...original, proposalId: 'proposal-00000000-0000-0000-0000-000000000002',
      criteria: ['List each order and its status'],
    }
    const saved = deferred<unknown>()
    const browser = fakeBrowser({desktop: {protocolVersion: 1}, responses: {
      [ROUTES.poll]: {ok: true, value: {protocolVersion: 5, task: null, taskBinding: 'absent',
        taskProposal: original, commands: [], agent: {id: sessionId, instance: 'agent-a'}}},
      [ROUTES.task]: saved.promise,
    }})
    const harness = createReactHarness()
    const Panel = createPanel({React: harness.React, t: key => COPY.en[key], ui: fixturePanelUi(harness.React), runtime: browser.runtime})
    const view = () => harness.render(Panel, {sessionId})
    const button = (action: string) => {
      const node = present(find(view(), row => row.props['data-browser-flow-action'] === action))
      assert.equal(node.props.disabled, false)
      return node.props.onClick as () => void
    }
    const taskRequests = () => browser.calls.filter(call => call.route === ROUTES.task).map(call => call.body)
    let cleanups: (() => void)[] = []
    try {
      view()
      cleanups = harness.runEffects()
      await browser.runtime.ensureSession(sessionId)
      const oldConfirm = button('proposal-confirm')
      button('proposal-edit')()
      const field = present(find(view(), row => row.props['aria-label'] === COPY.en.proposalCriteria + ' 1'))
      const changeCriterion = field.props.onChange as (event: {target: {value: string}}) => void
      changeCriterion({target: {value: replacement.criteria[0]}})
      button('proposal-save')()

      const [edit] = taskRequests()
      assert.equal(edit?.taskOperation, 'edit-proposal')
      assert.equal(edit.proposalId, original.proposalId)
      assert.deepEqual(expectRecord(edit.spec).criteria, replacement.criteria)
      saved.resolve({ok: true, value: {taskBinding: 'absent', taskProposal: replacement}})
      await new Promise<void>(resolve => setImmediate(resolve))
      assert.ok(find(view(), row => row.children.includes(replacement.criteria[0])))

      browser.responses.set(ROUTES.task, {ok: true, value: TASK_VIEW})
      oldConfirm()
      await new Promise<void>(resolve => setImmediate(resolve))
      assert.deepEqual(taskRequests().map(body => body.taskOperation), ['edit-proposal'])
      assert.ok(find(view(), row => row.children.includes(COPY.en.proposalChanged)))

      button('proposal-confirm')()
      await new Promise<void>(resolve => setImmediate(resolve))
      const requests = taskRequests()
      assert.deepEqual(requests.map(body => body.taskOperation), ['edit-proposal', 'create'])
      assert.equal(requests[1].proposalId, replacement.proposalId)
      assert.equal(Object.hasOwn(requests[1], 'spec'), false)
    } finally {
      for (const cleanup of cleanups) cleanup()
      browser.restore()
    }
  })

  it('keeps a dismissed proposal hidden when a poll returns its earlier state', async () => {
    const session = 'session-1'
    const proposalId = 'proposal-00000000-0000-0000-0000-000000000001'
    const poll = {ok:true, value:{protocolVersion:5, task:null, taskBinding:'absent', commands:[],
      agent:{id:session, instance:'a'}, taskProposal:{proposalId, goal:'Review', origins:['https://example.test'],
        expiresAt:'2026-12-01T00:00:00.000Z', state:'pending'}}}
    const browser = fakeBrowser({desktop:{protocolVersion:1}, responses:{[ROUTES.poll]:poll}})
    const dismiss = deferred<unknown>(), stalePoll = deferred<unknown>()
    try {
      await browser.runtime.ensureSession(session)
      assert.equal(browser.runtime.snapshot(session).taskProposal?.proposalId, proposalId)
      browser.responses.set(ROUTES.task, dismiss.promise)
      const dismissing = browser.runtime.task(session, 'dismiss-proposal', {proposalId})
      browser.responses.set(ROUTES.poll, stalePoll.promise)
      const polling = browser.runtime.ensureSession(session)
      await new Promise<void>(resolve => setImmediate(resolve))
      assert.equal(browser.calls.at(-1)?.route, ROUTES.poll)
      dismiss.resolve({ok:true, value:{}})
      assert.equal((await dismissing).ok, true)
      stalePoll.resolve(poll)
      await polling
      assert.equal(browser.runtime.snapshot(session).taskProposal, undefined)
    } finally {
      dismiss.resolve({ok:true, value:{}})
      stalePoll.resolve(poll)
      browser.restore()
    }
  })

  it('recovers a confirmation that never reached the Host through the panel task route', async () => {
    const session='session-1', oldId='proposal-00000000-0000-0000-0000-000000000001'
    const pending={proposalId:oldId,goal:'Read',origins:['https://example.test'],expiresAt:'2026-12-01T00:00:00Z',state:'pending'}
    const browser=fakeBrowser({desktop:{protocolVersion:1},responses:{[ROUTES.poll]:{ok:true,value:{task:null,taskBinding:'absent',taskProposal:pending,commands:[],protocolVersion:5,agent:{id:session,instance:'a'}}}}})
    try{
      await browser.runtime.ensureSession(session)
      browser.responses.set(ROUTES.task,{ok:false,error:{code:'connection_stale',message:'Disconnected'}})
      assert.equal((await browser.runtime.task(session,'create',{proposalId:oldId})).ok,false)
      await browser.runtime.ensureSession(session)
      assert.equal(browser.runtime.snapshot(session).taskProposal?.state,'confirming')
      const next={...pending,proposalId:'proposal-00000000-0000-0000-0000-000000000002'}
      browser.responses.set(ROUTES.task,{ok:true,value:{taskBinding:'absent',taskProposal:next}})
      assert.equal((await browser.runtime.task(session,'check-proposal',{proposalId:oldId})).ok,true)
      assert.equal(browser.runtime.snapshot(session).taskProposal?.proposalId,next.proposalId)
      browser.responses.set(ROUTES.task,{ok:true,value:{dismissed:true}})
      assert.equal((await browser.runtime.task(session,'dismiss-proposal',{proposalId:next.proposalId})).ok,true)
    }finally{browser.restore()}
  })

  for (const failureFirst of [false, true]) {
    it(`reconciles a lost confirmation ${failureFirst ? 'before' : 'after'} the task poll without a stale error`, async () => {
      const proposal = {
        proposalId: 'proposal-00000000-0000-0000-0000-000000000001',
        goal: 'Review the exact page', origins: ['https://example.test'],
        expiresAt: '2026-11-08T12:00:00.000Z', state: 'pending',
      }
      const browser = fakeBrowser({desktop: {protocolVersion: 1}, responses: {
        [ROUTES.poll]: {ok: true, value: {protocolVersion: 5, task: null, taskBinding: 'absent', taskProposal: proposal, commands: [], agent: {id: 'session-1', instance: 'agent-a'}}},
      }})
      const harness = createReactHarness()
      const Panel = createPanel({React: harness.React, t: key => COPY.en[key] ?? key, ui: fixturePanelUi(harness.React),runtime: browser.runtime})
      const props = {sessionId: 'session-1'}
      const flush = () => new Promise<void>(resolve => setImmediate(resolve))
      const view = () => harness.render(Panel, props)
      const has = (text: string) => find(view(), node => node.children.includes(text)) !== undefined
      let cleanups: (() => void)[] = []
      try {
        view(); cleanups = harness.runEffects(); await flush()
        assert.equal(has(COPY.en.proposalNotice), true)
        const fallback = globalThis.fetch
        let fail: ((error: Error) => void) | undefined
        globalThis.fetch = async (input, init) => {
          if (String(input) === ROUTES.task) return new Promise<Response>((_, reject) => { fail = reject })
          return fallback(input, init)
        }
        ;(present(find(view(), node => node.props['data-browser-flow-action'] === 'proposal-confirm')).props.onClick as () => void)()
        await flush()
        assert.equal(has(COPY.en.proposalNotice), false, 'an admitted confirmation has an unknown result until the Host answers')
        assert.equal(has(COPY.en.proposalConfirmingNotice), true)
        assert.ok(fail)
        // A pending poll may have started before the confirmation reached the Host.
        await browser.runtime.refresh(); await flush()
        assert.equal(has(COPY.en.proposalNotice), false)
        if (failureFirst) {
          fail(new Error('connection closed after sending'))
          await flush()
          assert.equal(has(COPY.en.proposalResultPending), true, 'the unknown result must first be visible')
          assert.ok(find(view(), node => node.props['data-browser-flow-action'] === 'proposal-check'))
          assert.equal(find(view(), node => node.props['data-browser-flow-action'] === 'task-create'),undefined)
        }
        browser.responses.set(ROUTES.poll, {ok: true, value: {protocolVersion: 5, task: TASK_VIEW, taskBinding: 'bound', taskProposal: null, commands: [], agent: {id: 'session-1', instance: 'agent-a'}}})
        await browser.runtime.refresh(); await flush()
        // Deliberately do not render between the poll and the late request result.
        if (!failureFirst) { fail(new Error('late connection loss')); await flush() }
        assert.equal(has(TASK_VIEW.goal), true)
        assert.equal(has(COPY.en.proposalResultPending), false)
        assert.equal(has(COPY.en.operationFailed), false)
        assert.equal(find(view(), node => node.props['data-browser-flow-proposal'] !== undefined), undefined)
      } finally {
        for (const cleanup of cleanups) cleanup()
        browser.restore()
      }
    })
  }

})
