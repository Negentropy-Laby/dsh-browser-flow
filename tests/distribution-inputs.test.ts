import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { it } from 'node:test'
import { fileURLToPath } from 'node:url'

const root = dirname(dirname(fileURLToPath(import.meta.url)))

function run(script:string, args:string[] = [], overrides:NodeJS.ProcessEnv = {}) {
  return spawnSync(process.execPath, ['--import',import.meta.resolve('tsx/esm'),join(root, 'scripts', script), ...args], {
    cwd: root,
    env: { ...process.env, DSH_BF_APP_ASAR: '', DSH_BF_SMOKE_ELECTRON: '', DSH_BF_SMOKE_CLI: '', ...overrides },
    encoding: 'utf8', timeout: 10_000,
  })
}

/** Assemble archive bytes only; these synthetic package bodies are never imported as Host code. */
function syntheticArchive(entries:Record<string,string>):Buffer {
  type Node={files?:Record<string,Node>;offset?:string;size?:number}
  const header:Node={files:{}},chunks:Buffer[]=[]
  let offset=0
  for(const [path,content] of Object.entries(entries)){
    const parts=path.split('/'),name=parts.pop()!
    let directory=header
    for(const part of parts){directory.files??={};directory=directory.files[part]??={files:{}}}
    const bytes=Buffer.from(content)
    directory.files??={};directory.files[name]={offset:String(offset),size:bytes.length}
    chunks.push(bytes);offset+=bytes.length
  }
  const serialized=Buffer.from(JSON.stringify(header)),prefix=Buffer.alloc(16)
  prefix.writeUInt32LE(8+serialized.length,4);prefix.writeUInt32LE(serialized.length,12)
  return Buffer.concat([prefix,serialized,...chunks])
}

it('requires an explicit installed archive instead of assuming a machine path', () => {
  const result = run('extract-installed-host.ts')
  assert.equal(result.error, undefined)
  assert.notEqual(result.status, 0)
  assert.match(result.stderr, /Provide an app\.asar path/)
})

it('reads application and Electron identity from the supplied synthetic installation', () => {
  const scratch = mkdtempSync(join(tmpdir(), 'bf-distribution-'))
  try {
    const resources = join(scratch, 'carrier', 'resources')
    mkdirSync(resources, { recursive: true })
    const body = Buffer.from(JSON.stringify({ name: 'synthetic-desktop', version: '0.0.0-test', dshBuildCommit: '0'.repeat(40) }))
    const header = Buffer.from(JSON.stringify({ files: { 'package.json': { offset: '0', size: body.length } } }))
    const prefix = Buffer.alloc(16)
    prefix.writeUInt32LE(8 + header.length, 4)
    prefix.writeUInt32LE(header.length, 12)
    const archive = join(resources, 'app.asar')
    writeFileSync(archive, Buffer.concat([prefix, header, body]))
    writeFileSync(join(scratch, 'carrier', 'version'), '99.1.2\n')
    const output = join(scratch, 'extracted')
    const result = run('extract-installed-host.ts', [archive, output])
    assert.equal(result.error, undefined)
    assert.equal(result.status, 0, result.stderr)
    const identity = JSON.parse(readFileSync(join(output, 'desktop-app-manifest.json'), 'utf8'))
    assert.equal(identity.name, 'synthetic-desktop')
    assert.equal(identity.version, '0.0.0-test')
    assert.equal(identity.electronVersion, '99.1.2')
    assert.ok(identity.missingPackages.includes('@deepseek-ai/dsh-app-boot'))
    assert.match(result.stdout,/extraction is incomplete/)
  } finally {
    rmSync(scratch, { recursive: true, force: true })
  }
})

it('extracts installer dependencies and an available native registry without importing synthetic Host code',()=>{
  const scratch=mkdtempSync(join(tmpdir(),'bf-extraction-closure-'))
  try{
    for(const native of [false,true]){
      const packages:Record<string,{dependencies?:Record<string,string>}>={
        '@deepseek-ai/cordis':{},
        '@deepseek-ai/dsh-tools':{},
        '@deepseek-ai/dsh-app-boot':{dependencies:{'synthetic-installer-dependency':'0.0.0'}},
        'synthetic-installer-dependency':{dependencies:{'synthetic-transitive-dependency':'0.0.0'}},
        'synthetic-transitive-dependency':{},
        ...(native?{'@deepseek-ai/dsh-tool-registry-native':{dependencies:{'synthetic-registry-dependency':'0.0.0'}},'synthetic-registry-dependency':{}}:{}),
      }
      const entries:Record<string,string>={'package.json':JSON.stringify({name:'synthetic-desktop',version:'0.0.0-test'})}
      for(const [name,fields] of Object.entries(packages)){
        entries['dsh/node_modules/'+name+'/package.json']=JSON.stringify({name,version:'0.0.0',...fields})
        entries['dsh/node_modules/'+name+'/lib/index.js']='synthetic extraction bytes for '+name+'; not executable Host exports'
      }
      const archive=join(scratch,native?'newer.asar':'older.asar'),output=join(scratch,native?'newer':'older')
      writeFileSync(archive,syntheticArchive(entries))
      const result=run('extract-installed-host.ts',[archive,output])
      assert.equal(result.status,0,result.stderr)
      const identity=JSON.parse(readFileSync(join(output,'desktop-app-manifest.json'),'utf8'))
      assert.deepEqual(identity.packages,Object.keys(packages).sort())
      assert.deepEqual(identity.missingPackages,[])
      assert.equal(identity.packages.includes('@deepseek-ai/dsh-tool-registry-native'),native)
      for(const name of Object.keys(packages))assert.equal(readFileSync(join(output,'node_modules',name,'lib/index.js'),'utf8'),entries['dsh/node_modules/'+name+'/lib/index.js'])
    }
  }finally{rmSync(scratch,{recursive:true,force:true})}
})

it('requires explicit smoke carrier paths before launching a process', () => {
  const result = run('live-host-smoke.ts')
  assert.equal(result.error, undefined)
  assert.notEqual(result.status, 0)
  assert.match(result.stderr, /Set DSH_BF_SMOKE_ELECTRON and DSH_BF_SMOKE_CLI/)
})

it('rejects relative smoke carrier paths', () => {
  const result = run('live-host-smoke.ts', [], { DSH_BF_SMOKE_ELECTRON: 'relative-electron', DSH_BF_SMOKE_CLI: 'relative-cli' })
  assert.equal(result.error, undefined)
  assert.notEqual(result.status, 0)
  assert.match(result.stderr, /must identify existing absolute carrier paths/)
})
