import {test} from 'node:test'
import assert from 'node:assert/strict'
import {mkdtemp,rm,writeFile,readFile,rename,mkdir} from 'node:fs/promises'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {pageIdentity} from '../src/task-resources.ts'
import {TaskStore} from '../src/task-store.ts'
import {explorationState,currentResources,assertExplorationCapacity,taskAsset} from '../src/task-exploration.ts'
import {graphInput} from '../src/task-projections.ts'
import {resolveConfig} from '../src/config.ts'
import {GraphWorkers} from '../src/graph/worker.ts'
import {graphRuntime,graphBinary} from './helpers/graph-process.ts'
import {expectFailure,expectRecord,expectString} from './helpers/assertions.ts'

async function setup(t:import('node:test').TestContext,criteria:string[]=[],graph=false){
 const root=await mkdtemp(join(tmpdir(),'bf-generic-')),config=resolveConfig(undefined),worker=graph?new GraphWorkers(config,graphBinary):undefined
 if(worker)worker.attach(graphRuntime())
 const store=new TaskStore(root,{name:'test',home:join(root,'home')},1000,worker,config)
 t.after(async()=>{await worker?.close();await store.close();await rm(root,{recursive:true,force:true})})
 let access=await store.create('owner',{goal:'Produce the requested outcome',origins:['https://generic.test'],criteria})
 let counter=0
 const run=(command:Record<string,unknown>,id='r-'+(++counter))=>store.explore(access,command,id,store.openTask(access).events.length)
 const start=async()=>{const made=await run({op:'add_intent',goal_ids:[...explorationState(store.openTask(access)).nodes.values()].filter(n=>n.kind==='goal').map(n=>n.id),summary:'Inspect and establish the requested outcome'});await run({op:'claim_intent'});return (made.ids as string[])[0]}
 const resourceIdentity=(documentToken:string)=>pageIdentity(access.run,{connectionInstanceId:'fixture',connectionGeneration:1,lease:'guest',partition:'test',documentToken},'observation')
 const observe=(status='settled',documentToken='document-a')=>store.asset(access,'page',{resourceIdentity:resourceIdentity(documentToken),contextOnly:false,documentToken,result:{status,items:['A','B']}},'host',{persistOriginal:true})
 const checked=async(ref:string)=>{const r=await run({op:'check_evidence',assertion:{op:'equals',left:{ref,path:['result','status']},right:{value:'settled'}}});return String(r.check_ref)}
 const record=async(ref:string,check:string)=>{const r=await run({op:'record_fact',summary:'Observed the requested outcome',confidence:'observed',evidence_refs:[ref],check_refs:[check],asset_ids:[...currentResources(store.openTask(access)).keys()]});return (r.ids as string[])[0]}
 return {root,store,get access(){return access},set access(a){access=a},run,start,observe,checked,record,worker,config,resourceIdentity}
}

test('new generic task uses generation 3 and preserves original goals and conditions',async t=>{
 const h=await setup(t,['Every item accounted for'])
 const data=h.store.openTask(h.access),state=explorationState(data)
 assert.equal(data.manifest.schemaVersion,3);assert.equal(data.manifest.workflowRef,'exploration')
 assert.equal([...state.nodes.values()].filter(n=>n.kind==='goal').length,2)
 await h.run({op:'set_goals',goals:[{text:'Additional result'}]})
 assert.equal([...explorationState(data).nodes.values()].filter(n=>n.kind==='goal'&&n.data.original).length,2)
 const read=await h.store.queryExploration(h.access,{op:'graph_overview'})
 assert.equal((read.value as any).phase,'planner')
})
test('each new direction must name distinct goals in the same run before the batch is appended',async t=>{
 const h=await setup(t,['Second condition']),data=h.store.openTask(h.access)
 const goalIds=[...explorationState(data).nodes.values()].filter(n=>n.kind==='goal').map(n=>n.id)
 const before=data.events.length
 for(const ids of [undefined,[],[goalIds[0],goalIds[0]],['goal-foreign']]){
   await assert.rejects(h.run({op:'add_intent',intents:[{summary:'Valid',goal_ids:goalIds},{summary:'Invalid',goal_ids:ids}]}),/goal/)
   assert.equal(data.events.length,before)
 }
 const created=await h.run({op:'add_intent',summary:'Inspect both goals',goal_ids:goalIds})
 const node=await h.store.queryExploration(h.access,{op:'node_detail',id:(created.ids as string[])[0]})
 assert.deepEqual((node.value as {goal_ids:string[]}).goal_ids,goalIds)
 h.access=await h.store.revise(h.access,{goal:'Another run'})
 await assert.rejects(h.run({op:'add_intent',summary:'Retired goal',goal_ids:goalIds}),/another task\/run/)
})

test('the generation 2 journal retains its unlinked intent and running phase',async()=>{
 const {validTaskEvent}=await import('../src/task-journal.ts')
 const raw=await readFile(new URL('./fixtures/exploration-v2.jsonl',import.meta.url),'utf8')
 const events=raw.trimEnd().split('\n').map(line=>JSON.parse(line))
 const manifest=events[0].data.manifest
 assert.equal(manifest.schemaVersion,2)
 for(const event of events)assert.ok(validTaskEvent(event.type,event.data,manifest,undefined))
 const data={manifest,events,dir:'',blocked:false,unhealthy:false,state:'active'} satisfies import('../src/task-store.ts').TaskData
 const state=explorationState(data)
 assert.equal(state.phase,'worker')
 assert.equal(state.edges.some(e=>e.relation==='serves_goal'),false)
})

