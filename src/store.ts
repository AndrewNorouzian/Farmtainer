import {soilReading} from './monitoring.ts'
import {create} from 'zustand'

export type MapPoint = {lat:number,lng:number}
export type Zone = {name:string, crop:string,limit?:number,pump?:string, moisture:number|null,boundary?:MapPoint[],location?:MapPoint}
export type Reading = {at:string,values:number[]}
export type Device = {name:string, type:string, area:string, status:string, location?:MapPoint,
  uid?:string,reading?:Reading,
  node?:{id:string, serial?:string, name:string, output:number,lastSeen?:string,scope?:string,model?:string,location?:MapPoint}}
export type Program = {name:string, time:string, minutes:number, zone:number, enabled:boolean,
  startMoisture?:number, stopMoisture?:number}
export type Trainer = {
  id:string, name:string, model:string, photo?:string, mapsEnabled?:boolean, mapCenter?:MapPoint, mapZoom?:number, modules:string[], zones:Zone[], devices:Device[],
  programs:Program[], queue:number[], logs:Log[],requests?:Record<number,Request>,review?:{zone:number,reason:string,pending:number[]}
}
type Data = {selected:string, trainers:Trainer[]}
export const modules = ['Irrigation','Weather Station','Environmental Monitoring']
export const nodeModels = [
  {name:'Valve controller · 1 output', types:['Valve']},
  {name:'Valve controller · 4 outputs', types:Array<string>(4).fill('Valve')},
  {name:'Pump controller', types:['Pump']},
  {name:'Soil monitoring', types:['Soil sensor','Soil temperature']},
  {name:'Water monitoring', types:['Pressure sensor','Flow meter']},
  {name:'Weather station', types:['Weather station']},
  {name:'Weather API · software', types:['Weather data']},
  {name:'Environmental monitoring', types:['Temperature','Humidity','Light sensor','pH','EC']},
]

export function areaName(t:Trainer){
  if(t.model==='Greenhouse') return 'House'
  return t.model==='Custom'?'Area':'Zone'
}

export function nodeGroups(t:Trainer){
  const groups=new Map<string,number[]>()
  t.devices.forEach((device,index)=>{
    const id=device.node?'node-'+device.node.id:'standalone-'+index
    const group=groups.get(id) ?? []
    group.push(index)
    groups.set(id,group)
  })
  return [...groups.values()]
}

export function hasMoistureSensor(t:Trainer, index:number){
  return t.devices.some(d=>d.type==='Soil sensor' && d.status==='Online' &&
    (d.area===t.zones[index]?.name || d.area==='Shared'))
}

