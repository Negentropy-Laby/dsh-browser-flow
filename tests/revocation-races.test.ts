import { resolveTestDependency, entryOf } from './helpers/dom-host.ts'
import {present,expectRecord} from './helpers/assertions.ts'
import {deferred} from './helpers/deferred.ts'
import type {BundleRegistration} from './helpers/client-ports.ts'
import { TASK as BASE_TASK, TASK_VIEW as BASE_VIEW,runScope } from './helpers/task-scope.ts'
import {fixturePrimitives} from './helpers/panel-ui.ts'
const TASK=runScope({...BASE_TASK,workflowRef:'import'}),TASK_VIEW={...BASE_VIEW,task:TASK,fileMode:'legacy_import' as const}
/** Task-stop and plugin dispatch barriers exercised against the shipped bundle and real React/DOM. */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { test } from 'node:test'
import { fileURLToPath, pathToFileURL } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const packages = Object.fromEntries(['react', 'react-dom', 'jsdom'].map(name => [name, resolveTestDependency(name)]))
const options = {}

interface PanelFixture {
 enqueue(op?:Record<string,unknown>):void
 stopTask(failure:boolean):Promise<void>
 tickToResult():Promise<Record<string,unknown>|undefined>
 operations():number
 sent:{route:string;body:Record<string,unknown>}[]
 beginFileOperation(stage:'prepare'|'confirm'):Promise<void>
 stopDisabled():boolean
 finishFileOperation():Promise<void>
 beginIdentityRace():Promise<void>
 replaceGuest():void
 advanceTime(milliseconds:number):void
 finishIdentity():Promise<Record<string,unknown>|undefined>
 finishStop():Promise<void>
 beginHashRace():Promise<void>
 finishHash(value?:number):Promise<Record<string,unknown>|undefined>
}
async function withPanel(run:(panel:PanelFixture)=>Promise<void>, fileRace = false) {
  const { JSDOM } = await import(pathToFileURL(entryOf(present(packages.jsdom))).href)
  const react = await import(pathToFileURL(entryOf(present(packages.react))).href)
  const React = react.default ?? react
  const client = await import(pathToFileURL(join(present(packages['react-dom']), 'client.js')).href)
  const main = await import(pathToFileURL(entryOf(present(packages['react-dom']))).href)
  const act = React.act ?? (await import(pathToFileURL(join(present(packages['react-dom']), 'test-utils.js')).href)).act
  const dom = new JSDOM('<div data-sidebar-right-session="session-1"><div data-sidebar-right-tab="tab-1"><webview name="guest-1" partition="persist:one" data-sidebar-browser-frame="webview"></webview></div></div><div id="root"></div>', { url: 'http://127.0.0.1:1/' })
  const { window } = dom
  const guest = window.document.querySelector('webview')
  const identity = { ok: true, value: { url: 'https://example.test/sheet', title: 'Sheet', documentToken: 'doc-1' } }
  const ticks:(()=>void)[] = []
  let identitySource
  let operations = 0
  let clientTime = 0
  let pendingCommands:unknown[] = []
  let holdIdentity = false
  let stopFailure = false
  const stopReply = deferred()
  const identityEntered = deferred()
  const identityReply = deferred()
  const hashEntered=deferred();const hashReply=deferred<ArrayBuffer>()
  const fileEntered=deferred();const fileReply=deferred();let heldFileOperation:'prepare'|'confirm'|undefined
  let resultSeen = deferred<Record<string,unknown>>()
  const sent:{route:string;body:Record<string,unknown>}[] = []
  guest.executeJavaScript = async (source:string) => {
    identitySource ??= source
    if (source !== identitySource) operations += 1
    if (source === identitySource && holdIdentity) {
      holdIdentity = false
      identityEntered.resolve()
      await identityReply.promise
    }
    return identity
  }
  const fetch = async (route:string, init:{body:string}) => {
    const body = JSON.parse(init.body)
    sent.push({ route, body })
    let answer:unknown = { ok: true, value: {} }
    if (route.endsWith('/poll')) {
      const commands = pendingCommands
      pendingCommands = []
      answer = { ok: true, value: { protocolVersion: 5, task:TASK_VIEW, binding:{task:TASK,origins:['https://example.test'],controlLeaseId:'lease-1',lease:'guest-1',partition:'persist:one',tabId:'tab-1',documentToken:'doc-1',connectionGeneration:1,epoch:0,nextSequence:0}, commands, dropped: [], agent: { id: 'session-1', instance: 'agent-1' } } }
    } else if (route.endsWith('/files')) {
      if(body.fileOperation===heldFileOperation){fileEntered.resolve();await fileReply.promise}
      answer={ok:true,value:body.fileOperation==='prepare'?{fileGrantId:'grant',path:'local-fixture.xlsx',sha256:'11'.repeat(32),bytes:1,rows:1,kind:'add'}:{confirmed:true}}
    } else if (route.endsWith('/task')) {
      assert.equal(body.taskOperation,'cancel')
      if (stopFailure) throw new Error('test connection failure')
      await stopReply.promise
      answer={ok:true,value:{...TASK_VIEW,state:'cancelled'}}
    } else if (route.endsWith('/result')) {
      resultSeen.resolve(body)
    }
    return { json: async () => answer }
  }
  const globals = { window, document: window.document, navigator: window.navigator,
    dshDesktop: { protocolVersion: 1, browser: {} }, fetch,
    setInterval: (callback:()=>void) => { ticks.push(callback); return ticks.length }, clearInterval: () => {},
    IS_REACT_ACT_ENVIRONMENT: true }
  const originalNow = Object.getOwnPropertyDescriptor(performance, 'now')
  Object.defineProperty(performance, 'now', { configurable: true, value: () => clientTime })
  if(fileRace)Reflect.set(globals,'crypto',{subtle:{digest:()=>{hashEntered.resolve();return hashReply.promise}}})
  const saved = new Map(Object.keys(globals).map(key => [key, Object.getOwnPropertyDescriptor(globalThis, key)]))
  for (const [key, value] of Object.entries(globals)) Object.defineProperty(globalThis, key, { value, writable: true, configurable: true })
  const lifecycleDisposers:(()=>void|Promise<void>)[]=[]
  let reactRoot:{render(value:unknown):void;unmount():void}|undefined
  try {
    let factory:BundleRegistration['factory']|undefined
    window.__ModuleLoader__ = { load(registration:BundleRegistration) { factory = registration.factory } }
    const platform:Record<string,unknown> = { react: React, '@deepseek-ai/dsh-client-ui-primitives':fixturePrimitives(React), 'react-dom': main.default ?? main, 'react-dom/client': client }
    const requirePlatform = (name:string) => {
      assert.ok(Object.hasOwn(platform, name), `non-platform dependency: ${name}`)
      return platform[name]
    }
    new window.Function('require', readFileSync(join(root, 'lib/client.js'), 'utf8'))(requirePlatform)
    const contributions = new Map<string,(props:{sessionId:string})=>unknown>()
    const locale = new Map()
    present(factory)(requirePlatform).apply({
      locale: { register(name:string, table) { locale.set(name, table); return () => {} }, bind: (name:string) => (key:string) => locale.get(name)?.en?.[key] ?? key },
      sidebarRightTabs: { register() { return () => {} } },
      slots: { inject(_name, callback:()=>unknown) { return callback() }, register(spec, component) { contributions.set(spec.name, component); return () => {} } },
      effect(callback:()=>void|(()=>void|Promise<void>)) { const dispose=callback();if(typeof dispose==='function')lifecycleDisposers.push(dispose);return dispose },
    })
    const container = window.document.getElementById('root')
    reactRoot = client.createRoot(container)
    await act(async () => { present(reactRoot).render(React.createElement(contributions.get('sidebar.right.pane.tab'), { sessionId: 'session-1' })) })
    assert.equal(container.querySelector('[data-browser-flow-action="authorize"]'),null)
    const enqueue = (op={ kind: 'act', action: 'click', target: { documentToken: 'doc-1', elementRef: 'el-0' } }) => {
      resultSeen = deferred<Record<string,unknown>>()
      pendingCommands = [{protocolVersion:5,task:TASK, id: `command-${sent.length}`, leaseId: 'lease-1', connectionGeneration: 1, epoch: 0, sequence: 0,
        budgetMs: 10000, deadlineAt: 0, op }]
    }
    const stopTask = async (failure:boolean) => {
      stopFailure = failure
      await act(async () => { container.querySelector('[data-browser-flow-action="stop-task"]').click() })
    }
    const tickToResult = async () => {
      let result
      await act(async () => { ticks[0](); result = await resultSeen.promise })
      return result
    }
    await run({ enqueue, stopTask, tickToResult, operations: () => operations, sent,
      beginFileOperation:async (stage:'prepare'|'confirm')=>{
        if(stage==='confirm')await act(async()=>{container.querySelector('[data-browser-flow-action="prepare-file"]').click()})
        heldFileOperation=stage
        await act(async()=>{container.querySelector('[data-browser-flow-action="'+(stage==='prepare'?'prepare-file':'confirm-file')+'"]').click();await fileEntered.promise})
      },
      stopDisabled:()=>container.querySelector('[data-browser-flow-action="stop-task"]').disabled,
      finishFileOperation:async()=>{await act(async()=>{fileReply.resolve()});assert.equal(container.querySelector('[data-browser-flow-file-preview]'),null)},
      beginIdentityRace: async () => {
        // The scan finishes first; the command identity probe is held afterwards.
        const previousFetch = globalThis.fetch
        globalThis.fetch = async (route, init) => {
          const answer = await previousFetch(route, init)
          if (String(route).endsWith('/poll')) holdIdentity = true
          return answer
        }
        await act(async () => { ticks[0](); await identityEntered.promise })
      },
      replaceGuest: () => { guest.replaceWith(guest.cloneNode()) },
      advanceTime: (milliseconds:number) => { clientTime += milliseconds },
      finishIdentity: async () => {
        let result
        await act(async () => { identityReply.resolve(); result = await resultSeen.promise })
        return result
      },
      finishStop: async () => { await act(async () => { stopReply.resolve() }) },
      beginHashRace:async()=>{await act(async()=>{ticks[0]();await hashEntered.promise})},
      finishHash:async(value=0x11)=>{let result;await act(async()=>{hashReply.resolve(new Uint8Array(32).fill(value).buffer);result=await resultSeen.promise});return result},
    })
  } finally {
    identityReply.resolve()
    hashReply.resolve(new Uint8Array(32).fill(0x11).buffer)
    fileReply.resolve()
    stopReply.resolve()
    await act(async () => { reactRoot?.unmount();for(const dispose of lifecycleDisposers.reverse())await dispose() })
    if (originalNow) Object.defineProperty(performance, 'now', originalNow)
    else Reflect.deleteProperty(performance, 'now')
    for (const [key, descriptor] of saved) {
      if (descriptor === undefined) Reflect.deleteProperty(globalThis,key)
      else Object.defineProperty(globalThis, key, descriptor)
    }
    window.close()
  }
}