test('one semantic intent contains several durable attempts and requires result writeback',async t=>{
 const h=await setup(t),intent=await h.start()
 for(const action of ['click','select']){const id=await h.store.beginAttempt(h.access,action);await h.store.receipt(h.access,id,'executed')}
 const attempts=h.store.openTask(h.access).events.filter(e=>e.type==='attempt')
 assert.deepEqual(attempts.map(e=>e.data.intentId),[intent,intent])
 await assert.rejects(h.run({op:'add_intent',summary:'Another direction'}),/finish/)
 await assert.rejects(h.run({op:'finish_intent'}),/record/)
 const ref=await h.observe(),check=await h.checked(ref)
 await h.record(ref,check);await h.run({op:'finish_intent'})
 assert.equal(explorationState(h.store.openTask(h.access)).phase,'planner')
 assert.equal(explorationState(h.store.openTask(h.access)).round,1)
})
test('goal proof is Agent-authored, source checked, closes once and blocks future actions',async t=>{
 const h=await setup(t);await h.start();const ref=await h.observe(),check=await h.checked(ref),fact=await h.record(ref,check)
 await h.run({op:'finish_intent'})
 let withdrawn=0
 const goal=[...explorationState(h.store.openTask(h.access)).nodes.values()].find(n=>n.kind==='goal')!
 const version=h.store.openTask(h.access).events.length,cmd={op:'prove_goal',goal_id:goal.id,evidence_id:fact,reason:'The observed values establish the requested result'}
 const done=await h.store.explore(h.access,cmd,'complete',version,c=>{if(c)withdrawn++})
 assert.equal(done.state,'completed');assert.equal(done.proofSource,'agent');assert.equal(withdrawn,1)
 assert.equal(h.store.openTask(h.access).state,'completed')
 const before=h.store.openTask(h.access).events.length
 assert.equal((await h.store.explore(h.access,cmd,'complete',version)).replayed,true)
 assert.equal(h.store.openTask(h.access).events.length,before)
 await assert.rejects(h.store.beginAttempt(h.access,'click'),/ended/)
})
test('inferred facts and context-only assets cannot become business proofs',async t=>{
 const h=await setup(t);await h.start()
 const context=await h.store.asset(h.access,'page',{documentToken:'doc',contextOnly:true})
 await assert.rejects(h.run({op:'check_evidence',assertion:{op:'exists',left:{ref:context,path:[]}}}),/snapshot/)
 await h.run({op:'record_fact',summary:'A possible outcome',confidence:'inferred'})
 await h.run({op:'finish_intent'})
 const state=explorationState(h.store.openTask(h.access)),fact=[...state.nodes.values()].find(n=>n.kind==='fact'&&n.data.confidence==='inferred')!,goal=[...state.nodes.values()].find(n=>n.kind==='goal')!
 await assert.rejects(h.run({op:'prove_goal',goal_id:goal.id,evidence_id:fact.id,reason:'Guess'}),/observed fact/)
 assert.equal(h.store.openTask(h.access).state,'active')
})
test('tampered original invalidates checks and cannot close remaining original condition',async t=>{
 const h=await setup(t,['Second condition']);await h.start();const ref=await h.observe(),check=await h.checked(ref),fact=await h.record(ref,check)
 await h.run({op:'finish_intent'})
 const goals=[...explorationState(h.store.openTask(h.access)).nodes.values()].filter(n=>n.kind==='goal')
 await h.run({op:'prove_goal',goal_id:goals[0].id,evidence_id:fact,reason:'Observed'})
 const data=h.store.openTask(h.access),row=data.events.find(e=>e.data.id===ref)!,original=(row.data.data as any).original
 await writeFile(join(data.dir,original.path),'tampered')
 await assert.rejects(h.run({op:'prove_goal',goal_id:goals[1].id,evidence_id:fact,reason:'Observed'}),/passing/)
 const result=await h.store.queryExploration(h.access,{op:'node_detail',id:goals[0].id})
 assert.equal((result.value as any).evidenceVerification,'unavailable')
 assert.equal(data.state,'active')
})
test('a newer comparable original changes effective goals and graph while retaining historical proof',async t=>{
 const h=await setup(t,['Second condition'],true)
 await h.start()
 const original=await h.observe(),check=await h.checked(original),fact=await h.record(original,check)
 const other=await h.observe('settled','other-document'),otherCheck=await h.checked(other),independent=await h.record(other,otherCheck)
 await h.run({op:'finish_intent'})
 const data=h.store.openTask(h.access),goals=[...explorationState(data).nodes.values()].filter(n=>n.kind==='goal')
 await h.run({op:'prove_goal',goal_id:goals[0].id,evidence_id:fact,reason:'Observed'})
 await h.run({op:'prove_goal',goal_id:goals[0].id,evidence_id:independent,reason:'Independent document'})
 const changed=await h.observe('reversed')
 const current=async()=>JSON.parse(expectString(expectRecord(await h.store.detail(h.access,goals[0].id,0,6000)).text))
 assert.equal((await current()).state,'met')
 const diagnostic=JSON.parse(expectString(expectRecord(await h.store.detail(h.access,check,0,6000)).text)).data.freshness
 assert.equal(diagnostic.status,'conflict')
 assert.deepEqual(diagnostic.compared,[{original,latest:changed}])
 await h.observe('reversed','other-document')
 const length=data.events.length,goal=await current()
 assert.equal(goal.state,'open');assert.equal(goal.recordedState,'met')
 const graph=JSON.parse(expectString(expectRecord(await h.store.detail(h.access,'graph:exploration',0,50000)).text))
 assert.equal(graph.nodes.find((n:{id:string})=>n.id===goal.id).data.state,'open')
 const view=await h.store.view(h.access,1800)
 assert.equal(view.active_context.goalFocus?.total,2)
 assert.ok(view.active_context.goalFocus?.items.some(item=>item.id===goal.id))
 assert.ok(JSON.stringify(view).length<=1800)
 assert.equal(data.events.length,length)
 await h.store.close()
 const restored=new TaskStore(h.root,{name:'test',home:join(h.root,'home')},1000)
 t.after(()=>restored.close())
 const access=await restored.forSession('owner')
 assert.equal(JSON.parse(expectString(expectRecord(await restored.detail(access,goal.id,0,6000)).text)).state,'open')
 assert.equal(restored.openTask(access).events.length,length)
})

