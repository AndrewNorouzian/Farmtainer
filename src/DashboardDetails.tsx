import {useEffect,useRef,useState,type FormEvent} from 'react'
import {CloudSun,TriangleAlert,ChevronRight,Activity} from 'lucide-react'
import {Button} from './button'
import type {Editor} from './Editor'
import {Panel,Row,Status} from './Panel'
import {formatValues,instruments,readingState,sensorModule,validValues,weeklyActivity} from './monitoring'
import {programBlock,nodeGroups,pumpUnavailable,run,update,type Device,type Trainer} from './store'
import {Water} from './Water'

type Props={t:Trainer,edit:(e:Editor)=>void,now:number}
const stamp=(at:string)=>new Date(at).toLocaleString('en',{month:'short',day:'numeric',hour:'numeric',minute:'2-digit'})
const sensorIndices=(t:Trainer)=>t.devices.flatMap((d,i)=>
  instruments[d.type]&&d.area!=='Unassigned'&&t.modules.includes(sensorModule(d))?[i]:[])

function ReadingDialog({t,index,close}:{t:Trainer,index:number,close:()=>void}){
  const dialog=useRef<HTMLDialogElement>(null)
  const d=t.devices[index]
  const [error,setError]=useState('')
  useEffect(()=>{dialog.current?.showModal()},[])
  function save(event:FormEvent<HTMLFormElement>){
    event.preventDefault()
    const form=new FormData(event.currentTarget)
    const values=instruments[d.type]!.map((_,i)=>Number(form.get('field'+i)))
    if(!validValues(d,values)||d.status!=='Online') return setError('Check the values and the device connection.')
    const at=new Date().toISOString()
    const devices=t.devices.map((item,i)=>index===i?{...d,reading:{at,values}}:item)
    update(t,{devices},'Reading recorded',[d.name,d.area,formatValues(d,values)].join(' · '),
      {at,zone:d.area,liters:d.type==='Flow meter'?values[1]:undefined})
    close()
  }
  return <dialog ref={dialog} onCancel={close} aria-labelledby="reading-title"><form onSubmit={save}>
    <div className="dialog-head"><h2 id="reading-title">Record sample reading</h2>
      <button type="button" className="icon-button" aria-label="Close" onClick={close}>×</button></div>
    <p>{d.name} · {d.area}</p>
    {instruments[d.type]!.map(({label,unit,min,max},i)=><label className="field" key={label}>
      {label}{unit?' ('+unit+')':''}<input name={'field'+i} type="number" step="any" min={min} max={max} required/>
    </label>)}
    <p>Simulation only. This entry is saved to this Tainer’s local activity log.</p>
    {error&&<p role="alert">{error}</p>}
    <div className="form-actions"><Button type="button" onClick={close}>Cancel</Button><Button variant="default">Save reading</Button></div>
  </form></dialog>
}

export function Queue({t}:{t:Trainer}){
  const on=t.queue.length>0
  const pump=t.review?'Status unknown':!t.devices.some(d=>d.type==='Pump')?'No pump':pumpUnavailable(t.devices)?'Pump unavailable':on?'Pump running':'Pump on standby'
  const programs=t.programs.filter(p=>p.enabled)
  return <>
    <Panel title="Irrigation queue" action={<a className="text-link" href="#irrigation">Manage</a>}>
      <div className="queue-summary"><strong>{pump}</strong><span>{Math.max(0,t.queue.length-1)} waiting</span></div>
      {t.review?<p>Queue paused for review.</p>:!on&&<p>Queue empty. Select a ready area to start a run.</p>}
      {t.queue.map((z,i)=><Row key={z} name={t.zones[z].name} detail={i?'Waiting · '+i:'Watering now'}>
        <Button className={i?"":"stop-run"} onClick={()=>run(t,z)}>{i?'Remove':'Stop'}</Button>
        {!i&&<Button variant="default" onClick={()=>run(t,z,true)}>Complete</Button>}
      </Row>)}
    </Panel>
    <Panel title="Irrigation programs" action={<a className="text-link" href="#irrigation/programs">All programs</a>}>
      {!programs.length&&<p>No enabled programs.</p>}
      {programs.map((p,i)=>{
        const blocked=programBlock(t,p)
        const start=p.startMoisture===undefined?p.time:'Below '+p.startMoisture+'%'
        const stop=p.stopMoisture===undefined?p.minutes+' min':'Until '+p.stopMoisture+'%'
        return <Row key={i} name={p.name} detail={[t.zones[p.zone]?.name,start,stop].join(' · ')}>
          <Status label={blocked||'Enabled'}/>
        </Row>
      })}
    </Panel>
  </>
}

