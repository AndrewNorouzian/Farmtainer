import {useEffect,useState} from 'react'
import {createRoot} from 'react-dom/client'
import {LayoutGrid,Droplet,Layers,Cpu,Clock,ChartColumn,Settings,Sprout,Menu,Sun,Moon,Map,ChevronRight,TriangleAlert,PanelLeft,Warehouse,ChevronDown,UserRound} from 'lucide-react'
import {Panel,Row,Status} from './Panel'
import {Overview} from './Overview'
import {soilReading} from './monitoring'
import {ZonePolicy,RunControl,RunBanner,Report,MemberView,membersFor,NodeConnection} from './FarmControls'
import './farm-controls.css'
import {useFarm,areaName,nodeGroups,programBlock,tick,modules,update,run,irrigationBlock,type Trainer} from './store'
import {EditDialog,type Editor} from './Editor'
import {Button} from './button'
import '@fontsource-variable/inter'
import '@fontsource-variable/vazirmatn'
import './style.css'
import './dashboard.css'
import {FarmMap} from './FarmMap'
import {SatelliteMap} from './SatelliteMap'
import {TrainerPhotoSettings} from './TrainerPhotoSettings'
import {Directory} from './Directory'
import './redesign.css'
import './glass.css'
import './operations.css'
import {centralTabs} from './CentralSections'
import '@fontsource-variable/plus-jakarta-sans'
import './neumorphic.css'

const pages=[
  ['overview','Dashboard',LayoutGrid],['maps','Maps',Map],['irrigation','Irrigation',Droplet],['zones','Zones & houses',Layers],
  ['equipment','Nodes',Cpu],['reports','Reports & logs',ChartColumn],
  ['settings','Tainer settings',Settings]
] as const
const currentPage=()=>{
  const id=location.hash.slice(1)
  if(id==='programs'||id==='irrigation/programs') return ['programs','Irrigation'] as const
  if(id==='setup') return ['setup','Initial setup'] as const
  return pages.find(([page])=>page===id) ?? (id==='map-settings' ? ['map-settings','Map settings'] as const : undefined) ?? centralTabs.find(([page])=>page===id) ?? centralTabs[0]
}
function Areas({t,controls=false,setup=false}:{t:Trainer,controls?:boolean,setup?:boolean}){
  if(!t.zones.length) return <p>Add a growing area in <a className="text-link" href="#zones">Zones &amp; houses</a>.</p>
  return t.zones.map((zone,i)=>{
    const pos=t.queue.indexOf(i)
    const blocked=irrigationBlock(t,i)
    const reading=soilReading(t,i,Date.now())
    const moisture=t.modules.includes(modules[2])&&reading.value!==null?' · '+reading.value+'% soil moisture ('+reading.state+')':''
    return <Row key={i} name={zone.name} detail={zone.crop+moisture}>
      {blocked && t.model==='Farm' ? (setup?<Status label={blocked}/>:<a href={blocked==='Assign a valve'?'#zones':'#setup'} className="pill warn"><TriangleAlert/>{blocked}</a>) :
        t.modules.includes('Irrigation')&&<Status label={pos<0?'Ready':pos>0?'Queued':'Running'}/>}
      {controls&&<RunControl t={t} i={i}/>}
    </Row>
  })
}
function Irrigation({t}:{t:Trainer}){
  const pumps=t.devices.filter(d=>d.type==='Pump')
  const ready=t.zones.filter((_,index)=>!irrigationBlock(t,index)).length
  const active=t.zones[t.queue[0]]
  const offline=pumps.length>0&&pumps.every(d=>d.status!=='Online')
  return <>
    <section className="run-summary" data-running={!!active} aria-label="Irrigation status">
      <div><Droplet/><small>Current run</small><strong>{t.review?'Paused':active?.name??'Idle'}</strong></div>
      <div><Layers/><small>Ready areas</small><strong>{ready} / {t.zones.length}</strong></div>
      <div><Clock/><small>Waiting</small><strong>{Math.max(0,t.queue.length-1)}</strong></div>
      <div><Cpu/><small>Pump</small><strong>{t.review?'Unknown':!pumps.length?'Not configured':offline?'Unavailable':active?'Running':'Standby'}</strong></div>
    </section>
    <div className="grid irrigation-grid">
      <Panel title="Manual control" action={<a className="text-link" href="#zones">Manage devices</a>}><Areas t={t} controls/></Panel>
      <div>
        <Panel title="Irrigation queue">
          {t.queue.map((z,i)=><Row key={z} name={t.zones[z].name}><Status label={i?'Queued':'Running'}/></Row>)}
          {!active&&!t.review&&<p>Start a run to see it here. Additional runs will wait their turn.</p>}
          {active&&<Button className="mt-4" variant="default" onClick={()=>run(t,t.queue[0],true)}>Complete current run</Button>}
        </Panel>
        <Panel title="Programs" action={<a className="text-link" href="#irrigation/programs">View all</a>}>
          <p>{t.programs.filter(p=>p.enabled).length} enabled · Runs advance manually in simulation.</p>
        </Panel>
      </div>
    </div>
  </>
}

