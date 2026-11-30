import assert from 'node:assert/strict'
import {it} from 'node:test'
import {renderPanelView,type PanelViewModel,type PanelViewActions} from '../src/panel-view.ts'
import {COPY,type ReactLike} from '../src/panel.ts'
import {fixturePanelUi} from './helpers/panel-ui.ts'
import {TASK,TASK_VIEW,runScope} from './helpers/task-scope.ts'
import {isRecord} from '../src/protocol.ts'

interface Node {type:unknown;props:Record<string,unknown>;children:unknown[]}
const h:ReactLike['createElement']=(type,props,...children)=>({type,props:props??{},children:children.flat()})
function nodes(value:unknown):Node[]{if(!isRecord(value)||!Array.isArray(value.children)||!isRecord(value.props))return [];const row={type:value.type,props:value.props,children:value.children};return [row,...row.children.flatMap(nodes)]}
function model(patch:Partial<PanelViewModel>={}):PanelViewModel{return {sessionId:'session-1',supported:true,connected:true,liveAgent:true,agent:{id:'session-1',instance:'agent-a'},task:TASK_VIEW,pages:[{lease:'guest-a',partition:'part-a',sessionId:'session-1',tabId:'tab-synthetic-one',url:'https://example.test/sheet',title:'Sheet',documentToken:'doc-a'}],busy:false,taskForm:{goal:'',origins:'',definitionId:'',workflowRef:''},fileForm:{path:'',kind:'add',unitId:'',legalIdentity:'',firstRow:'2',lastRow:'2'},definitions:[],userInput:'',moreOpen:false,detailsOpen:false,pageDetails:[],errors:{},...patch}}
function render(patch:Partial<PanelViewModel>={},calls:string[]=[]){
 const a:PanelViewActions={changeProposal(){},task:op=>{calls.push(op)},proposal:op=>{calls.push('proposal-'+op)},stop:()=>{calls.push('stop')},edit(){},cancelEdit(){},reloadDraft(){},toggleMore(){},toggleDetails(){},togglePage(){},changeTask(){},changeFile(){},changeUserInput(){},file(){}}
 return nodes(renderPanelView({h,ui:fixturePanelUi({createElement:h}),t:key=>COPY.en[key]??key,model:model(patch),actions:a}))
}
function action(rows:Node[],key:string){const row=rows.find(row=>row.props['data-browser-flow-action']===key);assert.ok(row,`missing ${key}`);return row}
const has=(rows:Node[],key:string)=>rows.some(row=>row.props[key]!==undefined)

