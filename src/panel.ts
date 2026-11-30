/** Optional task panel. Browser discovery and execution belong to the plugin runtime. */
import type {PanelUi,PanelElementType} from './panel-ui.ts'
import type {RunScope} from './task-scope.ts'
import {sameRunScope} from './task-scope.ts'
import {renderPanelView} from './panel-view.ts'
import type {TaskForm,FileForm,TaskOperation,ProposalDraft,ProposalAction} from './panel-view.ts'
import {isFilePreview} from './client-wire.ts'
import type {FilePreview,PanelError} from './client-wire.ts'
import type {BrowserRuntime} from './client-runtime.ts'
import {ROUTES,PAGE_CODE,CORE,POLL_INTERVAL_MS} from './client-runtime.ts'
export {ROUTES,PAGE_CODE,CORE,POLL_INTERVAL_MS}
export type {DiscoveredPage,ClientHelpers} from './client-runtime.ts'
export type PagePrograms=import('./clientcore.ts').PagePrograms
export interface ReactLike {
 createElement(type:PanelElementType,props:object|null,...children:unknown[]):unknown
 useState<T>(initial:T|(()=>T)):[T,(next:T|((previous:T)=>T))=>void]
 useRef<T>(initial:T):{current:T}
 useMemo<T>(factory:()=>T,deps?:readonly unknown[]):T
 useCallback<T extends (...args:never[])=>unknown>(callback:T,deps?:readonly unknown[]):T
 useEffect(callback:()=>void|(()=>void),deps?:readonly unknown[]):void
}
export const NS='browserFlow'

