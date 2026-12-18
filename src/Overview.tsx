import {useEffect,useState} from 'react'
import {Layers,Cpu,Droplet,Droplets,CloudSun,ArrowUpRight,Play,Square,CircleCheck,TriangleAlert,Clock,Power,Settings2 as ValveIcon} from 'lucide-react'
import {irrigationBlock,modules,selectedPump,run,type Trainer} from './store'
import {DashboardDetails,latestWeather} from './DashboardDetails'
import type {Editor} from './Editor'
import {moistureSummary} from './monitoring'
import {Button} from './button'
import {SatelliteMap} from './SatelliteMap'

export function Overview({t,area,edit}:{t:Trainer,area:string,edit:(e:Editor)=>void}){
  const [clock,setClock]=useState(Date.now)
  useEffect(()=>{
    const timer=window.setInterval(()=>setClock(Date.now()),30000)
    return ()=>window.clearInterval(timer)
  },[])
  const now=Math.max(clock,Date.now())
  const weather=t.modules.includes(modules[1])&&latestWeather(t,now)
  const [selected,select]=useState(t.queue[0]??0)
  const zone=t.zones[selected]
  const position=t.queue.indexOf(selected)
  const blocked=irrigationBlock(t,selected)
  const offline=t.devices.filter(d=>d.status!=='Online')
  const moisture=moistureSummary(t,now)
  const irrigate=t.modules.includes('Irrigation')
  const monitor=t.modules.includes(modules[2])
  const map=t.model==='Farm'&&t.mapsEnabled!==false
  const ready=t.zones.filter((_,i)=>!irrigationBlock(t,i)).length
  const chosen=selectedPump(t,selected)
  const pump=t.review?'Pump unknown':chosen?(chosen.status!=='Online'?'Pump offline':t.queue.length&&selectedPump(t,t.queue[0])===chosen?'Pump on':'Pump standby'):t.devices.some(d=>d.type==='Pump')?'Select pump':'No pump'
  const valve=t.devices.filter(d=>d.type==='Valve'&&d.area===zone?.name)
  const valveState=t.review?.zone===selected?'Valve unknown':!valve.length?'No valve':valve.every(d=>d.status!=='Online')?'Valve offline':position===0?'Valve open':'Valve closed'
  const metrics=[
    [Layers,area+'s',t.zones.length,'#zones',irrigate?ready+' ready':t.model],
    [Cpu,'Devices online',(t.devices.length-offline.length)+' / '+t.devices.length,'#equipment',offline.length?offline.length+' unavailable':t.devices.length?'All online':'No devices'],
    ...(irrigate?[[Droplet,'Irrigation',t.review?'Paused':t.queue.length?'Running':ready?'Idle':'Blocked','#irrigation',Math.max(0,t.queue.length-1)+' waiting'] as const]:[]),
    ...(monitor?[[Droplets,'Avg. moisture',moisture.mean===null?'—':moisture.mean+'%','#sensor-readings',
      moisture.count?moisture.count+(moisture.sample?' sample':' current')+(moisture.count!==1&&moisture.sample?'s':''):'No readings'] as const]:[])
  ] as const
  function configure(){
    if(blocked==='Select a pump'){location.hash='zones';return}
    if(blocked==='Assign a valve') return edit({kind:'assign',index:selected})
    const index=t.devices.findIndex(d=>blocked==='Pump unavailable'?d===chosen:d.type==='Valve'&&d.area===zone.name)
    if(index>=0) edit({kind:'device',index})
  }
  return <div className="dashboard">
    <div className="farm-title">
      {t.photo&&<img alt="" src={t.photo}/>}
      <h1 dir="auto">{t.name}</h1>
      {weather&&<span title={weather.label}><CloudSun/>{weather.temperature} °C <span>{weather.rain===undefined?'Partly cloudy':weather.humidity+'% humidity'}</span></span>}
      <Button asChild variant="default"><a href={irrigate?'#irrigation':'#setup'}>{irrigate?<><Droplet/>Irrigation</>:'Set up Tainer'}<ArrowUpRight/></a></Button>
    </div>
    <section className="farm-metrics" aria-label="Workspace metrics">
      {metrics.map(([Icon,label,value,url,note])=><a key={label} data-tone={url==="#equipment"&&offline.length?"warning":url==="#irrigation"&&t.review?"error":url==="#sensor-readings"||url==="#irrigation"&&t.queue.length?"water":undefined} href={url==='#sensor-readings'?'#overview':url} onClick={event=>{
        if(url!=='#sensor-readings') return
        event.preventDefault()
        const section=document.getElementById('sensor-readings')
        section?.focus({preventScroll:true})
        section?.scrollIntoView({block:'start'})
      }}>
        <Icon/><span>{label}</span><strong>{value}</strong><small>{url==="#equipment"&&!!offline.length&&<TriangleAlert/>}{note}</small>
      </a>)}
    </section>
    <div className={'field-overview'+(map?'':' no-map')}>
      {map&&<div className="field-map">
        <div className="field-heading"><h2>Farm map</h2><a href="#maps">Open map <ArrowUpRight/></a></div>
        <SatelliteMap trainer={t} overview={{selected,select}}/>
      </div>}
      <section className="field-list">
        <div className="field-heading"><h2>{area} status</h2><a href="#zones">Manage <ArrowUpRight/></a></div>
        {!zone&&<button className="text-link" onClick={()=>edit({kind:'zone'})}>+ Add {area.toLowerCase()}</button>}
        <div className="field-rows">
          {t.zones.map((item,i)=>{
            const reading=moisture.areas[i]
            const status=t.queue.includes(i)?(i===t.queue[0]?'Watering':'Queued'):irrigate?irrigationBlock(t,i)||'Ready':''
            const StatusIcon=status==="Ready"?CircleCheck:status==="Queued"?Clock:status==="Watering"?Droplet:TriangleAlert
            return <button type="button" key={i} aria-pressed={selected===i} onClick={()=>select(i)}>
            <span className="zone-id">{String(i+1).padStart(2,'0')}</span>
            <span><strong dir="auto">{item.name}</strong><small>{item.crop}</small>{status&&<span className="zone-state" data-state={status}><StatusIcon/>{status==="Assign a valve"?"No valve":status}</span>}</span>
            {monitor&&<span className="moisture-value"><span><Droplet/>{reading.value===null?'—':reading.value+'%'}</span>
              <small>{reading.state}</small></span>}
          </button>})}
        </div>
        {irrigate&&zone&&<div className="field-hardware"><span><ValveIcon/>{valveState}</span><span><Power/>{pump}</span></div>}
        {irrigate&&zone&&<div className="field-action" aria-live="polite">
          <div><small>{zone.name}</small><strong>{position===0?'Watering':position>0?'Queued':blocked||'Ready to irrigate'}</strong></div>
          {t.review?<span>Review required</span>:blocked&&position<0?<Button onClick={configure}>{blocked==='Assign a valve'?'Add device':'Review'}</Button>:
            <Button className={position===0?"stop-run":"run-button"} variant="default" onClick={()=>run(t,selected)}>{position<0?<Play/>:<Square/>}{position===0?'Stop':position>0?'Remove':t.queue.length?'Queue':'Start run'}</Button>}
        </div>}
      </section>
    </div>
    <DashboardDetails t={t} now={now} edit={edit}/>
  </div>
}
