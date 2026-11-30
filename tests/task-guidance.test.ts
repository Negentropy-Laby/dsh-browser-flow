import assert from 'node:assert/strict'
import {it} from 'node:test'
import {taskGuidance,proposalGuidance} from '../src/task-guidance.ts'

it('guides the caller through review, uncertain creation, delivery, active work and handoff',()=>{
  assert.equal(proposalGuidance().nextAction,'propose_task')
  assert.equal(proposalGuidance('pending').nextAction,'await_review')
  assert.equal(proposalGuidance('confirming').nextAction,'check_creation')
  assert.deepEqual(proposalGuidance('failed','task_unavailable'),{nextAction:'blocked',reason:'task_unavailable'})
  for(const [state,delivery,read,expected] of [
    ['active',undefined,false,'read_task'],['active','unknown',false,'check_session'],
    ['active','manual',false,'continue_session'],['active','manual',true,'continue_task'],
    ['awaiting_user','manual',true,'wait_user'],['completed','notified',true,'new_session'],
    ['handed_off',undefined,false,'new_session'],['cancelled',undefined,false,'new_session'],
  ] as const)assert.equal(taskGuidance(state,delivery,read).nextAction,expected)
  assert.deepEqual(taskGuidance('active',undefined,true,'unknown_outcome'),{nextAction:'blocked',reason:'unknown_outcome'})
})
