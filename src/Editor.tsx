import {useEffect,useRef,useState, type FormEvent} from 'react'
import {nodeModels,hasMoistureSensor,newTrainer,update,useFarm,sharedType,type Trainer} from './store'
import {Button} from './button'
import {NodeRegistration} from './NodeRegistration'
import {SatelliteMap} from './SatelliteMap'
import {nodeGroups,areaName,type MapPoint} from './store'

export type Editor={kind:'trainer'|'rename'|'zone'|'device'|'program'|'node'|'assign',index?:number,scope?:string[],actor?:string}
const titles={trainer:'Create Tainer',rename:'Rename Tainer',zone:'Add growing area',device:'Save device',program:'Save program',node:'Register node',assign:'Add device'}
function choice(label:string,name:string,options:string[],value?:string){
  return <label className="field">{label}<select name={name} defaultValue={value} required>
    {options.map(option=><option key={option}>{option}</option>)}
  </select></label>
}
export function EditDialog({editor,t,close}:{editor:Editor,t:Trainer,close:()=>void}){
  const dialog=useRef<HTMLDialogElement>(null)
  const [error,setError]=useState('')
  useEffect(()=>{dialog.current?.showModal()},[])
  const {kind,index=-1}=editor
  const device=t.devices[index]
  const program=t.programs[index]
  const allowed=(area:string)=>!editor.scope||editor.scope.includes(area)
  const [zoneIndex,setZoneIndex]=useState(program?.zone??t.zones.findIndex(z=>allowed(z.name)))
  const [sensorStart,setSensorStart]=useState(program?.startMoisture!==undefined)
  const [sensorStop,setSensorStop]=useState(program?.stopMoisture!==undefined)
  const sensorAvailable=hasMoistureSensor(t,zoneIndex)
  const current=kind==='rename'?t:kind==='device'?device:kind==='program'?program:undefined
  const zone=t.zones[index]
  const [group,setGroup]=useState('')
  const [output,setOutput]=useState('')
  const [point,setPoint]=useState<MapPoint>()
  const groups=kind==='assign'?nodeGroups(t).filter(([i])=>!editor.scope||t.devices[i].node?.scope===zone.name):[]
  const free=(i:number)=>t.devices[i].area==='Unassigned'&&!sharedType(t.devices[i].type)&&(!t.devices[i].node?.scope||t.devices[i].node?.scope===zone.name)
  const locked=kind==='device'&&[t.queue[0],t.review?.zone].some(i=>i!==undefined&&t.zones[i]?.name===device.area)
  const hasFree=groups.some(indices=>indices.some(free))
  const available=group===''?[]:groups[Number(group)]?.filter(free)??[]
  const needsPoint=kind==='zone'||kind==='node'||kind==='assign'
  const picker=needsPoint&&<SatelliteMap key={output} trainer={editor.scope?{...t,zones:t.zones.filter(z=>allowed(z.name)),devices:t.devices.filter(d=>allowed(d.area)),queue:[]}:t} picker={{
    label:kind==='zone'?areaName(t):kind==='node'?'Node':'Device',
    focus:kind==='assign'?zone.location??zone.boundary?.[0]??t.devices[Number(output)]?.node?.location:undefined,
    point,onChange:setPoint
  }}/>
  function submit(event:FormEvent<HTMLFormElement>){
    event.preventDefault()
    const fields=new FormData(event.currentTarget)
    const get=(key:string)=>String(fields.get(key)??'').trim()
    if(needsPoint&&!point) return setError('Choose a location on the map.')
    const mapCenter=t.mapCenter??point
    if(kind==='assign'){
      const selected=Number(get('output'))
      if(!zone || !allowed(zone.name)|| !get('output') || !available.includes(selected)) return setError('Choose an available device.')
      const devices=[...t.devices]
      devices[selected]={...devices[selected],area:zone.name,location:point,reading:undefined}
      update(t,{devices,mapCenter},'Device assigned',devices[selected].name+' · '+zone.name,{zone:zone.name,actor:editor.actor??'Owner'})
      close()
      return
    }
    const name=get('name') || get('nodeId')
    if(!name) return setError('Enter a name.')
    if(kind==='trainer'){
      const created=newTrainer(name,get('model'))
      created.logs.push({at:new Date().toISOString(),label:'Tainer created',detail:name})
      useFarm.setState(data=>({selected:created.id,trainers:[...data.trainers,created]}))
      location.hash='setup'
    }
    if(kind==='rename') update(t,{name},'Tainer renamed',name)
    if(kind==='zone'){
      const crop=get('crop')
      if(!crop) return setError('Enter a crop or purpose.')
      if(['Shared','Unassigned',...t.zones.map(z=>z.name)].some(z=>z.toLowerCase()===name.toLowerCase())) return setError('Choose a unique zone name other than Shared or Unassigned.')
      update(t,{mapCenter,zones:[...t.zones,{name,crop,moisture:null,location:point}]},'Area added',name)
    }
    if(kind==='node'){
      const id=get('nodeId')
      const serial=get('serial')
      if(!id||!serial) return setError('Enter both the node ID and serial number.')
      const duplicate=useFarm.getState().trainers.some(trainer=>trainer.devices.some(({node})=>
        node && (node.id.toLowerCase()===id.toLowerCase() || node.serial?.toLowerCase()===serial.toLowerCase())
      ))
      if(duplicate) return setError('This node ID or serial number is already registered in your account.')
      if(t.devices.some(d=>d.node?.name.toLowerCase()===name.toLowerCase())) return setError('Choose a unique node name.')
      const model=nodeModels[Number(get('model'))]
      const scope=editor.scope?get('scope'):undefined
      if(editor.scope&&(!scope||!allowed(scope)||model.types.some(sharedType))) return setError('Choose an assigned zone and a local node model. Only the owner can register shared equipment.')
      if((t.queue.length||t.review)&&model.types.includes('Pump')) return setError('Stop irrigation before changing pump configuration.')
      const outputs=model.types.map((type,i)=>({
        name:name+' · '+type+(model.types.length>1?' '+(i+1):''),type,
        uid:crypto.randomUUID(),area:sharedType(type)?'Shared':'Unassigned',status:'Offline',
        node:{id,serial,name,scope,output:i+1,model:model.name,location:point}
      }))
      update(t,{mapCenter,devices:[...t.devices,...outputs]},'Node registered',name,{zone:scope,actor:editor.actor??'Owner'})
    }
    if(kind==='device'){
      const devices=[...t.devices]
      if(locked&&get('detach')) return setError('Stop irrigation before releasing this device.')
      if(editor.scope&&!allowed(device.area)) return setError('Outside assigned zones.')
      const area=get('detach')?'Unassigned':device.area
      devices[index]={...device,name,area,node:device.node&&{...device.node,lastSeen:get('status')==='Online'?new Date().toISOString():device.node.lastSeen},status:get('status'),reading:area===device.area?device.reading:undefined}
      const label=area!==device.area?'Device assignment changed':'Equipment saved'
      const detail=[name,device.area,area!==device.area?area:'',device.status!==get('status')?get('status'):''].filter(Boolean).join(' · ')
      update(t,{devices},label,detail,{zone:device.area,actor:editor.actor??'Owner'})
    }
    if(kind==='program'){
      if(!t.zones[zoneIndex]||!allowed(t.zones[zoneIndex].name)) return setError('Choose an assigned zone.')
      const programs=[...t.programs]
      if((sensorStart||sensorStop)&&!sensorAvailable) return setError('Assign an online soil sensor or choose time-based conditions.')
      const startMoisture=sensorStart?Number(get('startMoisture')):undefined
      const stopMoisture=sensorStop?Number(get('stopMoisture')):undefined
      if(startMoisture!==undefined && stopMoisture!==undefined && stopMoisture<=startMoisture)
        return setError('The stop threshold must be higher than the start threshold.')
      programs[index<0?programs.length:index]={
        name,zone:zoneIndex,time:get('time'),minutes:Number(get('minutes')),
        startMoisture,stopMoisture,enabled:program?.enabled??true
      }
      update(t,{programs},'Program saved',name,{zone:t.zones[zoneIndex].name,actor:editor.actor??'Owner'})
    }
    close()
  }
  return <dialog ref={dialog} onCancel={close} aria-labelledby="editor-title"><form onSubmit={submit}>
    <div className="dialog-head"><h2 id="editor-title">{titles[kind]}</h2><button type="button" className="icon-button" onClick={close} aria-label="Close">×</button></div>
    {kind==='assign'?<>
      <p>Adding to <strong>{zone.name}</strong></p>
      {groups.length>0&&<label className="field">Node<select required value={group} onChange={e=>{
        setGroup(e.target.value);setOutput('');setPoint(undefined);setError('')
      }}>
        <option disabled value="">Select a node</option>
        {groups.map((indices,i)=>{
          const first=t.devices[indices[0]]
          return <option key={i} value={i}>{first.node?first.node.name+(first.node.name===first.node.id?'':' · '+first.node.id):first.name+' (standalone)'} · {indices.filter(free).length} available</option>
        })}
      </select></label>}
      {available.length>0&&<label className="field">Available devices<select required name="output" value={output} onChange={e=>{
        setOutput(e.target.value);setPoint(undefined);setError('')
      }}>
        <option disabled value="">Select a device</option>
        {available.map(i=>{
          const item=t.devices[i]
          return <option key={i} value={i}>{item.name} · {item.status}</option>
        })}
      </select></label>}
      {(!hasFree||(group!==''&&!available.length))&&<div className="my-4">
        <p>{!groups.length?'Register a node first.':hasFree?'No available devices on this node. Select another node.':'No unassigned devices. Register a node or release a device from its current assignment.'}</p>
        <a className="text-link" href="#equipment" onClick={close}>View nodes</a>
      </div>}
      {output!==''&&picker}
    </>:kind==='node'?<NodeRegistration located={!!point}>{editor.scope&&choice('Assigned zone','scope',editor.scope)}<p>New nodes stay offline until their first simulated connection.</p>{picker}</NodeRegistration>:<label className="field">Name<input required name="name" maxLength={60} defaultValue={current?.name}/></label>}
    {kind==='trainer'&&choice('Model','model',['Farm','Greenhouse','Garden','Custom'])}
    {kind==='zone'&&<label className="field">Crop or purpose<input name="crop" required maxLength={60}/></label>}
    {kind==='zone'&&picker}
    {kind==='device'&&<>
      <p>{device.node?.name} · {device.type} {device.node?.output}</p>
      {t.zones.some(z=>z.name===device.area)?
        <label className="check mt-4"><input type="checkbox" disabled={locked} name="detach"/>{locked?"Stop irrigation first · ":""}Remove from {device.area}</label>:
        <p>{device.area} · {sharedType(device.type)?'Shared resource':'Assign from Zones'}</p>}
      {choice('Status','status',['Online','Offline','Maintenance'],device?.status)}
    </>}
    {kind==='program'&&<>
      <label className="field">Growing area<select name="zone" value={zoneIndex} onChange={e=>setZoneIndex(Number(e.target.value))}>{t.zones.map((zone,i)=>allowed(zone.name)&&<option value={i} key={i}>{zone.name}</option>)}</select></label>
      {!sensorAvailable&&<p>Assign an online soil sensor to use moisture conditions.</p>}
      <label className="field">Start when<select value={sensorStart?'sensor':'time'} onChange={e=>setSensorStart(e.target.value==='sensor')}>
        <option value="time">Scheduled time</option><option disabled={!sensorAvailable} value="sensor">Soil moisture drops below</option>
      </select></label>
      {sensorStart?<label className="field">Start moisture (%)<input type="number" name="startMoisture" required min="1" max="100" defaultValue={program?.startMoisture??30}/></label>:
        <label className="field">Scheduled time<input type="time" name="time" required defaultValue={program?.time||'06:30'}/></label>}
      <label className="field">Stop when<select value={sensorStop?'sensor':'time'} onChange={e=>setSensorStop(e.target.value==='sensor')}>
        <option value="time">Duration elapsed</option><option disabled={!sensorAvailable} value="sensor">Soil moisture reaches</option>
      </select></label>
      {sensorStop?<label className="field">Target moisture (%)<input type="number" name="stopMoisture" required min="1" max="100" defaultValue={program?.stopMoisture??55}/></label>:
        <label className="field">Duration in minutes<input type="number" min="1" max="240" required name="minutes" defaultValue={program?.minutes||20}/></label>}
    </>}
    {error&&<p role="alert">{error}</p>}
    {kind!=='node'&&<div className="form-actions"><Button type="button" onClick={close}>Cancel</Button><Button variant="default" disabled={needsPoint&&!point} type="submit">{titles[kind]}</Button></div>}
  </form></dialog>
}