function NodeRows({t,indices,edit}:{t:Trainer,indices:number[],edit:(editor:Editor)=>void}){
  const [expanded,setExpanded]=useState(false)
  const first=t.devices[indices[0]]
  const node=first.node
  const statuses=new Set(indices.map(i=>t.devices[i].status))
  const status=statuses.size===1?first.status:'Mixed'
  const model=node?.model??(node?'Valve controller':first.type)
  const detailsId='node-outputs-'+indices[0]
  return <tbody>
    <tr>
      <th scope="row">
        <button type="button" aria-expanded={expanded} aria-controls={detailsId} onClick={()=>setExpanded(!expanded)}>
          <ChevronRight/><span>{node?.name??first.name}</span>
        </button>
      </th>
      <td>{model}</td>
      <td className="node-count">{indices.length}</td>
      <td><Status label={status}/></td>
    </tr>
    <tr hidden={!expanded} id={detailsId}>
      <td colSpan={4} className="node-details">
        <NodeConnection t={t} indices={indices}/>
        {node?<p>Node ID · {node.id}{node.serial&&<> &nbsp; Serial · {node.serial}</>}</p>:<p>Standalone device</p>}
        {indices.map(index=>{
          const device=t.devices[index]
          return <Row key={index} name={device.name} detail={device.type+' · '+device.area}>
            <Status label={device.status}/>
            {t.zones.some(zone=>zone.name===device.area)
              ? <a className="text-link" href="#zones">View {areaName(t).toLowerCase()}s</a>
              : <Button onClick={()=>edit({kind:'device',index})}>Edit</Button>}
          </Row>
        })}
      </td>
    </tr>
  </tbody>
}

type ZoneProps={t:Trainer,edit:(editor:Editor)=>void}

function ZoneRows({t,index,edit}:ZoneProps & {index:number}){
  const [expanded,setExpanded]=useState(false)
  const zone=t.zones[index]
  const assigned=t.devices.flatMap((device,i)=>device.area===zone.name?[i]:[])
  const position=t.queue.indexOf(index)
  const status=irrigationBlock(t,index)||(position===0?'Watering':position>0?'Queued':'Ready')
  const detailsId='zone-devices-'+index
  return <tbody>
    <tr>
      <th scope="row">
        <button type="button" aria-expanded={expanded} aria-controls={detailsId} onClick={()=>setExpanded(!expanded)}>
          <ChevronRight/><span><bdi>{zone.name}</bdi><small>{zone.crop}</small></span>
        </button>
      </th>
      <td className="zone-crop">{zone.crop||'—'}</td>
      <td className="node-count">{assigned.length}</td>
      <td><Status label={status}/></td>
    </tr>
    <tr hidden={!expanded} id={detailsId}>
      <td colSpan={4} className="node-details">
        <div className="zone-tools">
          <strong>Assigned devices</strong>
          <Button onClick={()=>edit({kind:'assign',index})}>+ Add device</Button>
        </div>
        {!assigned.length&&<p>No devices assigned.</p>}
        {assigned.map(i=>{
          const device=t.devices[i]
          return <Row key={i} name={device.name} detail={[device.node?.name,device.type].filter(Boolean).join(' · ')}>
            <Status label={device.status}/>
            <Button onClick={()=>edit({kind:'device',index:i})}>Edit</Button>
          </Row>
        })}
        {t.model==='Farm'&&<ZonePolicy t={t} i={index}/>}
      </td>
    </tr>
  </tbody>
}

