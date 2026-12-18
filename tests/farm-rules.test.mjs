import test from 'node:test'
import assert from 'node:assert/strict'
import {newTrainer,irrigationBlock,inspect,programBlock,run,resolveReview,useFarm,update} from '../src/store.ts'
globalThis.window={alert:()=>{}}
function setup(){
  const t=newTrainer('Farm','Farm')
  t.modules=['Irrigation']
  t.zones=['A','B'].map(name=>({name,crop:'Fruit',moisture:null}))
  t.devices=t.zones.map(z=>({area:z.name,type:'Valve',status:'Online',uid:z.name}))
  useFarm.setState({trainers:[t],selected:t.id})
  return t
}
const get=()=>useFarm.getState().trainers[0]
test('Each zone requires its own pump when several pumps are installed',()=>{
  const t=setup()
  t.devices.push({uid:'p1',type:'Pump',status:'Online'},{uid:'p2',type:'Pump',status:'Offline'})
  assert.equal(irrigationBlock(t,0),'Select a pump')
  t.zones[0].pump='p2'
  assert.equal(irrigationBlock(t,0),'Pump unavailable')
  run(t,0)
  assert.equal(get().logs[0].label,'Run failed')
  assert.deepEqual(get().queue,[])
  get().zones[0].pump='p1'
  run(get(),0)
  assert.equal(get().requests[0].pump,'p1')
})
test('Time is capped and the next request is timed only when it starts',()=>{
  const t=setup()
  t.zones[1].limit=3
  run(t,0)
  run(get(),1,false,undefined,'Operator',10)
  const r=get().requests[0]
  assert.equal(r.until-r.started,3600000)
  assert.equal(get().requests[1].until,undefined)
  r.until=Date.now()-1
  const next=inspect(JSON.parse(JSON.stringify(get())))
  assert.deepEqual(next.queue,[1])
  assert.equal(next.requests[1].until-next.requests[1].started,180000)
  assert.equal(next.logs[0].actor,'Operator')
})
test('Loss of an active valve requires owner review before new work',()=>{
  run(setup(),0)
  run(get(),1)
  update(get(),{devices:get().devices.map(d=>({...d,status:'Offline'}))},'Disconnected','test')
  assert.deepEqual(get().review.pending,[1])
  assert.deepEqual(get().queue,[])
  resolveReview(get())
  assert.deepEqual(get().queue,[])
  assert.equal(get().logs[0].label,'Run failed')
})
test('Only fresh sensor readings can start a sensor program and trigger its stop',()=>{
  const t=setup()
  const p={name:'Moisture',zone:0,startMoisture:30,stopMoisture:60,enabled:true}
  t.programs=[p]
  const sensor={area:'A',status:'Online',type:'Soil sensor',reading:{at:'2020-01-01',values:[20]}}
  t.devices.push(sensor)
  assert.equal(programBlock(t,p),'Fresh reading required')
  sensor.reading.at=new Date().toISOString()
  run(t,0,false,p)
  assert.deepEqual(get().queue,[0])
  sensor.reading.values=[65]
  assert.deepEqual(inspect(get()).queue,[])
})

import {permissions,scopedHistory} from '../src/access.ts'
test('Role scope is explicit and viewer cannot issue manual commands',()=>{
  const t=setup()
  const member={trainers:[t.id],assignments:{[t.id]:{areas:['A'],modules:[],role:'Operator'}}}
  const a=member.assignments[t.id]
  assert.equal(permissions(t,member).manual,true)
  assert.equal(permissions(t,member).manager,false)
  a.role='Manager'
  assert.equal(permissions(t,member).manager,true)
  assert.deepEqual(permissions(t,member).scope,['A'])
  a.role='Viewer'
  assert.equal(permissions(t,member).manual,false)
  a.areas=[]
  assert.deepEqual(permissions(t,member).scope,[])
})
test('Legacy mixed-zone logs are redacted for scoped exports',()=>{
  const t=setup()
  t.logs=[{label:'Run completed',detail:'A · Started B'},{label:'Run stopped',detail:'B'},{label:'Other',detail:'A'}]
  assert.deepEqual(scopedHistory(t,['A']),[{label:'Run completed',zone:'A',detail:'A'}])
  assert.equal(scopedHistory(t,[]).length,0)
})