test('long history leaves the oldest unresolved goal and its direction discoverable without Go',async t=>{
 const h=await setup(t),intent=await h.start()
 const data=h.store.openTask(h.access),goal=[...explorationState(data).nodes.values()].find(n=>n.kind==='goal')!
 await h.run({op:'record_fact',summary:'Found alternative',confidence:'inferred'})
 await h.run({op:'finish_intent'})
 for(let i=0;i<12;i++)await h.run({op:'add_hint',text:'Unrelated note '+i+'x'.repeat(500)})
 const view=await h.store.view(h.access,1800)
 const focus=view.active_context.goalFocus!
 assert.equal(focus.items[0]?.id,goal.id)
 assert.ok(focus.items[0].directions.includes(intent))
 assert.ok(focus.items[0].evidence.length)
 assert.equal(view.active_context.graph.status,'unavailable')
 assert.ok(JSON.stringify(view).length<=1800)
})

test('unidentified snapshots cannot certify a current generation 3 goal',async t=>{
 const h=await setup(t);await h.start()
 const id=await h.store.asset(h.access,'page',{result:{status:'settled'}},'host',{persistOriginal:true})
 const check=await h.run({op:'check_evidence',assertion:{op:'exists',left:{ref:id,path:['result']}}})
 assert.equal(check.status,'unavailable')
 await assert.rejects(h.record(id,String(check.check_ref)),/failed|unavailable/)
})

test('cross-run originals and stale command versions are rejected',async t=>{
 const h=await setup(t);await h.start();const ref=await h.observe(),old=h.access
 h.access=await h.store.revise(h.access,{goal:'Revised result'})
 await assert.rejects(h.store.explore(h.access,{op:'add_hint',text:'stale'},'stale',1),/task changed/)
 await assert.rejects(h.run({op:'check_evidence',assertion:{op:'exists',left:{ref,path:[]}}}),/snapshot/)
 await assert.rejects(h.store.explore(old,{op:'add_hint',text:'old'},'old',1),/no longer current/)
})
test('unknown write blocks bookkeeping completion without disabling owned reads',async t=>{
 const h=await setup(t);await h.start();const attempt=await h.store.beginAttempt(h.access,'click');await h.store.receipt(h.access,attempt,'unknown_outcome')
 await assert.rejects(h.run({op:'finish_intent',state:'blocked',reason:'Uncertain write'}),/unknown write/)
 assert.equal((await h.store.queryExploration(h.access,{op:'graph_overview'})).contextVersion,h.store.openTask(h.access).events.length)
})
test('generation 3 recovery preserves phase, facts and source checks without replay',async t=>{
 const h=await setup(t);await h.start();const ref=await h.observe(),check=await h.checked(ref);await h.record(ref,check)
 const before=await readFile(join(h.store.openTask(h.access).dir,'basic_law_index/events.jsonl'))
 await h.store.close()
 const recovered=new TaskStore(h.root,{name:'test',home:join(h.root,'home')},1000);t.after(()=>recovered.close())
 const access=await recovered.forSession('owner'),data=recovered.openTask(access)
 assert.equal(data.readOnly,false);assert.equal(explorationState(data).phase,'worker')
 assert.equal(recovered.checkPassed(data,check,[ref]),true)
 assert.deepEqual(await readFile(join(data.dir,'basic_law_index/events.jsonl')),before)
})
test('kernel v6 projects semantic intent, separate attempts, facts and bidirectional resource anchors',async t=>{
 const h=await setup(t,[],true);await h.start();const ref=await h.observe(),check=await h.checked(ref);await h.record(ref,check)
 const id=await h.store.beginAttempt(h.access,'click');await h.store.receipt(h.access,id,'executed')
 const input=graphInput(h.store.openTask(h.access),h.config)
 assert.equal(input.exploration,true)
 const view=await h.store.view(h.access,50000)
 assert.equal(view.active_context.graph.status,'ready')
 const detail=JSON.parse((await h.store.detail(h.access,'graph:exploration',0,100000) as any).text)
 assert.equal(detail.nodes.filter((n:any)=>n.kind==='intent').length,1)
 assert.equal(detail.nodes.filter((n:any)=>n.kind==='attempt').length,1)
 assert.ok(detail.nodes.some((n:any)=>n.kind==='fact'))
 assert.ok(detail.anchors.some((e:any)=>e.from===ref||e.to===ref))
})

