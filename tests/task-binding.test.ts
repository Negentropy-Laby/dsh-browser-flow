import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {existsSync} from 'node:fs'
import {mkdir, mkdtemp, readdir, rm, writeFile} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {it} from 'node:test'
import {TaskStore} from '../src/task-store.ts'

const hash = (value: string) => createHash('sha256').update(value).digest('hex')
const spec = {workflowRef: 'generic', goal: 'Read a synthetic task', origins: ['https://one.example'], constraints: [], criteria: []}

/** @param path - directory. @returns all relative files, or an empty list when absent. */
async function files(path: string): Promise<string[]> {
  if (!existsSync(path)) return []
  const rows: string[] = []
  for (const entry of await readdir(path, {withFileTypes: true})) {
    const full = join(path, entry.name)
    if (entry.isDirectory()) rows.push(...(await files(full)).map(item => `${entry.name}/${item}`))
    else rows.push(entry.name)
  }
  return rows.sort()
}

async function fixture(t: import('node:test').TestContext) {
  const root = await mkdtemp(join(tmpdir(), 'bf-binding-'))
  const store = new TaskStore(root, {name: 'test', home: join(root, 'home')}, 100)
  t.after(async () => { await store.close(); await rm(root, {recursive: true, force: true}) })
  return {root, store}
}

it('reads absence without creating task storage or a writer lease', async t => {
  const {store} = await fixture(t)
  assert.equal(store.runtime !== undefined, true)
  const result = await store.readBinding('session-a')
  assert.deepEqual(result, {kind: 'absent'})
  assert.equal(existsSync(store.runtime!), false)
  assert.deepEqual(await files(store.root!), [])
})

it('reads a durable binding without recovering or writing the journal', async t => {
  const {store, root} = await fixture(t)
  const access = await store.create('session-a', spec)
  await store.close()
  const before = await files(root)
  const recovered = new TaskStore(root, {name: 'test', home: join(root, 'home')}, 100)
  t.after(() => recovered.close())
  const result = await recovered.readBinding('session-a')
  assert.deepEqual(result, {kind: 'bound', taskId: access.scope.taskId})
  assert.deepEqual(await files(root), before)
})

it('treats an unreadable or invalid registry as unavailable, never absent', async t => {
  const {store, root} = await fixture(t)
  const registry = join(store.runtime!, 'registry')
  await mkdir(registry, {recursive: true})
  await writeFile(join(registry, `${hash('session-a')}.json`), '{"sessionId":"session-a"}\n')
  assert.deepEqual(await store.readBinding('session-a'), {kind: 'unavailable', message: 'the Session registry is invalid'})
  assert.ok(existsSync(join(root, '.runtime')))
})

it('treats a registry whose task directory is missing as unavailable', async t => {
  const {store} = await fixture(t)
  const taskId = 'task-00000000-0000-0000-0000-000000000001'
  const registry = join(store.runtime!, 'registry')
  await mkdir(registry, {recursive: true})
  await writeFile(join(registry, `${hash('session-b')}.json`), JSON.stringify({
    sessionId: 'session-b', taskId, profileId: store.profileId,
  }))
  assert.deepEqual(await store.readBinding('session-b'), {kind: 'unavailable', message: 'the registered task directory is unavailable'})
})
