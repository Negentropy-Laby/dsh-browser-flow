/**
 * Extract the installed Host packages needed for the loadability proof.
 *
 * Reads `resources/app.asar` directly (no asar tool required) and copies only
 * the transitive closure of the Host and installer entry packages the proof imports, so the
 * evidence stays small while remaining byte-identical to the installed build.
 *
 * Usage: `node --import tsx/esm scripts/extract-installed-host.ts <app.asar path> [output dir]`
 */

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

interface AsarNode {files?:Record<string,AsarNode>;offset?:string;size?:number}
interface Manifest extends Record<string,unknown> {dependencies?:Record<string,unknown>;peerDependencies?:Record<string,unknown>;optionalDependencies?:Record<string,unknown>}
const record=(value:unknown):value is Record<string,unknown>=>value!==null&&typeof value==='object'&&!Array.isArray(value)
function required<T>(value:T|undefined):T {if(value===undefined)throw new Error('missing archive entry');return value}
function manifest(value:unknown):Manifest {if(!record(value))throw new Error('invalid package manifest');for(const key of ['dependencies','peerDependencies','optionalDependencies'])if(value[key]!==undefined&&!record(value[key]))throw new Error('invalid manifest dependencies');return value as Manifest}
function asarNode(value:unknown):AsarNode {
 if(!record(value))throw new Error('invalid asar header')
 if(value.files!==undefined){if(!record(value.files))throw new Error('invalid asar directory');return {files:Object.fromEntries(Object.entries(value.files).map(([name,child])=>[name,asarNode(child)]))}}
 if(typeof value.offset!=='string'||typeof value.size!=='number'||!Number.isSafeInteger(value.size)||value.size<0)throw new Error('invalid asar file')
 return {offset:value.offset,size:value.size}
}

const root = join(dirname(fileURLToPath(import.meta.url)), '..')

/** Default extraction directory. */
const defaultOut = join(root, '.evidence', 'installed-host')

/** Packages the proof imports directly; their dependencies are followed. */
const ENTRIES = ['@deepseek-ai/cordis', '@deepseek-ai/dsh-tools', '@deepseek-ai/dsh-app-boot']
/** Older tool services own their registry; newer carriers package this plugin separately. */
const OPTIONAL_ENTRIES = ['@deepseek-ai/dsh-tool-registry-native']

/**
 * Read one asar archive into a path → bytes map plus its root header.
 * @param {string} archive - asar file path.
 * @returns {{ files: Map<string, Buffer>, read: (path: string) => Buffer | undefined, header: object }} archive view.
 */
export function openAsar(archive:string) {
  const bytes = readFileSync(archive)
  const headerSize = bytes.readUInt32LE(12)
  const header = asarNode(JSON.parse(bytes.subarray(16, 16 + headerSize).toString('utf8')))
  const dataStart = 8 + bytes.readUInt32LE(4)
  const files = new Map<string,Buffer>()
  const walk = (node:AsarNode, prefix:string):void => {
    if (node.files !== undefined) {
      for (const [name, child] of Object.entries(node.files)) walk(child, `${prefix}/${name}`)
      return
    }
    files.set(prefix, bytes.subarray(dataStart + Number(node.offset), dataStart + Number(node.offset) + (node.size??0)))
  }
  walk(header, '')
  return { files, header, read: (path:string) => files.get(path) }
}

/**
 * Read one package manifest from the archive.
 * @param {ReturnType<typeof openAsar>} archive - archive view.
 * @param {string} packageName - npm package name.
 * @returns {object | undefined} manifest, or undefined when the package is absent.
 */
function manifestOf(archive:ReturnType<typeof openAsar>, packageName:string) {
  const bytes = archive.read(`/dsh/node_modules/${packageName}/package.json`)
  return bytes === undefined ? undefined : manifest(JSON.parse(bytes.toString('utf8')))
}

