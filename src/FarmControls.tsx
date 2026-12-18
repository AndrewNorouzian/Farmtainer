import {useState} from 'react'
import {OctagonX,TriangleAlert} from 'lucide-react'
import {Panel,Row} from './Panel'
import {Button} from './button'
import {download,irrigationBlock,limitFor,programBlock,resolveReview,run,update,type Trainer} from './store'
import {permissions,scopedHistory,type Member} from './access'
import type {Editor} from './Editor'
import {soilReading} from './monitoring'
import {Water} from './Water'

export function ZonePolicy({t,i}:{t:Trainer,i:number}){
  const z=t.zones[i]
  const pumps=t.devices.filter(d=>d.type==='Pump')
  const locked=t.queue.includes(i)||!!t.review
  return <form className="policy" onSubmit={e=>{
    e.preventDefault()
    if(locked)return
    const data=new FormData(e.currentTarget)
    const limit=Number(data.get('limit'))
    const pump=String(data.get('pump')||'')
    if(!Number.isSafeInteger(limit)||limit<1||pumps.length>1&&!pumps.some(d=>d.uid===pump))return
    update(t,{zones:t.zones.map((item,k)=>k===i?{...z,limit,pump}:item)},'Irrigation settings saved',z.name+' · '+limit+' min',{zone:z.name})
  }}>
    <label>Maximum minutes<input type="number" name="limit" min="1" step="1" required disabled={locked} defaultValue={limitFor(z)}/></label>
    {pumps.length>1&&<label>Assigned pump<select name="pump" required disabled={locked} defaultValue={z.pump||''}>
      <option value="">Select pump</option>{pumps.map(p=><option key={p.uid} value={p.uid}>{p.name} · {p.status}</option>)}
    </select></label>}
    <Button disabled={locked}>Save limits</Button>
  </form>
}

export function RunControl({t,i,actor='Owner'}:{t:Trainer,i:number,actor?:string}){
  const [minutes,set]=useState('')
  const pos=t.queue.indexOf(i)
  const cap=limitFor(t.zones[i])
  if(pos>=0)return <Button className={pos===0?'stop-run':'run-button'} onClick={()=>run(t,i,false,undefined,actor)}>{pos===0?<><OctagonX/>Stop</>:'Remove'}</Button>
  return <form className="manual-run" onSubmit={e=>{e.preventDefault();run(t,i,false,undefined,actor,minutes?Number(minutes):undefined)}}>
    <label>Minutes<input type="number" min="1" step="1" max={cap} placeholder={String(cap)} value={minutes} onChange={e=>set(e.target.value)}/></label>
    <Button variant="default" className="run-button" disabled={!!irrigationBlock(t,i)}>{t.queue.length?'Queue':'Start run'}</Button>
  </form>
}

export function RunBanner({t}:{t:Trainer}){
  const i=t.queue[0]
  if(t.review)return <div className="run-banner" role="alert">
    <TriangleAlert/><div><strong>{t.name} · Queue paused · {t.zones[t.review.zone]?.name}</strong>
    <small>{t.review.reason} · Output state unknown · {t.review.pending.length} waiting</small></div>
    <Button onClick={()=>resolveReview(t)}>Confirm outputs off &amp; resume</Button>
  </div>
  if(i===undefined)return null
  const r=t.requests?.[i]
  return <div className="run-banner" role="status"><div><strong>{t.name} · {t.zones[i].name} · Watering</strong>
    <small>Simulated · {r?.program?.name??'Manual'}{r?.until?' · Ends by '+new Date(r.until).toLocaleTimeString('en'):''}</small></div>
    <RunControl t={t} i={i}/>
  </div>
}

export function NodeConnection({t,indices,actor='Owner'}:{t:Trainer,indices:number[],actor?:string}){
  const node=t.devices[indices[0]].node
  if(!node)return null
  const online=indices.some(i=>t.devices[i].status==='Online')
  return <div className="actions">
    <small>{node.lastSeen?'Last contact '+new Date(node.lastSeen).toLocaleString('en'):'No recorded contact'}</small>
    <Button disabled={indices.every(i=>t.devices[i].status==='Maintenance')} onClick={()=>{
      const at=new Date().toISOString()
      const devices=t.devices.map((d,i)=>indices.includes(i)&&d.status!=='Maintenance'?
        {...d,status:online?'Offline':'Online',node:{...d.node!,lastSeen:online?d.node?.lastSeen:at}}:d)
      update(t,{devices},online?'Node disconnected':'Node connected',node.name,{actor,zone:node.scope})
    }}>{online?'Simulate disconnect':'Simulate connection'}</Button>
  </div>
}

