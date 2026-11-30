import assert from 'node:assert/strict'
import {describe, it} from 'node:test'
import {TaskProposalStore, proposalInputIssue, type TaskProposalInput} from '../src/task-proposal.ts'
import type {TaskAccess} from '../src/task-store.ts'

const access = {
  scope: {profileId: 'profile-test', taskId: 'task-00000000-0000-0000-0000-000000000001', ownerSessionId: 'session-1', scopeRevision: 1},
  run: {profileId: 'profile-test', taskId: 'task-00000000-0000-0000-0000-000000000001', ownerSessionId: 'session-1', scopeRevision: 1, runId: 'run-00000000-0000-0000-0000-000000000001', workflowRef: 'generic'},
} as TaskAccess

const input = (goal = 'Synthetic task'): TaskProposalInput => ({goal, origins: ['https://example.test']})

function setup(options: {ttlMs?: number; limit?: number; wallNow?: () => number} = {}) {
  const clock = {now: 1_000}
  const store = new TaskProposalStore({ttlMs: options.ttlMs ?? 60_000, limit: options.limit ?? 8, now: () => clock.now, wallNow: options.wallNow})
  return {store, clock}
}

describe('task proposal input', () => {
  it('accepts bounded exact origins and rejects whitespace, unknown fields and paths', () => {
    assert.equal(proposalInputIssue(input()), undefined)
    assert.match(String(proposalInputIssue({goal: '   ', origins: ['https://example.test']})), /goal/)
    assert.match(String(proposalInputIssue({goal: 'x', origins: ['https://example.test/path']})), /origins/)
    assert.match(String(proposalInputIssue({goal: 'x', origins: ['https://example.test'], extra: true})), /only goal/)
    assert.match(String(proposalInputIssue({goal: 'x', origins: ['https://example.test', 'https://example.test']})), /origins/)
  })
})

describe('task proposal lifecycle', () => {
  it('returns the same id and expiry for the same text and refuses different text', () => {
    const {store, clock} = setup()
    const first = store.propose('session-1', 'agent-a', input())
    assert.equal(first.ok, true)
    if (!first.ok) return
    clock.now += 1_000
    const repeat = store.propose('session-1', 'agent-a', input())
    assert.equal(repeat.ok, true)
    if (!repeat.ok) return
    assert.equal(repeat.value.proposalId, first.value.proposalId)
    assert.equal(repeat.value.expiresAt, first.value.expiresAt)
    const different = store.propose('session-1', 'agent-a', input('Different'))
    assert.equal(different.ok, false)
    if (!different.ok) assert.equal(different.error.code, 'proposal_pending')
    assert.equal(store.view('session-1', 'agent-a')?.goal, 'Synthetic task')
  })

  it('expires without extending the original deadline and can be proposed again', () => {
    const {store, clock} = setup({ttlMs: 1_000})
    const first = store.propose('session-1', 'agent-a', input())
    assert.equal(first.ok, true)
    clock.now += 1_001
    assert.equal(store.view('session-1', 'agent-a'), null)
    const next = store.propose('session-1', 'agent-a', input())
    assert.equal(next.ok, true)
  })

  it('enforces the record limit without evicting pending proposals', () => {
    const {store} = setup({limit: 2})
    assert.equal(store.propose('session-1', 'agent-a', input('One')).ok, true)
    assert.equal(store.propose('session-2', 'agent-b', input('Two')).ok, true)
    const third = store.propose('session-3', 'agent-c', input('Three'))
    assert.equal(third.ok, false)
    if (!third.ok) assert.equal(third.error.code, 'proposal_limit')
    assert.equal(store.view('session-1', 'agent-a')?.goal, 'One')
  })

  it('displays a calendar expiry while keeping TTL on the monotonic clock', () => {
    const wall = {at: Date.UTC(2026, 10, 8, 12, 0, 0)}
    const {store, clock} = setup({ttlMs: 1_000, wallNow: () => wall.at})
    const proposed = store.propose('session-1', 'agent-a', input())
    assert.equal(proposed.ok, true)
    if (!proposed.ok) return
    assert.equal(new Date(proposed.value.expiresAt).toISOString(), new Date(wall.at + 1_000).toISOString())
    wall.at += 10 * 365 * 24 * 60 * 60 * 1_000
    clock.now += 999
    assert.equal(store.view('session-1', 'agent-a')?.proposalId, proposed.value.proposalId)
    clock.now += 2
    assert.equal(store.view('session-1', 'agent-a'), null)
  })

  it('invalidates a proposal when the Agent instance changes', () => {
    const {store} = setup()
    const proposed = store.propose('session-1', 'agent-a', input())
    assert.equal(proposed.ok, true)
    assert.equal(store.view('session-1', 'agent-b'), null)
    const confirmed = store.confirm('session-1', 'agent-a', proposed.ok ? proposed.value.proposalId : '', async () => access)
    return confirmed.then(result => {
      assert.equal(result.ok, false)
      if (!result.ok) assert.equal(result.error.code, 'proposal_expired')
    })
  })

  it('dismisses only a pending proposal and never creates a task', async () => {
    const {store} = setup()
    let creates = 0
    const proposed = store.propose('session-1', 'agent-a', input())
    assert.equal(proposed.ok, true)
    if (!proposed.ok) return
    assert.deepEqual(store.dismiss('session-1', proposed.value.proposalId), {ok: true, value: {dismissed: true}})
    assert.equal(store.view('session-1', 'agent-a'), null)
    const confirmed = await store.confirm('session-1', 'agent-a', proposed.value.proposalId, async () => { creates += 1; return access })
    assert.equal(confirmed.ok, false)
    assert.equal(creates, 0)
  })
})