export function newTrainer(name:string,model:string):Trainer {
  return {id:crypto.randomUUID(),name,model,modules:[],
    zones:[],devices:[],programs:[],queue:[],logs:[]}
}
const demo:Trainer = {
  ...newTrainer('Willow Creek Farm','Farm'),id:'demo',modules,
  zones:[
    {name:'North Orchard',crop:'Apple trees',moisture:42},
    {name:'East Field',crop:'Leafy greens',moisture:37},
    {name:'South Meadow',crop:'Cover crop',moisture:28}
  ],
  devices:[
    {name:'Main irrigation pump',type:'Pump',area:'Shared',status:'Online'},
    {name:'Orchard valve',type:'Valve',area:'North Orchard',status:'Online'},
    {name:'East Field sensor',type:'Soil sensor',area:'East Field',status:'Online'},
    {name:'South Meadow sensor',type:'Soil sensor',area:'South Meadow',status:'Offline'}
  ],
  programs:[{name:'Morning orchard watering',time:'06:30',minutes:20,zone:0,enabled:true}]
}
const key='farm-trainers-v1'
function initial():Data {
  try {
    const saved=JSON.parse(localStorage.getItem(key) || 'null')
    if(saved?.trainers?.some((t:Trainer)=>t.id===saved.selected)){
      for(const trainer of saved.trainers as Trainer[]){
        trainer.devices.forEach(d=>d.uid??=crypto.randomUUID())
      }
      return saved
    }
  } catch { /* Start a session even if storage is unavailable. */ }
  demo.devices.forEach(d=>d.uid=crypto.randomUUID())
  return {selected:'demo',trainers:[demo]}
}
export const useFarm=create<Data>(()=>initial())
useFarm.subscribe(data=>{
  try {localStorage.setItem(key,JSON.stringify(data))}
  catch {window.alert('Storage unavailable. Changes will only last for this session.')}
})
export function update(t:Trainer,changes:Partial<Trainer>,label:string,detail:string,measurement?:Partial<Pick<Log,'at'|'liters'|'zone'|'actor'>>){
  const logs=[{at:new Date().toISOString(),label,detail,actor:"Owner",...measurement},...t.logs]
  useFarm.setState(data=>({trainers:data.trainers.map(item=>item.id===t.id?inspect({...item,...changes,logs}):item)}))
}
export function pumpUnavailable(devices:Device[]){
  const pumps=devices.filter(item=>item.type==='Pump')
  return pumps.length>0 && pumps.every(item=>item.status!=='Online')
}
export const sharedType=(type:string)=>['Pump','Flow meter','Weather station','Weather data'].includes(type)
export const limitFor=(z:Zone)=>Number.isInteger(z.limit)&&z.limit!>0?z.limit!:60
export function selectedPump(t:Trainer,index:number){
  const pumps=t.devices.filter(d=>d.type==='Pump')
  return pumps.length===1?pumps[0]:pumps.find(d=>d.uid&&d.uid===t.zones[index]?.pump)
}
export function irrigationBlock(t:Trainer,index:number){
  if(t.review) return 'Review required'
  if(!t.modules.includes('Irrigation')) return 'Irrigation disabled'
  if(!t.zones[index]) return 'Missing zone'
  if(t.model==='Farm'){
    const valves=t.devices.filter(d=>d.type==='Valve' && d.area===t.zones[index].name)
    if(!valves.length) return 'Assign a valve'
    if(!valves.some(d=>d.status==='Online')) return 'Valve unavailable'
    const pump=selectedPump(t,index)
    if(!pump&&t.devices.some(d=>d.type==='Pump')) return 'Select a pump'
    if(pump&&pump.status!=='Online') return 'Pump unavailable'
  }
  return pumpUnavailable(t.devices)?'Pump unavailable':''
}
export function programBlock(t:Trainer,p:Program){
  if(!p.enabled) return 'Disabled'
  const block=irrigationBlock(t,p.zone)
  if(block) return block
  if(p.startMoisture===undefined&&p.stopMoisture===undefined) return ''
  const reading=soilReading(t,p.zone,Date.now())
  if(reading.state!=='Current'||reading.value===null) return 'Fresh reading required'
  if(p.startMoisture!==undefined&&reading.value>=p.startMoisture) return 'Waiting for dry soil'
  if(p.stopMoisture!==undefined&&reading.value>=p.stopMoisture) return 'Target reached'
  return ''
}