export function Report({t,scope}:{t:Trainer,scope?:string[]}){
  const [zone,setZone]=useState('')
  const [query,search]=useState('')
  const [event,setEvent]=useState('')
  const [from,start]=useState('')
  const [to,end]=useState('')
  const areas=scope??t.zones.map(z=>z.name)
  const invalid=!!from&&!!to&&from>to
  const history=scopedHistory(t,scope)
  const logs=history.filter(l=>{
    const d=new Date(l.at)
    const day=[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-')
    return !invalid&&(!zone||l.zone===zone)&&(!from||day>=from)&&(!to||day<=to)&&(!event||l.label===event)&&
      [l.detail,l.label,l.actor,l.source].join(' ').toLowerCase().includes(query.trim().toLowerCase())
  })
  const volume=logs.filter(l=>l.liters!==undefined)
  return <>
    <Panel title="Activity log" action={<Button disabled={!logs.length} onClick={()=>download({...t,logs})}>Export log CSV</Button>}>
      <div className="report-filters">
        <label>Zone<select value={zone} onChange={e=>setZone(e.target.value)}><option value="">All permitted</option>{areas.map(a=><option key={a}>{a}</option>)}</select></label>
        <label>From<input type="date" value={from} onChange={e=>start(e.target.value)}/></label>
        <label>Through<input type="date" value={to} onChange={e=>end(e.target.value)}/></label>
        <label>Event<select value={event} onChange={e=>setEvent(e.target.value)}><option value="">All events</option>{[...new Set(history.map(l=>l.label))].map(l=><option key={l}>{l}</option>)}</select></label>
        <label>Search<input type="search" value={query} onChange={e=>search(e.target.value)}/></label>
      </div>
      {invalid?<p role="alert">End date must be on or after the start date.</p>:<p>{logs.length} events · {logs.filter(l=>l.label==='Run completed').length} completed · {logs.filter(l=>l.label==='Run failed').length} failed · {volume.length?volume.reduce((a,l)=>a+l.liters!,0).toLocaleString('en')+' L recorded':'No attributed volume'}</p>}
      {logs.map((l,i)=><Row key={i} name={l.label} detail={[l.detail,l.actor,l.source].filter(Boolean).join(' · ')}><small>{new Date(l.at).toLocaleString('en')}</small></Row>)}
    </Panel>
    {!scope&&!zone&&!from&&!to&&!query&&!event&&t.modules.includes('Irrigation')&&<Water trainer={t}/>}
  </>
}

export function membersFor(t:Trainer):Member[]{
  try{return (JSON.parse(localStorage.getItem('farm-central-users-v1')??'[]') as Member[]).filter(m=>m.trainers.includes(t.id))}
  catch{return []}
}
export function MemberView({t,member,edit}:{t:Trainer,member:Member,edit:(e:Editor)=>void}){
  const {role,manager,scope,permitted,manual}=permissions(t,member)
  const water=permitted('Irrigation')
  const actor=member.name
  const open=(e:Editor)=>edit({...e,scope,actor})
  return <div className="member-view">
    <h1>{t.name} · {role}</h1>
    {manual&&scope.includes(t.zones[t.queue[0]]?.name)&&<div className="run-banner"><strong>{t.zones[t.queue[0]].name} · Watering</strong><RunControl t={t} i={t.queue[0]} actor={actor}/></div>}
    {!scope.length&&<p>No zones assigned. Select zones in Users → Permissions.</p>}
    {scope.length>0&&manager&&<div className="actions"><Button onClick={()=>open({kind:'node'})}>Register local node</Button>
      {water&&<Button onClick={()=>open({kind:'program'})}>New program</Button>}</div>}
    {t.zones.map((z,i)=>{
      if(!scope.includes(z.name)) return null
      const pos=t.queue.indexOf(i)
      const reading=soilReading(t,i,Date.now())
      return <Panel key={i} title={z.name} action={manual&&<RunControl t={t} i={i} actor={actor}/>}>
        <p>{z.crop}{water?' · '+(pos===0?'Watering':pos>0?'Queued':irrigationBlock(t,i)||'Ready'):''}
        {permitted('Environmental Monitoring')&&reading.value!==null?' · '+reading.value+'% '+reading.state:''}</p>
        {manager&&<Button onClick={()=>open({kind:'assign',index:i})}>Add device</Button>}
        {t.devices.map((d,k)=>d.area===z.name&&<Row key={k} name={d.name} detail={d.status}>
          {manager&&<Button onClick={()=>open({kind:'device',index:k})}>Edit</Button>}</Row>)}
        {water&&t.programs.map((p,k)=>p.zone===i&&<Row key={k} name={p.name} detail={programBlock(t,p)||'Enabled'}>
          {manager&&<Button onClick={()=>open({kind:'program',index:k})}>Edit</Button>}</Row>)}
      </Panel>
    })}
    {manager&&t.devices.map((d,i)=>d.node?.scope&&scope.includes(d.node.scope)&&d.node.output===1&&<Panel key={i} title={d.node.name}>
      <NodeConnection t={t} actor={actor} indices={t.devices.flatMap((item,k)=>item.node?.id===d.node?.id?[k]:[])}/>
    </Panel>)}
    <Report t={t} scope={scope}/>
  </div>
}