test('a failed assertion is reported explicitly and cannot be attached as a passing proof',async t=>{
 const h=await setup(t);await h.start();const ref=await h.observe()
 const check=await h.run({op:'check_evidence',assertion:{op:'equals',left:{ref,path:['result','status']},right:{value:'different'}}})
 assert.equal(check.status,'failed');assert.equal(check.ruleSource,'agent')
 await assert.rejects(h.record(ref,String(check.check_ref)),/failed/)
})
test('mandatory earlier goal evidence is rechecked before the final completion',async t=>{
 const h=await setup(t,['Another result']);await h.start()
 const first=await h.observe(),firstCheck=await h.checked(first),firstFact=await h.record(first,firstCheck)
 const second=await h.observe(),secondCheck=await h.checked(second),secondFact=await h.record(second,secondCheck)
 await h.run({op:'finish_intent'})
 const goals=[...explorationState(h.store.openTask(h.access)).nodes.values()].filter(n=>n.kind==='goal')
 await h.run({op:'prove_goal',goal_id:goals[0].id,evidence_id:firstFact,reason:'First result'})
 const data=h.store.openTask(h.access),row=data.events.find(e=>e.data.id===first)!
 await writeFile(join(data.dir,(row.data.data as any).original.path),'changed')
 const partial=await h.run({op:'prove_goal',goal_id:goals[1].id,evidence_id:secondFact,reason:'Second result'})
 assert.notEqual(partial.state,'completed')
 assert.equal(data.state,'active')
})
test('task completion withdraws control before a real journal failure and never returns success',async t=>{
 const h=await setup(t);await h.start();const ref=await h.observe(),check=await h.checked(ref),fact=await h.record(ref,check)
 await h.run({op:'finish_intent'})
 const data=h.store.openTask(h.access),goal=[...explorationState(data).nodes.values()].find(n=>n.kind==='goal')!,path=join(data.dir,'basic_law_index/events.jsonl')
 await rename(path,path+'.preserved');await mkdir(path)
 let revoked=false
 await assert.rejects(h.store.explore(h.access,{op:'prove_goal',goal_id:goal.id,evidence_id:fact,reason:'Observed result'},'complete-failure',data.events.length,c=>{if(c)revoked=true}),/could not be synchronized/)
 assert.equal(revoked,true);assert.notEqual(data.state,'completed');assert.equal(data.blocked,true)
})
test('fact list cursors retain batch members and reject changed projections',async t=>{
 const h=await setup(t);await h.start()
 await h.run({op:'record_fact',facts:[{summary:'First inference',confidence:'inferred'},{summary:'Second inference',confidence:'inferred'}]})
 const first=await h.store.queryExploration(h.access,{op:'list_facts',limit:1}),a=first.value as any
 const second=await h.store.queryExploration(h.access,{op:'list_facts',limit:1,before:a.next_before,projectionId:first.projectionId}),b=second.value as any
 assert.notEqual(a.items[0].id,b.items[0].id)
 await h.run({op:'add_hint',text:'New information'})
 await assert.rejects(h.store.queryExploration(h.access,{op:'list_facts',limit:1,before:b.next_before,projectionId:first.projectionId}),/projection changed/)
})
test('new exploration tasks reject empty goals, empty conditions and unknown workflows',async t=>{
 const h=await setup(t)
 for(const spec of [{goal:' '},{goal:'Valid',criteria:[' ']},{goal:'Valid',workflowRef:'unrecognized'}])await assert.rejects(h.store.create('empty-'+JSON.stringify(spec),{origins:['https://generic.test'],...spec}),/blank|choose/)
})

test('every semantic overview and query is lossless JSON for the actual Host tool runtime',async t=>{
 const h=await setup(t),data=h.store.openTask(h.access)
 const lossless=(value:unknown)=>assert.deepEqual(value,JSON.parse(JSON.stringify(value)))
 const {taskView}=await import('../src/task-projections.ts')
 lossless(taskView(data,8000,undefined,'not_requested',true))
 for(const op of ['graph_overview','list_goals','list_facts','list_assets'])lossless(await h.store.queryExploration(h.access,{op}))
 await h.start();const ref=await h.observe(),check=await h.checked(ref),fact=await h.record(ref,check)
 for(const op of ['graph_overview','list_goals','list_facts','list_assets'])lossless(await h.store.queryExploration(h.access,{op}))
 lossless(await h.store.queryExploration(h.access,{op:'node_detail',id:fact},200))
 const {explorationOverview}=await import('../src/task-exploration.ts');lossless(explorationOverview(data))
 const {taskHost}=await import('./helpers/task-host.ts'),host=await taskHost(t)
 await host.task('a',{goal:'Generic JSON contract',origins:['https://a.example']})
 lossless(await host.tool('a','browser_observe',{view:'task'}))
})

test('exact snapshot anchors participate in resource neighbors and exploration coverage without duplicate asset_ids',async t=>{
 const h=await setup(t);await h.start();const ref=await h.observe(),check=await h.checked(ref)
 const fact=await h.run({op:'record_fact',summary:'Observed result from its exact original',confidence:'observed',evidence_refs:[ref],check_refs:[check]})
 const resource=[...currentResources(h.store.openTask(h.access)).values()][0]
 const neighbors=await h.store.queryExploration(h.access,{op:'asset_neighbors',id:resource.id})
 assert.ok((neighbors.value as {nodes:{id:string}[]}).nodes.some(n=>n.id===(fact.ids as string[])[0]))
 const assets=await h.store.queryExploration(h.access,{op:'list_assets'}),evidence=(assets.value as {items:{id:string;kind:string}[]}).items.find(n=>n.kind==='evidence')
 assert.ok(evidence,'the existing evidence resources are also discoverable through ARTEX asset queries')
 const proofNeighbors=await h.store.queryExploration(h.access,{op:'asset_neighbors',id:evidence.id})
 assert.ok((proofNeighbors.value as {nodes:{id:string}[]}).nodes.some(n=>n.id===(fact.ids as string[])[0]))
 const overview=await h.store.queryExploration(h.access,{op:'graph_overview'})
 assert.deepEqual((overview.value as {assetCoverage:{denominator:number;tested:number}}).assetCoverage.tested,1)
 assert.equal((overview.value as {assetCoverage:{denominator:number}}).assetCoverage.denominator,1,'checks and evidence stay outside exploration coverage')
})

