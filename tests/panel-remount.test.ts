import {expectRecord,present,expectString,expectNumber} from './helpers/assertions.ts'
/** Runtime connection replacement retains one active page binding and fences the
 * old transport. Panel presentation remounting is covered separately because it
 * no longer creates or owns these connections. */

import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { createControlState } from '../src/state.ts'
import { resolveConfig } from '../src/config.ts'

/** One panel page as the panel reports it. */
const page = {
  lease: 'guest-1', partition: 'part-1', url: 'https://example.test/a',
  documentToken: 'doc-1', tabId: 'tab-1',
}

/** One live Agent object. */
const agent = { id: 'session-1' }

/**
 * Register one panel connection.
 * @param {object} state - control state.
 * @param {object} input - connection inputs.
 * @returns {void}
 */
function connect(state: ReturnType<typeof createControlState>, { instanceId, generation = 1, sessionId = 'session-1', pages = [page] }:{instanceId:string;generation?:number;sessionId?:string;pages?:import('../src/state.ts').PanelPage[]}) : void {
  const registered = state.registerConnection({
    kind: 'hello', protocolVersion: 5, connectionGeneration: generation,
    sessionId, panel: { instanceId, pages },
  })
  assert.equal(registered.ok, true, 'connect failed: ' + JSON.stringify(registered))
}

/**
 * Bind the fixture page for one Agent from one panel instance.
 * @param {object} state - control state.
 * @param {object} input - binding inputs.
 * @returns {object} the binding verdict.
 */
function bind(state: ReturnType<typeof createControlState>, { instanceId, generation = 1, agentInstanceToken = 'token-1', sessionId = 'session-1' }:{instanceId:string;generation?:number;sessionId?:string;agentInstanceToken?:string}) {
  return state.bindPage({
    connectionInstanceId: instanceId,
    connectionGeneration: generation,
    sessionId,
    agentInstanceToken,
    agent,
    lease: page.lease,
    partition: page.partition,
    documentToken: page.documentToken,
    tabId: page.tabId,
  })
}

/**
 * Settle one taken command successfully.
 * @param {object} state - control state.
 * @param {object} command - taken command envelope.
 * @param {object} limits - resolved config.
 * @param {string} instanceId - reporting panel instance.
 * @returns {object} the settlement verdict.
 */
function settleOk(state: ReturnType<typeof createControlState>, command: import('../src/state.ts').InFlightRecord['command'], limits: Pick<import('../src/config.ts').BrowserFlowConfig,'commandBudgetMs'|'queueLimit'>, instanceId: string) {
  return state.settle({
    kind: 'result', id: expectString(expectRecord(command).id), leaseId: expectString(expectRecord(command).leaseId), instanceId,
    connectionGeneration: expectNumber(expectRecord(command).connectionGeneration),
    epoch: expectNumber(expectRecord(command).epoch), sequence: expectNumber(expectRecord(command).sequence),
    outcome: 'ok', payload: { documentToken: 'doc-1' },
  }, limits)
}

describe('one active page binding across runtime connection replacement', () => {
  it('moving the page to a new runtime connection retires the old binding', () => {
    const state = createControlState()
    connect(state, { instanceId: 'panel-a' })
    const first = bind(state, { instanceId: 'panel-a' })
    assert.equal(first.ok, true)
    connect(state, { instanceId: 'panel-b' })
    const second = bind(state, { instanceId: 'panel-b' })
    assert.equal(second.ok, true)
    assert.notEqual(second.value.controlLeaseId, first.value.controlLeaseId,
      'new runtime transport must receive a distinct fenced binding')
    assert.equal(state.leaseCountForSession('session-1'), 1, 'only one current binding may remain')
    assert.equal(state.describeLease(first.value.controlLeaseId)?.state, 'revoked')
  })

  it('keeps the lease usable from the instance that rebound it', async () => {
    const state = createControlState()
    const limits = resolveConfig({})
    connect(state, { instanceId: 'panel-a' })
    bind(state, { instanceId: 'panel-a' })
    connect(state, { instanceId: 'panel-b' })
    assert.equal(bind(state, { instanceId: 'panel-b' }).ok, true)

    const lease = state.leaseFor(agent, 'token-1', 'session-1')
    assert.notEqual(lease, undefined, 'the lease must still resolve for the caller')
    const pending = state.run(present(lease), { kind: 'observe', maxChars: 100, maxNodes: 5 }, limits)
    const taken = state.takeCommands('panel-b', 1, limits)
    assert.equal(taken.ok, true, 'take failed: ' + JSON.stringify(taken))
    assert.equal(taken.value.commands.length, 1, 'the live panel must receive the command')
    const settled = settleOk(state, taken.value.commands[0], limits, 'panel-b')
    assert.equal(settled.ok, true, 'settle failed: ' + JSON.stringify(settled))
    const outcome = await pending
    assert.equal(outcome.ok, true, 'command failed: ' + JSON.stringify(outcome))
  })

  it('still refuses a second Agent instance trying to take the same page', () => {
    const state = createControlState()
    connect(state, { instanceId: 'panel-a' })
    bind(state, { instanceId: 'panel-a' })
    connect(state, { instanceId: 'panel-b' })
    const other = bind(state, { instanceId: 'panel-b', agentInstanceToken: 'token-2' })
    assert.equal(other.ok, false)
    assert.equal(other.error.code, 'page_unavailable')
  })
})

describe('command delivery follows the live panel', () => {
  it('serves a command to the panel instance that polls, after the Host binds the new connection', async () => {
    const state = createControlState()
    const limits = resolveConfig({})
    connect(state, { instanceId: 'panel-a' })
    bind(state, { instanceId: 'panel-a' })
    connect(state, { instanceId: 'panel-b' })
    bind(state, { instanceId: 'panel-b' })

    const lease = state.leaseFor(agent, 'token-1', 'session-1')
    const pending = state.run(present(lease), { kind: 'observe', maxChars: 100, maxNodes: 5 }, limits)
    const taken = state.takeCommands('panel-b', 1, limits)
    assert.equal(taken.ok, true)
    assert.equal(taken.value.commands.length, 1, 'the live panel must receive the queued command')
    settleOk(state, taken.value.commands[0], limits, 'panel-b')
    const outcome = await pending
    assert.equal(outcome.ok, true, 'command failed: ' + JSON.stringify(outcome))
  })

  it('does not hand one Session commands to another Session panel', async () => {
    const state = createControlState()
    const limits = resolveConfig({})
    connect(state, { instanceId: 'panel-a', sessionId: 'session-1' })
    bind(state, { instanceId: 'panel-a', sessionId: 'session-1' })
    connect(state, { instanceId: 'panel-other', sessionId: 'session-2', pages: [] })
    const lease = state.leaseFor(agent, 'token-1', 'session-1')
    const pending = state.run(present(lease), { kind: 'observe', maxChars: 100, maxNodes: 5 }, limits)
    const taken = state.takeCommands('panel-other', 1, limits)
    assert.equal(taken.ok, true)
    assert.equal(taken.value.commands.length, 0, 'another Session must not see these commands')
    state.revoke({ controlLeaseId: 'lease-1' }, 'test cleanup')
    await pending
  })
})