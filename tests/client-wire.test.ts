import assert from 'node:assert/strict'
import {test} from 'node:test'
import {isTaskProposal,decodePanelReply,isFilePreview} from '../src/client-wire.ts'
import {TASK,TASK_VIEW} from './helpers/task-scope.ts'

test('panel decodes the existing unbound and bound poll responses',()=>{
  for(const task of [null,TASK_VIEW] as const)assert.equal(decodePanelReply({ok:true,value:{protocolVersion:5,task,agent:{id:'session-1',instance:'opaque'},commands:[],dropped:[]}}).ok,true)
})
test('panel rejects malformed displayed fields before using them',()=>{
  for(const value of [{task:{task:TASK}},{agent:{id:'session-1',instance:7}},{controls:[42]},{pagePolicy:{adapter:'bjrsj',workflow:'import',kind:'other'}},{definitions:[{id:'sample',workflows:[{}]}]}] as const)assert.equal(decodePanelReply({ok:true,value}).ok,false)
})
test('validates task origins and journal position before initializing an edit draft',()=>{
  assert.equal(decodePanelReply({ok:true,value:{task:{...TASK_VIEW,state:'read_only',contextVersion:0}}}).ok,true)
  for(const patch of [{origins:[42]},{origins:['https://example.test/path']},{contextVersion:-1},{contextVersion:0.5}])assert.equal(decodePanelReply({ok:true,value:{task:{...TASK_VIEW,...patch}}}).ok,false)
})
test('panel validates dispatched operations without changing the existing poll envelope',()=>{
  const command={protocolVersion:5,task:TASK,id:'command-1',leaseId:'lease-1',connectionGeneration:1,epoch:0,sequence:0,deadlineAt:1000,budgetMs:100,op:{kind:'observe',maxChars:100,maxNodes:5}}
  assert.equal(decodePanelReply({ok:true,value:{commands:[command]}}).ok,true)
  for(const patch of [{task:{}},{op:{kind:'arbitrary'}},{budgetMs:NaN}] as const)assert.equal(decodePanelReply({ok:true,value:{commands:[{...command,...patch}]}}).ok,false)
})

test('optional panel fields keep their declared JSON types',()=>{
  assert.equal(decodePanelReply({ok:true,value:{pagePolicy:{adapter:'bjrsj',workflow:'import',kind:['add']}}}).ok,false)
  assert.equal(decodePanelReply({ok:true,value:{agent:{id:'session-1',instance:'opaque',boundLeaseCount:'1'}}}).ok,false)
  const preview={fileGrantId:'opaque',path:'synthetic.xlsx',sha256:'a'.repeat(64),bytes:1,rows:1,kind:'add'}
  assert.equal(isFilePreview({...preview,confirmed:'yes'}),false)
  assert.equal(isFilePreview({...preview,confirmed:true}),true)
  for(const patch of [{path:''},{kind:'unknown'},{rows:-1},{bytes:0.5},{sha256:'incomplete'}])assert.equal(isFilePreview({...preview,...patch}),false)
})

test('passes only the Host page choices from a file-target ambiguity to the panel',()=>{
 const page={pageId:'second',title:'Second page',url:'https://example.test'}
 const result=decodePanelReply({ok:false,error:{code:'page_ambiguous',message:'Select a page',details:{pages:[{...page,privateField:true}]}}})
 assert.deepEqual(result.error?.pages,[page])
})

test('panel decodes only bounded proposals and rejects protocol v4',()=>{
  const proposal={proposalId:'proposal-00000000-0000-0000-0000-000000000001',goal:'Review',origins:['https://example.test'],expiresAt:'2026-11-08T12:00:00.000Z',state:'pending'}
  assert.equal(isTaskProposal(proposal),true)
  assert.equal(decodePanelReply({ok:true,value:{protocolVersion:5,task:null,taskBinding:'absent',taskProposal:proposal}}).ok,true)
  assert.equal(decodePanelReply({ok:true,value:{protocolVersion:4,task:null}}).ok,false)
  assert.equal(isTaskProposal({...proposal,origins:[]}),true)
  for(const patch of [{state:'created'},{state:['failed']},{goal:'   '},{criteria:['  ']},{constraints:[7]},{origins:['https://example.test/path']},{proposalId:'other'}])assert.equal(isTaskProposal({...proposal,...patch}),false)
  for(const patch of [{taskBinding:'unknown'},{taskBinding:['unavailable']},{taskProposal:{...proposal,goal:'   '}}])assert.equal(decodePanelReply({ok:true,value:{protocolVersion:5,...patch}}).ok,false)
})