for(const terminal of ['completed','cancelled','handed_off'])test(`generation 3 ${terminal} cannot be revised or overwritten, including after recovery`,async t=>{
 const h=await setup(t)
 if(terminal==='completed'){
  await h.start();const ref=await h.observe(),check=await h.checked(ref),fact=await h.record(ref,check);await h.run({op:'finish_intent'})
  const goal=[...explorationState(h.store.openTask(h.access)).nodes.values()].find(n=>n.kind==='goal')!
  await h.run({op:'prove_goal',goal_id:goal.id,evidence_id:fact,reason:'Observed result'})
 }else await h.store.end(h.access,terminal)
 const data=h.store.openTask(h.access),count=data.events.length
 await assert.rejects(h.store.revise(h.access,{goal:'Another result'}),{code:'task_write_blocked'})
 await h.store.end(h.access,'cancelled');await h.store.end(h.access,'handed_off')
 assert.equal(data.state,terminal);assert.equal(data.events.length,count)
 await assert.rejects(h.store.beginAttempt(h.access,'click'),{code:'task_write_blocked'})
 await assert.rejects(h.run({op:'add_hint',text:'New write'}),{code:'task_write_blocked'})
 await h.store.close()
 const restored=new TaskStore(h.root,{name:'test',home:join(h.root,'home')},1000);t.after(()=>restored.close())
 const access=await restored.forSession('owner')
 assert.equal(restored.openTask(access).state,terminal)
 await assert.rejects(restored.revise(access,{newRun:true}),{code:'task_write_blocked'})
})
test('cancellation permits only settlement of the already registered pending attempt',async t=>{
 const h=await setup(t);await h.start();const id=await h.store.beginAttempt(h.access,'click')
 await h.store.end(h.access,'cancelled');await h.store.receipt(h.access,id,'unknown_outcome')
 const data=h.store.openTask(h.access)
 assert.equal(data.state,'cancelled');assert.equal(data.pendingWrite,undefined);assert.equal(data.blocked,true)
 await assert.rejects(h.store.receipt(h.access,id,'executed'),{code:'invalid_request'})
})
test('recovery retains a terminal prefix and diagnoses a hash-valid resurrection without rewriting bytes',async t=>{
 const h=await setup(t);await h.store.end(h.access,'cancelled')
 const data=h.store.openTask(h.access),last=data.events.at(-1)!,path=join(data.dir,'basic_law_index/events.jsonl')
 const {createHash,randomUUID}=await import('node:crypto')
 const unsigned={schemaVersion:data.manifest.schemaVersion,seq:last.seq+1,prev:last.hash,type:'revise',data:{manifest:{...data.manifest,scope:{...data.manifest.scope,scopeRevision:2},runId:'run-'+randomUUID()}}}
 const bytes=Buffer.concat([await readFile(path),Buffer.from(JSON.stringify({...unsigned,hash:createHash('sha256').update(JSON.stringify(unsigned)).digest('hex')})+'\n')])
 await writeFile(path,bytes);await h.store.close()
 const restored=new TaskStore(h.root,{name:'test',home:join(h.root,'home')},1000);t.after(()=>restored.close())
 const access=await restored.forSession('owner'),recovered=restored.openTask(access)
 assert.equal(recovered.state,'cancelled');assert.equal(recovered.unhealthy,true)
 assert.match(recovered.storageIssue!,new RegExp(`seq=${last.seq+1}$`));assert.deepEqual(await readFile(path),bytes)
})
test('normal tools replay a lost completion acknowledgement without reacquiring control or writing',async t=>{
 const {taskHost}=await import('./helpers/task-host.ts'),h=await taskHost(t)
 await h.task('a',{goal:'Synthetic requested result',origins:['https://a.example']});await h.bind('a')
 const store=h.service.tasks,access=await store.forSession('session-a'),data=store.openTask(access)
 let request=0
 const run=async(explore:Record<string,unknown>)=>{
  const result=await h.tool('a','browser_act',{action:'explore',explore,requestId:'request-'+(++request),expectedVersion:data.events.length}) as any
  assert.equal(result.ok,true,JSON.stringify(result));return result.value
 }
 await run({op:'add_intent',goal_ids:[[...explorationState(data).nodes.values()].find(n=>n.kind==='goal')!.id],summary:'Inspect result'});await run({op:'claim_intent'})
 const ref=await store.asset(access,'page',{resourceIdentity:pageIdentity(access.run,{connectionInstanceId:'fixture',connectionGeneration:1,lease:'guest',partition:'test',documentToken:'test'},'observation'),contextOnly:false,result:'ok'},'host',{persistOriginal:true})
 const check=await run({op:'check_evidence',assertion:{op:'equals',left:{ref,path:['result']},right:{value:'ok'}}})
 const fact=await run({op:'record_fact',summary:'Observed result',confidence:'observed',evidence_refs:[ref],check_refs:[check.check_ref]})
 await run({op:'finish_intent'})
 const goal=[...explorationState(data).nodes.values()].find(n=>n.kind==='goal')!
 const args={action:'explore',explore:{op:'prove_goal',goal_id:goal.id,evidence_id:fact.ids[0],reason:'Observed result'},requestId:'completion',expectedVersion:data.events.length}
 assert.equal((await h.tool('a','browser_act',args) as any).value.state,'completed')
 const count=data.events.length
 for(let retry=0;retry<2;retry++)assert.equal((await h.tool('a','browser_act',args) as any).value.replayed,true)
 assert.equal(data.events.length,count);assert.equal(h.service.state.leaseCountForSession('session-a'),0)
 assert.equal((await h.tool('a','browser_act',{...args,expectedVersion:args.expectedVersion+1}) as any).error.code,'invalid_request')
 assert.equal((await h.tool('a','browser_act',{...args,requestId:'new'}) as any).error.code,'task_write_blocked')
 assert.equal((await h.tool('b','browser_act',args) as any).ok,false)
 const binding={instanceId:'panel-a',connectionGeneration:1,sessionId:'session-a'}
 assert.equal((await h.post('task',{...binding,taskOperation:'revise',spec:{goal:'New'}})).body.error.code,'task_write_blocked')
 assert.equal((await h.post('task',{...binding,taskOperation:'cancel'})).body.value.state,'completed')
 assert.equal(expectFailure(h.bind('a')).code,'task_write_blocked')
 assert.equal(data.events.length,count)
})

