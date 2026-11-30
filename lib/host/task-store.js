import { hasGoalLinks } from "./task-scope.js";
import { validConditions as conditions } from "./task-spec.js";
import { isRecord as record } from "./object.js";
import { DerivedCache, immutableValue } from "./derived-cache.js";
/** Profile-owned task store. Durable ownership never grants page control or replays commands. */
import { constraintSources, graphInput, taskView } from "./task-projections.js";
import { taskFacts, taskReferences, taskCoverage, currentRunReferences } from "./task-facts.js";
import { pageIdentity, resourceDescriptor, eventResourceDescriptor } from "./task-resources.js";
import { GraphError } from "./graph/protocol.js";
import { graphHash, graphProjectionId } from "./graph/worker.js";
import { resolveConfig } from "./config.js";
import { validUserWait } from "./task-wait.js";
import { trustedCriterion, validArtifact } from "./task-criteria.js";
import { EXPLORATION_GUIDE } from "./exploration-instructions.js";
import { isExploration, explorationState, explorationRun, planExploration, explorationOverview, currentResources, resourceAnchors, taskAsset, proofAvailable, explorationNodeView, originId, canonical, validateExplorationCommand, assertExplorationChange, assertExplorationCapacity, ExplorationError } from "./task-exploration.js";
import { EXPLORATION_LIMITS } from "./exploration-limits.js";
import { validateAssertion, assertionRefs, evaluateAssertion } from "./exploration-checks.js";
import { parseWorkbookData } from "./workbook-core.js";
import { TASK_FORMAT_VERSION, EXPLORATION_FORMAT_VERSION, supportedTaskFormat, validTaskManifest, validTaskEvent, validTaskTransition } from "./task-journal.js";
import { createHash, randomUUID } from 'node:crypto';
import { open, readFile, mkdir, readdir, lstat, rm } from 'node:fs/promises';
import { hostname } from 'node:os';
import { join, dirname, resolve, relative, isAbsolute } from 'node:path';
import { validTaskScope, validRunScope, sameTaskScope, sameRunScope } from "./task-scope.js";
import { withFileLock } from '@deepseek-ai/dsh-atomic-write';
import { privateDirectory } from "./file-core.js";
import { definitionResource, loadDefinition, noLinks, validOrigins } from "./task-definitions.js";
/** Expected task failures are sanitized at the tool/HTTP boundary. */
export class TaskError extends Error {
    code;
    /** @param {string} code - machine identity. @param {string} message - public next step. */
    constructor(code, message) { super(message); this.code = code; }
}
/** @param {string | Uint8Array} value - complete content. @returns {string} digest. */
const hash = (value) => createHash('sha256').update(value).digest('hex');
/** @param {unknown} value - JSON value. @returns {value is Record<string, unknown>} record. */
/** @param {unknown} value - bounded user text. @param {number} max - limit. @returns {value is string} safe nonempty text. */
const text = (value, max) => typeof value === 'string' && value.length > 0 && value.length <= max;
function sameArtifactState(left, right) {
    return right.isFile() && !right.isSymbolicLink() && left.dev === right.dev && left.ino === right.ino && left.size === right.size && left.mtimeNs === right.mtimeNs && left.ctimeNs === right.ctimeNs && left.birthtimeNs === right.birthtimeNs;
}
/** The service owns one writer lease, access capabilities and a serialized append queue. */
export class TaskStore {
    graph;
    graphConfig;
    controlDocument;
    root;
    profileId;
    runtime;
    waitMs;
    tasks;
    bindings;
    creationFailures = new Map();
    derived;
    evidenceReads = new WeakMap();
    detailLengths = new WeakMap();
    handles;
    ready;
    writer;
    releaseWriter;
    abort;
    closed;
    writable;
    tail;
    /** @param {string | undefined} root - localTasksDir. @param {import('./task-definitions.ts').Profile | undefined} profile - actual dsh profile. @param {number} waitMs - bounded writer acquisition. @param {import('./graph/worker.ts').GraphWorkers|undefined} [graph] - optional derived view service. @param {import('./graph/protocol.ts').GraphConfig} [graphConfig] - resolved limits. */
    constructor(root, profile, waitMs, graph = undefined, graphConfig = resolveConfig(undefined)) {
        this.graph = graph;
        this.graphConfig = graphConfig;
        this.derived = new DerivedCache(graphConfig.graphMaxDetailBytes);
        this.controlDocument = undefined;
        this.root = root;
        this.profileId = profile ? 'profile-' + hash(JSON.stringify([profile.name, resolve(profile.home)])).slice(0, 32) : undefined;
        this.runtime = root && this.profileId ? join(root, '.runtime', this.profileId) : undefined;
        this.waitMs = waitMs;
        this.tasks = new Map();
        this.bindings = new Map();
        this.handles = new WeakMap();
        this.ready = undefined;
        this.writer = undefined;
        this.releaseWriter = undefined;
        this.abort = new AbortController();
        this.closed = false;
        this.writable = false;
        this.tail = Promise.resolve();
    }
    /** @param {string} path - owned descendant. @returns {Promise<void>} private directory after all existing ancestors have passed link checks. */
    async directory(path) {
        if (!this.root)
            throw new TaskError('task_unavailable', 'task root unavailable');
        const rel = relative(resolve(this.root), resolve(path));
        if (rel.startsWith('..') || isAbsolute(rel))
            throw new TaskError('task_unavailable', 'task path escaped its root');
        let existing = path;
        for (;;) {
            try {
                await lstat(existing);
                break;
            }
            catch (error) {
                if (!record(error) || error.code !== 'ENOENT')
                    throw error;
                const parent = dirname(existing);
                if (parent === existing)
                    throw error;
                existing = parent;
            }
        }
        noLinks(existing, existing);
        await privateDirectory(path);
        noLinks(this.root, path);
    }
    /** @returns {Promise<void>} lazy initialization; failure prevents writes without impairing revocation. */
    initialize() {
        if (this.closed)
            return Promise.reject(new TaskError('task_unavailable', 'task storage is closed; hand off safely'));
        if (this.ready)
            return this.ready;
        this.ready = this.initializeOwned();
        return this.ready;
    }
    /** @returns {Promise<void>} writer ready after existing ownership and journals have been read. */
    async initializeOwned() {
        if (!this.root || !this.runtime || !this.profileId)
            throw new TaskError('task_unavailable', 'launch with a dsh profile and configure localTasksDir before creating a task');
        const runtime = this.runtime;
        try {
            await this.directory(runtime);
            noLinks(this.root, runtime);
            const namespace = join(runtime, 'writer-host.json');
            try {
                await this.writeNew(namespace, { platform: process.platform, hostname: hostname() });
            }
            catch (error) {
                if (!record(error) || error.code !== 'EEXIST')
                    throw error;
            }
            const host = JSON.parse(await readFile(namespace, 'utf8'));
            if (host.platform !== process.platform || host.hostname !== hostname())
                throw new Error('task-writer-host-mismatch');
            let readyResolve = () => { };
            let readyReject = () => { };
            const ready = new Promise((resolve, reject) => { readyResolve = () => resolve(undefined); readyReject = reject; });
            const lifetime = new Promise(resolve => { this.releaseWriter = () => resolve(undefined); });
            this.writer = withFileLock(join(runtime, 'writer'), async () => {
                if (this.closed)
                    throw new Error('task-store-closed');
                await this.recover();
                this.writable = true;
                readyResolve();
                await lifetime;
            }, { waitMs: this.waitMs, signal: this.abort.signal });
            void this.writer.catch(readyReject);
            await ready;
        }
        catch (error) {
            try {
                await this.recover();
                if (this.bindings.size > 0)
                    return;
            }
            catch (readError) {
                void readError;
            }
            throw new TaskError('task_unavailable', 'task storage could not establish exclusive private ownership; keep reads/revocation safe and correct the storage configuration');
        }
    }
    /** @param {string} path - owned new file. @param {unknown} value - complete JSON. @returns {Promise<void>} synced new content. */
    async writeNew(path, value) {
        await mkdir(dirname(path), { recursive: true, mode: 0o700 });
        if (this.root)
            noLinks(this.root, dirname(path));
        const handle = await open(path, 'wx', 0o600);
        try {
            await handle.writeFile(JSON.stringify(value) + '\n');
            await handle.sync();
        }
        finally {
            await handle.close();
        }
    }
    /** @param path - exact Session registry path. @returns Absence only when the private path can be inspected conclusively. */
    async registrationState(path) {
        try {
            if (!this.root)
                return 'unknown';
            noLinks(this.root, dirname(path));
            await lstat(path);
            return 'present';
        }
        catch (error) {
            return record(error) && error.code === 'ENOENT' ? 'absent' : 'unknown';
        }
    }
    /** @param dir - this creation's exclusively allocated leaf. @param identity - identity captured after allocation. @returns Removal only if the original directory is still present without links. */
    async removeNewDirectory(dir, identity) {
        if (!this.root)
            throw new Error('task-root-unavailable');
        noLinks(this.root, dir);
        const current = await lstat(dir);
        if (!current.isDirectory() || current.isSymbolicLink() || current.dev !== identity.dev || current.ino !== identity.ino || current.birthtimeMs !== identity.birthtimeMs)
            throw new Error('task-directory-replaced');
        await rm(dir, { recursive: true });
    }
    /** @template T @param {() => Promise<T>} operation - serialized mutation. @returns {Promise<T>} operation result. */
    serial(operation) {
        const result = this.tail.then(operation);
        this.tail = result.then(() => { }, () => { });
        return result;
    }
    /** @param {string} sessionId - caller's verified Session. @param {unknown} raw - user task declaration. @returns {Promise<TaskAccess>} newly created task, permanently owned by this Session. */
    async create(sessionId, raw, proposalId, requestHistory, direct) {
        await this.initialize();
        return this.serial(async () => {
            if (this.closed || !this.writable || !this.root || !this.runtime || !this.profileId)
                throw new TaskError('task_unavailable', 'task storage is closed');
            const creationFailure = this.creationFailures.get(sessionId);
            if (creationFailure)
                throw creationFailure;
            if (direct) {
                if (!direct.admit())
                    throw new TaskError('stale_observation', 'the original request or page changed before the read-only task started');
                const existing = this.current(sessionId);
                if (existing) {
                    const manifest = this.openTask(existing).manifest;
                    if (manifest.directPage === direct.page && manifest.requestHistory?.source?.messageId === requestHistory?.source?.messageId)
                        return existing;
                }
            }
            if (this.bindings.has(sessionId))
                throw new TaskError('task_bound', 'this Session already owns a task; use a new Session for another batch');
            if (!record(raw) || Object.keys(raw).some(key => !['definitionId', 'workflowRef', 'goal', 'constraints', 'criteria', 'origins'].includes(key)) || !text(raw.goal, 2000)
                || !conditions(raw.constraints ?? []) || !conditions(raw.criteria ?? []))
                throw new TaskError('invalid_request', 'supply a bounded goal, constraints and criteria');
            let snapshot;
            if (raw.definitionId !== undefined) {
                if (typeof raw.definitionId !== 'string')
                    throw new TaskError('definition_unavailable', 'local definition unavailable');
                try {
                    snapshot = loadDefinition(this.root, raw.definitionId);
                }
                catch {
                    throw new TaskError('definition_unavailable', 'local definition unavailable; correct it before creating this task');
                }
            }
            const workflow = snapshot?.definition.workflows.find(item => item.id === raw.workflowRef);
            if (snapshot && !workflow)
                throw new TaskError('definition_unavailable', 'select an available workflow in this definition');
            if (!snapshot && (raw.workflowRef !== undefined && !['generic', 'exploration'].includes(String(raw.workflowRef))))
                throw new TaskError('invalid_request', 'choose generic compatibility or exploration for a task without a definition');
            if (!snapshot && raw.workflowRef !== 'generic' && (!raw.goal.trim() || raw.criteria?.some(c => !c.trim())))
                throw new TaskError('invalid_request', 'exploration goals and conditions cannot be blank');
            const origins = snapshot?.definition.origins ?? (raw.origins === undefined ? [] : raw.origins);
            if (!validOrigins(origins, !snapshot) || (snapshot && raw.origins !== undefined))
                throw new TaskError('invalid_request', 'task scope accepts exact HTTP(S) origins; omit it for this Session’s ordinary web pages');
            const taskId = 'task-' + randomUUID();
            const scope = { profileId: this.profileId, taskId, ownerSessionId: sessionId, scopeRevision: 1 };
            const manifest = { ...(requestHistory ? { requestHistory } : {}), ...(direct ? { directPage: direct.page } : {}), schemaVersion: direct ? 4 : (!snapshot && raw.workflowRef !== 'generic') ? EXPLORATION_FORMAT_VERSION : TASK_FORMAT_VERSION, scope, runId: 'run-' + randomUUID(), workflowRef: workflow?.id ?? (raw.workflowRef === 'generic' ? 'generic' : 'exploration'), goal: raw.goal, constraints: (raw.constraints ?? []), criteria: (raw.criteria ?? []), origins: [...origins], adapter: snapshot?.definition.adapter ?? 'generic', adapterVersion: 1,
                ...(snapshot ? { definitionId: snapshot.definition.id, definitionDigest: snapshot.digest, definitionVersion: snapshot.definition.version } : {}) };
            const dir = join(this.runtime, 'tasks', taskId);
            const registry = join(this.runtime, 'registry', hash(sessionId) + '.json');
            let owned = false, identity;
            const data = { manifest, snapshot, dir, events: [], blocked: false, unhealthy: false, state: 'active' };
            try {
                await this.directory(dirname(dir));
                await mkdir(dir, { mode: 0o700 });
                owned = true;
                identity = await lstat(dir);
                await this.directory(dir);
                if (snapshot)
                    for (const [name, body] of Object.entries(snapshot.files)) {
                        const file = join(dir, 'definition-snapshot', name);
                        await mkdir(dirname(file), { recursive: true, mode: 0o700 });
                        const handle = await open(file, 'wx', 0o600);
                        try {
                            await handle.writeFile(body);
                            await handle.sync();
                        }
                        finally {
                            await handle.close();
                        }
                    }
                await this.writeNew(join(dir, 'manifest.json'), manifest);
                await this.appendOwned(data, 'created', { manifest });
                if (proposalId) {
                    const start = { proposalId, taskId, runId: manifest.runId, state: 'unknown' };
                    await this.writeNew(join(dir, 'proposal-start.json'), start);
                    data.proposalStart = start;
                }
                if (direct && !direct.admit())
                    throw new TaskError('stale_observation', 'the original request or page changed before registration');
                await this.writeNew(registry, { schemaVersion: manifest.schemaVersion, sessionId, taskId, profileId: this.profileId });
                this.tasks.set(taskId, data);
                this.bindings.set(sessionId, taskId);
                return this.access(data);
            }
            catch (error) {
                const registration = await this.registrationState(registry);
                if (registration !== 'absent') {
                    const failure = new TaskError('task_storage_failed', registration === 'present' ? 'task creation failed after a Session registration became visible; preserve history and reopen this Session after correcting storage' : 'task creation registration could not be confirmed; preserve history and correct storage before reopening this Session');
                    this.creationFailures.set(sessionId, failure);
                    throw failure;
                }
                if (owned) {
                    try {
                        if (!identity)
                            throw new Error('task-directory-identity-unavailable');
                        await this.removeNewDirectory(dir, identity);
                    }
                    catch (cleanupError) {
                        const failure = new TaskError('task_storage_failed', 'unregistered task creation could not be cleaned safely; preserve its directory and correct storage before reopening this Session');
                        this.creationFailures.set(sessionId, failure);
                        throw failure;
                    }
                }
                if (error instanceof TaskError && error.code === 'stale_observation')
                    throw error;
                throw new TaskError('task_storage_failed', 'task creation was not registered; its new directory was removed if allocated, correct storage before retrying');
            }
        });
    }
    /** Only the original creator may dispatch. Recovered confirmations only read these receipts. */
    async deliverProposal(access, notify) {
        await this.serial(async () => {
            const data = this.tasks.get(access.scope.taskId);
            const start = data?.proposalStart;
            if (!data || !start || start.runId !== access.run.runId || start.state !== 'unknown')
                return;
            try {
                const state = sameRunScope(this.access(data).run, access.run) && data.state === 'active' && !data.blocked && !data.unhealthy && !data.readOnly && this.writable && notify() ? 'notified' : 'manual';
                await this.writeNew(join(data.dir, 'proposal-delivery.json'), { proposalId: start.proposalId, taskId: start.taskId, runId: start.runId, state });
                start.state = state;
            }
            catch {
                // A thrown delivery or failed receipt may follow acceptance by the Agent.
                start.state = 'unknown';
            }
        });
    }
    /** Load receipt files solely for display and idempotent acknowledgement after restart. */
    async readProposalStart(data) {
        const read = async (name) => {
            const path = join(data.dir, name);
            if (!this.root)
                throw new Error('task root unavailable');
            noLinks(this.root, path);
            if ((await lstat(path)).size > 1024)
                throw new Error('invalid delivery receipt');
            return JSON.parse(await readFile(path, 'utf8'));
        };
        let record;
        try {
            record = await read('proposal-start.json');
        }
        catch {
            return undefined;
        }
        const { proposalId, taskId, runId } = record ?? {};
        if (typeof proposalId !== 'string' || !/^proposal-[a-f0-9-]{36}$/.test(proposalId) || typeof taskId !== 'string' || taskId !== data.manifest.scope.taskId || typeof runId !== 'string')
            return undefined;
        const start = { proposalId, taskId, runId, state: 'unknown' };
        try {
            const result = await read('proposal-delivery.json');
            if (result.proposalId === proposalId && result.taskId === taskId && result.runId === runId && (result.state === 'manual' || result.state === 'notified'))
                start.state = result.state;
        }
        catch {
            // Creation is durable. A missing or unreadable notification receipt never authorizes a second delivery.
        }
        return start;
    }
    /** @param {TaskData} data - owned data. @returns {TaskAccess} unforgeable in-process capability. */
    access(data) {
        const scope = Object.freeze({ ...data.manifest.scope });
        const handle = Object.freeze({ scope, run: Object.freeze({ ...scope, runId: data.manifest.runId, workflowRef: data.manifest.workflowRef }) });
        this.handles.set(handle, data);
        return handle;
    }
    /** @param {string} sessionId - actual caller. @param {unknown} [requested] - optional scope to compare, never an authority source. @returns {Promise<TaskAccess>} verified current ownership. */
    async forSession(sessionId, requested) {
        await this.initialize();
        const creationFailure = this.creationFailures.get(sessionId);
        if (creationFailure)
            throw creationFailure;
        const taskId = this.bindings.get(sessionId);
        const data = taskId ? this.tasks.get(taskId) : undefined;
        if (!data && taskId)
            throw new TaskError('task_unavailable', 'this Session retains its original task ownership, but the history cannot be decoded; preserve the task directory and restore a verified copy before reopening this task');
        if (!data || (requested !== undefined && (!validTaskScope(requested) || !sameTaskScope(requested, data.manifest.scope))))
            throw new TaskError('task_not_bound', 'no accessible task binding; use browser_task_propose for a new task or open this Session’s existing task');
        return this.access(data);
    }
    /** @param {string} sessionId - verified Session. @returns {TaskAccess | undefined} current in-memory binding; use forSession to recover after restart. */
    current(sessionId) {
        const id = this.bindings.get(sessionId);
        const data = id ? this.tasks.get(id) : undefined;
        return data ? this.access(data) : undefined;
    }
    /**
     * Read one Session's durable binding without initializing the writer store.
     *
     * Proposal admission must not create the task directory, writer host marker
     * or file lock. A visible registry is authoritative: a missing task directory
     * or an unreadable registry is `unavailable`, never `absent`.
     * @param {string} sessionId - verified caller Session.
     * @returns {Promise<BindingRead>} binding state without a write.
     */
    async readBinding(sessionId) {
        if (this.closed || !this.root || !this.runtime || !this.profileId) {
            return { kind: 'unavailable', message: 'task storage is not available for a read-only binding check' };
        }
        if (!text(sessionId, 200))
            return { kind: 'unavailable', message: 'Session identity is not bounded' };
        const inMemory = this.bindings.get(sessionId);
        if (inMemory !== undefined)
            return { kind: 'bound', taskId: inMemory };
        const registry = join(this.runtime, 'registry', hash(sessionId) + '.json');
        try {
            await lstat(registry);
        }
        catch (error) {
            return record(error) && error.code === 'ENOENT'
                ? { kind: 'absent' }
                : { kind: 'unavailable', message: 'the Session registry could not be inspected' };
        }
        let row;
        try {
            noLinks(this.root, registry);
            row = JSON.parse(await readFile(registry, 'utf8'));
        }
        catch {
            return { kind: 'unavailable', message: 'the Session registry could not be read safely' };
        }
        if (!record(row) || !text(row.sessionId, 200) || typeof row.taskId !== 'string'
            || !/^task-[a-f0-9-]{36}$/.test(row.taskId) || row.profileId !== this.profileId
            || row.sessionId !== sessionId || registry !== join(this.runtime, 'registry', hash(sessionId) + '.json')) {
            return { kind: 'unavailable', message: 'the Session registry is invalid' };
        }
        const directory = join(this.runtime, 'tasks', row.taskId);
        try {
            noLinks(this.root, directory);
            await lstat(directory);
        }
        catch {
            return { kind: 'unavailable', message: 'the registered task directory is unavailable' };
        }
        return { kind: 'bound', taskId: row.taskId };
    }
    /** @param {TaskAccess} access - store-issued capability. @param {boolean} [write] - operation can change a page or file authority. @returns {TaskData} private data available only after full verification. */
    openTask(access, write = false) {
        const data = this.handles.get(access);
        if (!data || !sameRunScope(access.run, { ...data.manifest.scope, runId: data.manifest.runId, workflowRef: data.manifest.workflowRef }) || this.closed)
            throw new TaskError('task_not_bound', 'task binding is no longer current');
        if (write && data.readOnly)
            throw new TaskError('task_read_only', 'this task uses unsupported or legacy storage; read its history, release the page and hand off in a new Session');
        if (write && !this.writable)
            throw new TaskError('task_unavailable', 'task storage is read-only; only read, release the page and hand off');
        if (write && (data.blocked || data.unhealthy))
            throw new TaskError('task_write_blocked', 'this task has an unknown write or damaged log; only read, release the page and hand off');
        if (write && data.state !== 'active')
            throw new TaskError('task_write_blocked', 'this task is ended or awaiting user action; only read, release the page and hand off');
        return data;
    }
    /** @param {TaskAccess} access - verified task. @param {string} url - actual page address. @returns {void} allowed source with supported adapter version. */
    assertPage(access, url) {
        const data = this.openTask(access);
        let parsed;
        try {
            parsed = new URL(url);
        }
        catch {
            throw new TaskError('task_scope_mismatch', 'page is outside the task’s supported sites');
        }
        if (data.readOnly)
            throw new TaskError('task_read_only', 'legacy history cannot acquire new page control; use a new Session');
        const unrestricted = data.manifest.adapter === 'generic' && data.manifest.definitionId === undefined && data.manifest.origins.length === 0;
        if (data.manifest.adapterVersion !== 1 || !['http:', 'https:'].includes(parsed.protocol) || (!unrestricted && !data.manifest.origins.includes(parsed.origin)))
            throw new TaskError('task_scope_mismatch', 'page is outside the task’s supported sites');
    }
    /** @param {TaskData} data - private task. @param {string} type - event category. @param {Record<string,unknown>} payload - bounded event facts. @returns {Promise<TaskEvent>} durable append. */
    async appendOwned(data, type, payload) {
        if (data.readOnly)
            throw new TaskError('task_read_only', 'legacy task history is immutable; read, release the page and hand off');
        if (!validTaskTransition(data.manifest, data.state, type))
            throw new TaskError('task_write_blocked', 'this task has ended; start a new task in another Session');
        if ((type === 'created' && data.events.length !== 0) || !validTaskEvent(type, payload, data.manifest, data.pendingWrite, data.waiting, data.waitInput))
            throw new TaskError('invalid_request', 'unsupported task event or invalid event payload');
        if (!this.writable && data.events.length > 0)
            throw new TaskError('task_unavailable', 'task storage has no writer; only read, release the page and hand off');
        if (data.unhealthy)
            throw new TaskError('task_storage_failed', 'the task journal is damaged; do not write again');
        if (type === 'exploration')
            assertExplorationChange(data, payload.changes);
        const unsigned = { schemaVersion: data.manifest.schemaVersion ?? TASK_FORMAT_VERSION, seq: data.events.length + 1, prev: data.events.at(-1)?.hash ?? '', type, data: payload };
        const event = { ...unsigned, hash: hash(JSON.stringify(unsigned)) };
        const bytes = Buffer.from(JSON.stringify(event) + '\n');
        if (bytes.length > 2_000_000)
            throw new TaskError('invalid_request', 'task record exceeds its bounded size');
        try {
            const dir = join(data.dir, 'basic_law_index');
            await mkdir(dir, { recursive: true, mode: 0o700 });
            if (this.root)
                noLinks(this.root, dir);
            const path = join(dir, 'events.jsonl');
            try {
                const info = await lstat(path);
                if (!info.isFile() || info.isSymbolicLink())
                    throw new Error('task-journal-link');
            }
            catch (error) {
                if (!record(error) || error.code !== 'ENOENT')
                    throw error;
            }
            const handle = await open(path, 'a', 0o600);
            try {
                await handle.writeFile(bytes);
                await handle.sync();
            }
            finally {
                await handle.close();
            }
            data.events.push(event);
            this.reduce(data, event);
            if (type === 'exploration' || (type === 'asset' && (payload.kind === 'file' || payload.kind === 'page')))
                this.updateGoalEvidence(data);
            return event;
        }
        catch (error) {
            data.unhealthy = true;
            data.blocked = true;
            throw new TaskError('task_storage_failed', 'task log could not be synchronized; writes are blocked, release the page and hand off');
        }
    }
    /** @param {TaskData} data - recovered or live task. @param {TaskEvent} event - validated event. @returns {void} monotonic state projection. */
    reduce(data, event) {
        if (event.type === 'wait_requested') {
            data.waiting = event.data;
            delete data.waitInput;
        }
        if (event.type === 'wait_input')
            data.waitInput = { kind: String(event.data.kind), inputRef: String(event.data.inputRef) };
        if (event.type === 'wait_resolved') {
            delete data.waiting;
            delete data.waitInput;
        }
        if (event.type === 'attempt')
            data.pendingWrite = String(event.data.attemptId);
        if (event.type === 'receipt') {
            if (event.data.outcome === 'unknown_outcome')
                data.blocked = true;
            if (data.pendingWrite === event.data.attemptId)
                delete data.pendingWrite;
        }
        if (event.type === 'revise' && record(event.data.manifest)) {
            data.manifest = event.data.manifest;
            delete data.unverifiedGoals;
        }
        if (event.type === 'exploration' && record(event.data.changes) && event.data.changes.completed === true)
            data.state = 'completed';
        if (event.type === 'status' && typeof event.data.state === 'string')
            data.state = event.data.state;
    }
    /** @param {TaskAccess} access - capability. @param {string} type - event. @param {Record<string,unknown>} payload - facts. @returns {Promise<TaskEvent>} appended event. */
    append(access, type, payload) { return this.serial(() => this.appendOwned(this.openTask(access), type, payload)); }
    /** @param {TaskAccess} access - capability. @param {string} action - fixed action kind, never private text. @returns {Promise<string>} durable attempt id before any write-related work. */
    beginAttempt(access, action) {
        return this.serial(async () => {
            const data = this.openTask(access, true);
            if (data.manifest.directPage)
                throw new TaskError('task_read_only', 'this task can only inspect its original page');
            if (data.waiting && !['prepare_file', 'confirm_file'].includes(action))
                throw new TaskError('awaiting_user', 'this task awaits user input; inspect view=task, read safely, release the page or hand off');
            if (data.pendingWrite)
                throw new TaskError('task_busy', 'another write is pending in this task');
            const currentIntent = isExploration(data.manifest) ? explorationState(data).currentIntent : undefined;
            if (isExploration(data.manifest) && !currentIntent && !['prepare_file', 'confirm_file'].includes(action))
                throw new TaskError('task_busy', 'claim one exploration intent before operating the page');
            const attemptId = 'attempt-' + randomUUID();
            await this.appendOwned(data, 'attempt', { attemptId, action, run: access.run, ...(currentIntent ? { intentId: currentIntent.id } : {}) });
            return attemptId;
        });
    }
    /** @param {TaskAccess} access - original run. @param {string} attemptId - original attempt. @param {string} outcome - known result or unknown. @param {{fileGrantId?:string}} [details] - verified file acknowledgement binding. @returns {Promise<void>} durable settlement; unknown is sticky. */
    async receipt(access, attemptId, outcome, details = {}) {
        await this.append(access, 'receipt', { attemptId, outcome, run: access.run, ...details });
    }
    /** @param {TaskAccess} access - current owner. @returns {void} page mutations require no outstanding human dependency. */
    assertReady(access) {
        const task = this.openTask(access, true);
        if (task.manifest.directPage)
            throw new TaskError('task_read_only', 'this task can only inspect its original page');
        if (task.waiting)
            throw new TaskError('awaiting_user', 'this task awaits user input; inspect view=task, read safely, release the page or hand off');
    }
    /** @param {TaskAccess} access - owner. @param {import('./task-wait.ts').UserWaitRequest} request - model declaration. @returns {Promise<import('./task-wait.ts').UserWait>} synchronized wait; identical repeats do not append. */
    declareWait(access, request) {
        return this.serial(async () => {
            const data = this.openTask(access, true);
            if (!validUserWait(request))
                throw new TaskError('invalid_request', 'provide a bounded user dependency, reason and resume condition');
            if (data.pendingWrite)
                throw new TaskError('task_busy', 'settle the pending write before declaring a user dependency');
            if (data.waiting) {
                if (data.waiting.kind === request.kind && data.waiting.reason === request.reason && data.waiting.resumeCondition === request.resumeCondition)
                    return data.waiting;
                throw new TaskError('task_busy', 'resolve or hand off the existing user dependency first');
            }
            const waiting = { ...request, id: 'wait-' + randomUUID(), owner: 'user', source: 'model_declared', run: access.run };
            await this.appendOwned(data, 'wait_requested', waiting);
            return waiting;
        });
    }
    /** @param {TaskAccess} access - owner. @param {string} kind - actual prerequisite supplied through the panel. @param {string} inputRef - exact current capability or file fingerprint. @returns {Promise<void>} task-owned new input, never an authorization itself. */
    noteWaitInput(access, kind, inputRef) {
        return this.serial(async () => {
            const data = this.openTask(access);
            if (data.waiting?.kind === kind && data.state === 'active')
                await this.appendOwned(data, 'wait_input', { waitId: data.waiting.id, kind, inputRef, source: 'host_verified', run: access.run });
        });
    }
    /** @param {TaskAccess} access - owner. @param {unknown} waitId - panel reference. @param {unknown} userInput - explicit human input for non-verifiable dependencies. @param {(kind:string,inputRef:string)=>boolean} current - Host rechecks current supplied capabilities. @returns {Promise<void>} records resolution without restoring page control. */
    resumeWait(access, waitId, userInput, current) {
        return this.serial(async () => {
            const data = this.openTask(access, true), waiting = data.waiting;
            if (!waiting || data.state !== 'active' || waitId !== waiting.id)
                throw new TaskError('task_not_bound', 'the user dependency is inaccessible or no longer current');
            if (data.pendingWrite)
                throw new TaskError('task_busy', 'a preparation is still pending');
            const verified = ['page_authorization', 'file_input', 'file_confirmation'].includes(waiting.kind);
            if (verified ? !data.waitInput || !current(waiting.kind, data.waitInput.inputRef) : !text(userInput, 1000) || !userInput.trim())
                throw new TaskError('awaiting_user', 'supply the requested new input before resuming; an acknowledgement cannot replace the current page binding or selected file');
            await this.appendOwned(data, 'wait_resolved', { waitId, source: verified ? 'host_verified' : 'user_declared', ...(verified ? { inputRef: data.waitInput?.inputRef } : { userInput }), run: access.run });
        });
    }
    /** @param {TaskAccess} access - original run. @param {string} state - user task lifecycle request. @returns {Promise<TaskAccess>} status, never a business verdict. */
    async end(access, state) {
        if (!['cancelled', 'handed_off'].includes(state))
            throw new TaskError('invalid_request', 'ending a task records cancelled or handed_off, never business success');
        await this.serial(async () => {
            const data = this.openTask(access);
            if (data.readOnly || (isExploration(data.manifest) && data.state !== 'active'))
                return;
            await this.appendOwned(data, 'status', { state, run: access.run });
        });
        void this.graph?.retire(access.scope.taskId).catch(() => { });
        return access;
    }
    /** @param {TaskAccess} access - user-owned task. @param {unknown} raw - explicit revised goal/scope or new run. @returns {Promise<TaskAccess>} new revision; unknown write remains blocked. */
    revise(access, raw) {
        return this.serial(async () => {
            const data = this.openTask(access);
            if (data.readOnly || data.manifest.directPage)
                throw new TaskError('task_read_only', 'this task cannot be revised; use a new Session');
            if (!validTaskTransition(data.manifest, data.state, 'revise'))
                throw new TaskError('task_write_blocked', 'this task has ended; start a new task in another Session');
            if (data.waiting)
                throw new TaskError('awaiting_user', 'resolve the current human dependency or hand off before revising');
            if (data.pendingWrite)
                throw new TaskError('task_busy', 'a write is pending; release the page and hand off before revising');
            if (!record(raw) || Object.keys(raw).some(key => !['goal', 'constraints', 'criteria', 'origins', 'newRun'].includes(key)) || (raw.goal !== undefined && !text(raw.goal, 2000))
                || (raw.constraints !== undefined && !conditions(raw.constraints)) || (raw.criteria !== undefined && !conditions(raw.criteria)) || (raw.origins !== undefined && (!validOrigins(raw.origins, data.manifest.definitionId === undefined) || data.manifest.adapter !== 'generic')))
                throw new TaskError('invalid_request', 'task revision must be bounded and cannot change its adapter or definition');
            const manifest = { ...data.manifest, scope: { ...data.manifest.scope, scopeRevision: data.manifest.scope.scopeRevision + 1 }, runId: 'run-' + randomUUID(),
                ...(raw.goal === undefined ? {} : { goal: raw.goal }), ...(raw.constraints === undefined ? {} : { constraints: raw.constraints }), ...(raw.criteria === undefined ? {} : { criteria: raw.criteria }), ...(raw.origins === undefined ? {} : { origins: raw.origins }) };
            await this.appendOwned(data, 'revise', { manifest });
            this.derived.clear(access.scope.taskId);
            void this.graph?.retire(access.scope.taskId).catch(() => { });
            return this.access(data);
        });
    }
    /** Recheck the originals after graph work if their files or the journal changed in flight. */
    async projectionEvidence(access, data) {
        let current;
        if (hasGoalLinks(data.manifest.schemaVersion))
            await this.refreshEvidence(access, verify => { current = verify; });
        return async () => { if (!current || !await current())
            await this.refreshEvidence(access); };
    }
    /** @param {TaskAccess} access - capability. @param {number} budget - projection character limit. @param {AbortSignal} [signal] - caller cancellation. @returns {Promise<Record<string,unknown>>} current Host facts and optional derived graph. */
    async view(access, budget, signal = undefined) {
        if (!Number.isSafeInteger(budget) || budget <= 0)
            throw new TaskError('invalid_request', 'task view budget must be a positive safe integer');
        const data = this.openTask(access);
        data.liveDocumentToken = this.controlDocument?.(access);
        const verifyEvidence = await this.projectionEvidence(access, data);
        const input = graphInput(data, this.graphConfig), hash = graphHash(JSON.stringify(input));
        let derived, reason = data.readOnly ? 'task_read_only' : data.unhealthy ? 'task_unhealthy' : 'subprocess_unavailable';
        const current = () => { try {
            const now = this.openTask(access);
            now.liveDocumentToken = this.controlDocument?.(access);
            return graphHash(JSON.stringify(graphInput(now, this.graphConfig))) === hash;
        }
        catch {
            return false;
        } };
        try {
            if (this.graph && !data.readOnly && !data.unhealthy) {
                derived = await this.graph.project(input, budget, current, signal);
                reason = 'ready';
            }
        }
        catch (error) {
            reason = error instanceof GraphError ? error.code : 'graph_failed';
        }
        this.openTask(access);
        data.liveDocumentToken = this.controlDocument?.(access);
        await verifyEvidence();
        if (derived && !current()) {
            derived = undefined;
            reason = 'stale_projection';
        }
        const view = taskView(data, budget, derived, reason, this.writable, derived ? graphProjectionId(hash) : undefined, this.graph?.cleanup(access.scope.taskId));
        if (hasGoalLinks(data.manifest.schemaVersion) && JSON.stringify(view).length > budget)
            throw new TaskError('invalid_request', 'increase the task view budget to include its required safety state');
        return view;
    }
    /** @param {TaskAccess} access - owner. @param {Record<string,unknown>} value - private original facts. @returns {Promise<string>} task-local evidence reference. */
    async proof(access, value) {
        return this.serial(async () => (await this.proofOwned(access, value)).id);
    }
    async proofOwned(access, value, id) {
        const data = this.openTask(access);
        const path = join('evidence', access.run.runId, 'proof-' + randomUUID() + '.json').replaceAll('\\', '/');
        await this.directory(join(data.dir, 'evidence', access.run.runId));
        await this.writeNew(join(data.dir, path), value);
        const expected = Buffer.from(JSON.stringify(value) + '\n'), sha256 = hash(expected);
        const bytes = await this.readArtifact(data, { role: 'proof', path, sha256, bytes: expected.length });
        const ref = await this.assetOwned(access, 'evidence', { artifact: path, sha256, bytes: bytes.length }, 'code_verified', id);
        return { id: ref, value: JSON.parse(bytes.toString('utf8')) };
    }
    /** @param {TaskAccess} access - owner. @param {string} path - existing private original. @param {string} role - fixed evidence role. @returns {Promise<import('./task-criteria.ts').Artifact>} bound artifact without exposing its bytes. */
    async artifact(access, path, role) {
        const data = this.openTask(access), name = relative(data.dir, path).replaceAll('\\', '/');
        return this.readArtifact(data, { role, path: name, sha256: '', bytes: 0 }, false).then(bytes => ({ role, path: name, sha256: hash(bytes), bytes: bytes.length }));
    }
    /** @param data - opened owner. @param ref - relative evidence file. @returns Current identity and timestamps after checking private ownership and size. */
    async artifactState(data, ref) {
        if (!ref.path.startsWith('evidence/') || ref.path.split('/').some(part => !part || part === '.' || part === '..') || /[\\:\x00-\x1f]/.test(ref.path))
            throw new Error('task-evidence-path');
        const path = join(data.dir, ref.path);
        noLinks(data.dir, path);
        const info = await lstat(path, { bigint: true });
        if (!info.isFile() || info.isSymbolicLink() || info.size <= 0n || info.size > 16000000n)
            throw new Error('task-evidence-size');
        return info;
    }
    /** @param {TaskData} data - owner. @param {import('./task-criteria.ts').Artifact} ref - relative reference. @param {boolean} [verify] - enforce recorded digest. @returns {Promise<Buffer>} complete bytes from an unchanged regular file, allocating and reading at most its initial size plus one byte (16,000,001 maximum). */
    async readArtifact(data, ref, verify = true) {
        const info = await this.artifactState(data, ref), handle = await open(join(data.dir, ref.path), 'r');
        try {
            const before = await handle.stat({ bigint: true });
            if (!sameArtifactState(info, before))
                throw new Error('task-evidence-replaced');
            const size = Number(info.size), buffer = Buffer.alloc(size + 1);
            let offset = 0;
            while (offset < buffer.length) {
                const { bytesRead } = await handle.read(buffer, offset, buffer.length - offset, offset);
                if (bytesRead === 0)
                    break;
                offset += bytesRead;
            }
            if (offset !== size)
                throw new Error('task-evidence-mismatch');
            const bytes = buffer.subarray(0, size);
            if (!sameArtifactState(before, await handle.stat({ bigint: true })) || !sameArtifactState(before, await this.artifactState(data, ref)))
                throw new Error('task-evidence-changed');
            if (BigInt(bytes.length) !== info.size || (verify && (bytes.length !== ref.bytes || hash(bytes) !== ref.sha256)))
                throw new Error('task-evidence-mismatch');
            return bytes;
        }
        finally {
            await handle.close();
        }
    }
    /** @param {TaskAccess} access - owner. @returns {Promise<void>} request-local verification and final content recheck of each unique original, fenced to the exact run and journal position. */
    async refreshEvidence(access, verified) {
        const data = this.openTask(access), events = data.events.slice(), version = events.length, tail = events.at(-1)?.hash, token = Symbol();
        this.evidenceReads.set(data, token);
        const checked = new Map(), issues = new Set();
        const reads = new Map(), dependencies = new Map();
        const read = async (ref, used) => {
            const key = JSON.stringify([access.run, ref.path, ref.sha256, ref.bytes]);
            used.add(key);
            const cached = reads.get(key), state = await this.artifactState(data, ref);
            if (cached) {
                if (!sameArtifactState(state, cached.state))
                    throw new Error('task-evidence-changed');
                return cached.bytes;
            }
            const bytes = await this.readArtifact(data, ref);
            if (!sameArtifactState(state, await this.artifactState(data, ref)))
                throw new Error('task-evidence-changed');
            reads.set(key, { ref, bytes, state });
            return bytes;
        };
        if (!data.readOnly && !data.unhealthy)
            for (const event of events) {
                const row = event.data;
                if (event.type !== 'asset' || row.kind !== 'evidence' || typeof row.id !== 'string' || !record(row.data) || typeof row.data.artifact !== 'string' || !validRunScope(row.run) || !sameRunScope(row.run, access.run))
                    continue;
                const ref = { role: 'proof', path: row.data.artifact, sha256: row.data.sha256, bytes: row.data.bytes }, used = new Set();
                dependencies.set(row.id, used);
                try {
                    if (!validArtifact(ref) || !ref.path.startsWith('evidence/' + access.run.runId + '/'))
                        throw new Error('task-evidence-reference');
                    const value = JSON.parse((await read(ref, used)).toString('utf8'));
                    if (!record(value))
                        throw new Error('task-evidence-object');
                    const files = new Map();
                    if (value.files !== undefined) {
                        if (!Array.isArray(value.files) || value.files.length > (value.kind === 'structured_check' ? EXPLORATION_LIMITS.sources : 2))
                            throw new Error('task-evidence-files');
                        for (const item of value.files) {
                            if (!validArtifact(item) || !item.path.startsWith('evidence/' + access.run.runId + '/') || files.has(item.role))
                                throw new Error('task-evidence-file');
                            files.set(item.role, await read(item, used));
                        }
                    }
                    const proof = { value, files };
                    if (hasGoalLinks(data.manifest.schemaVersion) && value.kind === 'structured_check') {
                        proof.freshness = await this.currentAssertion(data, proof, ref => read(ref, used));
                    }
                    checked.set(row.id, proof);
                }
                catch (error) {
                    void error;
                    issues.add(row.id);
                }
            }
        const changed = new Set();
        for (const [key, item] of reads) {
            try {
                if (!sameArtifactState(item.state, await this.artifactState(data, item.ref))) {
                    changed.add(key);
                    continue;
                }
                await this.readArtifact(data, item.ref);
            }
            catch (error) {
                void error;
                changed.add(key);
            }
        }
        for (const [id, used] of dependencies)
            if ([...used].some(key => changed.has(key))) {
                checked.delete(id);
                issues.add(id);
            }
        this.openTask(access);
        if (this.evidenceReads.get(data) !== token)
            throw new TaskError('task_busy', 'a newer evidence read superseded this result; read the current task again');
        if (data.events.length !== version || data.events.at(-1)?.hash !== tail) {
            data.checkedProofs = new Map();
            data.evidenceIssues = [...dependencies.keys()];
            throw new TaskError('task_busy', 'task history changed during evidence verification; read the current task again');
        }
        data.checkedProofs = checked;
        data.evidenceIssues = [...issues];
        this.updateGoalEvidence(data);
        verified?.(async () => {
            for (const { ref, state } of reads.values()) {
                try {
                    if (!sameArtifactState(state, await this.artifactState(data, ref)))
                        return false;
                }
                catch {
                    return false;
                }
            }
            return this.openTask(access) === data && this.evidenceReads.get(data) === token && data.events.length === version && data.events.at(-1)?.hash === tail;
        });
    }
    updateGoalEvidence(data) {
        if (hasGoalLinks(data.manifest.schemaVersion)) {
            const state = explorationState(data);
            data.unverifiedGoals = [...state.nodes.values()].filter(n => n.kind === 'goal' && n.state === 'met' &&
                !proofAvailable(state, n.id, (id, refs) => this.checkPassed(data, id, refs))).map(n => n.id);
        }
    }
    /** @param {TaskAccess} access - owner. @param {Record<string,unknown>} result - trusted validator result. @param {string} proofRef - private original reference. @returns {Promise<string>} independently checked current verdict. */
    async verdict(access, result, proofRef) {
        const criterion = trustedCriterion(this.openTask(access).manifest);
        if (!criterion)
            throw new TaskError('invalid_request', 'no trusted criterion exists for this workflow');
        await this.refreshEvidence(access);
        await this.append(access, 'business_verdict', { ...result, source: 'code_verified', run: access.run, proofRef, criterionId: criterion.id, validatorId: criterion.validatorId, validatorVersion: criterion.version });
        return taskFacts(this.openTask(access)).verdict;
    }
    /** @param {TaskAccess} access - capability. @param {string} kind - code-owned asset kind. @param {Record<string,unknown>} data - safe facts; raw personnel remain in private evidence. @param {'host'|'code_verified'} [source] - factual authority. @returns {Promise<string>} unique task-local reference, never deduplicated by name or content. */
    async asset(access, kind, value, source = 'host', options = {}) {
        return this.serial(() => this.assetOwned(access, kind, value, source, undefined, options));
    }
    async assetOwned(access, kind, value, source = 'host', id = 'asset-' + randomUUID(), options = {}) {
        if (!['page', 'file', 'unit_check', 'import_result', 'evidence'].includes(kind))
            throw new TaskError('invalid_request', 'unsupported task asset');
        const data = this.openTask(access);
        let payload = value;
        if (options.persistOriginal) {
            if (kind !== 'page' || value.contextOnly === true)
                throw new TaskError('invalid_request', 'only an ordinary page observation can persist an original');
            const path = `evidence/${access.run.runId}/${id}.json`, bytes = Buffer.from(JSON.stringify(value) + '\n');
            await this.directory(join(data.dir, 'evidence', access.run.runId));
            await this.writeNew(join(data.dir, path), value);
            payload = { ...value, original: { role: id, path, sha256: hash(bytes), bytes: bytes.length } };
        }
        await this.appendOwned(data, 'asset', { id, kind, data: payload, source, run: access.run });
        return id;
    }
    /** Read only a Host-registered immutable observation/file in this exact run. */
    originalSource(data, id) {
        const row = taskAsset(data, id, true)?.data;
        if (!row || !['page', 'file'].includes(String(row.kind)) || !record(row.data) || row.data.contextOnly === true || !validArtifact(row.data.original))
            throw new TaskError('task_not_bound', 'original snapshot is unavailable in this task/run');
        return { ref: id, kind: String(row.kind), format: row.data.format, artifact: { ...row.data.original, role: id } };
    }
    parseSource(source, bytes) {
        if (source.kind === 'page')
            return JSON.parse(bytes.toString('utf8'));
        if (source.format === 'xlsx')
            return parseWorkbookData(bytes);
        if (source.format === 'json')
            return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
        if (source.format === 'text')
            return { text: new TextDecoder('utf-8', { fatal: true }).decode(bytes) };
        throw new TaskError('unsupported', 'this file has no supported structured reader');
    }
    sourceDocument(data, source, bytes) {
        const key = canonical(['source-v1', explorationRun(data), source]), cached = this.derived.get(key);
        if (cached)
            return cached;
        const value = immutableValue(this.parseSource(source, bytes)), text = JSON.stringify(value), result = Object.freeze({ value, text });
        this.derived.set(key, data.manifest.scope.taskId, result, Buffer.byteLength(text) * 2);
        return result;
    }
    /** Match sources only using the Host identity inside this run. */
    comparableSources(data, refs) {
        const resources = currentResources(data), run = explorationRun(data);
        return refs.map(original => {
            const asset = taskAsset(data, original, true);
            if (!asset)
                return { original, latest: null };
            const descriptor = eventResourceDescriptor(asset, run);
            const coverage = (event) => {
                const value = event.data.data;
                if (!record(value) || value.contextOnly === true)
                    return undefined;
                if (event.data.kind === 'file')
                    return 'file';
                const scope = value.observationScope;
                if (record(scope) && ['page', 'region', 'table'].includes(String(scope.view)) && (scope.target === null || typeof scope.target === 'string'))
                    return canonical([scope.view, scope.target]);
                // Historical partial observations record their view but omit the target.
                if (value.view === 'table' || value.view === 'region')
                    return String(event.data.id);
                return canonical(['page', null]);
            };
            const originalCoverage = coverage(asset);
            const latest = descriptor.groupingReason === 'host_identity' && originalCoverage
                ? resources.get(descriptor.id)?.snapshots.findLast(id => {
                    const candidate = taskAsset(data, id, true);
                    return candidate !== undefined && coverage(candidate) === originalCoverage;
                }) : null;
            return { original, latest: latest ?? null };
        });
    }
    /** Re-evaluate the original expression with the latest comparable observations. */
    async currentAssertion(data, proof, read) {
        const assertion = proof.value.assertion;
        validateAssertion(assertion);
        const compared = this.comparableSources(data, assertionRefs(assertion));
        const values = new Map();
        try {
            for (const { original, latest } of compared) {
                if (!latest)
                    return { status: 'unavailable', compared };
                const source = this.originalSource(data, latest), prior = this.originalSource(data, original);
                if (source.kind !== prior.kind || source.format !== prior.format)
                    return { status: 'unavailable', compared };
                const bytes = latest === original ? proof.files.get(original) : await read(source.artifact);
                if (!bytes)
                    return { status: 'unavailable', compared };
                values.set(original, this.sourceDocument(data, source, bytes).value);
            }
            const passed = evaluateAssertion(assertion, values).passed;
            return { status: passed ? 'passed' : 'conflict', compared };
        }
        catch {
            return { status: 'unavailable', compared };
        }
    }
    assertionKey(data, id) {
        return canonical(['assertion-v1', explorationRun(data), id, taskAsset(data, id, true)?.data.data]);
    }
    checkPassed(data, id, evidenceRefs) {
        const checked = data.checkedProofs?.get(id), v = checked?.value;
        if (!v || !checked || v.kind !== 'structured_check' || v.schemaVersion !== 2 || !validRunScope(v.run) || !sameRunScope(v.run, explorationRun(data)) || !Array.isArray(v.sources) || !v.sources.length)
            return false;
        if (hasGoalLinks(data.manifest.schemaVersion)) {
            const fresh = checked.freshness;
            if (fresh?.status !== 'passed' || canonical(fresh.compared) !== canonical(this.comparableSources(data, fresh.compared.map(source => source.original))))
                return false;
        }
        try {
            const cached = this.derived.get(this.assertionKey(data, id));
            if (cached)
                return cached.refs.every(ref => evidenceRefs.includes(ref)) && cached.passed;
            validateAssertion(v.assertion);
            const values = new Map();
            for (const raw of v.sources) {
                if (!record(raw) || typeof raw.ref !== 'string' || !evidenceRefs.includes(raw.ref))
                    return false;
                const source = this.originalSource(data, raw.ref), bytes = checked.files.get(raw.ref);
                if (!bytes || canonical(source) !== canonical(raw))
                    return false;
                values.set(raw.ref, this.sourceDocument(data, source, bytes).value);
            }
            if (assertionRefs(v.assertion).some(id => !values.has(id)))
                return false;
            const passed = evaluateAssertion(v.assertion, values).passed;
            this.derived.set(this.assertionKey(data, id), data.manifest.scope.taskId, { refs: [...values.keys()], passed }, JSON.stringify([...values.keys()]).length + 32);
            return passed;
        }
        catch {
            return false;
        }
    }
    /** The only semantic mutation entry. It never dispatches a page command. */
    explore(access, command, requestId, expectedVersion, beforeComplete = () => { }) {
        return this.serial(async () => {
            try {
                const data = this.openTask(access);
                if (!isExploration(data.manifest))
                    throw new TaskError('unsupported', 'start a new generic exploration task');
                validateExplorationCommand(command);
                if (typeof requestId !== 'string' || !requestId || requestId.length > 100 || !Number.isSafeInteger(expectedVersion))
                    throw new TaskError('invalid_request', 'provide requestId and the observed contextVersion as expectedVersion');
                const prior = data.events.find(e => e.type === 'exploration' && validRunScope(e.data.run) && sameRunScope(e.data.run, access.run) && e.data.requestId === requestId);
                if (prior) {
                    if (canonical(prior.data.command) !== canonical(command) || prior.data.expectedVersion !== expectedVersion)
                        throw new TaskError('invalid_request', 'requestId was used for another command');
                    return { ...prior.data.result, contextVersion: prior.seq, replayed: true };
                }
                this.openTask(access, true);
                if (data.events.length !== expectedVersion)
                    throw new TaskError('task_busy', 'task changed; read its current contextVersion before a new command');
                if (data.pendingWrite || data.waiting)
                    throw new TaskError('task_busy', 'settle the current write or user dependency before changing exploration state');
                let checkRef = command.op === 'check_evidence' ? 'asset-' + randomUUID() : undefined;
                if (checkRef)
                    validateAssertion(command.assertion);
                const requiredChecks = [];
                const planned = planExploration(data, command, (id, refs) => { requiredChecks.push({ id, refs }); return true; }, checkRef);
                const payload = (result) => ({ requestId, expectedVersion, command, changes: planned.changes, result, run: access.run });
                assertExplorationCapacity(payload({ ...planned.result, requestId, ...(planned.changes.completed ? { state: 'completed' } : {}), ...(checkRef ? { status: 'unavailable', ruleSource: 'agent', evaluation: { passed: false, atoms: Array(EXPLORATION_LIMITS.atoms).fill(false) } } : {}) }));
                if (command.op !== 'check_evidence')
                    await this.refreshEvidence(access);
                beforeComplete(false);
                for (const check of requiredChecks)
                    if (!this.checkPassed(data, check.id, check.refs))
                        throw new TaskError('invalid_request', 'check is unavailable, failed or bound to different evidence; goal proof requires currently passing checks');
                if (command.op === 'check_evidence') {
                    validateAssertion(command.assertion);
                    const sources = assertionRefs(command.assertion).map(id => this.originalSource(data, id)), values = new Map(), files = new Map(), token = Symbol();
                    this.evidenceReads.set(data, token);
                    for (const source of sources) {
                        const bytes = await this.readArtifact(data, source.artifact);
                        files.set(source.ref, bytes);
                        values.set(source.ref, this.sourceDocument(data, source, bytes).value);
                    }
                    // Each original is verified at initial read, before persistence, and before publication.
                    for (const source of sources)
                        await this.readArtifact(data, source.artifact);
                    const evaluation = evaluateAssertion(command.assertion, values);
                    const proof = await this.proofOwned(access, { schemaVersion: 2, kind: 'structured_check', run: access.run, assertion: command.assertion, sources, files: sources.map(s => s.artifact), evaluation, ruleSource: 'agent' }, checkRef);
                    checkRef = proof.id;
                    const version = data.events.length, tail = data.events.at(-1)?.hash;
                    let available = true;
                    for (const source of sources)
                        try {
                            await this.readArtifact(data, source.artifact);
                        }
                        catch {
                            available = false;
                        }
                    this.openTask(access);
                    if (data.events.length !== version || data.events.at(-1)?.hash !== tail || this.evidenceReads.get(data) !== token)
                        throw new TaskError('task_busy', 'task or evidence read changed before check publication; read the task again');
                    data.checkedProofs = new Map(data.checkedProofs);
                    if (available) {
                        const checked = { value: proof.value, files };
                        if (hasGoalLinks(data.manifest.schemaVersion)) {
                            const compared = this.comparableSources(data, assertionRefs(command.assertion));
                            if (compared.every(pair => pair.latest === pair.original)) {
                                checked.freshness = { status: evaluation.passed ? 'passed' : 'conflict', compared };
                            }
                            else {
                                const latestFiles = [];
                                checked.freshness = await this.currentAssertion(data, checked, async (artifact) => {
                                    latestFiles.push(artifact);
                                    return this.readArtifact(data, artifact);
                                });
                                try {
                                    for (const artifact of [...sources.map(source => source.artifact), ...latestFiles])
                                        await this.readArtifact(data, artifact);
                                }
                                catch {
                                    available = false;
                                }
                                this.openTask(access);
                                if (data.events.length !== version || data.events.at(-1)?.hash !== tail || this.evidenceReads.get(data) !== token)
                                    throw new TaskError('task_busy', 'evidence changed before check publication');
                            }
                        }
                        if (available) {
                            data.checkedProofs.set(checkRef, checked);
                            data.evidenceIssues = (data.evidenceIssues ?? []).filter(id => id !== checkRef);
                        }
                        this.derived.set(this.assertionKey(data, checkRef), data.manifest.scope.taskId, { refs: sources.map(s => s.ref), passed: evaluation.passed }, JSON.stringify(sources.map(s => s.ref)).length + 32);
                    }
                    else {
                        data.checkedProofs.delete(checkRef);
                        data.evidenceIssues = [...new Set([...(data.evidenceIssues ?? []), checkRef])];
                    }
                }
                if (checkRef) {
                    const available = data.checkedProofs?.get(checkRef);
                    planned.result.status = available && available.freshness?.status !== 'unavailable' ? this.checkPassed(data, checkRef, assertionRefs(command.assertion)) ? 'passed' : 'failed' : 'unavailable';
                    planned.result.ruleSource = 'agent';
                    planned.result.evaluation = available?.value.evaluation ?? null;
                    if (hasGoalLinks(data.manifest.schemaVersion))
                        planned.result.freshness = available?.freshness?.status ?? 'unavailable';
                }
                if (planned.changes.completed) {
                    if (taskFacts(data).criteria.some(c => c.source === 'code_verified' && c.status !== 'passed'))
                        throw new TaskError('invalid_request', 'required trusted conditions remain unverified');
                    const state = explorationState(data);
                    for (const goal of state.nodes.values())
                        if (goal.kind === 'goal' && goal.id !== command.goal_id) {
                            if (!proofAvailable(state, goal.id, (id, refs) => this.checkPassed(data, id, refs))) {
                                if (data.manifest.schemaVersion === 2)
                                    throw new TaskError('invalid_request', 'an earlier goal proof is no longer available; re-establish it before completion');
                                planned.changes.completed = false;
                                planned.result.completionWithheld = true;
                                planned.result.unverifiedGoals = [...(data.unverifiedGoals ?? [])];
                                break;
                            }
                        }
                    if (planned.changes.completed)
                        beforeComplete(true);
                }
                const result = { ...planned.result, requestId, ...(planned.changes.completed ? { state: 'completed' } : {}) };
                assertExplorationCapacity(payload(result));
                const event = await this.appendOwned(data, 'exploration', payload(result));
                if (planned.changes.completed)
                    void this.graph?.retire(access.scope.taskId).catch(() => { });
                return { ...result, contextVersion: event.seq };
            }
            catch (error) {
                if (error instanceof ExplorationError)
                    throw new TaskError(error.code, error.message);
                throw error;
            }
        });
    }
    /** Semantic queries stay available when Go is unavailable; explicit reads recheck evidence. */
    async queryExploration(access, query, budget = 12000) {
        if (!record(query) || Object.keys(query).some(k => !['op', 'id', 'q', 'before', 'limit', 'projectionId'].includes(k)) || !['graph_overview', 'list_goals', 'list_facts', 'node_detail', 'list_assets', 'asset_neighbors'].includes(String(query.op)))
            throw new TaskError('invalid_request', 'provide a supported task query');
        const data = this.openTask(access);
        if (!isExploration(data.manifest))
            throw new TaskError('unsupported', 'semantic queries require a generic exploration task');
        const version = data.events.length;
        await this.refreshEvidence(access);
        const state = explorationState(data), resources = currentResources(data);
        const identity = graphProjectionId(hash(canonical([access.run, version, data.evidenceIssues ?? [], data.unverifiedGoals ?? [], query.op, query.q ?? '', query.id ?? ''])));
        if ((query.before !== undefined && !query.projectionId) || (query.projectionId !== undefined && query.projectionId !== identity))
            throw new TaskError('task_not_bound', 'query projection changed; restart without a cursor');
        const limit = query.limit ?? 20;
        if (!Number.isSafeInteger(limit) || Number(limit) < 1 || Number(limit) > 100 || (query.q !== undefined && (typeof query.q !== 'string' || query.q.length > 200)) || (query.before !== undefined && (typeof query.before !== 'string' || query.before.length > 200)) || (query.id !== undefined && (typeof query.id !== 'string' || query.id.length > 200)))
            throw new TaskError('invalid_request', 'invalid task query arguments');
        const page = (matches, serialize) => {
            const before = query.before === undefined ? -1 : matches.findIndex(n => n.id === query.before);
            if (query.before !== undefined && before < 0)
                throw new TaskError('task_not_bound', 'query cursor is unavailable in this task/run');
            const remaining = matches.slice(before + 1), items = remaining.slice(0, Number(limit));
            while (items.length > 1 && JSON.stringify(items.map(serialize)).length > Math.max(200, budget - 800))
                items.pop();
            return { items: items.map(serialize), total: matches.length, has_more: remaining.length > items.length, next_before: remaining.length > items.length ? items.at(-1)?.id : null };
        };
        const checked = (id, refs) => this.checkPassed(data, id, refs);
        const decorate = (n) => explorationNodeView(n, state, checked);
        let value;
        if (query.op === 'graph_overview')
            value = { ...explorationOverview(data, state, resources, checked), verification: 'rechecked' };
        else if (query.op === 'node_detail') {
            const n = state.nodes.get(String(query.id));
            if (!n)
                throw new TaskError('task_not_bound', 'exploration node is unavailable; assets have a different namespace');
            value = { ...decorate(n), relations: state.edges.filter(e => e.from === n.id || e.to === n.id) };
        }
        else if (query.op === 'list_assets') {
            const matches = [...resources.values()].filter(r => (query.id === undefined || r.id === query.id) && (!query.q || JSON.stringify(r).includes(String(query.q))));
            value = page(matches, r => ({ ...r, snapshots: r.snapshots.slice(-4), snapshotCount: r.snapshots.length, details: r.id }));
        }
        else if (query.op === 'asset_neighbors') {
            const resource = resources.get(String(query.id));
            if (!resource)
                throw new TaskError('task_not_bound', 'current resource is unavailable');
            const neighbors = resourceAnchors(state, resources).get(resource.id);
            value = { resource: { ...resource, snapshots: resource.snapshots.slice(-8), snapshotCount: resource.snapshots.length }, nodes: [...state.nodes.values()].filter(n => neighbors.has(n.id)).slice(-20).map(n => ({ id: n.id, kind: n.kind, state: n.state, details: n.id })), snapshots: resource.snapshots.slice(-8), truncated: resource.snapshots.length > 8 || neighbors.size > 20 };
        }
        else {
            const matches = [...state.nodes.values()].filter(n => n.kind === (query.op === 'list_goals' ? 'goal' : 'fact') && n.id !== originId(data.manifest) && (!query.q || JSON.stringify(n.data).toLowerCase().includes(String(query.q).toLowerCase()))).reverse();
            value = page(matches, n => explorationNodeView(n, state, checked, true));
        }
        if (data.events.length !== version)
            throw new TaskError('task_busy', 'task changed during query; read again');
        if (JSON.stringify(value).length > budget && query.op === 'node_detail') {
            const n = state.nodes.get(String(query.id)), relations = state.edges.filter(e => e.from === n.id || e.to === n.id), counts = {};
            for (const e of relations)
                counts[e.relation] = (counts[e.relation] ?? 0) + 1;
            const projectionId = this.semanticProjection(data, access.run, value);
            value = { ...explorationNodeView(n, state, checked, true), relations: relations.slice(0, 2), relationCount: relations.length, relationCounts: counts, details: n.id, continuation: { ref: n.id, offset: 0, projectionId }, truncated: true };
        }
        return { task: access.run, contextVersion: version, projectionId: identity, value };
    }
    semanticProjection(data, run, value) {
        return graphProjectionId(hash(canonical([{ run, version: data.events.length, tail: data.events.at(-1)?.hash }, value, data.evidenceIssues ?? []])));
    }
    async fileView(access, id, offset, budget, projectionId) {
        const data = this.openTask(access);
        if (!isExploration(data.manifest))
            throw new TaskError('unsupported', 'file view requires a generic exploration task; use view:task with the snapshot ref for legacy metadata');
        const version = data.events.length, source = this.originalSource(data, id);
        if (source.kind !== 'file')
            throw new TaskError('invalid_request', 'file view requires a file snapshot');
        const bytes = await this.readArtifact(data, source.artifact), document = this.sourceDocument(data, source, bytes);
        await this.readArtifact(data, source.artifact);
        if (data.events.length !== version)
            throw new TaskError('task_busy', 'task changed during file read');
        const identity = graphProjectionId(hash(canonical([access.run, version, source.artifact]))), serialized = document.text;
        if (!Number.isSafeInteger(offset) || offset < 0 || offset > serialized.length || Buffer.byteLength(serialized, 'utf8') > this.graphConfig.graphMaxDetailBytes)
            throw new TaskError('invalid_request', 'invalid file detail capacity or offset');
        if ((offset > 0 && !projectionId) || (projectionId !== undefined && projectionId !== identity))
            throw new TaskError('task_not_bound', 'file projection changed; restart from zero');
        return { ref: id, projectionId: identity, contextVersion: version, offset, totalChars: serialized.length, text: serialized.slice(offset, offset + budget), complete: offset + budget >= serialized.length };
    }
    /** @param {TaskAccess} access - capability. @param {string} from - existing task asset. @param {string} to - existing task asset. @param {string} relation - fixed relation. @returns {Promise<string>} journaled relation after both ownership checks. */
    async relate(access, from, to, relation) {
        return this.serial(async () => {
            const data = this.openTask(access), references = currentRunReferences(data);
            if (!references.has(from) || !references.has(to))
                throw new TaskError('task_not_bound', 'one or more task references are inaccessible');
            if (!['observed_on', 'validated_by', 'derived_from', 'selected_from', 'proves', 'yields'].includes(relation))
                throw new TaskError('invalid_request', 'unsupported task relation');
            const id = 'edge-' + randomUUID();
            await this.appendOwned(data, 'edge', { id, from, to, relation, run: access.run });
            return id;
        });
    }
    /** Verified guest context for an operation; a missing observation stays context-only. */
    async pageContext(access, guest) {
        const identity = pageIdentity(access.run, guest, 'context'), task = this.openTask(access);
        const resource = resourceDescriptor(access.run, 'page', 'context', { resourceIdentity: identity }).id;
        const prior = task.events.findLast(e => e.type === 'asset' && e.data.kind === 'page' && validRunScope(e.data.run) && sameRunScope(e.data.run, access.run) && record(e.data.data) && e.data.data.documentToken === guest.documentToken && eventResourceDescriptor(e, access.run).id === resource);
        if (prior)
            return String(prior.data.id);
        return this.asset(access, 'page', { documentToken: guest.documentToken, resourceIdentity: identity, contextOnly: true });
    }
    /** @param {TaskAccess} access - capability. @param {string} id - task-local detail. @param {number} offset - safe character continuation, bounded by configured bytes and any known current derived length. @param {number} budget - character budget. @param projectionId - identity required for graph/digest continuation after offset zero. @returns {Promise<object>} validated detail from one run and journal position, exposed in bounded text pieces; all canonical detail JSON obeys the configured UTF-8 capacity. */
    async detail(access, id, offset, budget, projectionId) {
        if (!Number.isSafeInteger(budget) || budget <= 0)
            throw new TaskError('invalid_request', 'task detail budget must be a positive safe integer');
        const data = this.openTask(access);
        if (!Number.isSafeInteger(offset) || offset < 0)
            throw new TaskError('invalid_request', 'detail offset must be a nonnegative safe integer');
        if (offset > this.graphConfig.graphMaxDetailBytes)
            throw new TaskError('invalid_request', 'detail offset exceeds the configured task detail capacity');
        const position = { run: access.run, version: data.events.length, tail: data.events.at(-1)?.hash };
        const definitionName = definitionResource(data.snapshot, id);
        const row = taskAsset(data, id);
        const asset = row ? { id, taskId: data.manifest.scope.taskId, kind: row.data.kind, source: row.data.source, sourceSeq: row.seq, data: row.data.data } : undefined;
        let facts = taskFacts(data), criterion = facts.criteria.find(item => item.id === id);
        const semantic = isExploration(data.manifest) ? explorationState(data).nodes.get(id) : undefined;
        let value, currentProjection, serialized;
        if (semantic || asset || id === 'waiting' || criterion || id === 'criteria' || id === 'coverage' || id === 'goal' || definitionName !== undefined) {
            await this.refreshEvidence(access);
            this.openTask(access);
            if (data.events.length !== position.version || data.events.at(-1)?.hash !== position.tail)
                throw new TaskError('task_busy', 'task history changed during detail verification; read the current task again');
            facts = taskFacts(data);
            criterion = facts.criteria.find(item => item.id === id);
        }
        if (semantic) {
            const state = explorationState(data);
            value = { ...explorationNodeView(semantic, state, (ref, refs) => this.checkPassed(data, ref, refs)), relations: state.edges.filter(e => e.from === id || e.to === id) };
            currentProjection = this.semanticProjection(data, access.run, value);
            if ((offset > 0 && !projectionId) || (projectionId !== undefined && projectionId !== currentProjection))
                throw new TaskError('task_not_bound', 'semantic detail changed; restart from zero');
        }
        else if (asset)
            value = asset.kind === 'evidence' ? { ...asset, data: { sha256: asset.data.sha256, bytes: asset.data.bytes, originalAvailable: data.checkedProofs?.has(asset.id) ?? false, ...(hasGoalLinks(data.manifest.schemaVersion) ? { freshness: data.checkedProofs?.get(asset.id)?.freshness ?? null } : {}) } } : asset;
        else if (id === 'exploration:guide' && isExploration(data.manifest))
            value = { text: EXPLORATION_GUIDE, source: 'plugin_instructions' };
        else if (id === 'waiting')
            value = { current: data.state === 'active' ? data.waiting ?? null : null, history: data.events.filter(event => ['wait_requested', 'wait_input', 'wait_resolved'].includes(event.type)).map(event => ({ sourceSeq: event.seq, type: event.type, ...event.data })) };
        else if (criterion)
            value = { id: criterion.id, kind: 'criterion', source: criterion.source, data: criterion, proofRefs: criterion.status === 'passed' && facts.proofRef ? [facts.proofRef] : [], traceRef: 'graph:exploration' };
        else if (id === 'criteria')
            value = facts.criteria;
        else if (id === 'coverage') {
            value = taskCoverage(data, facts);
            currentProjection = graphProjectionId(graphHash(JSON.stringify([position, value, data.evidenceIssues ?? []])));
            if ((offset > 0 && !projectionId) || (projectionId !== undefined && projectionId !== currentProjection))
                throw new TaskError('task_not_bound', 'coverage changed or identity is missing; restart detail at offset zero');
        }
        else if (id === 'request:history')
            value = data.manifest.requestHistory ?? { source: null, versions: [] };
        else if (id === 'goal')
            value = { ...(hasGoalLinks(data.manifest.schemaVersion) ? { constraintSources: constraintSources(data) } : {}), goal: data.manifest.goal, constraints: data.manifest.constraints, criteria: data.manifest.criteria, source: 'user_declared' };
        else if (definitionName !== undefined)
            value = { name: definitionName, text: data.snapshot.files[definitionName], source: 'definition_snapshot', digest: data.manifest.definitionDigest };
        else {
            const resource = id.startsWith('resource-') && data.events.some(e => e.type === 'asset' && validRunScope(e.data.run) && eventResourceDescriptor(e, e.data.run).id === id);
            if (!['graph', 'graph:assets', 'graph:exploration'].includes(id) && !resource && !id.startsWith('digest-') && !taskReferences(data).has(id))
                throw new TaskError('task_not_bound', 'task reference is inaccessible');
            if (data.readOnly)
                throw new TaskError('task_read_only', 'derived details are unavailable for read-only history; original details remain readable');
            if (data.unhealthy)
                throw new TaskError('task_unavailable', 'derived details require healthy task history; original details remain readable');
            if (!this.graph)
                throw new TaskError('task_unavailable', 'graph component is unavailable');
            data.liveDocumentToken = this.controlDocument?.(access);
            const verifyEvidence = await this.projectionEvidence(access, data);
            const input = graphInput(data, this.graphConfig), hash = graphHash(JSON.stringify(input));
            currentProjection = graphProjectionId(hash);
            if ((offset > 0 && !projectionId) || (projectionId !== undefined && projectionId !== currentProjection))
                throw new TaskError('task_not_bound', 'projection changed or identity is missing; restart detail at offset zero');
            const known = this.detailLengths.get(data);
            if (known?.projectionId === currentProjection && known.ref === id && offset > known.totalChars)
                throw new TaskError('invalid_request', 'detail offset exceeds its total characters');
            const current = () => { try {
                const latest = this.openTask(access);
                latest.liveDocumentToken = this.controlDocument?.(access);
                return graphHash(JSON.stringify(graphInput(latest, this.graphConfig))) === hash;
            }
            catch {
                return false;
            } };
            try {
                value = await this.graph.detail(input, id, current);
            }
            catch (error) {
                const code = error instanceof GraphError ? error.code : 'graph_failed';
                throw new TaskError(['stale_reference', 'stale_projection'].includes(code) ? 'task_not_bound' : 'task_unavailable', `graph detail unavailable: ${code}`);
            }
            serialized = JSON.stringify(value);
            if (Buffer.byteLength(serialized, 'utf8') > this.graphConfig.graphMaxDetailBytes)
                throw new TaskError('task_unavailable', 'graph detail unavailable: detail_capacity');
            if (!current())
                throw new TaskError('task_not_bound', 'projection changed during detail retrieval; restart detail at offset zero');
            this.detailLengths.set(data, { projectionId: currentProjection, ref: id, totalChars: serialized.length });
            if (offset > serialized.length)
                throw new TaskError('invalid_request', 'detail offset exceeds its total characters');
            await verifyEvidence();
            this.openTask(access);
            data.liveDocumentToken = this.controlDocument?.(access);
            if (graphHash(JSON.stringify(graphInput(data, this.graphConfig))) !== hash)
                throw new TaskError('task_not_bound', 'projection changed during evidence verification; restart detail at offset zero');
        }
        if (serialized === undefined) {
            serialized = JSON.stringify(value);
            if (Buffer.byteLength(serialized, 'utf8') > this.graphConfig.graphMaxDetailBytes)
                throw new TaskError('task_unavailable', 'task detail unavailable: detail_capacity');
        }
        if (offset > serialized.length)
            throw new TaskError('invalid_request', 'detail offset exceeds its total characters');
        return { task: position.run, contextVersion: position.version, ref: id, ...(currentProjection ? { projectionId: currentProjection } : {}), offset, totalChars: serialized.length, text: serialized.slice(offset, offset + budget), complete: offset + budget >= serialized.length };
    }
    /** @returns {Promise<void>} read immutable ownership plus complete validated journal prefixes; no commands or control are restored. */
    async recover() {
        if (!this.runtime || !this.profileId || !this.root)
            return;
        const registry = join(this.runtime, 'registry');
        try {
            await lstat(registry);
        }
        catch (error) {
            if (record(error) && error.code === 'ENOENT')
                return;
            throw error;
        }
        noLinks(this.root, registry);
        for (const file of await readdir(registry)) {
            if (!/^[a-f0-9]{64}\.json$/.test(file))
                throw new Error('task-registry-invalid');
            const path = join(registry, file);
            noLinks(this.root, path);
            const row = JSON.parse(await readFile(path, 'utf8'));
            if (!record(row) || !text(row.sessionId, 200) || typeof row.taskId !== 'string' || !/^task-[a-f0-9-]{36}$/.test(row.taskId) || row.profileId !== this.profileId || file !== hash(row.sessionId) + '.json')
                throw new Error('task-registry-invalid');
            this.bindings.set(row.sessionId, row.taskId);
            const dir = join(this.runtime, 'tasks', row.taskId);
            try {
                noLinks(this.root, dir);
                const manifest = JSON.parse(await readFile(join(dir, 'manifest.json'), 'utf8'));
                if (!validTaskManifest(manifest, true) || manifest.scope.ownerSessionId !== row.sessionId || manifest.scope.taskId !== row.taskId || manifest.scope.profileId !== this.profileId
                    || !validOrigins(manifest.origins, manifest.adapter === 'generic' && manifest.definitionId === undefined) || !text(manifest.goal, 2000) || !conditions(manifest.constraints) || !conditions(manifest.criteria))
                    throw new Error('task-manifest-invalid');
                const data = { manifest: manifest, dir, events: [], blocked: false, unhealthy: false, state: 'active', readOnly: !supportedTaskFormat(manifest.schemaVersion) || row.schemaVersion !== manifest.schemaVersion, storageIssue: manifest.schemaVersion === undefined ? 'legacy_unversioned' : !supportedTaskFormat(manifest.schemaVersion) ? 'unsupported_manifest_version' : row.schemaVersion !== manifest.schemaVersion ? 'unsupported_ownership_version' : undefined };
                if (manifest.definitionId) {
                    const snapshot = loadDefinition(dir, 'definition-snapshot', String(manifest.definitionId));
                    if (snapshot.digest !== manifest.definitionDigest || snapshot.definition.version !== manifest.definitionVersion)
                        throw new Error('task-snapshot-changed');
                    data.snapshot = snapshot;
                }
                await this.recoverJournal(data);
                data.proposalStart = await this.readProposalStart(data);
                this.tasks.set(row.taskId, data);
                await this.refreshEvidence(this.access(data));
            }
            catch (error) {
                // Ownership is retained even when its task cannot be decoded: this Session cannot create a replacement task.
                void error;
            }
        }
    }
    /** @param {TaskData} data - task being recovered. @returns {Promise<void>} valid history prefix, conservatively blocked on truncation/unfinished writes. */
    async recoverJournal(data) {
        const path = join(data.dir, 'basic_law_index', 'events.jsonl');
        if (this.root)
            noLinks(this.root, path);
        const bytes = await readFile(path, 'utf8');
        const lines = bytes.split('\n');
        const tail = lines.pop();
        try {
            for (const line of lines) {
                const event = JSON.parse(line);
                if (!record(event) || event.seq !== data.events.length + 1 || event.prev !== (data.events.at(-1)?.hash ?? '') || typeof event.type !== 'string' || !record(event.data))
                    throw new Error('task-journal-invalid');
                const unsigned = data.readOnly && event.schemaVersion === undefined ? { seq: event.seq, prev: event.prev, type: event.type, data: event.data } : { schemaVersion: event.schemaVersion, seq: event.seq, prev: event.prev, type: event.type, data: event.data };
                if (event.hash !== hash(JSON.stringify(unsigned)))
                    throw new Error('task-journal-hash');
                if (!data.readOnly && (event.schemaVersion !== data.manifest.schemaVersion || (event.type === 'created' && event.seq !== 1) || !validTaskTransition(data.manifest, data.state, event.type) || !validTaskEvent(event.type, event.data, data.manifest, data.pendingWrite, data.waiting, data.waitInput)))
                    throw new Error('task-journal-unsupported-semantics');
                if (data.events.length === 0 && (event.type !== 'created' || JSON.stringify(event.data.manifest) !== JSON.stringify(data.manifest)))
                    throw new Error('task-journal-creation-mismatch');
                if (data.manifest.schemaVersion === undefined) {
                    const payload = { ...event.data, ...(event.data.manifest && record(event.data.manifest) ? { manifest: { ...event.data.manifest, schemaVersion: TASK_FORMAT_VERSION } } : {}), ...(event.type === 'status' && event.data.run === undefined ? { run: { ...data.manifest.scope, runId: data.manifest.runId, workflowRef: data.manifest.workflowRef } } : {}) };
                    if (!validTaskEvent(event.type, payload, { ...data.manifest, schemaVersion: TASK_FORMAT_VERSION }, data.pendingWrite, data.waiting, data.waitInput))
                        throw new Error('legacy-journal-unsupported-semantics');
                }
                if (!data.readOnly && event.type === 'exploration')
                    assertExplorationChange(data, event.data.changes);
                const accepted = event;
                data.events.push(accepted);
                this.reduce(data, accepted);
            }
            if (tail !== '')
                throw new Error('task-journal-tail');
            if (data.events.length === 0 || data.events[0].type !== 'created')
                throw new Error('task-journal-missing');
        }
        catch (error) {
            data.unhealthy = true;
            data.blocked = true;
            data.storageIssue = `invalid_or_unsupported_journal:seq=${data.events.length + 1}`;
            void error;
        }
        if (data.pendingWrite)
            data.blocked = true;
    }
    /** @returns {Promise<void>} drain owned writes before releasing the profile writer lease. */
    async close() {
        this.closed = true;
        this.abort.abort();
        this.derived.clear();
        await Promise.allSettled([this.ready, this.tail]);
        this.releaseWriter?.();
        await this.writer?.catch(() => { });
        this.handles = new WeakMap();
    }
}