function Equipment({t,edit,now}:Props){
  const nodes=nodeGroups(t).filter(([i])=>t.devices[i].node)
  const standalone=t.devices.filter(d=>!d.node).length
  const alerts=t.devices.flatMap((d,index)=>{
    const state=readingState(d,now)
    const bad=d.status!=='Online'||(d.area!=='Unassigned'&&t.modules.includes(sensorModule(d))&&['Invalid','Stale'].includes(state))
    if(!bad) return []
    const critical=d.type==='Pump'&&pumpUnavailable(t.devices)&&t.modules.includes('Irrigation')
    return [{d,index,state,critical}]
  }).sort((a,b)=>Number(b.critical)-Number(a.critical))
  return <>
    <Panel title="Equipment alerts" action={<a className="text-link" href="#equipment">View nodes</a>}>
      {!alerts.length&&<p>{t.devices.length?'No equipment alerts.':'Register a node to monitor equipment.'}</p>}
      {alerts.map(({d,index,state,critical})=><button key={index} type="button" className="device-alert" onClick={()=>edit({kind:'device',index})}>
        <TriangleAlert/><span><strong>{d.name}</strong><small>{critical?'Irrigation blocked':d.area} · {state}</small></span><ChevronRight/>
      </button>)}
    </Panel>
    <Panel title="Nodes & devices" action={<button className="text-link" onClick={()=>edit({kind:'node'})}>+ Register</button>}>
      <p>{nodes.length} registered nodes · {standalone} standalone devices</p>
      {nodes.map(indices=>{
        const node=t.devices[indices[0]].node!
        const online=indices.filter(i=>t.devices[i].status==='Online').length
        return <Row key={node.id} name={node.name} detail={node.id}>
          <Status tone={online<indices.length?'warn':'ok'} label={online+'/'+indices.length+' online'}/>
        </Row>
      })}
      <details className="device-list"><summary>All devices ({t.devices.length})</summary>
        {t.devices.map((d,i)=><Row key={i} name={d.name} detail={d.area}>
          <button className="text-link" onClick={()=>edit({kind:'device',index:i})}>{d.status} ›</button>
        </Row>)}
      </details>
    </Panel>
  </>
}

export function latestWeather(t:Trainer,now:number){
  const sources=t.devices.filter(d=>d.type.startsWith('Weather')&&d.area!=='Unassigned')
  const live=sources.filter(d=>readingState(d,now)==='Current').sort((a,b)=>Date.parse(b.reading!.at)-Date.parse(a.reading!.at))[0]
  if(live) return {temperature:live.reading!.values[0],humidity:live.reading!.values[1],rain:live.reading!.values[2],label:stamp(live.reading!.at)}
  if(t.id==='demo'&&!sources.length) return {temperature:23,humidity:61,rain:undefined,label:'Partly cloudy · Sample'}
}

