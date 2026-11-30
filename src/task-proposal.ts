import {proposalGuidance} from './task-guidance.ts'
import type {RequestHistory, RequestSource} from './request-source.ts'
import { randomUUID } from 'node:crypto'
import { failure, success, type Result, type TaskProposalView } from './protocol.ts'
import {validProposalFields, type ProposalSpec} from './task-spec.ts'
import type { TaskAccess } from './task-store.ts'

/** One Agent proposal before the user confirms it. */
export type TaskProposalInput = ProposalSpec

function storedSpec(input:ProposalSpec):ProposalSpec {
  return {goal:input.goal,origins:[...input.origins],criteria:[...input.criteria??[]],constraints:[...input.constraints??[]]}
}

interface ProposalEntry extends ProposalSpec {
  proposalId: string
  sessionId: string
  agentToken: string
  createdAt: number
  expiresAt: number
  displayExpiresAt: number
  state: 'pending' | 'confirming' | 'created' | 'failed' | 'dismissed'
  history:RequestHistory
  taskId?: string
  error?: { code: string; message: string }
  operation?: Promise<Result<string>>
}

/** The proposal's public wire representation, bounded for the panel. */
export interface TaskProposalAccepted extends ProposalSpec {
  proposalId: string
  expiresAt: string
  status: 'awaiting_user_confirmation'
  nextAction:'await_review'|'check_creation'
}

const RESULT_RETENTION_MS = 120_000
export function proposalInputIssue(value:unknown):string|undefined {
  if (!value || typeof value!=='object'||Array.isArray(value)) return 'proposal must be an object'
  if (Object.keys(value).some(key=>!['goal','origins','criteria','constraints'].includes(key))) return 'use only goal, origins, criteria and constraints'
  if (!validProposalFields(value as Record<string,unknown>)) return 'provide a nonblank goal, exact origins and bounded criteria and constraints'
}

/** @param left - stored origins. @param right - proposed origins. @returns Whether both describe the same exact origin set. */
function sameOrigins(left: string[], right: string[]): boolean {
  if (left.length !== right.length) return false
  const sortedLeft = [...left].sort()
  const sortedRight = [...right].sort()
  return sortedLeft.every((origin, index) => origin === sortedRight[index])
}

/** @param error - failure from task creation. @returns Stable code and message. */
function failureOf(error: unknown): { code: string; message: string } {
  if (typeof error === 'object' && error !== null && typeof (error as { code?: unknown }).code === 'string') {
    return {
      code: (error as { code: string }).code,
      message: typeof (error as { message?: unknown }).message === 'string'
        ? (error as { message: string }).message
        : 'task creation failed',
    }
  }
  return { code: 'task_storage_failed', message: 'task creation outcome is unknown; correct storage before retrying' }
}

/**
 * Bounded in-memory proposals. Nothing here writes task storage or grants page
 * control; confirmation invokes the TaskStore's existing atomic create path.
 */
export class TaskProposalStore {
  private readonly entries = new Map<string, ProposalEntry>()
  private readonly bySession = new Map<string, string>()
  private readonly ttlMs: number
  private readonly limit: number
  private readonly now: () => number
  private readonly wallNow: () => number

  /**
   * @param options - TTL, record limit, monotonic TTL clock and calendar clock.
   */
  constructor(options: { ttlMs: number; limit: number; now: () => number; wallNow?: () => number }) {
    this.ttlMs = options.ttlMs
    this.limit = options.limit
    this.now = options.now
    this.wallNow = options.wallNow ?? (() => Date.now())
  }

