/** Guest identity is chosen by Host page id and retained as a physical element.
 * Titles, addresses and tab labels never serve as permission or dispatch identity. */
import assert from 'node:assert/strict'
import {describe,it} from 'node:test'
import {navigationEvent} from '../src/clientcore.ts'
import {createBrowserRuntime,type GuestElement} from '../src/client-runtime.ts'
import {TASK,TASK_VIEW} from './helpers/task-scope.ts'

function candidate(lease:string,patch:{url?:string;title?:string;tabId?:string}={}){
 const calls:string[]=[]
 const identity={url:patch.url??'https://a.test/x',title:patch.title??'Same title',documentToken:'doc-1'}
 const element={isConnected:true,getAttribute:(name:string)=>name==='name'?lease:name==='partition'?'part-1':null,
  closest:(selector:string)=>selector==='[data-sidebar-right-session]'?{getAttribute:()=> 'session-1'}:selector==='[data-sidebar-right-tab]'?{getAttribute:()=>patch.tabId??'tab-1'}:null,
  async executeJavaScript(source:string){calls.push(source);return {ok:true,value:identity}},
 } as unknown as GuestElement
 return {element,calls}
}
async function dispatch(pages:ReturnType<typeof candidate>[]){
 let result:Record<string,unknown>|undefined
 const runtime=createBrowserRuntime({carrier:{protocolVersion:1},elements:()=>pages.map(p=>p.element),sessionIds:()=>['session-1'],pollIntervalMs:60000,
  pageCode:{identity:'identity',observe:()=> 'observe',find:()=> 'find',act:()=> 'act',wait:()=> 'wait'},
  transport:async(route,body)=>{
   if(route.endsWith('/result'))result=body
   return route.endsWith('/poll')?{ok:true,value:{protocolVersion:5,task:TASK_VIEW,binding:{task:TASK,controlLeaseId:'binding-1',lease:'guest-1',partition:'part-1',tabId:'tab-1',documentToken:'doc-1',connectionGeneration:1,epoch:0,nextSequence:0,origins:['https://a.test']},commands:[{protocolVersion:5,task:TASK,id:'identity-command',leaseId:'binding-1',connectionGeneration:1,epoch:0,sequence:0,deadlineAt:10000,budgetMs:10000,op:{kind:'observe',maxChars:100,maxNodes:5}}]}}:{ok:true,value:{}}
  }})
 try{runtime.start();await runtime.refresh();return result}finally{runtime.stop()}
}

describe('page identity does not depend on display labels',()=>{
 it('selects the Host page id when title, address and tab label are identical',async()=>{
  const first=candidate('guest-1'),twin=candidate('guest-2')
  assert.equal((await dispatch([first,twin]))?.outcome,'ok')
  assert.equal(first.calls.filter(s=>s==='observe').length,1);assert.equal(twin.calls.includes('observe'),false)
 })
 it('keeps two same-address pages distinct even when their tab labels differ',async()=>{
  const first=candidate('guest-1'),other=candidate('guest-2',{tabId:'tab-2'})
  assert.equal((await dispatch([first,other]))?.outcome,'ok');assert.equal(other.calls.includes('observe'),false)
 })
 it('does not use a differing title to redirect the target',async()=>{
  const first=candidate('guest-1',{title:'First'}),other=candidate('guest-2',{title:'Second'})
  assert.equal((await dispatch([first,other]))?.outcome,'ok');assert.equal(other.calls.includes('observe'),false)
 })
 it('does not use a differing address to redirect the target',async()=>{
  const first=candidate('guest-1'),other=candidate('guest-2',{url:'https://a.test/other'})
  assert.equal((await dispatch([first,other]))?.outcome,'ok');assert.equal(other.calls.includes('observe'),false)
 })
 it('executes a uniquely identified physical Guest',async()=>{
  const first=candidate('guest-1');assert.equal((await dispatch([first]))?.outcome,'ok');assert.equal(first.calls.filter(s=>s==='observe').length,1)
 })
 it('refuses two physical Guests that reuse the same page id and partition',async()=>{
  const first=candidate('guest-1'),duplicate=candidate('guest-1')
  const result=await dispatch([first,duplicate]);assert.equal(result?.outcome,'failed')
  assert.equal(first.calls.includes('observe'),false);assert.equal(duplicate.calls.includes('observe'),false)
 })
})

describe('the event reported when the bound page changes', () => {
  it('reports a same-origin navigation as same-origin', () => {
    assert.equal(navigationEvent('https://a.test/x', 'https://a.test/y'), 'same_origin_navigation')
  })

  it('reports a different host, scheme or port as cross-origin', () => {
    assert.equal(navigationEvent('https://a.test/x', 'https://b.test/x'), 'cross_origin_navigation')
    assert.equal(navigationEvent('https://a.test/x', 'http://a.test/x'), 'cross_origin_navigation')
    assert.equal(navigationEvent('https://a.test/x', 'https://a.test:8443/x'), 'cross_origin_navigation')
  })

  it('reports an unreadable address as cross-origin rather than assuming trust', () => {
    assert.equal(navigationEvent(undefined, 'https://a.test/x'), 'cross_origin_navigation')
    assert.equal(navigationEvent('https://a.test/x', undefined), 'cross_origin_navigation')
  })
})