describe('task proposal confirmation', () => {
  it('creates exactly once and returns the same task for a retry', async () => {
    const {store} = setup()
    let creates = 0
    const proposed = store.propose('session-1', 'agent-a', input())
    assert.equal(proposed.ok, true)
    if (!proposed.ok) return
    const first = await store.confirm('session-1', 'agent-a', proposed.value.proposalId, async () => { creates += 1; return access })
    assert.equal(first.ok, true)
    const retry = await store.confirm('session-1', 'agent-a', proposed.value.proposalId, async () => { creates += 1; return access })
    assert.equal(retry.ok, true)
    assert.equal(creates, 1)
    assert.equal(store.view('session-1', 'agent-a'), null)
  })

  it('shares one in-flight create between concurrent confirmations', async () => {
    const {store} = setup()
    let creates = 0
    let release: (value: TaskAccess) => void = () => {}
    const gate = new Promise<TaskAccess>(resolve => { release = resolve })
    const proposed = store.propose('session-1', 'agent-a', input())
    assert.equal(proposed.ok, true)
    if (!proposed.ok) return
    const first = store.confirm('session-1', 'agent-a', proposed.value.proposalId, async () => { creates += 1; return gate })
    const second = store.confirm('session-1', 'agent-a', proposed.value.proposalId, async () => { creates += 1; return gate })
    assert.equal(store.view('session-1', 'agent-a')?.state, 'confirming')
    const repeat=store.propose('session-1','agent-a',input())
    assert.ok(repeat.ok);assert.equal(repeat.value.nextAction,'check_creation')
    release(access)
    const [left, right] = await Promise.all([first, second])
    assert.equal(left.ok, true)
    assert.equal(right.ok, true)
    assert.equal(creates, 1)
  })

  it('keeps an admitted creation owned while the live Agent changes', async () => {
    const {store} = setup()
    const proposed = store.propose('session-1', 'agent-a', input())
    assert.ok(proposed.ok)
    let release: (value: TaskAccess) => void = () => { throw new Error('creation gate is not initialized') }
    const gate = new Promise<TaskAccess>(resolve => { release = resolve })
    let creates = 0
    const first = store.confirm('session-1', 'agent-a', proposed.value.proposalId, async () => { creates++; return gate })
    assert.equal(store.view('session-1', 'agent-b'), null)
    const replacement = store.propose('session-1', 'agent-b', input('Replacement'))
    assert.equal(replacement.ok, false)
    if (!replacement.ok) assert.equal(replacement.error.code, 'proposal_busy')
    const stale = await store.confirm('session-1', 'agent-b', proposed.value.proposalId, async () => { creates++; return access })
    assert.equal(stale.ok, false)
    const retry = store.confirm('session-1', 'agent-a', proposed.value.proposalId, async () => { creates++; return access })
    release(access)
    assert.deepEqual(await first, {ok: true, value: access.scope.taskId})
    assert.deepEqual(await retry, {ok: true, value: access.scope.taskId})
    assert.equal(creates, 1)
  })

  it('retains a failed result and does not automatically retry', async () => {
    const {store} = setup()
    let creates = 0
    const proposed = store.propose('session-1', 'agent-a', input())
    assert.equal(proposed.ok, true)
    if (!proposed.ok) return
    const failure = Object.assign(new Error('task owns the Session'), {code: 'task_bound'})
    const first = await store.confirm('session-1', 'agent-a', proposed.value.proposalId, async () => { creates += 1; throw failure })
    assert.equal(first.ok, false)
    const retry = await store.confirm('session-1', 'agent-a', proposed.value.proposalId, async () => { creates += 1; return access })
    assert.equal(retry.ok, false)
    assert.equal(creates, 1)
    assert.equal(store.view('session-1', 'agent-a')?.state, 'failed')
  })
})