/**
 * Collect the transitive dependency closure of the entry packages.
 * @param {ReturnType<typeof openAsar>} archive - archive view.
 * @returns {{ packages: string[], missing: string[] }} resolved packages and unresolved names.
 */
export function closure(archive:ReturnType<typeof openAsar>) {
  const seen = new Set<string>()
  const missing = new Set<string>()
  const queue = [...ENTRIES, ...OPTIONAL_ENTRIES.filter(name => manifestOf(archive, name) !== undefined)]
  while (queue.length > 0) {
    const name = queue.shift()!
    if (seen.has(name)) continue
    const manifest = manifestOf(archive, name)
    if (manifest === undefined) { missing.add(name); continue }
    seen.add(name)
    const dependencies = {
      ...manifest.dependencies ?? {},
      ...manifest.peerDependencies ?? {},
      ...manifest.optionalDependencies ?? {},
    }
    for (const dependency of Object.keys(dependencies)) {
      // The installer also imports ordinary npm packages (for example semver).
      // Keep those archive bytes instead of resolving a different local copy.
      const legacyAlias = dependency === 'cosmokit' || dependency === 'schemastery'
      queue.push(legacyAlias && manifestOf(archive, dependency) === undefined ? `@deepseek-ai/${dependency}` : dependency)
    }
  }
  return { packages: [...seen].sort(), missing: [...missing].sort() }
}

/**
 * Write the closure's files under `<out>/node_modules`.
 * @param {ReturnType<typeof openAsar>} archive - archive view.
 * @param {string[]} packages - package names to extract.
 * @param {string} out - extraction directory.
 * @returns {number} number of files written.
 */
export function extract(archive:ReturnType<typeof openAsar>, packages:string[], out:string) {
  let written = 0
  for (const packageName of packages) {
    const prefix = `/dsh/node_modules/${packageName}/`
    for (const [path, bytes] of archive.files) {
      if (!path.startsWith(prefix)) continue
      const target = join(out, 'node_modules', ...path.slice('/dsh/node_modules/'.length).split('/'))
      mkdirSync(dirname(target), { recursive: true })
      writeFileSync(target, bytes)
      written++
    }
  }
  return written
}

if (process.argv[1] !== undefined && fileURLToPath(import.meta.url) === process.argv[1]) {
  const archivePath = process.argv[2] ?? process.env.DSH_BF_APP_ASAR
  if (!archivePath) throw new Error('Provide an app.asar path as the first argument or DSH_BF_APP_ASAR; no installation path is assumed.')
  const archive = openAsar(archivePath)
  const out = process.argv[3] ?? defaultOut
  const { packages, missing } = closure(archive)
  const written = extract(archive, packages, out)
  // Record the application identity the extraction came from, so the proof
  // names the exact installed build rather than a directory path.
  const app = manifest(JSON.parse(required(archive.read('/package.json')).toString('utf8')))
  mkdirSync(out, { recursive: true })
  writeFileSync(join(out, 'desktop-app-manifest.json'), `${JSON.stringify({
    name: app.name,
    version: app.version,
    dshBuildCommit: app.dshBuildCommit,
    dshBuildDirty: app.dshBuildDirty,
    dshDesktopAppId: app.dshDesktopAppId,
    dshDesktopUpdateChannel: app.dshDesktopUpdateChannel,
    source: 'resources/app.asar package.json',
    electronVersion: existsSync(join(dirname(dirname(archivePath)), 'version'))
      ? readFileSync(join(dirname(dirname(archivePath)), 'version'), 'utf8').trim() : null,
    packages,
    missingPackages: missing,
  }, undefined, 2)}\n`)
  process.stdout.write(`installed-host: ${String(packages.length)} packages, ${String(written)} files -> ${out}\n`)
  if (missing.length > 0) process.stdout.write(`installed-host: missing entry or dependency packages; extraction is incomplete: ${missing.join(', ')}\n`)
}
