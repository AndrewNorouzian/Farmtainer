import {Status} from './Panel'
import {useState} from 'react'
import {Cpu,Droplet,Layers,MapPin,TriangleAlert,Globe,LayoutGrid,SlidersHorizontal,Settings} from 'lucide-react'
import {selectedPump,pumpUnavailable,type Trainer} from './store'
import {soilReading} from './monitoring'
import './farm-map.css'
import {SatelliteMap,equipmentLayer,mapLayers,type MapLayer} from './SatelliteMap'

function deviceState(device:Trainer['devices'][number],activeZone:string|undefined,t:Trainer) {
  const request=t.requests?.[t.queue[0]]
  if(t.review&&(device.type==='Valve'||device.type==='Pump'))return 'Unknown · Review'
  if(device.status!=='Online') return device.status
  if(device.type==='Pump') return activeZone&&device===selectedPump(t,t.queue[0]) ? 'Pump on' : 'Pump off'
  if(device.type==='Valve') return activeZone && device.area===activeZone&&(!request?.valve||device.uid===request.valve) ? 'Open in simulation' : 'Closed in simulation'
  return 'Online'
}

export function FarmMap({trainer}:{trainer:Trainer}) {
  const [satellite,setSatellite]=useState(true)
  const [layersOpen,setLayersOpen]=useState(false)
  const [selection,select]=useState<number|null>(null)
  const [hiddenLayers,setHiddenLayers]=useState<MapLayer[]>([])
  const visibleDevices=trainer.devices.filter(device=>!hiddenLayers.includes(equipmentLayer(device.type)))
  const showZones=!hiddenLayers.includes('zones')
  const irrigation=trainer.modules.includes('Irrigation')
  const queue=irrigation ? trainer.queue : []
  const activeZone=trainer.zones[queue[0]]?.name
  const offline=trainer.devices.filter(device=>device.status!=='Online')
  const zone=selection===null ? undefined : trainer.zones[selection]
  const moisture=zone&&selection!==null?soilReading(trainer,selection,Date.now()):null
  const areaDevices=trainer.devices.filter(device=>device.area===(zone?.name ?? 'Shared'))
  const shared=visibleDevices.filter(device=>device.area==='Shared')
  const zoneStatus=(index:number)=>{
    const position=queue.indexOf(index)
    if(!irrigation) return 'Irrigation disabled'
    if(position===0) return 'Watering'
    return position>0 ? 'Queued' : 'Idle'
  }
  const pumpBlocked=irrigation && pumpUnavailable(trainer.devices)
  return <div className="farm-map">
    <section className="map-metrics" aria-label="Farm status">
      <div className="card"><Layers/><span>Zones</span><strong>{trainer.zones.length}</strong></div>
      <div className="card"><Droplet/><span>Watering now</span><strong>{activeZone ?? 'None'}</strong></div>
      <div className="card"><Cpu/><span>Waiting in queue</span><strong>{Math.max(queue.length-1,0)}</strong></div>
      <div className="card"><TriangleAlert/><span>Equipment alerts</span><strong>{offline.length}</strong></div>
    </section>
    <div className="map-controls">
      <div className="map-switch" role="group" aria-label="Map view">
        <button aria-pressed={satellite} onClick={()=>setSatellite(true)}><Globe/>Satellite</button>
        <button aria-pressed={!satellite} onClick={()=>setSatellite(false)}><LayoutGrid/>Schematic</button>
      </div>
      <button className="button secondary" aria-expanded={layersOpen} aria-controls="map-layers" onClick={()=>setLayersOpen(!layersOpen)}>
        <SlidersHorizontal/>Layers{hiddenLayers.length>0&&' · '+(Object.keys(mapLayers).length-hiddenLayers.length)}
      </button>
      <a className="icon-button" href="#map-settings" aria-label="Map settings" title="Map settings"><Settings/></a>
    </div>
    <fieldset id="map-layers" className="map-layer-controls" hidden={!layersOpen}>
      <legend className="sr-only">Map layers</legend>
      {(Object.keys(mapLayers) as MapLayer[]).map(layer=><label className="check" key={layer}>
        <input type="checkbox" checked={!hiddenLayers.includes(layer)} onChange={event=>{
          const visible=event.target.checked
          setHiddenLayers(current=>visible?current.filter(item=>item!==layer):[...current,layer])
        }}/>{mapLayers[layer]}
      </label>)}
    </fieldset>
    {satellite&&<SatelliteMap trainer={trainer} hiddenLayers={hiddenLayers}/>}
    <div className={satellite?"map-layout satellite-details":"map-layout"}>
      <section className="panel map-panel" hidden={satellite}>
        <div className="panel-head">
          <div><h2>Farm layout</h2><p>Schematic view · select a zone or shared equipment</p></div>
        </div>
        <div className="map-board">
          <div className="map-parcels">
            {showZones&&trainer.zones.map((area,index)=><button type="button" key={area.name}
              className="map-zone" data-state={zoneStatus(index)} aria-pressed={selection===index} onClick={()=>select(index)}>
              <span className="map-zone-status">{zoneStatus(index)}</span>
              <strong>{area.name}</strong><span>{area.crop}</span>
              {<span className="map-markers">{visibleDevices.filter(device=>device.area===area.name).map((device,i)=><span key={i} title={device.name} className={device.status==='Online'?'':'marker-alert'}>
                {device.type==='Valve'?<Droplet aria-hidden/>:<MapPin aria-hidden/>}<span className="sr-only">{device.name}</span>
              </span>)}</span>}
            </button>)}
            {!showZones&&visibleDevices.filter(device=>device.area!=='Shared').map((device,index)=><div className="map-zone" key={index}>
              <strong>{device.name}</strong><span>{device.area}</span>
            </div>)}
            {showZones&&!trainer.zones.length&&<div className="map-empty"><p>No zones mapped yet.</p><a className="text-link" href="#zones">Add a zone</a></div>}
          </div>
          {shared.length>0&&<button type="button" className="map-shared" aria-pressed={selection===null} onClick={()=>select(null)}><Cpu/> Shared equipment <span>{shared.length}</span></button>}
        </div>
        <div className="map-legend" aria-label="Map legend">
          <span><i className="map-key running"/> Watering</span><span><i className="map-key queued"/> Queued</span><span><i className="map-key"/> Idle</span><span><Droplet/> Valve</span><span><MapPin/> Equipment</span>
        </div>
      </section>
      <div>
        <section className="panel map-details">
          <div className="panel-head"><h2>{zone?.name ?? 'Shared equipment'}</h2>{selection!==null&&zone&&<Status label={zoneStatus(selection)}/>}</div>
          {zone&&<p>{zone.crop}{trainer.modules.includes('Environmental Monitoring')&&moisture?.value!=null?' · '+moisture.value+'% soil moisture ('+moisture.state+')':''}</p>}
          {!areaDevices.length&&<p>No devices assigned.</p>}
          {areaDevices.map((device,i)=><div className="row" key={i}><div><strong>{device.name}</strong><small>{device.type}</small></div>
            <Status label={deviceState(device,activeZone,trainer)}/></div>)}
          <a className="text-link" href="#equipment">Manage equipment</a>
        </section>
        <section className="panel">
          <div className="panel-head"><h2>Irrigation queue</h2>{irrigation&&<a className="text-link" href="#irrigation">Open irrigation</a>}</div>
          {pumpBlocked&&<Status label="No pump online"/>}
          {!queue.length&&<p>{irrigation?'No runs in the queue.':'The Irrigation module is disabled.'}</p>}
          {queue.map((index,position)=><div className="row" key={index}><strong>{trainer.zones[index]?.name}</strong><Status label={position===0?'Running':'Queued'}/></div>)}
        </section>
        {offline.length>0&&<section className="panel">
          <div className="panel-head"><h2>Equipment alerts</h2></div>
          {offline.map((device,i)=><div className="row" key={i}><div><strong>{device.name}</strong><small>{device.area}</small></div><Status label={device.status}/></div>)}
        </section>}
      </div>
    </div>
  </div>
}
