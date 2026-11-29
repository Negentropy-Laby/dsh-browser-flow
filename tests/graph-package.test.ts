import assert from 'node:assert/strict'
import { it } from 'node:test'
import { spawnSync } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, writeFileSync, rmSync } from 'node:fs'
import { tmpdir, homedir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createHash } from 'node:crypto'
const root=dirname(dirname(fileURLToPath(import.meta.url)))

it('pairs the native artifact with its source identity and removes build-machine paths',()=>{
 const bytes=readFileSync(join(root,'lib/native/win32-x64/browser-flow-graph.exe'))
 const manifest=JSON.parse(readFileSync(join(root,'lib/native/manifest.json'),'utf8'))
 assert.equal(manifest.sha256,createHash('sha256').update(bytes).digest('hex'))
 assert.equal(manifest.goVersion,'go1.26.5');assert.equal(manifest.protocolVersion,2)
 for(const path of [root,homedir()] as const)assert.ok(!bytes.includes(Buffer.from(path)),'native binary contains a build-machine path')
})
it('packs and installs without task data and loads seven tools/seven routes under plain Node',{skip:!process.env.npm_execpath?'run via npm so its CLI is explicitly available':false},()=>{
 const scratch=mkdtempSync(join(tmpdir(),'bf-packed-graph-'))
 try{
  const npm=(args:string[])=>{const result=spawnSync(process.execPath,[process.env.npm_execpath!,...args],{cwd:root,encoding:'utf8',timeout:60000});assert.equal(result.error,undefined);assert.equal(result.status,0,result.stderr);return result.stdout}
  const packed=JSON.parse(npm(['pack','--json','--ignore-scripts','--pack-destination',scratch]))[0]
  assert.ok(packed.files.some((row:{path:string})=>row.path==='lib/host/index.js'))
  assert.ok(packed.files.some((row:{path:string})=>row.path==='lib/native/win32-x64/browser-flow-graph.exe'))
  assert.ok(packed.files.some((row:{path:string})=>row.path==='native/graph-core/GO-LICENSE'))
  for(const name of ['lib/page-programs.d.ts','LICENSE','NOTICE','native/graph-core/extraction.json','docs/workflow.md','docs/local-tasks.md','docs/graph-kernel.md','docs/upgrade-v3.md','docs/upgrade-guide/v0.1.0/simplification/guide.md','docs/upgrade-guide/v0.1.0/task-proposal/guide.md','docs/upgrade-guide/v0.1.0/task-proposal/guide.zh.md'])assert.ok(packed.files.some((row:{path:string})=>row.path===name),name)
  for(const row of packed.files)assert.ok(!/^(src|scripts|tests|tasks|\.cache|\.evidence|docs\/qualification)\//.test(row.path)&&row.path!=='docs/testing.md'&&row.path!=='lib/page-programs.json'&&!/(^|\/)\.env/.test(row.path),row.path)
  writeFileSync(join(scratch,'package.json'),'{"private":true,"type":"module"}\n')
  npm(['install','--prefix',scratch,'--omit=dev','--ignore-scripts','--no-audit','--no-fund',join(scratch,packed.filename)])
  const installed=join(scratch,'node_modules/@negentropy/dsh-browser-flow')
  for(const name of ['src','tasks','docs/qualification','docs/testing.md'])assert.equal(existsSync(join(installed,name)),false,name)
  for(const name of ['typescript','tsx'])assert.equal(existsSync(join(scratch,'node_modules',name)),false,name)
  const programs:Record<string,string>=JSON.parse(readFileSync(join(root,'.cache/fixtures/programs.json'),'utf8'))
  const probe=join(scratch,'probe.mjs')
  writeFileSync(probe,`(${programs.qualifyInstalledPackage})();`+'\n')
  const loaded=spawnSync(process.execPath,[probe],{cwd:scratch,env:{...process.env,NODE_OPTIONS:''},encoding:'utf8',timeout:15000})
  assert.equal(loaded.error,undefined);assert.equal(loaded.status,0,loaded.stderr)
  assert.equal(JSON.parse(loaded.stdout).plainNode,true)
  const consumer=join(scratch,'consumer.ts')
  writeFileSync(consumer,readFileSync(join(root,'tests/fixtures/package-consumer.ts')))
  const checked=spawnSync(process.execPath,[join(root,'node_modules/typescript/bin/tsc'),'--noEmit','--strict','--module','nodenext','--moduleResolution','nodenext','--target','es2022','--lib','es2023','--types','node','--typeRoots',join(root,'node_modules/@types'),consumer],{cwd:scratch,encoding:'utf8',timeout:20000})
  assert.equal(checked.error,undefined);assert.equal(checked.status,0,checked.stdout+checked.stderr)
 }finally{rmSync(scratch,{recursive:true,force:true})}
})