export const COPY: {
    zh: Record<string, string>;
    en: Record<string, string>;
} = Object.freeze({
  zh: {
    stateProposal:'待确认', stateUnavailable:'无法读取任务绑定',
    taskBindingUnavailable:'无法读取本会话的任务绑定；请修复任务存储后重新打开面板，不能当作未绑定处理。',
    taskCreated:'任务已创建',delivery_unknown:'任务已创建；请在会话核对通知结果。',delivery_manual:'任务已创建，请返回会话继续。',delivery_notified:'任务已创建，已通知 Agent。',delivery_running:'Agent 正在执行此任务。',proposalChanged:'提案已变更，请核对当前版本。',proposalCriteria:'完成条件',proposalConstraints:'任务限制（文本提示）',sessionPages:'本会话的普通网页',saveProposal:'保存修改',addItem:'添加一项',removeItem:'移除',proposalCheck:'核对创建结果', proposalTitle:'Agent 提议的任务', proposalNotice:'请核对任务目标、范围和完成条件。', proposalConfirmingNotice:'正在确认创建结果；请等待面板刷新或核对本会话任务。', proposalFailedNotice:'任务创建失败；请核对本会话任务，不会自动重试。', proposalGoal:'目标', proposalOrigins:'允许的源站', proposalExpires:'有效期至', proposalConfirm:'确认并开始', proposalDismiss:'忽略', proposalConfirming:'正在创建…', proposalFailed:'创建失败，请核对本会话任务；不会自动重试。', proposalResultPending:'创建结果待确认；请等待面板刷新或核对本会话任务。', proposalExpired:'提案已过期，请让 Agent 重新提交。',
    "stateActive":"进行中","stateReadOnly":"只读记录","stateBlocked":"写操作已阻断","stateCancelled":"已取消","stateCompleted":"目标已达成（Agent 判断）","stateHandedOff":"已交接","stateUnknown":"无法识别的状态","stateUnbound":"未绑定","pageAvailable":"可用页面","pageBound":"当前执行页面","pagesTitle":"会话页面","pageTarget":"页面详情","pageAddress":"完整地址","agentUnavailable":"暂无 Agent","taskActions":"任务操作","editTask":"编辑目标与范围","cancelEdit":"取消编辑","reloadDraft":"重新加载当前任务","draftChanged":"任务范围已变化。请重新加载当前任务后编辑。","operationFailed":"操作未完成。请查看下方诊断详情，并核对当前连接和任务状态。","unknownStateHint":"无法识别任务状态，请配套重载 Host 和 Client。当前仅允许安全读取、停止和交接。","working":"处理中…","fileReview":"请确认文件摘要","fileSize":"文件大小","fileRows":"解析数据行数","fileDigest":"SHA-256","detailsTitle":"详情与诊断","taskId":"任务标识","taskScope":"范围版本","goalRequired":"请填写任务目标。","originsRequired":"请填写完整的 HTTP(S) 源站，以逗号分隔；不包含路径。","definitionRequired":"此本地定义不可用，请重新选择。","workflowRequired":"请为所选定义选择有效的操作说明。",
    resumeTask:'核对新输入并继续', userInput:'新提供的人工输入', waitingUser:'等待用户', taskReadOnly:'旧任务记录只读；请使用新会话开始新任务。',
    taskTitle:'当前任务', taskGoal:'目标', taskOrigins:'任务源站范围（可选，以逗号分隔）', taskDefinition:'本地任务定义', taskGeneric:'通用任务', taskWorkflow:'操作说明', createTask:'创建并绑定任务', openTask:'打开本会话任务', reviseTask:'修订目标与范围', cancelTask:'取消任务', finishTask:'结束并人工交接', invalidReply: 'Host 响应无效，请配套重载 Host 和 Client',
    taskMissing:'创建或打开当前会话任务。插件会自动发现本会话的 Browser 页面。', taskBlocked:'此任务的写结果未知或日志不可用：仅允许读取、停止及人工交接。',
    title: 'Browser Flow', connected:'已连接',
    empty: '当前会话没有 Browser 页面。请在右侧打开网页。',
    stopTask: '停止任务', automaticMode: '插件已启用 · 自动连接页面',
    noAgent: '该会话当前没有运行的 Agent；先让该会话的 Agent 运行一次。',
    disconnected: '未连接宿主。',
    error: '失败',
    privacy: '页面文本会送入当前 Agent 会话；已识别的敏感字段不会回显。',
    limit: '仅支持主文档 DOM；不支持截图、跨域 iframe、canvas 表格与隐藏页面输入。',
    unsupportedHost: '该宿主不支持同页控制：Web 端的 Browser 是跨域 iframe，无法执行页面程序。',
    stopHint: '停止任务后不再执行页面操作；页面与登录状态保留。',
    guideDescription: '查看任务、页面和执行证据',
    genericFileTitle:'任务文件',genericFileHint:'选择并确认本任务使用的文件。Agent 根据实际页面理解字段和步骤；确认不表示业务已完成。',genericFilePath:'本地文件完整路径',genericFileBoundary:'使用确认的文件快照执行一次选择；后续操作仍受任务范围和证据检查约束。',
    importTitle: '北京社保导入',
    importHint: '指定本地文件后核对摘要；确认只允许一次选文件及站点校验，最终提交仍由你完成。',
    file_path: '本地 XLSX 完整路径', file_unitId: '预期单位编号', file_legalIdentity: '统一社会信用代码', file_firstRow: '数据起始行', file_lastRow: '数据结束行', file_kind: '业务类型',
    file_add: '批量增员', file_modify: '批量修改', file_reduce: '批量减员',
    stoppedLocally:'此运行已在本机停止派发。可重试停止任务，或将任务交接。',filePage:'目标页面',choosePage:'选择目标页面',
    prepareFile: '读取并核对文件', confirmFile: '使用此文件快照', fileConfirmed: '文件已确认', rows: '行', bytes: '字节',
    stopBoundary: '停止于 import_confirmed；不保存待办、不最终提交。',
    cleanupFailed: '页面观察器清理尚未确认；本次运行不能记为完整通过。',
    pageAlias: '页面标识',
    session: '会话',
    agentInstance: 'Agent 实例',
  },
  en: {
    stateProposal:'Awaiting confirmation', stateUnavailable:'Task binding unavailable',
    taskBindingUnavailable:'The task binding could not be read. Repair task storage and reopen the panel; do not treat this as unbound.',
    taskCreated:'Task created',delivery_unknown:'Task created. Check the notification in the session.',delivery_manual:'Task created. Continue in the session.',delivery_notified:'Task created. Agent notified.',delivery_running:'The Agent is working on this task.',proposalChanged:'The proposal changed. Review the current version.',proposalCriteria:'Completion criteria',proposalConstraints:'Task constraints (instructions)',sessionPages:'Ordinary pages in this session',saveProposal:'Save changes',addItem:'Add item',removeItem:'Remove',proposalCheck:'Check creation result', proposalTitle:'Agent-proposed task', proposalNotice:'Review the goal, scope and completion criteria.', proposalConfirmingNotice:'The creation result is pending. Wait for the next refresh or check this session’s task.', proposalFailedNotice:'Task creation failed. Check this session’s task; it will not retry automatically.', proposalGoal:'Goal', proposalOrigins:'Allowed origins', proposalExpires:'Valid until', proposalConfirm:'Confirm and start', proposalDismiss:'Dismiss', proposalConfirming:'Creating…', proposalFailed:'Task creation failed. Check this session’s task; it will not retry automatically.', proposalResultPending:'The creation result is pending. Wait for the next refresh or check this session’s task.', proposalExpired:'This proposal expired. Ask the Agent to submit it again.',
    "stateActive":"In progress","stateReadOnly":"Read-only history","stateBlocked":"Writes blocked","stateCancelled":"Cancelled","stateCompleted":"Goals met (Agent assessment)","stateHandedOff":"Handed off","stateUnknown":"Unrecognized state","stateUnbound":"Not bound","pageAvailable":"Available","pageBound":"Current page","pagesTitle":"Session pages","pageTarget":"Page details","pageAddress":"Full address","agentUnavailable":"No Agent","taskActions":"Task actions","editTask":"Edit goal and scope","cancelEdit":"Cancel editing","reloadDraft":"Reload current task","draftChanged":"The task scope changed. Reload the current task before editing.","operationFailed":"The operation did not complete. Review the diagnostics below and check the connection and task state.","unknownStateHint":"Unrecognized task state. Reload the paired Host and Client. Only safe reads, stopping and handoff remain available.","working":"Working\u2026","fileReview":"Confirm the file summary","fileSize":"File size","fileRows":"Parsed data rows","fileDigest":"SHA-256","detailsTitle":"Details and diagnostics","taskId":"Task ID","taskScope":"Scope revision","goalRequired":"Enter a task goal.","originsRequired":"Enter full HTTP(S) origins separated by commas, without paths.","definitionRequired":"This local definition is unavailable. Select it again.","workflowRequired":"Select valid instructions for this definition.",
    resumeTask:'Check new input and resume', userInput:'New user input', waitingUser:'Awaiting user', taskReadOnly:'Legacy history is read-only; start new work in a new Session.',
    taskTitle:'Current task', taskGoal:'Goal', taskOrigins:'Task site scope (optional, comma separated)', taskDefinition:'Local definition', taskGeneric:'Generic task', taskWorkflow:'Instructions', createTask:'Create and bind task', openTask:'Open this session’s task', reviseTask:'Revise goal and scope', cancelTask:'Cancel task', finishTask:'End and hand off', invalidReply:'Host response is invalid; reload the paired Host and Client', taskMissing:'Create or open this Session’s task. The plugin discovers its Browser pages automatically.', taskBlocked:'Unknown write or unavailable log: only read, stop and hand off.',
    title: 'Browser Flow', connected:'Connected',
    empty: 'This Session has no Browser page. Open a page in the right sidebar.',
    stopTask: 'Stop task', automaticMode: 'Plugin enabled · automatic page connection',
    noAgent: 'This session has no running Agent; let the session\'s Agent run once.',
    disconnected: 'Not connected to the Host.',
    error: 'Failure',
    privacy: 'Page text is sent to the current Agent session; recognized sensitive fields are never echoed.',
    limit: 'Main-document DOM only; no screenshots, cross-origin frames, canvas tables or hidden-page input.',
    unsupportedHost: 'This host cannot control the same page: the Web Browser is a cross-origin iframe, so page programs cannot run.',
    stopHint: 'Stopping a task ends its page operations while keeping the page and login state.',
    guideDescription: 'Review the task, pages and execution evidence',
    pageAlias: 'Page id',
    session: 'Session',
    agentInstance: 'Agent instance',
    genericFileTitle:'Task file',genericFileHint:'Select and confirm this task’s file. The Agent discovers fields and steps from observations; confirmation does not prove business completion.',genericFilePath:'Full local file path',genericFileBoundary:'Uses the confirmed file snapshot for one selection. Later operations still follow task scope and evidence checks.',
    importTitle: 'Beijing import',
    importHint: 'Review the local file summary. Confirmation permits one file selection and site validation; final submission remains yours.',
    file_path: 'Full local XLSX path', file_unitId: 'Expected unit number', file_legalIdentity: 'Unified social credit code', file_firstRow: 'First data row', file_lastRow: 'Last data row', file_kind: 'Business type',
    file_add: 'Batch add', file_modify: 'Batch modify', file_reduce: 'Batch reduce',
    stoppedLocally:'Dispatch is paused locally. Retry stopping this task or hand it off.',filePage:'Target page',choosePage:'Select a page',
    prepareFile: 'Read and review file', confirmFile: 'Use this file snapshot', fileConfirmed: 'File confirmed', rows: 'rows', bytes: 'bytes',
    stopBoundary: 'Stop at import_confirmed; do not save pending records or submit.',
    cleanupFailed: 'Page observer cleanup is unconfirmed; this run cannot qualify as complete.',
  },
})