function ZoneDevices({t,edit}:ZoneProps){
  const area=areaName(t)
  return <div className="node-table-wrap zone-table-wrap">
    <table className="node-table zone-table" aria-label={area+'s'}>
      <thead><tr>
        <th scope="col">{area}</th><th scope="col" className="zone-crop">Crop</th>
        <th scope="col" className="node-count">Devices</th><th scope="col">Irrigation</th>
      </tr></thead>
      {t.zones.map((zone,index)=><ZoneRows key={t.id+'-'+zone.name} t={t} index={index} edit={edit}/>)}
      {!t.zones.length&&<tbody><tr><td colSpan={4}>Add your first {area.toLowerCase()} to start assigning devices.</td></tr></tbody>}
    </table>
  </div>
}

function FarmSetup({t,edit}:{t:Trainer,edit:(editor:Editor)=>void}){
  const irrigation=t.modules.includes('Irrigation')
  const valves=t.devices.filter(device=>device.type==='Valve')
  const ready=t.zones.filter((_,index)=>!irrigationBlock(t,index)).length
  return <>
    <p className="mb-5">Start anywhere. You can return to setup from Tainer settings.</p>
    <div className="list-grid mb-5">
      <Panel title={areaName(t)+'s'} action={<Layers/>}>
        <p>{t.zones.length} growing areas</p>
        <Button className="mt-4" onClick={()=>edit({kind:'zone'})}>+ Add {areaName(t).toLowerCase()}</Button>
      </Panel>
      <Panel title="Nodes" action={<Cpu/>}>
        <p>{nodeGroups(t).length} nodes · {valves.length} valve outputs</p>
        <Button className="mt-4" onClick={()=>edit({kind:'node'})}>+ Register node</Button>
      </Panel>
      <Panel title="Modules" action={<Droplet/>}>
        <p>Enable controls for your irrigation zones.</p>
        <label className="check mt-4"><input type="checkbox" checked={irrigation} disabled={!!t.queue.length||!!t.review}
          onChange={()=>toggleModule(t,'Irrigation')}/>Enable Irrigation</label>
      </Panel>
    </div>
    <ZoneDevices t={t} edit={edit}/>
    {t.model==='Farm'&&<Panel title="Irrigation readiness" action={<span className="caption">{ready} of {t.zones.length} zones ready</span>}>
      {t.zones.length?<Areas t={t} setup/>:<p>Add a zone to check its irrigation status.</p>}
      {t.devices.some(d=>d.type==='Pump'&&d.status!=='Online')&&<a className="text-link" href="#equipment">Review pump status</a>}
    </Panel>}
    <div className="actions justify-end"><Button variant="default" asChild><a href="#overview">Continue to dashboard</a></Button></div>
  </>
}

function toggleModule(t:Trainer,name:string){
  const enabled=t.modules.includes(name)
  const selectedModules=enabled?t.modules.filter(m=>m!==name):[...t.modules,name]
  if(enabled&&name==='Irrigation'&&(t.queue.length||t.review))return
  update(t,{modules:selectedModules},enabled?'Module disabled':'Module enabled',name)
}