test('local task stop prevents actions while the Host reply is pending', options, async () => {
  await withPanel(async panel => {
    await panel.stopTask(false)
    panel.enqueue()
    const result = await panel.tickToResult()
    assert.equal(panel.operations(), 0, 'a stopped task must not dispatch an action')
    assert.equal(present(result).outcome, 'failed')
    await panel.finishStop()
  })
})

for(const stage of ['prepare','confirm'] as const)test(`user can stop the task during a pending file ${stage} receipt`,options,async()=>{
  await withPanel(async panel=>{
    await panel.beginFileOperation(stage)
    assert.equal(panel.stopDisabled(),false,'a pending file request must not disable task stopping')
    await panel.stopTask(false)
    await panel.finishFileOperation()
    panel.enqueue();const result=await panel.tickToResult()
    assert.equal(present(result).outcome,'failed');assert.equal(panel.operations(),0)
    await panel.finishStop()
  })
})

const fileOperation=()=>({kind:'act',action:'set_file',target:{documentToken:'doc-1',elementRef:'el-0'},importOwner:'owner',importScope:{kind:'add'},windowMs:25000,file:{fileGrantId:'grant',name:'input.xlsx',expectedIdentity:{unitId:'UNIT1',legalIdentity:'123456789012345678'},sha256:'11'.repeat(32),bytes:1,base64:'eA==',kind:'add'}})
test('task stop during file hashing prevents entry into the guest',options,async()=>{
  await withPanel(async panel=>{panel.enqueue(fileOperation());await panel.beginHashRace();await panel.stopTask(false);const result=await panel.finishHash();assert.equal(expectRecord(present(result).error).code,'revoked');assert.equal(panel.operations(),0);await panel.finishStop()},true)
})
test('file hashing cannot renew the remaining command budget',options,async()=>{
  await withPanel(async panel=>{panel.enqueue(fileOperation());await panel.beginHashRace();panel.advanceTime(10000);const result=await panel.finishHash();assert.equal(present(result).outcome,'dropped');assert.equal(panel.operations(),0)},true)
})
test('corrupt file transfer never reaches the guest',options,async()=>{
  await withPanel(async panel=>{panel.enqueue(fileOperation());await panel.beginHashRace();const result=await panel.finishHash(0);assert.equal(expectRecord(present(result).error).code,'invalid_request');assert.equal(panel.operations(),0)},true)
})