function Sensors({t,edit,now}:Props){
  const [record,setRecord]=useState<number>()
  const sensors=sensorIndices(t)
  const current=sensors.filter(i=>readingState(t.devices[i],now)==='Current').length
  function stateText(d:Device){
    const state=readingState(d,now)
    return state==='Current'?stamp(d.reading!.at):state
  }
  return <div id="sensor-readings" tabIndex={-1}><Panel title="Sensor readings" action={<a href="#zones" className="text-link">Assignments</a>}>
    {!sensors.length?<p>No sensors assigned to active modules. <a className="text-link" href="#equipment">View nodes</a></p>:
      <p>{current} of {sensors.length} current · Entries older than 24 hours are marked stale.</p>}
    {sensors.map(i=>{
      const d=t.devices[i]
      const valid=d.reading&&validValues(d,d.reading.values)
      const sample=d.type==='Soil sensor'&&t.id==='demo'?t.zones.find(z=>z.name===d.area)?.moisture:null
      const value=valid?formatValues(d,d.reading!.values):sample!=null&&!d.reading?sample+'% sample':'—'
      return <div key={i} className="sensor-line">
        <div><strong>{d.name}</strong><small>{d.area} · {d.type}</small></div>
        <div><strong>{value}</strong><small>{sample!=null&&!d.reading&&d.status==='Online'?'Demo data':stateText(d)}</small>
          {valid&&readingState(d,now)!=='Current'&&<small>{stamp(d.reading!.at)}</small>}</div>
        {d.status==='Online'?<button className="text-link" aria-label={'Record '+d.name} onClick={()=>setRecord(i)}>Record</button>:
          <button className="text-link" onClick={()=>edit({kind:'device',index:i})}>Review</button>}
      </div>
    })}
    {record!==undefined&&<ReadingDialog index={record} t={t} close={()=>setRecord(undefined)}/>}
  </Panel></div>
}
export function DashboardDetails(props:Props){
  const {t,now}=props
  const water=t.modules.includes('Irrigation')
  const weather=t.modules.includes('Weather Station')
  const conditions=latestWeather(t,now)
  const maps=t.model==='Farm'&&t.mapsEnabled!==false
  const {recent,results}=weeklyActivity(t,now)
  const enabled=[...(maps?['Maps']:[]),...t.modules]
  return <div className="farm-feed">
    <div>
      {water&&<Queue t={t}/>}
      {!!t.modules.length&&<Sensors {...props}/>}
      {water&&<Water trainer={t} now={now}/>}
      <Panel title="Activity · last 7 days" action={<a className="text-link" href="#reports">View logs</a>}>
        <div className="report-counts">{['Completed','Stopped','Readings'].map((title,i)=>
          <div key={title}><strong>{results[i]}</strong><small>{title}</small></div>)}</div>
        {!recent.length&&<p>No activity in the last seven days.</p>}
        {recent.slice(0,4).map((log,i)=><Row key={i} name={log.label} detail={log.detail}>
          <time dateTime={log.at}>{stamp(log.at)}</time>
        </Row>)}
      </Panel>
    </div>
    <div>
      <Equipment {...props}/>
      {weather&&<Panel title="Weather station" action={<CloudSun/>}>
        {conditions?<><p>{conditions.label}</p>
          <Row name="Temperature">{conditions.temperature} °C</Row><Row name="Humidity">{conditions.humidity}%</Row>
          {conditions.rain!==undefined&&<Row name="Rainfall">{conditions.rain} mm</Row>}</>:<p>No current weather reading.</p>}
      </Panel>}
      <Panel title="Active modules" action={<a href="#settings" className="text-link">Settings</a>}>
        {!enabled.length&&<p>No modules enabled.</p>}
        {enabled.map(name=>{
          const sources=sensorIndices(t).filter(i=>sensorModule(t.devices[i])===name)
          const status=name==='Maps'?(t.mapCenter?'Configured':'Sample location'):
            name==='Irrigation'?(t.review?'Paused':pumpUnavailable(t.devices)?'Pump unavailable':t.queue.length?'Running':'Idle'):
            name==='Weather Station'&&conditions?(conditions.rain===undefined?'Sample weather':'Current'):
            sources.length?sources.filter(i=>readingState(t.devices[i],now)==='Current').length+' of '+sources.length+' current':'No sensors assigned'
          return <Row key={name} name={name} detail={status}><Activity size={16}/></Row>
        })}
      </Panel>
    </div>
  </div>
}