it('shows a multiline creation form and a separate open operation only while unbound',()=>{
 const rows=render({task:undefined})
 assert.equal(rows.find(row=>row.props['data-browser-flow-input']==='task-goal')?.type,'textarea')
 action(rows,'task-create');action(rows,'task-open')
 assert.equal(has(render(),'data-browser-flow-task-form'),false)
 assert.equal(has(render({editing:TASK}),'data-browser-flow-task-form'),true)
})
it('orders task stop before task, notices, pages and collapsible diagnostics',()=>{
 const calls:string[]=[],rows=render({busy:true,task:{...TASK_VIEW,writeBlocked:true}},calls)
 assert.ok(rows.findIndex(row=>row.props['data-browser-flow-action']==='stop-task')<rows.findIndex(row=>row.props['data-browser-flow-task']!==undefined))
 assert.equal(action(rows,'stop-task').props.disabled,false)
 ;(action(rows,'stop-task').props.onClick as ()=>void)();assert.deepEqual(calls,['stop'])
 assert.equal(has(rows,'data-browser-flow-target'),false)
 assert.equal(has(render({detailsOpen:true}),'data-browser-flow-target'),true)
})
for(const state of ['read_only','write_blocked','cancelled','handed_off','future_state'])it(`does not offer dependent writes for ${state}`,()=>{
 const rows=render({task:{...TASK_VIEW,state}})
 assert.equal(rows.some(row=>row.props['data-browser-flow-action']==='authorize'),false)
 assert.equal(action(rows,'editTask').props.disabled,true)
 assert.equal(has(rows,'data-browser-flow-import'),false)
})
it('shows user wait reason, full resume condition and input without implying authorization',()=>{
 const rows=render({task:{...TASK_VIEW,state:'awaiting_user',active_context:{waiting:{id:'wait-a',reason:'Human input needed',resumeCondition:'Supply the missing synthetic input'}}}})
 assert.ok(rows.some(row=>row.children.includes('Human input needed')))
 assert.ok(rows.some(row=>row.children.includes('Supply the missing synthetic input')))
 action(rows,'task-resume');assert.ok(rows.some(row=>row.props['data-browser-flow-input']==='user-input'))
 assert.equal(rows.some(row=>row.props['data-browser-flow-action']==='authorize'),false,'waiting does not introduce a page approval step')
})
it('requires a recognized import workflow and shows every file confirmation field',()=>{
 const filePreview={fileGrantId:'file-a',path:'<local-file>.xlsx',kind:'modify',bytes:8192,rows:7,sha256:'a'.repeat(64)}
 assert.equal(has(render({boundPage:'guest-a',filePreview}),'data-browser-flow-import'),false)
 const task={...TASK_VIEW,fileMode:'legacy_import' as const,task:runScope({...TASK,workflowRef:'import'})},rows=render({task,boundPage:'guest-a',filePreview})
 assert.equal(has(rows,'data-browser-flow-import'),true)
 assert.equal(has(render({task,filePreview}),'data-browser-flow-import'),true,'file input can establish its own automatic binding')
 for(const text of [filePreview.path,filePreview.sha256,'7','8192 bytes',COPY.en.stopBoundary])assert.ok(rows.some(row=>row.children.includes(text)),text)
 action(rows,'confirm-file')
 assert.equal(has(render({task:{...task,state:'awaiting_user'},boundPage:'guest-a'}),'data-browser-flow-import'),true,'waiting must permit human file preparation')
 assert.equal(has(render({task:{...task,writeBlocked:true},boundPage:'guest-a',filePreview}),'data-browser-flow-import'),false)
})
it('refuses an old revision draft while leaving explicit reload and cancel available',()=>{
 const rows=render({editing:runScope({...TASK,scopeRevision:2})})
 assert.equal(action(rows,'task-revise').props.disabled,true)
 assert.equal(action(rows,'reloadDraft').props.disabled,false)
 assert.equal(action(rows,'cancelEdit').props.disabled,false)
})
it('shows generic file confirmation without legacy business fields or a fixed stop boundary',()=>{
 const filePreview={fileGrantId:'file-generic',path:'<local-file>.json',kind:'generic',bytes:128,rows:0,sha256:'b'.repeat(64)}
 const task={...TASK_VIEW,fileMode:'generic' as const,adapter:'generic',task:runScope({...TASK,adapter:'generic',workflowRef:'exploration'})}
 const rows=render({task,filePreview}),text=rows.flatMap(row=>row.children.filter(child=>typeof child==='string')).join('\n')
 assert.ok(text.includes(COPY.en.genericFilePath));assert.ok(text.includes(COPY.en.genericFileBoundary))
 assert.equal(text.includes(COPY.en.stopBoundary),false);assert.equal(text.includes('file_generic'),false)
 for(const key of ['kind','unitId','legalIdentity','firstRow','lastRow'])assert.equal(rows.some(row=>row.props['data-browser-flow-input']===key),false)
 action(rows,'confirm-file')
})
it('keeps raw failure codes in expanded diagnostics and exposes safe connection states',()=>{
 const error={code:'synthetic_internal_code',message:'Private technical details'}
 assert.equal(render({error}).some(row=>row.children.includes(error.code)),false)
 assert.equal(render({error,detailsOpen:true}).some(row=>row.children.includes(error.code)),true)
 for(const patch of [{connected:false},{liveAgent:false}]){const state=render(patch);assert.equal(state.some(row=>row.props['data-browser-flow-action']==='authorize'),false);assert.equal(action(state,'stop-task').props.disabled,false)}
 assert.equal(render({supported:false}).some(row=>row.props['data-browser-flow-action']==='authorize'),false)
 assert.ok(render({pages:[]}).some(row=>row.children.includes(COPY.en.empty)))
})
it('distinguishes identical-address pages by page ids without per-page actions',()=>{
 const first=model().pages[0],second={...first,lease:'guest-b',tabId:'tab-synthetic-two'}
 const rows=render({pages:[first,second],pageDetails:['guest-a','guest-b']})
 for(const text of [first.lease,second.lease,first.url,'session-1','agent-a'])assert.ok(rows.some(row=>row.children.includes(text)),text)
 assert.equal(rows.filter(row=>row.props['data-browser-flow-action']==='authorize').length,0)
})
it('has translated labels for every rendered state and operation in both locales',()=>{
 const rows=render({task:undefined,detailsOpen:true})
 for(const row of rows)for(const child of row.children)if(typeof child==='string')assert.equal(/^(state[A-Z]|task-|prepare-file|detailsTitle)/.test(child),false,child)
 assert.deepEqual(Object.keys(COPY.en).sort(),Object.keys(COPY.zh).sort())
})

it('does not infer file capability from a generation 1 workflow named exploration',()=>{
 const task={...TASK_VIEW,adapter:'generic',task:runScope({...TASK,adapter:'generic',workflowRef:'exploration'})}
 assert.equal(has(render({task,boundPage:'guest-a'}),'data-browser-flow-import'),false)
 assert.equal(has(render({task:{...task,fileMode:'none'},boundPage:'guest-a'}),'data-browser-flow-import'),false)
})

