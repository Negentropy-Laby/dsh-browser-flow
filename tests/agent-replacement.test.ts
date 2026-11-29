import {expectRecord,present} from './helpers/assertions.ts'
import {hostPort} from './helpers/ports.ts'
import { bindTestTask } from './helpers/bind-task.ts'
/** A replaced Agent cannot inherit its predecessor's document references.
 * The replacement may bind automatically on a new read; old writes still fail. */

import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { BrowserFlowService } from '../src/index.ts'
import { resolveConfig } from '../src/config.ts'

const PAGE = {
  lease: 'guest-1', partition: 'part-1', url: 'https://a.test/x',
  documentToken: 'doc-1', tabId: 'tab-1',
}

/**
 * Build the service over a fake Cordis context whose Agent registry the test owns.
 * @param {Map<string, import('../src/index.ts').LiveAgent>} agents - live Agent registry.
 * @returns {object} harness.
 */
function makeHost(agents: Map<string, import('../src/index.ts').LiveAgent>) {
  const routes = new Map<string,import('../src/index.ts').FetchRoute>()
  const tools = new Map<string,import('../src/tools.ts').ToolDefinition>()
  const connection = {
    fetch: {
      register(route:import('../src/index.ts').FetchRoute) {
        const key = route.methods.join(',') + ' ' + route.path
        routes.set(key, route)
        return () => routes.delete(key)
      },
    },
  }
  const ctx = {
    effects: [] as (void|(()=>void|Promise<void>))[],
    agents: { get: (id:string) => agents.get(id) },
    tools: { register(definition:import('../src/tools.ts').ToolDefinition) { tools.set(definition.name, definition); return () => {} } },
    inject(deps:string[], callback:(scope:import('../src/index.ts').HostContext)=>void) {
      if (deps.some((dependency:string) => ctx.get(dependency) === undefined)) return () => {}
      const scope = Object.create(ctx)
      for (const dependency of deps) scope[dependency] = ctx.get(dependency)
      return callback(scope)
    },
    get(key:string) { return key === 'connection' ? connection : undefined },
    effect(callback:()=>void|(()=>void|Promise<void>)) { const disposer = callback(); ctx.effects.push(disposer); return disposer },
    on() { return () => {} },
    logger: { info() {}, warn() {}, error() {} },
  }
  const service = new BrowserFlowService(hostPort(ctx), resolveConfig({}))
  service.start()
  return { routes, tools, agents, service }
}

/**
 * Register the runtime connection and bind the page for its current Agent.
 * @param {object} host - harness.
 * @returns {Promise<void>} resolves once bound.
 */
async function bind(host: ReturnType<typeof makeHost>) : Promise<void> {
  await bindTestTask(host.service,'session-1',[new URL(PAGE.url).origin])
  const post = async (route:string, body:unknown) => {
    const response = await present(host.routes.get('POST /api/browser-flow/' + route)).fetch(new Request('http://host.test/', {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body && typeof body === 'object' && !Array.isArray(body) ? { protocolVersion: 5, ...body } : body),
    }))
    return response.json()
  }
  const hello = await post('hello', {
    kind: 'hello', protocolVersion: 5, connectionGeneration: 1, sessionId: 'session-1',
    panel: { instanceId: 'panel-1', pages: [PAGE] },
  })
  assert.equal(hello.ok, true, JSON.stringify(hello))
  const caller=host.service.resolveCaller({agent:host.agents.get('session-1')});assert.equal(caller.ok,true)
  assert.equal(host.service.ensureBinding(caller.value).ok,true)
}

describe('the refusal names the real cause', () => {
  it('reports an unbound task before considering page dispatch', async () => {
    const agents = new Map([['session-1', { id: 'session-1', session: { id: 'session-1' } }]])
    const host = makeHost(agents)
    const tool = host.tools.get('browser_observe')
    const outcome = await present(tool).execute({}, { agent: agents.get('session-1'),signal:new AbortController().signal })
    assert.equal(outcome.ok, false)
    assert.equal(outcome.error.code, 'task_not_bound')
  })

  it('refuses the replaced Agent instance and stale writes from its replacement', async () => {
    const first = { id: 'session-1', session: { id: 'session-1' } }
    const agents = new Map([['session-1', first]])
    const host = makeHost(agents)
    await bind(host)

    // A new Agent object must invalidate the previous routing identity and refs.
    const second = { id: 'session-1', session: { id: 'session-1' } }
    agents.set('session-1', second)
    const replaced=await present(host.tools.get('browser_observe')).execute({}, {agent:first,signal:new AbortController().signal})
    assert.equal(replaced.ok,false);assert.equal(replaced.error.code,'agent_mismatch')
    const outcome = await present(host.tools.get('browser_act')).execute({action:'click',documentToken:'doc-1',elementRef:'el-1'}, { agent: second,signal:new AbortController().signal })
    assert.equal(outcome.ok, false)
    assert.equal(outcome.error.code, 'stale_observation', `unexpected refusal: ${JSON.stringify(outcome.error)}`)
  })

  it('automatically binds the current page for the replacement Agent instance', async () => {
    const first = { id: 'session-1', session: { id: 'session-1' } }
    const agents = new Map([['session-1', first]])
    const host = makeHost(agents)
    await bind(host)
    const second = { id: 'session-1', session: { id: 'session-1' } }
    agents.set('session-1', second)
    // The enabled service establishes a new routing binding for the current Agent.
    await bind(host)
    // The tool now resolves a lease; it will wait for the panel to answer, so
    // assert on the lease rather than on the settled call.
    const resolved = host.service.resolveCaller({ agent: second,signal:new AbortController().signal })
    assert.equal(resolved.ok, true)
    const lease = host.service.leaseOf(resolved.value)
    assert.equal(lease.ok, true, 'the new instance must hold control after a fresh automatic binding')
  })
})