type Request={id:string,actor:string,program?:Program,minutes?:number,started?:number,until?:number,pump?:string,valve?:string}
type Log={at:string,label:string,detail:string,liters?:number,zone?:string,actor?:string,request?:string,source?:string}
function logRequest(t:Trainer,i:number,label:string,note:string,actor?:string){
  const r=t.requests?.[i]
  const zone=t.zones[i]?.name
  t.logs.unshift({at:new Date().toISOString(),label,detail:[zone,note].filter(Boolean).join(' · '),zone,
    actor:actor??r?.actor??'System',request:r?.id,source:r?.program?.name??'Manual'})
}
function copy(t:Trainer):Trainer{
  return {...t,queue:[...t.queue],requests:{...t.requests},logs:[...t.logs]}
}
function save(t:Trainer){
  useFarm.setState(data=>({trainers:data.trainers.map(item=>item.id===t.id?t:item)}))
}
function advance(t:Trainer){
  while(t.queue.length&&!t.review){
    const i=t.queue[0],r=t.requests![i]
    const outdated=r?.program&&!t.programs.some(p=>p.enabled&&JSON.stringify(p)===JSON.stringify(r.program))
    const problem=!r?'Missing request':outdated?'Program changed or disabled':r.program?programBlock(t,r.program):irrigationBlock(t,i)
    if(problem){
      logRequest(t,i,'Run failed',problem)
      t.queue.shift()
      delete t.requests![i]
      continue
    }
    const minutes=Math.min(limitFor(t.zones[i]),r.minutes||Infinity)
    const pump=selectedPump(t,i)
    const valve=t.devices.find(d=>d.type==='Valve'&&d.area===t.zones[i].name&&d.status==='Online')
    const started=Date.now()
    t.requests![i]={...r,started,until:started+minutes*60000,pump:pump?.uid,valve:valve?.uid}
    logRequest(t,i,'Run started',[valve?'Valve open (simulated)':'',pump?'Pump on (simulated)':'',minutes+' min max'].filter(Boolean).join(' · '))
    break
  }
}
function hold(t:Trainer,reason:string){
  const zone=t.queue[0]
  logRequest(t,zone,'Run failed',reason+' · Output state unknown','System')
  t.review={zone,reason,pending:t.queue.slice(1)}
  t.queue=[]
}
export function inspect(t:Trainer){
  if(!t.queue.length||t.review) return t
  const i=t.queue[0],r=t.requests?.[i]
  const reason=irrigationBlock(t,i)
  const lost=[r?.valve,r?.pump].some(id=>id&&!t.devices.some(d=>d.uid===id&&d.status==='Online'))
  if(reason||lost||!r?.until||!Number.isFinite(r.until)){
    const next=copy(t)
    hold(next,reason||(lost?'Connection lost':'Unverified previous run'))
    return next
  }
  const target=r.program?.stopMoisture
  const soil=target===undefined?null:soilReading(t,i,Date.now())
  const reached=soil?.state==='Current'&&soil.value!==null&&soil.value>=target!
  if(Date.now()<r.until&&!reached) return t
  return finish(t,i,true,'System',reached?'Moisture target reached':'Time limit reached')
}
function finish(t:Trainer,i:number,complete:boolean,actor:string,note=''){
  const next=copy(t)
  const active=next.queue[0]===i
  const r=next.requests?.[i]
  logRequest(next,i,!active?'Removed from queue':complete?'Run completed':'Run stopped',
    [note,active&&r?.pump?'Pump off (simulated)':'',active&&r?.valve?'Valve closed (simulated)':''].filter(Boolean).join(' · '),actor)
  next.queue=next.queue.filter(n=>n!==i)
  delete next.requests![i]
  if(active) advance(next)
  return next
}
export function resolveReview(t:Trainer){
  if(!t.review) return
  const next=copy(t)
  logRequest(next,t.review.zone,'Review completed','Outputs confirmed off in simulation','Owner')
  delete next.requests![t.review.zone]
  next.queue=t.review.pending
  next.review=undefined
  advance(next)
  save(next)
}
export function run(t:Trainer,index:number,complete=false,program?:Program,actor='Owner',minutes?:number){
  if(!t.zones[index]||t.review||useFarm.getState().trainers.find(item=>item.id===t.id)!==t) return
  const checked=inspect(t)
  if(checked!==t) return save(checked)
  if(t.queue.includes(index)){
    if(program||(complete&&t.queue[0]!==index)) return
    return save(finish(t,index,complete,actor))
  }
  if(complete||program&&program.zone!==index||minutes!==undefined&&(!Number.isInteger(minutes)||minutes<=0)) return
  const next=copy(t)
  const problem=program?programBlock(t,program):irrigationBlock(t,index)
  next.requests![index]={id:crypto.randomUUID(),actor,program,minutes:program?program.stopMoisture===undefined?program.minutes:undefined:minutes}
  if(problem){
    logRequest(next,index,'Run failed',problem)
    delete next.requests![index]
  }else{
    next.queue.push(index)
    if(t.queue.length) logRequest(next,index,'Run queued','')
    else advance(next)
  }
  save(next)
}
export function tick(){
  const data=useFarm.getState()
  const trainers=data.trainers.map(inspect)
  if(trainers.some((t,i)=>t!==data.trainers[i])) useFarm.setState({trainers})
}
export function download(t:Trainer){
  const rows=[['Time','Event','Details','Zone','Actor','Source','Request ID'],...t.logs.map(log=>[log.at,log.label,log.detail,log.zone??'',log.actor??'',log.source??'',log.request??''])]
  const csv=rows.map(row=>row.map(value=>{
    const clean=/^[=+@\s-]/.test(value)?"'"+value:value
    return '"'+clean.replaceAll('"','""')+'"'
  }).join(',')).join('\r\n')
  const anchor=document.createElement('a')
  anchor.href=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'}))
  anchor.download='farm-trainers-log.csv'
  anchor.click()
  setTimeout(()=>URL.revokeObjectURL(anchor.href),1000)
}