/** Rendering or opening this panel never starts the browser capability. */
export function createPanel({React,t,ui,runtime}:{React:ReactLike;t:(key:string)=>string;ui:PanelUi;runtime:BrowserRuntime}) {
 const h=React.createElement
 return function Panel(props:{sessionId:string;useTabInfo?:()=>{tab:{kind:string}}}) {
  const sessionId=props.sessionId
  if(typeof props.useTabInfo==='function')props.useTabInfo()
  const [snapshot,setSnapshot]=React.useState(()=>runtime.snapshot(sessionId))
  const [proposalDraft,setProposalDraft]=React.useState<ProposalDraft|undefined>(undefined)
  const [taskForm,setTaskForm]=React.useState<TaskForm>({goal:'',origins:'',definitionId:'',workflowRef:''})
  const [fileForm,setFileForm]=React.useState<FileForm>({path:'',kind:'add',unitId:'',legalIdentity:'',firstRow:'2',lastRow:'2'})
  const [filePreview,setFilePreview]=React.useState<FilePreview|undefined>(undefined)
  const [editing,setEditing]=React.useState<RunScope|undefined>(undefined)
  const [moreOpen,setMoreOpen]=React.useState(false),[detailsOpen,setDetailsOpen]=React.useState(false)
  const [pageDetails,setPageDetails]=React.useState<string[]>([]),[fieldErrors,setFieldErrors]=React.useState<Record<string,string>>({})
  const [operationError,setOperationError]=React.useState<PanelError|undefined>(undefined)
  const [pendingAction,setPendingAction]=React.useState<string|undefined>(undefined),[userInput,setUserInput]=React.useState('')
  const [uiOwner,setUiOwner]=React.useState(sessionId)
  const uiSession=React.useRef(sessionId),uiGeneration=React.useRef(0),operationVersion=React.useRef(0),mounted=React.useRef(true),fileBinding=React.useRef<string|undefined>(undefined)
  if(uiSession.current!==sessionId){uiSession.current=sessionId;uiGeneration.current+=1}
  React.useEffect(()=>{
   mounted.current=true
   const unsubscribe=runtime.subscribe(sessionId,setSnapshot)
   return ()=>{mounted.current=false;uiGeneration.current+=1;unsubscribe()}
  },[runtime,sessionId])
  React.useEffect(()=>{
   setUiOwner(sessionId);setProposalDraft(undefined);setTaskForm({goal:'',origins:'',definitionId:'',workflowRef:''});setFileForm({path:'',kind:'add',unitId:'',legalIdentity:'',firstRow:'2',lastRow:'2'})
   setEditing(undefined);setMoreOpen(false);setDetailsOpen(false);setPageDetails([]);setFieldErrors({});setOperationError(undefined);setPendingAction(undefined);setFilePreview(undefined);setUserInput('');fileBinding.current=undefined
  },[sessionId])
  const bindingIdentity=()=>{
   const binding=runtime.snapshot(sessionId).binding
   return binding?JSON.stringify([binding.task,binding.controlLeaseId,binding.epoch,binding.documentToken]):undefined
  }
  const bindingStamp=snapshot.sessionId===sessionId&&snapshot.binding?JSON.stringify([snapshot.binding.task,snapshot.binding.controlLeaseId,snapshot.binding.epoch,snapshot.binding.documentToken]):undefined
  React.useEffect(()=>{
   if(fileBinding.current!==undefined&&fileBinding.current!==bindingStamp){fileBinding.current=undefined;setFilePreview(undefined)}
  },[bindingStamp])
  const begin=(key:string)=>{const token=++operationVersion.current;setPendingAction(key);setOperationError(undefined);return token}
  const current=(owner:number)=>mounted.current&&uiGeneration.current===owner
  const finish=(token:number,owner:number)=>{if(current(owner)&&operationVersion.current===token)setPendingAction(undefined)}
  const edit=()=>{
   const task=runtime.snapshot(sessionId).task;if(!task)return
   setEditing(task.task);setTaskForm({goal:task.goal,origins:task.origins.join(', '),definitionId:'',workflowRef:task.task.workflowRef});setFieldErrors({})
  }
  const cancelEdit=()=>{setEditing(undefined);setFieldErrors({})}
  const taskOperation=async(operation:TaskOperation)=>{
   const target=runtime.snapshot(sessionId).task
   if(operation==='revise'&&(!editing||!target||!sameRunScope(editing,target.task))){setFieldErrors({goal:t('draftChanged')});return}
   const origins=taskForm.origins.split(',').map(value=>value.trim()).filter(Boolean)
   if(operation==='create'||operation==='revise'){
    const errors:Record<string,string>={}
    if(!taskForm.goal.trim())errors.goal=t('goalRequired')
    if(operation==='create'&&taskForm.definitionId){
     const definition=runtime.snapshot(sessionId).definitions.find(item=>item.id===taskForm.definitionId)
     if(!definition)errors.definitionId=t('definitionRequired')
     else if(!definition.workflows.some(item=>item.id===taskForm.workflowRef))errors.workflowRef=t('workflowRequired')
    }else if(target?.adapter==='generic'||operation==='create'){
     if(origins.some(origin=>{try{const url=new URL(origin);return !['http:','https:'].includes(url.protocol)||url.origin!==origin}catch{return true}}))errors.origins=t('originsRequired')
    }
    setFieldErrors(errors);if(Object.keys(errors).length)return
   }
   const owner=uiGeneration.current,token=begin(operation==='cancel'?'stop-task':'task-'+operation)
   const fields={
    ...(operation==='create'?{spec:{goal:taskForm.goal,...(taskForm.definitionId?{definitionId:taskForm.definitionId,workflowRef:taskForm.workflowRef}:{origins})}}:{}),
    ...(operation==='revise'?{task:editing,spec:{goal:taskForm.goal,...(target?.adapter==='generic'?{origins}:{})}}:{}),
    ...(operation==='resume'?{task:target?.task,waitId:target?.active_context?.waiting?.id,userInput}:{}),
    ...(['cancel','finish'].includes(operation)?{task:target?.task}:{}),
   }
   try{
    const reply=await runtime.task(sessionId,operation,fields)
    if(!current(owner))return
    if(!reply.ok){setOperationError(reply.error);return}
    if(operation==='resume')setUserInput('')
    if(operation==='revise')cancelEdit()
   }catch{if(current(owner))setOperationError({code:'connection_lost',message:t('disconnected')})}
   finally{finish(token,owner)}
  }
  const proposalOperation=async(operation:ProposalAction,expectedId:string)=>{
   const proposal=runtime.snapshot(sessionId).taskProposal
   if(!proposal||proposal.proposalId!==expectedId){setOperationError({code:'proposal_expired',message:t('proposalChanged')});return}
   if(proposal.state==='confirming'&&operation!=='check')return
   if(operation==='edit'){
     setProposalDraft({proposalId:proposal.proposalId,goal:proposal.goal,criteria:[...proposal.criteria??[]],origins:[...proposal.origins],constraints:[...proposal.constraints??[]]})
     return
   }
   if(operation==='cancel-edit'){setProposalDraft(undefined);return}
   if(operation==='save'&&proposalDraft?.proposalId!==proposal.proposalId)return
   const owner=uiGeneration.current,token=begin('proposal-'+operation)
   try{
    const reply=await runtime.task(sessionId,operation==='confirm'?'create':operation==='check'?'check-proposal':operation==='save'?'edit-proposal':'dismiss-proposal',{proposalId:proposal.proposalId,...(operation==='save'&&proposalDraft?{spec:{goal:proposalDraft.goal,criteria:proposalDraft.criteria,origins:proposalDraft.origins,constraints:proposalDraft.constraints}}:{})})
    if(!current(owner)||operationVersion.current!==token||runtime.snapshot(sessionId).task)return
    if(reply.ok)setProposalDraft(undefined)
    if(!reply.ok)setOperationError(reply.error.code==='proposal_result_pending'?{...reply.error,message:t('proposalResultPending')}:reply.error)
   }finally{finish(token,owner)}
  }
  const fileOperation=async(operation:'prepare'|'confirm')=>{
   const task=runtime.snapshot(sessionId).task
   if(!task||!['generic','legacy_import'].includes(task.fileMode??''))return
   const owner=uiGeneration.current,token=begin(operation==='prepare'?'prepare-file':'confirm-file')
   try{
    const pageId=operation==='confirm'?filePreview?.pageId:fileForm.pageId
    const reply=await runtime.file(sessionId,operation,{task:task.task,...(pageId?{pageId}:{}),...(operation==='prepare'?{path:fileForm.path,...(task.fileMode==='generic'?{}:{scope:{kind:fileForm.kind,unitId:fileForm.unitId,legalIdentity:fileForm.legalIdentity,firstRow:Number(fileForm.firstRow),lastRow:Number(fileForm.lastRow)}})}:{fileGrantId:filePreview?.fileGrantId})})
    const fresh=runtime.snapshot(sessionId)
    if(!current(owner)||operationVersion.current!==token||!fresh.task||!sameRunScope(fresh.task.task,task.task)||fresh.stopped)return
    if(!reply.ok){
     if(pageId&&['page_unavailable','page_ambiguous','stale_observation','task_scope_mismatch'].includes(reply.error.code)){
      setFileForm(form=>({...form,pageId:undefined}));setFilePreview(undefined);fileBinding.current=undefined
     }
     setOperationError(reply.error);return
    }
    if(operation==='prepare'){
     if(!isFilePreview(reply.value)){setOperationError({code:'protocol_violation',message:t('invalidReply')});return}
     fileBinding.current=bindingIdentity();setFilePreview(reply.value)
    }else if(filePreview)setFilePreview({...filePreview,confirmed:true})
   }catch{if(current(owner))setOperationError({code:'connection_lost',message:t('disconnected')})}
   finally{finish(token,owner)}
  }
  const owned=uiOwner===sessionId&&snapshot.sessionId===sessionId,task=owned?snapshot.task:undefined
  return renderPanelView({h,ui,t,model:{
   sessionId,supported:snapshot.supported,connected:owned&&snapshot.connected,liveAgent:owned&&snapshot.liveAgent,agent:owned?snapshot.agent:undefined,error:owned?(task&&operationError?.code==='proposal_result_pending'?undefined:operationError)??snapshot.error??(snapshot.cleanupError?{...snapshot.cleanupError,message:t('cleanupFailed')}:undefined):undefined,
   task,proposalDraft:owned?proposalDraft:undefined,taskProposal:owned?snapshot.taskProposal:null,taskBinding:owned?snapshot.taskBinding:undefined,pages:owned?snapshot.pages:[],boundPage:owned?snapshot.binding?.lease:undefined,stopped:owned&&snapshot.stopped,busy:owned&&pendingAction!==undefined,pending:owned?pendingAction:undefined,
   taskForm:owned?taskForm:{goal:'',origins:'',definitionId:'',workflowRef:''},fileForm:owned?fileForm:{path:'',kind:'add',unitId:'',legalIdentity:'',firstRow:'2',lastRow:'2'},filePreview:owned?filePreview:undefined,definitions:owned?snapshot.definitions:[],userInput:owned?userInput:'',
   editing:owned?editing:undefined,moreOpen:owned&&moreOpen,detailsOpen:owned&&detailsOpen,pageDetails:owned?pageDetails:[],errors:owned?fieldErrors:{},
  },actions:{
   task:operation=>{void taskOperation(operation)},changeProposal:setProposalDraft,proposal:(operation,id)=>{void proposalOperation(operation,id)},stop:()=>{void taskOperation('cancel')},edit,cancelEdit,reloadDraft:edit,
   toggleMore:()=>setMoreOpen(value=>!value),toggleDetails:()=>setDetailsOpen(value=>!value),togglePage:lease=>setPageDetails(value=>value.includes(lease)?value.filter(item=>item!==lease):[...value,lease]),
   changeTask:(key,value)=>{setFieldErrors(errors=>({...errors,[key]:''}));setTaskForm(form=>({...form,[key]:value,...(key==='definitionId'?{workflowRef:runtime.snapshot(sessionId).definitions.find(item=>item.id===value)?.workflows[0]?.id??''}:{})}))},
   changeFile:(key,value)=>{setFilePreview(undefined);fileBinding.current=undefined;setFileForm(form=>({...form,[key]:value}))},changeUserInput:setUserInput,file:operation=>{void fileOperation(operation)},
  }})
 }
}