for(const count of [32,33,64])test(`${count} original sources support check, fact and final goal proof`,async t=>{
 const h=await setup(t);await h.start();const refs:string[]=[]
 for(let i=0;i<count;i++)refs.push(await h.observe())
 const checks=[]
 for(let i=0;i<count;i+=2)checks.push({op:'equals',left:{ref:refs[i],path:['result','status']},right:i+1<count?{ref:refs[i+1],path:['result','status']}:{value:'settled'}})
 const check=await h.run({op:'check_evidence',assertion:{op:'all',checks}})
 assert.equal(check.status,'passed')
 const fact=await h.run({op:'record_fact',summary:'All sources agree',confidence:'observed',evidence_refs:refs,check_refs:[check.check_ref]})
 await h.run({op:'finish_intent'})
 const goal=[...explorationState(h.store.openTask(h.access)).nodes.values()].find(n=>n.kind==='goal')!
 assert.equal((await h.run({op:'prove_goal',goal_id:goal.id,evidence_id:(fact.ids as string[])[0],reason:'Checked all sources'})).state,'completed')
})
test('batch edge and expanded payload limits reject atomically before evidence IO',async t=>{
 const h=await setup(t);await h.start();const refs:string[]=[]
 for(let i=0;i<29;i++)refs.push(await h.observe('settled','document-'+i))
 const data=h.store.openTask(h.access),anchors=[...currentResources(data).keys()]
 let reads=0;const refresh=h.store.refreshEvidence.bind(h.store)
 h.store.refreshEvidence=async(...args)=>{reads++;return refresh(...args)}
 const before=await readFile(join(data.dir,'basic_law_index/events.jsonl'))
 const fact={summary:'Observed',confidence:'observed',evidence_refs:refs,check_refs:refs,asset_ids:anchors}
 await assert.rejects(h.run({op:'record_fact',facts:[fact,fact,fact]}),/264 edges; maximum 256; split/)
 const large={summary:'s'.repeat(2000),detail:'d'.repeat(8000),evidence:'e'.repeat(2000),confidence:'observed',evidence_refs:refs.slice(0,4),asset_ids:[anchors[0]]}
 await assert.rejects(h.run({op:'record_fact',facts:Array(8).fill(large)}),/exploration event has .* maximum 200000; split/)
 assert.equal(reads,0);assert.deepEqual(await readFile(join(data.dir,'basic_law_index/events.jsonl')),before)
})
test('aggregate edge and payload capacities include the entire serialized event',()=>{
 const changes={nodes:[],edges:Array(256).fill({id:'e',from:'a',to:'b',relation:'yields'}),updates:[],round:false,completed:false}
 assert.doesNotThrow(()=>assertExplorationCapacity({changes}))
 assert.throws(()=>assertExplorationCapacity({changes:{...changes,edges:[...changes.edges,changes.edges[0]]}}),/257 edges/)
 const row={changes:{...changes,edges:[]},padding:''};row.padding='x'.repeat(200000-JSON.stringify(row).length)
 assert.doesNotThrow(()=>assertExplorationCapacity(row))
 assert.throws(()=>assertExplorationCapacity({...row,padding:row.padding+'x'}),/200001 characters/)
})

test('semantic append and recovery reject missing and foreign endpoints at the valid prefix',async t=>{
 const h=await setup(t),old=await h.observe();h.access=await h.store.revise(h.access,{newRun:true});await h.start()
 const data=h.store.openTask(h.access),intent=explorationState(data).currentIntent!,base={requestId:'bad',expectedVersion:data.events.length,command:{op:'add_hint',text:'hint'},changes:{nodes:[],edges:[],updates:[],round:false,completed:false},result:{},run:h.access.run}
 const path=join(data.dir,'basic_law_index/events.jsonl'),before=await readFile(path)
 for(const endpoint of ['asset-missing',old,'missing-node'])for(const reverse of [false,true]){
  const payload={...base,changes:{...base.changes,edges:[{id:'edge-bad',from:reverse?endpoint:intent.id,to:reverse?intent.id:endpoint,relation:'observed_on'}]}}
  await assert.rejects(h.store.append(h.access,'exploration',payload),/endpoint/)
 }
 assert.deepEqual(await readFile(path),before)
 const {createHash}=await import('node:crypto'),last=data.events.at(-1)!
 const unsigned={schemaVersion:data.manifest.schemaVersion,seq:last.seq+1,prev:last.hash,type:'exploration',data:{...base,changes:{...base.changes,edges:[{id:'bad',from:intent.id,to:'asset-missing',relation:'yields'}]}}}
 const bytes=Buffer.concat([before,Buffer.from(JSON.stringify({...unsigned,hash:createHash('sha256').update(JSON.stringify(unsigned)).digest('hex')})+'\n')]);await writeFile(path,bytes);await h.store.close()
 const restored=new TaskStore(h.root,{name:'test',home:join(h.root,'home')},1000);t.after(()=>restored.close())
 const recovered=restored.openTask(await restored.forSession('owner'))
 assert.equal(recovered.events.length,last.seq);assert.equal(recovered.unhealthy,true);assert.match(recovered.storageIssue!,/seq=/)
 assert.deepEqual(await readFile(path),bytes)
})

