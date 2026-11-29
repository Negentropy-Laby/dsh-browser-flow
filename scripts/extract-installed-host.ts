/**
 * Extract the installed Host packages needed for the loadability proof.
 *
 * Reads `resources/app.asar` directly (no asar tool required) and copies only
 * the transitive closure of the Host and installer entry packages the proof imports, so the
 * evidence stays small while remaining byte-identical to the installed build.
 *
 * Usage: `node --import tsx/esm scripts/extract-installed-host.ts <app.asar path> [output dir]`
 */

import { existsSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join, normalize, posix, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

import { extractFile, listPackage, statFile } from '@electron/asar'
interface Manifest extends Record<string,unknown> {dependencies?:Record<string,unknown>;peerDependencies?:Record<string,unknown>;optionalDependencies?:Record<string,unknown>;peerDependenciesMeta?:Record<string,unknown>}
const record=(value:unknown):value is Record<string,unknown>=>value!==null&&typeof value==='object'&&!Array.isArray(value)
function required<T>(value:T|undefined):T {if(value===undefined)throw new Error('missing archive entry');return value}
function manifest(value:unknown):Manifest {if(!record(value))throw new Error('invalid package manifest');for(const key of ['dependencies','peerDependencies','optionalDependencies'])if(value[key]!==undefined&&!record(value[key]))throw new Error('invalid manifest dependencies');return value as Manifest}
const root = join(dirname(fileURLToPath(import.meta.url)), '..')

/** Default extraction directory. */
const defaultOut = join(root, '.evidence', 'installed-host')

/** Packages the proof imports directly; their dependencies are followed. */
const ENTRIES = ['@deepseek-ai/cordis', '@deepseek-ai/dsh-tools', '@deepseek-ai/dsh-app-boot']
/** Older tool services own their registry; newer carriers package this plugin separately. */
const OPTIONAL_ENTRIES = ['@deepseek-ai/dsh-tool-registry-native']

/** Index names without reading unrelated or platform-specific payloads. */
export function openAsar(archive:string) {
  const names=new Set(listPackage(archive,{isPack:false}).map(name=>name.replaceAll('\\','/')))
  const read=(name:string)=>names.has(name)?extractFile(archive,normalize(name.slice(1))):undefined
  const directory=(name:string)=>'files' in statFile(archive,normalize(name.slice(1)))
  return {names,read,directory}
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
  const nodeRoot='/dsh/node_modules'
  const locate=(owner:string,dependency:string):string|undefined=>{
    if(!/^(?:@[a-z0-9_-][a-z0-9._-]*\/)?[a-z0-9_-][a-z0-9._-]*$/i.test(dependency))throw new Error('invalid archive dependency name')
    for(let dir=nodeRoot+'/'+owner;dir!=='/';dir=posix.dirname(dir)){
      if(posix.basename(dir)==='node_modules')continue
      const candidate=dir+'/node_modules/'+dependency
      if(archive.names.has(candidate+'/package.json'))return candidate.slice(nodeRoot.length+1)
      if(dir==='/dsh')break
    }
    return undefined
  }
  const seen = new Set<string>()
  const missing = new Set<string>()
  const optionalMissing = new Set<string>()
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
      const resolved=locate(name,dependency)??(legacyAlias?locate(name,'@deepseek-ai/'+dependency):undefined)
      const peer=manifest.peerDependenciesMeta?.[dependency]
      const optional=Object.hasOwn(manifest.optionalDependencies??{},dependency)||(record(peer)&&peer.optional===true&&!Object.hasOwn(manifest.dependencies??{},dependency))
      if(resolved)queue.push(resolved)
      else if(optional)optionalMissing.add(dependency)
      else missing.add(dependency)
    }
  }
  return { packages: [...seen].sort(), missing: [...missing].sort(), optionalMissing:[...optionalMissing].sort() }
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
    for (const path of archive.names) {
      if (!path.startsWith(prefix) || path.slice(prefix.length).split('/').includes('node_modules') || archive.directory(path)) continue
      if(path.slice(1).split('/').some(part=>!part||part==='.'||part==='..'||part.includes(':')))throw new Error('invalid archive member path')
      const bytes=required(archive.read(path))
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
  const out = resolve(process.argv[3] ?? process.env.DSH_BF_INSTALLED_HOST_DIR ?? defaultOut)
  const { packages, missing, optionalMissing } = closure(archive)
  if(missing.length)throw new Error('Missing required Host packages: '+missing.join(', '))
  for(const name of [...ENTRIES,...OPTIONAL_ENTRIES.filter(name=>packages.includes(name))]){
    const entry='/dsh/node_modules/'+name+'/lib/index.js'
    if(!archive.names.has(entry)||archive.directory(entry))throw new Error('Missing installed Host entry: '+entry)
  }
  if(existsSync(out))throw new Error('Select a new extraction directory to preserve existing evidence: '+out)
  mkdirSync(dirname(out),{recursive:true})
  const staging=mkdtempSync(out+'.partial-')
  try{
    const written=extract(archive,packages,staging)
    const app = manifest(JSON.parse(required(archive.read('/package.json')).toString('utf8')))
    writeFileSync(join(staging, 'desktop-app-manifest.json'), `${JSON.stringify({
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
      missingOptionalPackages:optionalMissing,
    }, undefined, 2)}\n`)
    renameSync(staging,out)
    process.stdout.write('installed-host: '+packages.length+' packages, '+written+' files -> '+out+'\n')
  }finally{
    if(existsSync(staging))rmSync(staging,{recursive:true,force:true})
  }
}
