import assert from 'node:assert/strict'
import {createPackageWithOptions} from '@electron/asar'
import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { it } from 'node:test'
import { fileURLToPath } from 'node:url'

const root = dirname(dirname(fileURLToPath(import.meta.url)))

function run(script:string, args:string[] = [], overrides:NodeJS.ProcessEnv = {}) {
  return spawnSync(process.execPath, ['--import',import.meta.resolve('tsx/esm'),join(root, 'scripts', script), ...args], {
    cwd: root,
    env: { ...process.env, DSH_BF_APP_ASAR: '', DSH_BF_INSTALLED_HOST_DIR: join(tmpdir(),'unused-browser-flow-fixture-output'), DSH_BF_SMOKE_ELECTRON: '', DSH_BF_SMOKE_CLI: '', ...overrides },
    encoding: 'utf8', timeout: 10_000,
  })
}

/** Real archives with synthetic file contents exercise Electron's packed and external entries. */
async function syntheticArchive(archive:string,entries:Record<string,string>){
  const source=mkdtempSync(join(dirname(archive),'source-'))
  for(const [name,body] of Object.entries(entries)){
    const file=join(source,name)
    mkdirSync(dirname(file),{recursive:true})
    writeFileSync(file,body)
  }
  await createPackageWithOptions(source,archive,{unpack:'**/*.node'})
}

it('requires an explicit installed archive instead of assuming a machine path', () => {
  const result = run('extract-installed-host.ts')
  assert.equal(result.error, undefined)
  assert.notEqual(result.status, 0)
  assert.match(result.stderr, /Provide an app\.asar path/)
})

it('reports missing required Host packages without publishing a partial extraction',async()=>{
  const scratch=mkdtempSync(join(tmpdir(),'bf-missing-host-'))
  try{
    const archive=join(scratch,'app.asar'),output=join(scratch,'extracted')
    await syntheticArchive(archive,{'package.json':JSON.stringify({version:'0.2.0'})})
    const result=run('extract-installed-host.ts',[archive,output])
    assert.notEqual(result.status,0)
    assert.match(result.stderr,/Missing required Host packages.*dsh-app-boot/)
    assert.equal(existsSync(output),false)
  }finally{rmSync(scratch,{recursive:true,force:true})}
})

it('extracts installer dependencies and an available native registry without importing synthetic Host code',async()=>{
  const scratch=mkdtempSync(join(tmpdir(),'bf-extraction-closure-'))
  try{
    for(const native of [false,true]){
      const packages:Record<string,{dependencies?:Record<string,string>}>={
        '@deepseek-ai/cordis':{},
        '@deepseek-ai/dsh-tools':{},
        '@deepseek-ai/dsh-app-boot':{dependencies:{'synthetic-installer-dependency':'0.0.0'}},
        'synthetic-installer-dependency':{dependencies:{'synthetic-transitive-dependency':'0.0.0','nested-only':'1'}},
        'synthetic-installer-dependency/node_modules/nested-only':{},
        'synthetic-transitive-dependency':{},
        ...(native?{'@deepseek-ai/dsh-tool-registry-native':{dependencies:{'synthetic-registry-dependency':'0.0.0'}},'synthetic-registry-dependency':{}}:{}),
      }
      const entries:Record<string,string>={'package.json':JSON.stringify({name:'synthetic-desktop',version:'0.0.0-test'})}
      for(const [name,fields] of Object.entries(packages)){
        entries['dsh/node_modules/'+name+'/package.json']=JSON.stringify({name,version:'0.0.0',...fields})
        entries['dsh/node_modules/'+name+'/lib/index.js']='synthetic extraction bytes for '+name+'; not executable Host exports'
      }
      const archive=join(scratch,native?'newer.asar':'older.asar'),output=join(scratch,native?'newer':'older')
      entries['dsh/node_modules/synthetic-transitive-dependency/lib/worker.node']='external fixture bytes'
      entries['dsh/node_modules/@deepseek-ai/dsh-tools/package.json']=JSON.stringify({optionalDependencies:{'optional-platform-peer':'1'}})
      await syntheticArchive(archive,entries)
      assert.ok(existsSync(join(archive+'.unpacked','dsh/node_modules/synthetic-transitive-dependency/lib/worker.node')))
      const result=run('extract-installed-host.ts',[archive,output])
      assert.equal(result.status,0,result.stderr)
      const identity=JSON.parse(readFileSync(join(output,'desktop-app-manifest.json'),'utf8'))
      assert.deepEqual(identity.packages,Object.keys(packages).sort())
      assert.deepEqual(identity.missingPackages,[])
      assert.deepEqual(identity.missingOptionalPackages,['optional-platform-peer'])
      assert.equal(identity.name,'synthetic-desktop')
      assert.equal(identity.version,'0.0.0-test')
      assert.equal(readFileSync(join(output,'node_modules/synthetic-transitive-dependency/lib/worker.node'),'utf8'),'external fixture bytes')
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

it('reclaims the isolated home when the Host exits before publishing a URL',()=>{
  const scratch=mkdtempSync(join(tmpdir(),'bf-startup-failure-'))
  try{
    const cli=join(scratch,'carrier.cjs'),temp=join(scratch,'homes')
    mkdirSync(temp)
    writeFileSync(cli,`
      const fs=require('node:fs'),path=require('node:path')
      if(process.argv.includes('--version'))console.log('0.2.2-rc.5')
      else if(process.argv.includes('add')){
        const dir=path.join(process.env.DSH_HOME,'profiles','web')
        fs.mkdirSync(dir,{recursive:true})
        fs.writeFileSync(path.join(dir,'package.json'),JSON.stringify({dependencies:{'@negentropy/dsh-browser-flow':'link:fixture'},dsh:{profile:{bundles:['@negentropy/dsh-browser-flow']}}}))
      }else process.exitCode=7
    `)
    const result=run('live-host-smoke.ts',[],{DSH_BF_SMOKE_ELECTRON:process.execPath,DSH_BF_SMOKE_CLI:cli,TMPDIR:temp,TMP:temp,TEMP:temp})
    assert.equal(result.error,undefined)
    assert.notEqual(result.status,0)
    assert.match(result.stderr,/Host exited before publishing its URL/)
    assert.deepEqual(readdirSync(temp).filter(name=>name.startsWith('dsh-bf-smoke-')),[])
  }finally{rmSync(scratch,{recursive:true,force:true})}
})

it('refuses an archive missing an executable Host entry even when its manifest exists',async()=>{
  const scratch=mkdtempSync(join(tmpdir(),'bf-missing-entry-'))
  try{
    const archive=join(scratch,'app.asar'),output=join(scratch,'extracted')
    const files:Record<string,string>={'package.json':'{}'}
    for(const name of ['cordis','dsh-tools','dsh-app-boot']){
      const prefix='dsh/node_modules/@deepseek-ai/'+name
      files[prefix+'/package.json']='{}'
      if(name!=='dsh-app-boot')files[prefix+'/lib/index.js']='synthetic'
    }
    await syntheticArchive(archive,files)
    const result=run('extract-installed-host.ts',[archive],{DSH_BF_INSTALLED_HOST_DIR:output})
    assert.notEqual(result.status,0)
    assert.match(result.stderr,/Missing installed Host entry: .*dsh-app-boot/)
    assert.equal(existsSync(output),false)
  }finally{rmSync(scratch,{recursive:true,force:true})}
})