test('origin is separately addressable and fact counts agree before and after recording',async t=>{
 const h=await setup(t),overview=await h.store.queryExploration(h.access,{op:'graph_overview'}) as any
 const facts=await h.store.queryExploration(h.access,{op:'list_facts'}) as any
 assert.equal(overview.value.facts_total,0);assert.equal(facts.value.total,0)
 assert.equal((JSON.parse((await h.store.detail(h.access,overview.value.originRef,0,8000) as any).text)).state,'origin')
 await h.start();await h.run({op:'record_fact',summary:'Potential method',confidence:'inferred'})
 assert.equal((await h.store.queryExploration(h.access,{op:'list_facts'}) as any).value.total,1)
 assert.equal((await h.store.queryExploration(h.access,{op:'graph_overview'}) as any).value.facts_total,1)
})
test('truncated semantic query preserves context and supplies a complete projection-bound continuation',async t=>{
 const h=await setup(t);await h.start()
 const r=await h.run({op:'record_fact',summary:'Summary retained',detail:'中文😀'.repeat(1200),confidence:'inferred'}),id=(r.ids as string[])[0]
 const query=await h.store.queryExploration(h.access,{op:'node_detail',id},1200) as any
 assert.equal(query.value.truncated,true);assert.equal(query.value.data.confidence,'inferred');assert.equal(query.value.data.summary,'Summary retained')
 assert.equal(query.value.relationCount,1);assert.equal(query.value.relations[0].relation,'yields')
 let text='',offset=query.value.continuation.offset,complete=false
 while(!complete){const part=await h.store.detail(h.access,id,offset,600,query.value.continuation.projectionId) as any;text+=part.text;offset+=part.text.length;complete=part.complete}
 assert.equal(JSON.parse(text).data.detail,'中文😀'.repeat(1200));assert.equal(JSON.parse(text).relations.length,1)
 await h.run({op:'add_hint',text:'Changed input'})
 await assert.rejects(h.store.detail(h.access,id,offset,600,query.value.continuation.projectionId),/changed/)
})
test('all goal readers report the same proof validity and ordinary edges cannot add authority',async t=>{
 const h=await setup(t,['Another goal']);await h.start();const ref=await h.observe(),check=await h.checked(ref),fact=await h.record(ref,check)
 await h.run({op:'finish_intent'});const data=h.store.openTask(h.access),goal=[...explorationState(data).nodes.values()].find(n=>n.kind==='goal')!
 await h.run({op:'prove_goal',goal_id:goal.id,evidence_id:fact,reason:'Observed'})
 for(const expected of ['host_checked','unavailable']){
  const overview=(await h.store.queryExploration(h.access,{op:'graph_overview'}) as any).value.goals.find((n:any)=>n.id===goal.id)
  const detail=(await h.store.queryExploration(h.access,{op:'node_detail',id:goal.id}) as any).value
  const refDetail=JSON.parse((await h.store.detail(h.access,goal.id,0,8000) as any).text)
  for(const value of [overview,detail,refDetail])assert.equal(value.evidenceVerification,expected)
  if(expected==='host_checked'){
   const row=data.events.find(e=>e.data.id===ref)!;await writeFile(join(data.dir,(row.data.data as any).original.path),'changed')
   await h.store.relate(h.access,fact,goal.id,'proves')
  }
 }
})
test('page originals require an explicit Host option and context snapshots never persist originals',async t=>{
 const h=await setup(t),ref=await h.store.asset(h.access,'page',{contextOnly:false,result:'unregistered'})
 await assert.rejects(h.checked(ref),/original snapshot/)
 await assert.rejects(h.store.asset(h.access,'page',{contextOnly:true},'host',{persistOriginal:true}),/ordinary page observation/)
})

test('derived indices apply only appended rows, agree with fresh replay and expose immutable values',async t=>{
 const h=await setup(t);await h.start();const ref=await h.observe();await h.run({op:'record_fact',summary:'Observed',confidence:'observed',evidence_refs:[ref]})
 const data=h.store.openTask(h.access),snapshot=(d:typeof data)=>({nodes:[...explorationState(d).nodes],edges:explorationState(d).edges,resources:[...currentResources(d)]})
 const expected=snapshot({...data,derivedIndex:undefined});assert.deepEqual(snapshot(data),expected)
 let rows=0;data.events=new Proxy(data.events,{get(target,key,receiver){if(typeof key==='string'&&/^\d+$/.test(key))rows++;return Reflect.get(target,key,receiver)}})
 for(let i=0;i<20;i++){explorationState(data);currentResources(data);assert.equal(taskAsset(data,ref,true)?.data.id,ref)}
 assert.equal(rows,60,'one prefix-tail check per lookup, no full replay')
 const state=explorationState(data),fact=[...state.nodes.values()].find(n=>n.data.summary==='Observed')!
 assert.throws(()=>{fact.data.summary='changed'},TypeError)
 assert.throws(()=>{(state.nodes as Map<string,unknown>).set('fake',{})},TypeError)
 assert.throws(()=>{(currentResources(data).values().next().value!.snapshots as string[]).push('fake')},TypeError)
 assert.throws(()=>{taskAsset(data,ref)!.data.id='fake'},TypeError)
 await h.run({op:'add_hint',text:'New information'});assert.deepEqual(snapshot(data),snapshot({...data,derivedIndex:undefined}))
 const prior=data.derivedIndex;data.events=data.events.map((e,i)=>i===data.events.length-1?{...e,hash:e.hash+'changed'}:e)
 snapshot(data);assert.notEqual(data.derivedIndex,prior,'changed accepted prefix invalidates the index')
})
test('check_evidence reads a new source three times, parses once and reuses only derived assertions',async t=>{
 const h=await setup(t);await h.start();const ref=await h.observe(),data=h.store.openTask(h.access),path=(taskAsset(data,ref)!.data.data as any).original.path
 let reads=0,parses=0;const read=h.store.readArtifact.bind(h.store),parse=(h.store as any).parseSource.bind(h.store)
 h.store.readArtifact=async(...args)=>{if(args[1].path===path)reads++;return read(...args)}
 ;(h.store as any).parseSource=(...args:unknown[])=>{parses++;return parse(...args)}
 const check=await h.checked(ref);assert.equal(reads,3);assert.equal(parses,1)
 await h.store.refreshEvidence(h.access);assert.equal(reads,5);assert.equal(h.store.checkPassed(data,check,[ref]),true);assert.equal(parses,1)
 await h.store.refreshEvidence(h.access);assert.equal(h.store.checkPassed(data,check,[ref]),true);assert.equal(parses,1)
 await writeFile(join(data.dir,path),'changed');await h.store.refreshEvidence(h.access);assert.equal(h.store.checkPassed(data,check,[ref]),false)
})
test('file pagination reuses parsing and serialization but rechecks content on every page',async t=>{
 const h=await setup(t),data=h.store.openTask(h.access),path=join(data.dir,'evidence',h.access.run.runId,'selected.json')
 await h.store.writeNew(path,{rows:Array(60).fill('中文😀')})
 const original=await h.store.artifact(h.access,path,'selected'),id=await h.store.asset(h.access,'file',{format:'json',original})
 let parses=0,reads=0;const parse=(h.store as any).parseSource.bind(h.store),read=h.store.readArtifact.bind(h.store)
 ;(h.store as any).parseSource=(...args:unknown[])=>{parses++;return parse(...args)}
 h.store.readArtifact=async(...args)=>{reads++;return read(...args)}
 let offset=0,text='',projectionId:string|undefined,pages=0
 for(;;){const part=await h.store.fileView(h.access,id,offset,100,projectionId) as any;pages++;text+=part.text;offset+=part.text.length;projectionId=part.projectionId;if(part.complete)break}
 assert.equal(JSON.parse(text).rows.length,60);assert.equal(parses,1);assert.equal(reads,pages*2)
 await writeFile(path,'{}');await assert.rejects(h.store.fileView(h.access,id,0,100,projectionId),/mismatch/)
})