const themeKey='farm-dashboard-theme'
const initialDark=localStorage.getItem(themeKey)==='dark'
document.documentElement.classList.toggle('dark',initialDark)

function App(){
  const {trainers,selected}=useFarm()
  const t=trainers.find(item=>item.id===selected)!
  const [identity,asUser]=useState('')
  const members=membersFor(t)
  const member=members.find(m=>m.id===identity)
  useEffect(()=>{
    tick()
    const timer=setInterval(tick,1000)
    window.addEventListener('focus',tick)
    return ()=>{clearInterval(timer);window.removeEventListener('focus',tick)}
  },[])
  const [[page,title],setPage]=useState(currentPage)
  const [open,setOpen]=useState(false)
  const [compact,setCompact]=useState(()=>window.innerWidth<1120)
  const [editor,edit]=useState<Editor>()
  const [dark,setDark]=useState(initialDark)
  const area=areaName(t)
  const irrigation=t.modules.includes('Irrigation')
  useEffect(()=>{
    function navigate(){setPage(currentPage());setOpen(false);edit(undefined);window.scrollTo(0,0)}
    function escape(e:KeyboardEvent){if(e.key==='Escape')setOpen(false)}
    window.addEventListener('keydown',escape)
    window.addEventListener('hashchange',navigate)
    return ()=>{window.removeEventListener('hashchange',navigate);window.removeEventListener('keydown',escape)}
  },[])
  useEffect(()=>{
    document.documentElement.classList.toggle('dark',dark)
    localStorage.setItem(themeKey,dark?'dark':'light')
  },[dark])
  const hasMaps=t.model==='Farm' && t.mapsEnabled!==false
  const requiresWater=(id:string)=>id==='irrigation'||id==='programs'
  const switcher=<select className="role-picker" aria-label="Simulation user" value={identity} onChange={e=>{
    edit(undefined);asUser(e.target.value);location.hash='overview';setOpen(false)
  }}><option value="">Owner</option>{members.map(m=><option key={m.id} value={m.id}>{m.name} · {m.assignments?.[t.id]?.role||m.role}</option>)}</select>
  if(identity)return <div className="workspace">
    <header className="topbar"><strong>Simulation</strong>{switcher}</header>
    <main>{member?<MemberView key={identity} t={t} member={member} edit={edit}/>:<p>No access</p>}</main>
    {member&&editor?.scope&&<EditDialog editor={editor} t={t} close={()=>edit(undefined)}/>}
  </div>
  if(centralTabs.some(([id])=>id===page)) return <>
    {trainers.filter(item=>item.queue.length||item.review).map(item=><div key={item.id} className="workspace"><RunBanner t={item}/></div>)}
    <Directory page={page} title={title} trainers={trainers} dark={dark} toggleTheme={()=>setDark(!dark)} create={()=>edit({kind:'trainer'})}/>
    {editor&&<EditDialog editor={editor} t={t} close={()=>edit(undefined)}/>}
  </>
  return <div className={compact?"shell compact":"shell"}>
    {open&&<button className="nav-backdrop" aria-label="Close navigation" onClick={()=>setOpen(false)}/>}
    <aside id="sidebar" className={open?'open':''}>
      <a aria-label="The Farm Tainers" className="brand" href="#overview" onClick={()=>setOpen(false)}><span className="brand-icon"><Sprout/></span><span>The Farm<br/>Tainers</span></a>
      <nav aria-label="Workspace"><a href="#trainers" title="All Tainers" aria-label="All Tainers"><Layers/><span>All Tainers</span></a><span className="nav-caption">Workspace</span>{pages.filter(([id])=>(irrigation||!requiresWater(id))&&(id!=='maps'||hasMaps)).map(([id,name,Icon])=>
        <a key={id} title={id==='zones'?area+'s':name} aria-label={id==='zones'?area+'s':name} href={'#'+id} aria-current={page===id?'page':undefined} className={page===id||(page==='setup'&&id==='settings')||(page==='programs'&&id==='irrigation')?'active':''} onClick={()=>setOpen(false)}><Icon/><span>{id==='zones'?area+'s':name}</span></a>)}</nav>
      <div className="sidebar-foot"><span className="avatar">FT</span><div><strong>Tainer owner</strong><small>Demo workspace</small></div></div>
    </aside>
    <div className="workspace">
      <header className="topbar"><button className="icon-button" id="menu" aria-label="Toggle navigation" aria-expanded={open} onClick={()=>setOpen(!open)}><Menu/></button>
        <button className="icon-button rail-switch" aria-controls="sidebar" aria-expanded={!compact} aria-label={compact?'Expand sidebar':'Collapse sidebar'} title={compact?'Expand sidebar':'Collapse sidebar'} onClick={()=>setCompact(!compact)}><PanelLeft/></button>
        <div className="breadcrumb"><a href="#trainers">Tainers</a><ChevronRight size={14}/><strong>{page==='zones'?area+'s':title}</strong></div>
        <label className="picker-box"><Warehouse/><select className="role-picker tainer-picker" aria-label="Select Tainer" value={selected} onChange={e=>{
          edit(undefined);useFarm.setState({selected:e.target.value});location.hash='overview';setOpen(false)
        }}>{trainers.map(m=><option key={m.id} value={m.id}>{m.name}</option>)}</select><ChevronDown/></label>
        <div className="top-actions"><span className="demo"><i/>Simulation</span>
          <label className="picker-box"><UserRound/>{switcher}<ChevronDown/></label>
          <button className="icon-button" aria-label="Toggle dark mode" aria-pressed={dark} onClick={()=>setDark(!dark)}>{dark?<Sun/>:<Moon/>}</button>
        </div>
      </header>
      <RunBanner t={t}/>
      <main>
        {page!=='overview'&&<div className="page-head"><div><h1>{page==='zones'?area+'s':title}</h1><p>{t.name}</p></div>
          {page==='zones'&&<Button variant="default" onClick={()=>edit({kind:'zone'})}>+ Add {area.toLowerCase()}</Button>}
          {page==='equipment'&&<Button variant="default" onClick={()=>edit({kind:'node'})}>+ Register node</Button>}
            {page==='settings'&&<Button onClick={()=>edit({kind:'rename'})}>Rename Tainer</Button>}
        </div>}
        {page==='setup'&&<FarmSetup t={t} edit={edit}/>}
        {page==='overview'&&<Overview edit={edit} key={t.id} t={t} area={area}/>}
        {page==='map-settings'&&(hasMaps ?
          <><div className="actions mb-4"><a className="text-link" href="#settings">Tainer settings</a><a className="text-link" href="#maps">View map</a></div>
          <SatelliteMap key={t.id} trainer={t} editable/></> :
          <p>Enable Maps in <a className="text-link" href="#settings">Tainer settings</a>.</p>)}
        {page==='maps'&&(hasMaps?<FarmMap key={t.id} trainer={t}/>:<p>Maps is available for Farm Tainers in <a className="text-link" href="#settings">Tainer settings</a>.</p>)}
        {page==='zones'&&<ZoneDevices t={t} edit={edit}/>}
        {page==='equipment'&&<div className="node-table-wrap">
          <table className="node-table" aria-label="Registered nodes">
            <thead><tr>
              <th scope="col">Node</th><th scope="col">Model</th>
              <th scope="col" className="node-count">Devices</th><th scope="col">Status</th>
            </tr></thead>
            {nodeGroups(t).map(indices=><NodeRows key={t.id+'-'+indices[0]} t={t} indices={indices} edit={edit}/>)}
            {!t.devices.length&&<tbody><tr><td colSpan={4}>Register a node to see its devices here.</td></tr></tbody>}
          </table>
        </div>}
        {requiresWater(page)&&!irrigation&&<a href="#settings" className="text-link">Enable irrigation in Tainer settings</a>}
        {requiresWater(page)&&irrigation&&<nav className="irrigation-tabs" aria-label="Irrigation">
          <a href="#irrigation" aria-current={page==='irrigation'?'page':undefined}><Droplet/>Manual control</a>
          <a href="#irrigation/programs" aria-current={page==='programs'?'page':undefined}><Clock/>Programs &amp; scenarios</a>
        </nav>}
        {page==='irrigation'&&irrigation&&<Irrigation t={t}/>}
        {page==='programs'&&irrigation&&<Panel title="Watering schedules" action={t.zones.length>0&&<Button variant="default" onClick={()=>edit({kind:'program'})}>+ New program</Button>}>
          <p>Start and stop conditions are saved for review. Start programs manually. The zone time limit always applies.</p>
          {!t.zones.length&&<Areas t={t}/>}
          {t.programs.map((program,i)=><Row key={i} name={program.name} detail={[t.zones[program.zone].name,program.startMoisture===undefined?program.time:'Below '+program.startMoisture+'%',program.stopMoisture===undefined?program.minutes+' min':'Until '+program.stopMoisture+'%'].join(' · ')}>
            {program.enabled&&programBlock(t,program)&&<Status tone="warn" label={programBlock(t,program)!}/>}
            <Button onClick={()=>edit({kind:'program',index:i})}>Edit</Button>
            <Button onClick={()=>update(t,{programs:t.programs.map((p,j)=>j===i?{...p,enabled:!p.enabled}:p)},program.enabled?'Program disabled':'Program enabled',program.name,{zone:t.zones[program.zone].name})}>{program.enabled?'Disable':'Enable'}</Button>
            {program.enabled&&<Button disabled={!!programBlock(t,program)||t.queue.includes(program.zone)} onClick={()=>run(t,program.zone,false,program)}>Run now</Button>}
          </Row>)}
        </Panel>}
        {page==='reports'&&<>
          <Report key={t.id} t={t}/>
        </>}
        {page==='settings'&&<Panel title="Initial setup" action={<Button asChild><a href="#setup">Open setup</a></Button>}>
          <p>Manage growing areas, nodes and device assignments.</p>
          <div className="actions mt-4"><a className="text-link" href="#zones">{area}s</a><a className="text-link" href="#equipment">Nodes</a><a className="text-link" href="#central-users">Users &amp; permissions</a></div>
        </Panel>}
        {page==='settings'&&<TrainerPhotoSettings key={t.id} trainer={t}/>}
        {page==='settings'&&<Panel title="Modules">
          {t.model==='Farm'&&<Row name="Maps">{hasMaps&&<a className="text-link" href="#map-settings">Map settings</a>}<label className="check"><input type="checkbox" checked={hasMaps} aria-label="Enable Maps" onChange={()=>update(t,{mapsEnabled:!hasMaps},hasMaps?'Module disabled':'Module enabled','Maps')}/>{hasMaps?'Enabled':'Disabled'}</label></Row>}
          {modules.map(name=>{
          const enabled=t.modules.includes(name)
          return <Row name={name} key={name}><label className="check"><input type="checkbox" disabled={name==='Irrigation'&&(!!t.queue.length||!!t.review)} checked={enabled} aria-label={'Enable '+name} onChange={()=>toggleModule(t,name)}/>{enabled?'Enabled':'Disabled'}</label></Row>
        })}{['Asset Management','Inventory Management'].map(name=><Row key={name} name={name}><Status label="Planned"/></Row>)}</Panel>}
      </main>
    </div>
    {editor&&<EditDialog editor={editor} t={t} close={()=>edit(undefined)}/>}
  </div>
}
createRoot(document.getElementById('root')!).render(<App/>)
