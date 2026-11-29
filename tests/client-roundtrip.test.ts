import {resolveTestDependency,entryOf} from './helpers/dom-host.ts'
import {fixturePrimitives} from './helpers/panel-ui.ts'
import {present,expectRecord,expectString} from './helpers/assertions.ts'
import type {BundleRegistration} from './helpers/client-ports.ts'
import type {BrowserBinding,PanelCommand,TaskSummary} from '../src/client-wire.ts'
import {TASK} from './helpers/task-scope.ts'
import {PROTOCOL_VERSION} from '../src/protocol.ts'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {dirname,join} from 'node:path'
import {describe,it} from 'node:test'
import {fileURLToPath,pathToFileURL} from 'node:url'

const root=join(dirname(fileURLToPath(import.meta.url)),'..')
const reactEntry=resolveTestDependency('react'),reactDomEntry=resolveTestDependency('react-dom'),jsdomEntry=resolveTestDependency('jsdom')
const missing=[...(!reactEntry?['react']:[]),...(!reactDomEntry?['react-dom']:[]),...(!jsdomEntry?['jsdom']:[])]

/** The shipped bundle operates without mounting its optional React panel. */
describe('plugin browser round trip in a real DOM',{skip:missing.length?`missing DOM deps: ${missing.join(', ')}`:false},()=>{
 it('runs automatically, fences changed guests and renders a task stop without page permission buttons',{timeout:15000},async()=>{
  const {JSDOM}=await import(pathToFileURL(entryOf(present(jsdomEntry))).href)
  const bundle=readFileSync(join(root,'lib','client.js'),'utf8')
  const dom=new JSDOM(`<!doctype html><html><body>
    <div data-sidebar-right-session="session-1"><div data-sidebar-right-tab="tab-1">
      <webview name="guest-1" partition="persist:one" data-sidebar-browser-frame="webview"></webview>
    </div></div><div id="root"></div></body></html>`,{url:'http://127.0.0.1:1/',pretendToBeVisual:true})
  const window=dom.window,ticks:(()=>void)[]=[],executed:string[]=[],sent:{route:string;body:Record<string,unknown>}[]=[]
  let document_={url:'https://a.test/sheet',documentToken:'doc-1'},invalidateFails=false
  const task:TaskSummary={task:TASK,state:'active',adapter:'generic',fileMode:'generic',goal:'Synthetic task',origins:['https://a.test'],writeBlocked:false}
  let currentTask=task
  let binding:BrowserBinding|null={task:TASK,controlLeaseId:'lease-1',lease:'guest-1',partition:'persist:one',tabId:'tab-1',connectionGeneration:1,epoch:0,nextSequence:0,documentToken:'doc-1',origins:['https://a.test']}
  const command=(id:string,sequence:number,patch:Partial<PanelCommand>={}):PanelCommand=>({protocolVersion:PROTOCOL_VERSION,task:TASK,id,leaseId:binding?.controlLeaseId??'lease-1',connectionGeneration:1,epoch:binding?.epoch??0,sequence,budgetMs:10000,deadlineAt:0,op:{kind:'observe',maxChars:1000,maxNodes:50},...patch})
  let pendingCommands:PanelCommand[]=[command('cmd-1',0)]
  const guest=window.document.querySelector('webview')
  guest.executeJavaScript=async(program:string)=>{
   executed.push(program)
   return {ok:true,value:{url:document_.url,title:'Sample sheet',documentToken:document_.documentToken,readyState:'complete',nodes:[],text:'',truncated:false}}
  }
  window.fetch=async(route:string,init:{body:string})=>{
   const body=JSON.parse(init.body);sent.push({route,body})
   if(route==='/api/browser-flow/poll'){
    const value={protocolVersion:PROTOCOL_VERSION,task:currentTask,binding:binding?{...binding}:null,commands:pendingCommands,dropped:[],definitions:[],agent:{id:'session-1',instance:'a1b2c3d4'}}
    if(binding)for(const cmd of pendingCommands)if(cmd.leaseId===binding.controlLeaseId&&cmd.epoch===binding.epoch)binding.nextSequence=Math.max(binding.nextSequence,cmd.sequence+1)
    pendingCommands=[];return {json:async()=>({ok:true,value})}
   }
   if(route==='/api/browser-flow/invalidate'){
    if(invalidateFails)throw new Error('the channel is gone')
    const event=body.event,keep=event==='same_origin_navigation'||event==='document_replaced'
    if(binding){if(keep){binding={...binding,epoch:binding.epoch+1,documentToken:body.documentToken}}else binding=null}
    return {json:async()=>({ok:true,value:{affected:[]}})}
   }
   if(route==='/api/browser-flow/result')return {json:async()=>({ok:true,value:{}})}
   if(route==='/api/browser-flow/task'&&body.taskOperation==='cancel'){
    currentTask={...task,state:'cancelled'};binding=null
    return {json:async()=>({ok:true,value:currentTask})}
   }
   return {json:async()=>({ok:false,error:{code:'internal',message:'unexpected route '+route}})}
  }
  const saved={window:globalThis.window,document:globalThis.document,navigator:globalThis.navigator,dshDesktop:Reflect.get(globalThis,'dshDesktop'),fetch:globalThis.fetch,setInterval:globalThis.setInterval,clearInterval:globalThis.clearInterval}
  Reflect.set(globalThis,'window',window);Reflect.set(globalThis,'document',window.document);Reflect.set(globalThis,'dshDesktop',{protocolVersion:1,browser:{}});Reflect.set(globalThis,'fetch',window.fetch)
  Reflect.set(globalThis,'setInterval',(callback:()=>void)=>{ticks.push(callback);return ticks.length});Reflect.set(globalThis,'clearInterval',()=>{})
  Object.defineProperty(globalThis,'navigator',{value:window.navigator,configurable:true})
  let reactRoot
  const disposers:(()=>void|Promise<void>)[]=[]
  const settle=async()=>{for(let i=0;i<8;i++)await new Promise(resolve=>setTimeout(resolve,10))}
  const tick=async()=>{for(const callback of [...ticks])callback();await settle()}
  try{
   const react=await import(pathToFileURL(entryOf(present(reactEntry))).href),reactDomClient=await import(pathToFileURL(join(present(reactDomEntry),'client.js')).href),reactDomMain=await import(pathToFileURL(entryOf(present(reactDomEntry))).href)
   const React=react.default??react,factories=new Map<string,BundleRegistration['factory']>()
   window.__ModuleLoader__={load(registration:BundleRegistration){factories.set(registration.id,registration.factory)}}
   const platform:Record<string,unknown>={react:React,'@deepseek-ai/dsh-client-ui-primitives':fixturePrimitives(React),'react-dom':reactDomMain.default??reactDomMain,'react-dom/client':reactDomClient}
   const requireFromPlatform=(specifier:string)=>{if(!Object.hasOwn(platform,specifier))throw new Error('non-platform module: '+specifier);return platform[specifier]}
   new window.Function('require',bundle)(requireFromPlatform)
   const factory=[...factories.values()][0],plugin=factory(requireFromPlatform)
   const contributions=new Map<string,(props:{sessionId:string})=>unknown>(),localeTables=new Map()
   const ctx:import('../src/client.ts').ClientContext={
    locale:{register(namespace,copy){localeTables.set(namespace,copy);return ()=>{}},bind:namespace=>key=>localeTables.get(namespace)?.en?.[key]??key},
    sidebarRightTabs:{register(){return ()=>{}}},
    slots:{inject(_name,callback){return callback()},register(options,component){contributions.set(options.name,component);return ()=>{}}},
    effect(callback){const dispose=callback();if(typeof dispose==='function')disposers.push(dispose)},
   }
   plugin.apply(ctx);await settle()
   assert.equal(window.document.querySelector('[data-browser-flow-panel]'),null,'no panel has been rendered')
   const first=sent.find(row=>row.route.endsWith('/result')&&row.body.id==='cmd-1')
   assert.equal(first?.body.outcome,'ok','the plugin runs its first command without opening the panel')
   const poll=present(sent.find(row=>row.route.endsWith('/poll')))
   assert.equal(first?.body.instanceId,poll.body.instanceId)
   assert.equal(ticks.length,1,'one plugin runtime owns the timer')
   assert.equal(sent.some(row=>/authorize|revoke/.test(row.route)),false)
   const identitySource=executed[0]

   const Panel=contributions.get('sidebar.right.pane.tab'),container=window.document.getElementById('root')
   reactRoot=reactDomClient.createRoot(container);reactRoot.render(React.createElement(Panel,{sessionId:'session-1'}));await settle()
   assert.equal(container.querySelector('[data-browser-flow-action="authorize"]'),null)
   assert.equal(container.querySelector('[data-browser-flow-action="revoke"]'),null)
   assert.notEqual(container.querySelector('[data-browser-flow-action="stop-task"]'),null)
   assert.equal(ticks.length,1,'mounting the panel does not create another transport')
   container.querySelector('[data-browser-flow-disclosure="details"] button').click();await settle()
   const target=container.querySelector('[data-browser-flow-target]')
   assert.ok(target.textContent.includes('session-1'));assert.ok(target.textContent.includes('a1b2c3d4'))

   executed.length=0;pendingCommands=[command('cmd-other-binding',1,{leaseId:'lease-9'})];await tick()
   const foreign=present(sent.find(row=>row.body.id==='cmd-other-binding'))
   assert.equal(foreign.body.outcome,'failed');assert.equal(expectRecord(foreign.body.error).code,'page_replaced')
   assert.equal(executed.filter(program=>program!==identitySource).length,0)

   const replacement=window.document.createElement('webview')
   replacement.setAttribute('name','guest-1');replacement.setAttribute('partition','persist:one');replacement.setAttribute('data-sidebar-browser-frame','webview');replacement.executeJavaScript=guest.executeJavaScript
   guest.parentNode.replaceChild(replacement,guest);await tick()
   assert.equal(sent.filter(row=>row.route.endsWith('/invalidate')&&row.body.event==='page_replaced').length,1)
   assert.equal(binding,null,'polling alone does not bind a replacement')
   binding={task:TASK,controlLeaseId:'lease-2',lease:'guest-1',partition:'persist:one',tabId:'tab-1',connectionGeneration:1,epoch:0,nextSequence:0,documentToken:'doc-1',origins:['https://a.test']}
   pendingCommands=[command('cmd-replacement',0)];await tick()
   assert.equal(sent.find(row=>row.body.id==='cmd-replacement')?.body.outcome,'ok','a new Host observation establishes the replacement automatically')

   document_={url:'https://a.test/sheet?v=2',documentToken:'doc-2'};await tick()
   assert.equal(sent.filter(row=>row.route.endsWith('/invalidate')&&row.body.event==='same_origin_navigation').length,1)
   pendingCommands=[command('cmd-after-navigation',1)];await tick()
   assert.equal(sent.find(row=>row.body.id==='cmd-after-navigation')?.body.outcome,'ok')
   assert.equal(sent.find(row=>row.body.id==='cmd-after-navigation')?.body.epoch,1)

   invalidateFails=true;document_={url:'https://a.test/sheet?v=3',documentToken:'doc-4'};await tick()
   pendingCommands=[command('cmd-after-failed-invalidation',2)];await tick()
   const failed=present(sent.find(row=>row.body.id==='cmd-after-failed-invalidation'))
   assert.equal(failed.body.outcome,'failed');assert.equal(expectRecord(failed.body.error).code,'page_unavailable')
   invalidateFails=false
   binding={task:TASK,controlLeaseId:'lease-3',lease:'guest-1',partition:'persist:one',tabId:'tab-1',connectionGeneration:1,epoch:0,nextSequence:0,documentToken:'doc-4',origins:['https://a.test']}
   pendingCommands=[command('cmd-fresh-observation',0)];await tick()
   assert.equal(sent.find(row=>row.body.id==='cmd-fresh-observation')?.body.outcome,'ok')
   document_={url:'https://b.test/other',documentToken:'doc-3'};await tick()
   const navigation=sent.filter(row=>row.route.endsWith('/invalidate')&&expectString(row.body.event).endsWith('navigation')).map(row=>row.body.event)
   assert.deepEqual(navigation,['same_origin_navigation','same_origin_navigation','cross_origin_navigation'])

   container.querySelector('[data-browser-flow-action="stop-task"]').click();await settle()
   assert.equal(sent.find(row=>row.route.endsWith('/task'))?.body.taskOperation,'cancel')
   assert.equal(container.textContent.includes('Cancelled'),true)
   assert.equal(sent.some(row=>/authorize|revoke/.test(row.route)),false)
   window.dispatchEvent(new window.Event('pagehide'));await settle()
   const retired=sent.filter(row=>row.route.endsWith('/hello')).at(-1)
   assert.deepEqual(expectRecord(retired?.body.panel).pages,[])
   const count=sent.filter(row=>row.route.endsWith('/poll')).length
   await tick()
   assert.equal(sent.filter(row=>row.route.endsWith('/poll')).length,count)
   window.dispatchEvent(new window.Event('pageshow'));await tick()
   assert.ok(sent.filter(row=>row.route.endsWith('/poll')).length>count)
  }finally{
   reactRoot?.unmount()
   for(const dispose of disposers.reverse())await dispose()
   await settle()
   Reflect.set(globalThis,'window',saved.window);Reflect.set(globalThis,'document',saved.document);Reflect.set(globalThis,'dshDesktop',saved.dshDesktop);Reflect.set(globalThis,'fetch',saved.fetch);Reflect.set(globalThis,'setInterval',saved.setInterval);Reflect.set(globalThis,'clearInterval',saved.clearInterval)
   Object.defineProperty(globalThis,'navigator',{value:saved.navigator,configurable:true});window.close()
  }
 })
})