  /**
   * Create or return the one pending proposal for a Session.
   * @param sessionId - verified caller Session.
   * @param agentToken - exact live Agent instance token.
   * @param input - validated goal and origins.
   * @returns Proposal identity, or a named refusal.
   */
  propose(sessionId: string, agentToken: string, input: TaskProposalInput, source?:RequestSource): Result<TaskProposalAccepted> {
    this.prune()
    const currentId = this.bySession.get(sessionId)
    if (currentId !== undefined) {
      const current = this.entries.get(currentId)
      if (current !== undefined && current.agentToken !== agentToken) {
        if (current.state === 'confirming') return failure('proposal_busy', 'task creation is in progress; inspect the Session task before proposing again')
        this.remove(current)
      }
      else if (current !== undefined && (current.state === 'dismissed' || current.state === 'failed')) this.remove(current)
      else if (current !== undefined && current.state !== 'created') {
        if (current.history.source?.messageId===source?.messageId && current.goal === input.goal && sameOrigins(current.origins, input.origins)
          && JSON.stringify(current.criteria)===JSON.stringify(input.criteria??[])
          && JSON.stringify(current.constraints)===JSON.stringify(input.constraints??[])) {
          return success(this.accepted(current))
        }
        return failure('proposal_pending', 'a different task proposal is already awaiting user confirmation')
      }
    }
    this.makeRoom()
    if (this.entries.size >= this.limit) {
      return failure('proposal_limit', 'the proposal capacity is full; ask the user to confirm or dismiss the current proposal')
    }
    const at = this.now()
    const wallAt = this.wallNow()
    const entry: ProposalEntry = {
      proposalId: `proposal-${randomUUID()}`,
      sessionId,
      agentToken,
      history:{source:source??null,versions:[]},
      ...storedSpec(input),
      createdAt: at,
      expiresAt: at + this.ttlMs,
      displayExpiresAt: wallAt + this.ttlMs,
      state: 'pending',
    }
    entry.history.versions.push({proposalId:entry.proposalId,spec:storedSpec(entry)})
    this.entries.set(entry.proposalId, entry)
    this.bySession.set(sessionId, entry.proposalId)
    return success(this.accepted(entry))
  }

  /**
   * Read the proposal visible to one exact Agent instance.
   * @param sessionId - panel Session.
   * @param agentToken - current live Agent token.
   * @returns Pending/confirming/failed view, or null when none applies.
   */
  view(sessionId: string, agentToken: string): TaskProposalView | null {
    this.prune()
    const entry = this.currentFor(sessionId)
    if (entry === undefined || entry.agentToken !== agentToken) {
      if (entry !== undefined && entry.state !== 'confirming') this.remove(entry)
      return null
    }
    if (entry.state === 'created' || entry.state === 'dismissed') return null
    return {
      proposalId: entry.proposalId,
      ...storedSpec(entry),
      expiresAt: new Date(entry.displayExpiresAt).toISOString(),
      state: entry.state,...proposalGuidance(entry.state,entry.error?.code),
      ...(entry.error === undefined ? {} : { error: { ...entry.error } }),
    }
  }

  /** Replace only the exact pending proposal reviewed by this Agent and Session. */
  edit(sessionId:string, agentToken:string, proposalId:string, spec:ProposalSpec):Result<TaskProposalView> {
    const prior=this.view(sessionId,agentToken)
    if(prior?.proposalId!==proposalId||prior.state!=='pending')return failure('proposal_expired','read the current proposal before editing')
    const entry=this.entries.get(proposalId)!
    if(entry.history.versions.length>=32)return failure('proposal_limit','dismiss this draft to start a new edit history')
    Object.assign(entry,storedSpec(spec))
    const nextId=this.replaceId(entry)
    entry.history.versions.push({proposalId:nextId,spec:storedSpec(entry)})
    return success({...prior,...storedSpec(entry),proposalId:nextId})
  }

  /** Fence a confirmation that has not started. A confirming operation already owns creation. */
  reconcile(sessionId: string, agentToken: string, proposalId: string): TaskProposalView | null {
    const view = this.view(sessionId, agentToken)
    if (view?.proposalId !== proposalId || view.state !== 'pending') return view
    return {...view,proposalId:this.replaceId(this.entries.get(proposalId)!)}
  }

  private replaceId(entry:ProposalEntry):string {
    this.entries.delete(entry.proposalId)
    entry.proposalId = `proposal-${randomUUID()}`
    this.entries.set(entry.proposalId, entry)
    this.bySession.set(entry.sessionId, entry.proposalId)
    return entry.proposalId
  }