test('a table snapshot leaves whole-document evidence current until a comparable observation changes',async t=>{
 const h=await setup(t)
 const original=await h.observe(),check=await h.checked(original)
 await h.store.asset(h.access,'page',{resourceIdentity:h.resourceIdentity('document-a'),observationScope:{view:'table',target:'element-a'},documentToken:'document-a',tables:[]},'host',{persistOriginal:true})
 await h.store.refreshEvidence(h.access)
 assert.equal(h.store.checkPassed(h.store.openTask(h.access),check,[original]),true)
 await h.observe('changed')
 const result=await h.run({op:'check_evidence',assertion:{op:'equals',left:{ref:original,path:['result','status']},right:{value:'settled'}}})
 assert.equal(expectRecord(result.evaluation).passed,true)
 assert.equal(result.freshness,'conflict')
 assert.equal(result.status,'failed')
})

test('minimum task view preserves an outstanding file attempt and long human wait',async t=>{
 const h=await setup(t,['a'.repeat(180)])
 await h.store.declareWait(h.access,{kind:'file_input',reason:'r'.repeat(240),resumeCondition:'s'.repeat(240)})
 const attempt=await h.store.beginAttempt(h.access,'prepare_file')
 const view=await h.store.view(h.access,1800)
 assert.ok(JSON.stringify(view).length<=1800)
 assert.equal(view.active_context.waiting?.kind,'file_input')
 assert.ok(view.active_context.pendingAttempts.includes(attempt))
})

test('withholding completion names the stale goal and replays the same result',async t=>{
 const h=await setup(t,['Second goal'])
 await h.start()
 const a=await h.observe(),aFact=await h.record(a,await h.checked(a))
 const b=await h.observe('settled','independent'),bFact=await h.record(b,await h.checked(b))
 await h.run({op:'finish_intent'})
 const goals=[...explorationState(h.store.openTask(h.access)).nodes.values()].filter(n=>n.kind==='goal')
 await h.run({op:'prove_goal',goal_id:goals[0].id,evidence_id:aFact,reason:'Observed'})
 await h.observe('changed')
 const command={op:'prove_goal',goal_id:goals[1].id,evidence_id:bFact,reason:'Independent observation'}
 const version=h.store.openTask(h.access).events.length
 const result=await h.store.explore(h.access,command,'last-goal',version)
 assert.equal(result.completionWithheld,true)
 assert.deepEqual(result.unverifiedGoals,[goals[0].id])
 const replay=await h.store.explore(h.access,command,'last-goal',version)
 assert.deepEqual(replay.unverifiedGoals,result.unverifiedGoals)
 assert.equal(replay.replayed,true)
})

test('graph details reuse verified evidence and recheck originals changed during projection',async t=>{
 const h=await setup(t,[],true)
 const original=await h.observe(),check=await h.checked(original)
 const store=h.store,data=store.openTask(h.access),worker=h.worker!
 const refresh=store.refreshEvidence.bind(store)
 let fullReads=0
 store.refreshEvidence=async(...args)=>{fullReads++;await refresh(...args)}
 await store.detail(h.access,'graph:exploration',0,8000)
 assert.equal(fullReads,1)
 const artifact=expectRecord(expectRecord(taskAsset(data,original)!.data.data).original)
 const project=worker.detail.bind(worker)
 worker.detail=async(...args)=>{
   const value=await project(...args)
   await writeFile(join(data.dir,expectString(artifact.path)),'changed')
   return value
 }
 fullReads=0
 await store.detail(h.access,'graph:exploration',0,8000)
 assert.equal(fullReads,2)
 assert.equal(store.checkPassed(data,check,[original]),false)
})
