import test from 'node:test'
import assert from 'node:assert/strict'
import {moistureSummary,readingState,usageByDay,validValues,weeklyActivity} from '../src/monitoring.ts'
import {newTrainer,irrigationBlock,run,useFarm} from '../src/store.ts'

const now=new Date(2026,1,1,12).getTime()
const at=new Date(now).toISOString()
const sensor=(area,value,status='Online')=>({type:'Soil sensor',area,status,reading:{values:[value],at}})
const farm=()=>({...newTrainer('Orchard','Farm'),modules:['Irrigation','Environmental Monitoring'],
  zones:['A','B'].map(name=>({name,moisture:null,crop:'Fruit'}))})
test('Seven-day report includes old and new names for irrigation events',()=>{
  const t=farm()
  t.logs=['Irrigation stopped','Run stopped','Run completed','Reading recorded'].map(label=>({label,at}))
  t.logs.push({label:'Run completed',at:new Date(now-8*86400000).toISOString()})
  assert.deepEqual(weeklyActivity(t,now).results,[1,2,1])
})
test('Keep the last value visible but exclude offline and stale measurements',()=>{
  const t=farm()
  t.devices=[sensor('A',0),sensor('B',80,'Offline')]
  const summary=moistureSummary(t,now)
  assert.equal(summary.mean,0)
  assert.equal(summary.count,1)
  assert.equal(summary.areas[1].value,80)
  assert.equal(moistureSummary(t,now+86400000).mean,null)
  assert.equal(readingState(sensor('A',101),now),'Invalid')
  assert.equal(readingState(sensor('A',50),now-1000),'Invalid')
  assert.equal(validValues({type:'Flow meter'},[5,-1]),false)
})
test('Never blend sample moisture or sample water consumption with recorded data',()=>{
  const t=farm()
  t.id='demo'
  t.zones[1].moisture=60
  t.devices=[sensor('A',50)]
  assert.equal(moistureSummary(t,now).mean,50)
  assert.equal(usageByDay(t,3,now).sample,true)
  t.logs=[{at,liters:4},{at,liters:1.5},{at:new Date(now-4*86400000).toISOString(),liters:9}]
  assert.deepEqual(usageByDay(t,3,now).readings.map(d=>d.liters),[null,null,5.5])
  assert.equal(usageByDay(t,7,now).readings[2].liters,9)
})
test('Valves and pump gate requests, and completing a run advances the queue',()=>{
  const t=farm()
  assert.equal(irrigationBlock(t,0),'Assign a valve')
  t.devices=t.zones.map(z=>({area:z.name,type:'Valve',status:'Online'}))
  assert.equal(irrigationBlock(t,0),'')
  t.devices.push({type:'Pump',area:'Shared',status:'Offline'})
  assert.equal(irrigationBlock(t,1),'Pump unavailable')
  t.devices[2].status='Online'
  globalThis.window={alert:()=>{}}
  useFarm.setState({trainers:[t],selected:t.id})
  const get=()=>useFarm.getState().trainers[0]
  run(get(),0)
  run(get(),1)
  assert.deepEqual(get().queue,[0,1])
  run(get(),0,true)
  assert.deepEqual(get().queue,[1])
  run(get(),1)
  assert.deepEqual(get().queue,[])
})