  /**
   * Confirm one proposal and create the task exactly once.
   * @param sessionId - current panel Session.
   * @param agentToken - exact live Agent token.
   * @param proposalId - proposal selected by its original text.
   * @param create - existing TaskStore create operation.
   * @returns Created task, an already-created result, or a refusal.
   */
  async confirm(
    sessionId: string,
    agentToken: string,
    proposalId: string,
    create: (spec: TaskProposalInput, history:RequestHistory) => Promise<TaskAccess>,
  ): Promise<Result<string>> {
    this.prune()
    const entry = this.entries.get(proposalId)
    if (entry === undefined || entry.sessionId !== sessionId) {
      return failure('proposal_expired', 'this task proposal is no longer available; ask the Agent to submit it again')
    }
    if (entry.agentToken !== agentToken) {
      if (entry.state !== 'confirming') this.remove(entry)
      return failure('agent_replaced', 'the task proposal belongs to a previous Agent instance; ask the Agent to propose it again')
    }
    if (entry.state === 'created' && entry.taskId !== undefined) return success(entry.taskId)
    if (entry.state === 'failed') return failure(entry.error?.code ?? 'task_storage_failed', entry.error?.message ?? 'task creation failed')
    if (entry.state === 'confirming') {
      return entry.operation === undefined ? failure('proposal_busy', 'task creation is already in progress') : entry.operation
    }
    if (entry.state !== 'pending') return failure('proposal_expired', 'this task proposal is no longer available')
    if (this.now() >= entry.expiresAt) {
      this.remove(entry)
      return failure('proposal_expired', 'this task proposal expired; ask the Agent to submit it again')
    }
    entry.state = 'confirming'
    const operation = Promise.resolve()
      .then(() => {
        const history=structuredClone(entry.history)
        if(history.versions.at(-1)?.proposalId!==proposalId)history.versions.push({proposalId,spec:storedSpec(entry)})
        return create(storedSpec(entry),history)
      })
      .then(
        (access): Result<string> => {
          entry.state = 'created'
          entry.taskId = access.scope.taskId
          entry.expiresAt = this.now() + RESULT_RETENTION_MS
          entry.displayExpiresAt = this.wallNow() + RESULT_RETENTION_MS
          entry.operation = undefined
          if (this.bySession.get(entry.sessionId) === entry.proposalId) this.bySession.delete(entry.sessionId)
          return success(access.scope.taskId)
        },
        (error: unknown): Result<string> => {
          const refused = failureOf(error)
          entry.state = 'failed'
          entry.error = refused
          entry.expiresAt = this.now() + RESULT_RETENTION_MS
          entry.displayExpiresAt = this.wallNow() + RESULT_RETENTION_MS
          entry.operation = undefined
          return failure(refused.code, refused.message)
        },
      )
    entry.operation = operation
    return operation
  }

  /**
   * Dismiss one pending proposal without touching a task or page control.
   * @param sessionId - current panel Session.
   * @param proposalId - exact proposal.
   * @returns Dismissal receipt.
   */
  dismiss(sessionId: string, proposalId: string): Result<{ dismissed: true }> {
    this.prune()
    const entry = this.entries.get(proposalId)
    if (entry === undefined || entry.sessionId !== sessionId) {
      return failure('proposal_expired', 'this task proposal is no longer available')
    }
    if (entry.state === 'confirming' || entry.state === 'created') {
      return failure('proposal_busy', 'task creation already started; verify the task instead of dismissing it')
    }
    this.remove(entry)
    return success({ dismissed: true })
  }

  /** Remove expired proposals and retained results. */
  prune(): void {
    const at = this.now()
    for (const entry of [...this.entries.values()]) {
      if (entry.state === 'confirming') continue
      if (at < entry.expiresAt) continue
      this.remove(entry)
    }
  }

  /** Drop every proposal when the Host unloads. */
  clear(): void {
    this.entries.clear()
    this.bySession.clear()
  }

  /** @param sessionId - panel Session. @returns Current entry, if any. */
  private currentFor(sessionId: string): ProposalEntry | undefined {
    const id = this.bySession.get(sessionId)
    return id === undefined ? undefined : this.entries.get(id)
  }

  /** @param entry - stored proposal. @returns Public accepted representation. */
  private accepted(entry: ProposalEntry): TaskProposalAccepted {
    return {
      proposalId: entry.proposalId,
      ...storedSpec(entry),
      expiresAt: new Date(entry.displayExpiresAt).toISOString(),
      status: 'awaiting_user_confirmation',nextAction:entry.state==='confirming'?'check_creation':'await_review',
    }
  }

  /** @param entry - stored proposal. @returns void */
  private remove(entry: ProposalEntry): void {
    this.entries.delete(entry.proposalId)
    if (this.bySession.get(entry.sessionId) === entry.proposalId) this.bySession.delete(entry.sessionId)
  }

  /** Evict the oldest retained terminal record when the hard limit is reached. */
  private makeRoom(): void {
    if (this.entries.size < this.limit) return
    const terminal = [...this.entries.values()]
      .filter(entry => entry.state !== 'pending' && entry.state !== 'confirming')
      .sort((left, right) => left.createdAt - right.createdAt)
    while (this.entries.size >= this.limit && terminal.length > 0) {
      const entry = terminal.shift()
      if (entry !== undefined && entry.state !== 'confirming') this.remove(entry)
    }
  }
}