it('shows Host-provided file targets and explains an unconfirmed local stop',()=>{
 const pages=[{pageId:'first',url:'https://example.test/one',title:'First'},{pageId:'second',url:'https://example.test/two',title:'Second'}]
 const task={...TASK_VIEW,fileMode:'generic' as const}
 const picker=render({task,error:{code:'page_ambiguous',message:'Choose a page',pages}})
 assert.ok(picker.some(n=>n.props['data-browser-flow-input']==='file-page'))
 assert.ok(picker.some(n=>n.type==='option'&&n.props.value==='second'))
 const paused=render({task,stopped:true,connected:false})
 assert.ok(paused.some(n=>n.children.includes(COPY.en.stoppedLocally)))
 assert.equal(action(paused,'stop-task').props.disabled,false)
})

it('renders a single Agent proposal card and sends only its id',()=>{
 const proposal:{proposalId:string;goal:string;origins:string[];expiresAt:string;state:'pending'|'confirming'|'failed'}={proposalId:'proposal-00000000-0000-0000-0000-000000000001',goal:'Review the exact page',origins:['https://example.test','https://second.example'],expiresAt:'2026-11-08T12:00:00.000Z',state:'pending'}
 const calls:string[]=[],rows=render({task:undefined,taskBinding:'absent',taskProposal:proposal,taskForm:{goal:'Manual draft',origins:'https://manual.example',definitionId:'',workflowRef:''}},calls)
 assert.equal(rows.some(row=>row.props['data-browser-flow-proposal']!==undefined),true)
 assert.ok(rows.some(row=>row.children.includes('Review the exact page')))
 assert.ok(rows.some(row=>row.children.includes('https://second.example')))
 const goal=rows.find(row=>row.props['data-browser-flow-input']==='task-goal')
 assert.equal(goal,undefined)
 ;(action(rows,'proposal-confirm').props.onClick as () => void)()
 ;(action(rows,'proposal-dismiss').props.onClick as () => void)()
 assert.deepEqual(calls,['proposal-confirm','proposal-dismiss'])
})
it('disables proposal confirmation and manual creation when the binding read failed',()=>{
 const proposal:{proposalId:string;goal:string;origins:string[];expiresAt:string;state:'pending'|'confirming'|'failed'}={proposalId:'proposal-00000000-0000-0000-0000-000000000001',goal:'Review',origins:['https://example.test'],expiresAt:'2026-11-08T12:00:00.000Z',state:'pending'}
 const rows=render({task:undefined,taskBinding:'unavailable',taskProposal:proposal})
 assert.equal(action(rows,'proposal-confirm').props.disabled,true)
 assert.equal(rows.some(row=>row.props['data-browser-flow-action']==='task-create'),false)
 assert.ok(rows.some(row=>row.children.includes(COPY.en.taskBindingUnavailable)))
})
it('uses the confirming and failed proposal notice instead of claiming nothing was created',()=>{
 const proposal={proposalId:'proposal-00000000-0000-0000-0000-000000000001',goal:'Review',origins:['https://example.test'],expiresAt:'2026-11-08T12:00:00.000Z'}
 const confirming=render({task:undefined,taskBinding:'absent',taskProposal:{...proposal,state:'confirming' as const}})
 assert.ok(confirming.some(row=>row.children.includes(COPY.en.proposalConfirmingNotice)))
 assert.equal(confirming.some(row=>row.children.includes(COPY.en.proposalNotice)),false)
 const failed=render({task:undefined,taskBinding:'absent',taskProposal:{...proposal,state:'failed' as const,error:{code:'task_storage_failed',message:'Storage failed'}}})
 assert.ok(failed.some(row=>row.children.includes(COPY.en.proposalFailedNotice)))
 assert.equal(failed.some(row=>row.children.includes(COPY.en.proposalNotice)),false)
})
it('shows the operation failure message, including a pending creation result',()=>{
 const rows=render({error:{code:'connection_lost',message:COPY.en.proposalResultPending}})
 assert.ok(rows.some(row=>row.children.includes(COPY.en.operationFailed)))
 assert.ok(rows.some(row=>row.children.includes(COPY.en.proposalResultPending)))
})

it('labels a notified task as created until an execution activity is observed',()=>{
 const rows=render({task:{...TASK_VIEW,state:'active',proposalDelivery:'notified'}})
 assert.ok(rows.some(row=>row.children.includes(COPY.en.taskCreated)))
 assert.equal(rows.some(row=>row.children.includes(COPY.en.stateActive)),false)
})