test('a failed task stop request cannot restore local control', options, async () => {
  await withPanel(async panel => {
    await panel.stopTask(true)
    panel.enqueue()
    const result = await panel.tickToResult()
    assert.equal(panel.operations(), 0)
    assert.equal(present(result).outcome, 'failed')
  })
})

test('an identity probe completing after task stop cannot dispatch the old action', options, async () => {
  await withPanel(async panel => {
    panel.enqueue()
    await panel.beginIdentityRace()
    await panel.stopTask(false)
    const result = await panel.finishIdentity()
    assert.equal(panel.operations(), 0)
    assert.equal(present(result).outcome, 'failed')
    await panel.finishStop()
  })
})

test('a replaced guest cannot receive an action after its old identity probe completes', options, async () => {
  await withPanel(async panel => {
    panel.enqueue()
    await panel.beginIdentityRace()
    panel.replaceGuest()
    const result = await panel.finishIdentity()
    assert.equal(panel.operations(), 0)
    assert.equal(present(result).outcome, 'failed')
  })
})

test('identity probe time cannot renew an expired page-operation budget', options, async () => {
  await withPanel(async panel => {
    panel.enqueue()
    await panel.beginIdentityRace()
    panel.advanceTime(10000)
    const result = await panel.finishIdentity()
    assert.equal(panel.operations(), 0)
    assert.equal(present(result).outcome, 'dropped')
    assert.equal(expectRecord(present(result).error).code, 'deadline_exceeded')
  })
})
