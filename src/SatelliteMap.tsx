import {useEffect,useRef,useState,type PointerEvent,type FormEvent} from 'react'
import {Button} from './button'
import {LocateFixed,Minus,Plus,MapPin} from 'lucide-react'
import {selectedPump,nodeGroups,update,type Trainer,type MapPoint} from './store'

const tileSize=256
const radians=Math.PI/180
const imagery='https://services.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile'
const sampleCenter={lat:38.48396,lng:-121.79905}
type Pixel={x:number,y:number}
type Tool='pan'|'zone'|'device'
const tint={water:'#0ea5e9',queued:'#f59e0b',idle:'#b9f491'}

function project(point:MapPoint,zoom:number):Pixel {
  const size=tileSize*2**zoom
  const lat=Math.max(-85.0511,Math.min(85.0511,point.lat))*radians
  return {x:(point.lng+180)/360*size,y:(1-Math.asinh(Math.tan(lat))/Math.PI)/2*size}
}
function unproject(point:Pixel,zoom:number):MapPoint {
  const size=tileSize*2**zoom
  const y=Math.max(0,Math.min(size,point.y))
  return {lng:((point.x/size*360)%360+360)%360-180,lat:Math.atan(Math.sinh(Math.PI*(1-2*y/size)))/radians}
}
function relative(point:MapPoint,origin:Pixel,zoom:number,width:number):Pixel {
  const p=project(point,zoom)
  const size=tileSize*2**zoom
  return {x:p.x-origin.x+Math.round((origin.x+width/2-p.x)/size)*size,y:p.y-origin.y}
}

export const mapLayers = {
  zones:'Zones', nodes:'Nodes', valves:'Valves', pumps:'Pumps', sensors:'Sensors', other:'Other equipment',
} as const
export type MapLayer = keyof typeof mapLayers

export function equipmentLayer(type:string):Exclude<MapLayer,'zones'> {
  if(type==='Valve') return 'valves'
  if(type==='Pump') return 'pumps'
  if(type.toLowerCase().includes('sensor')) return 'sensors'
  return 'other'
}

type Picker={label:string,focus?:MapPoint,point?:MapPoint,onChange:(value?:MapPoint)=>void}
type Overview={selected:number,select:(index:number)=>void}
// Illustrative outlines only. Store coordinates exclusively through the map editor.
const demoOrigin=project(sampleCenter,16)
const outlines=[
  [[-135,-123],[111,-121],[116,-73],[-133,-45]],
  [[-36,-50],[117,-66],[132,127],[-35,128]],
  [[-132,-37],[-44,-48],[-43,128],[-128,128]]
].map(points=>points.map(([x,y])=>unproject({x:demoOrigin.x+x,y:demoOrigin.y+y},16)))

export function SatelliteMap({trainer,editable=false,hiddenLayers=[],picker,overview}:{trainer:Trainer,editable?:boolean,hiddenLayers?:MapLayer[],picker?:Picker,overview?:Overview}) {
  const [center,setCenter]=useState(picker?.focus ?? trainer.mapCenter ?? sampleCenter)
  const [coords,setCoords]=useState({lat:'',lng:''})
  const moved=useRef(false)
  function enterCoordinate(key:'lat'|'lng',value:string){
    const next={...coords,[key]:value}
    setCoords(next)
    const lat=Number(next.lat),lng=Number(next.lng)
    if(!next.lat||!next.lng||!Number.isFinite(lat+lng)||Math.abs(lat)>85.0511||Math.abs(lng)>180){
      picker?.onChange(undefined)
      return
    }
    setCenter({lat,lng})
    picker?.onChange({lat,lng})
  }
  const [zoom,setZoom]=useState(trainer.mapZoom ?? 16)
  const [size,setSize]=useState({width:0,height:0})
  const [tool,setTool]=useState<Tool>('pan')
  const [zoneIndex,setZoneIndex]=useState(0)
  const [deviceIndex,setDeviceIndex]=useState(0)
  const [draft,setDraft]=useState<MapPoint[]>([])
  const [message,setMessage]=useState('')
  const [failed,setFailed]=useState(false)
  const viewport=useRef<HTMLDivElement>(null)
  const canvas=useRef<HTMLCanvasElement>(null)
  const drag=useRef<{id:number,x:number,y:number,center:Pixel}|null>(null)
  const {width,height}=size
  const world=project(center,zoom)
  const origin={x:world.x-width/2,y:world.y-height/2}
  const tiles=[]
  const count=2**zoom
  for(let y=Math.max(0,Math.floor(origin.y/tileSize));y<Math.min(count,Math.ceil((origin.y+height)/tileSize));y++){
    for(let x=Math.floor(origin.x/tileSize);x<Math.ceil((origin.x+width)/tileSize);x++){
      tiles.push({x,y,column:(x%count+count)%count})
    }
  }
  useEffect(()=>{
    const element=viewport.current!
    const observer=new ResizeObserver(([entry])=>setSize({width:entry.contentRect.width,height:entry.contentRect.height}))
    observer.observe(element)
    return ()=>observer.disconnect()
  },[])
  const queue=trainer.modules.includes('Irrigation')?trainer.queue:[]
  const sample=!picker&&!editable&&trainer.id==='demo'&&!trainer.mapCenter
  const fields=overview?trainer.zones.map((zone,i)=>{
    const path=zone.boundary??(sample&&!zone.location?outlines[i]:undefined)??[]
    const pin=zone.location??(path.length?unproject(path.reduce((total,point)=>{
      const pixel=relative(point,origin,zoom,width)
      return {x:total.x+pixel.x/path.length,y:total.y+pixel.y/path.length}
    },{...origin}),zoom):undefined)
    return {path,pin}
  }):[]
  const lastSelected=useRef(overview?.selected)
  useEffect(()=>{
    if(!overview||overview.selected===lastSelected.current) return
    lastSelected.current=overview.selected
    const point=fields[overview.selected]?.pin
    if(!point) return
    const {x,y}=relative(point,origin,zoom,width)
    if(x<60||x>width-75||y<40||y>height-40) setCenter(point)
  },[overview?.selected])
  useEffect(()=>{
    const ctx=canvas.current?.getContext('2d')
    if(!ctx || !width || !height) return
    const ratio=window.devicePixelRatio || 1
    ctx.setTransform(ratio,0,0,ratio,0,0)
    ctx.clearRect(0,0,width,height)
    function paint(points:MapPoint[],color:string,closed:boolean,label?:string){
      if(!points.length || !ctx) return
      const pixels=points.map(point=>relative(point,origin,zoom,width))
      ctx.beginPath()
      pixels.forEach(({x,y},i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y))
      if(closed){
        ctx.closePath()
        ctx.fillStyle=color+(overview?(color==='#7effcd'?'42':'14'):'55')
        ctx.fill()
      }
      ctx.strokeStyle=color
      ctx.lineWidth=overview?2:3
      ctx.stroke()
      if(!closed) for(const {x,y} of pixels){
        ctx.beginPath()
        ctx.arc(x,y,4,0,2*Math.PI)
        ctx.fillStyle=color
        ctx.fill()
      }
      if(label){
        ctx.font='bold 13px Segoe UI'
        ctx.strokeStyle='#15241e'
        ctx.lineWidth=4
        ctx.strokeText(label,pixels[0].x+6,pixels[0].y-8)
        ctx.fillStyle='#fff'
        ctx.fillText(label,pixels[0].x+6,pixels[0].y-8)
      }
    }
    if(!hiddenLayers.includes('zones')) trainer.zones.forEach((zone,index)=>{
      const position=queue.indexOf(index)
      if(overview){
        const selected=overview.selected===index
        paint(fields[index].path,position===0?tint.water:position>0?tint.queued:selected?'#7effcd':'#e9fff2',true)
        return
      }
      const color=position===0?tint.water:position>0?tint.queued:tint.idle
      paint(zone.boundary??(sample&&!zone.location?outlines[index]:null)??[],color,true,zone.location?undefined:zone.name)
      if(zone.location) paint([zone.location],color,false,zone.name)
    })
    paint(draft,'#ffffff',false)
  })
  function changeTool(next:Tool){
    setTool(next)
    setDraft([])
    setMessage('')
  }
  function saveBoundary(){
    if(new Set(draft.map(point=>point.lat+','+point.lng)).size<3) return
    const zone=trainer.zones[zoneIndex]
    if(!zone) return
    update(trainer,{zones:trainer.zones.map((item,index)=>index===zoneIndex?{...item,boundary:draft}:item),mapCenter:center,mapZoom:zoom},'Zone boundary saved',zone.name)
    changeTool('pan')
    setMessage('Boundary saved for '+zone.name+'.')
  }
  function locate(point:MapPoint){
    if(picker){
      const lat=point.lat.toFixed(7),lng=point.lng.toFixed(7)
      setCoords({lat,lng})
      picker.onChange({lat:Number(lat),lng:Number(lng)})
      return
    }
    if(tool==='zone') setDraft(points=>[...points,point])
    if(tool==='device'){
      const device=trainer.devices[deviceIndex]
      if(!device) return
      update(trainer,{devices:trainer.devices.map((item,index)=>index===deviceIndex?{...item,location:point}:item),mapCenter:center,mapZoom:zoom},'Equipment location saved',device.name)
      changeTool('pan')
      setMessage('Location saved for '+device.name+'.')
    }
  }
  function down(event:PointerEvent<HTMLDivElement>){
    if(tool!=='pan' || event.button!==0 || (event.target as HTMLElement).closest('button,a')) return
    moved.current=false
    drag.current={id:event.pointerId,x:event.clientX,y:event.clientY,center:world}
    event.currentTarget.setPointerCapture(event.pointerId)
  }
  function move(event:PointerEvent<HTMLDivElement>){
    const state=drag.current
    if(!state || state.id!==event.pointerId) return
    if(picker&&!moved.current&&Math.hypot(state.x-event.clientX,state.y-event.clientY)<5) return
    moved.current=true
    setCenter(unproject({x:state.center.x+state.x-event.clientX,y:state.center.y+state.y-event.clientY},zoom))
  }
  function jump(event:FormEvent<HTMLFormElement>){
    event.preventDefault()
    const data=new FormData(event.currentTarget)
    const lat=Number(data.get('lat')),lng=Number(data.get('lng'))
    if(!Number.isFinite(lat)||!Number.isFinite(lng)||Math.abs(lat)>85.0511||Math.abs(lng)>180) return
    const point={lat,lng}
    setCenter(point)
    setZoom(16)
    setFailed(false)
    update(trainer,{mapCenter:point,mapZoom:16},'Map location set',trainer.name)
    setMessage('Map centered at the entered coordinates.')
  }
  const pin=picker?.point&&relative(picker.point,origin,zoom,width)
  const viewing=!picker&&!editable
  const zoomTools=<>
    <Button type="button" aria-label="Zoom out" disabled={zoom<=2} onClick={()=>setZoom(level=>level-1)}><Minus/></Button>
    <Button type="button" aria-label="Zoom in" disabled={zoom>=19} onClick={()=>setZoom(level=>level+1)}><Plus/></Button>
  </>
  return <section className={picker?'location-picker':viewing?'panel satellite-panel map-viewer':'panel satellite-panel'}>
    {picker?<strong>{picker.label} location (required)</strong>:editable?<div className="panel-head"><div><h2>Satellite map</h2><p>Set the farm location, draw field boundaries, and place registered equipment.</p></div></div>:<h2 className="sr-only">Satellite map</h2>}
    {editable&&<>
    <form className="satellite-toolbar" onSubmit={jump}>
      <label className="field">Latitude<input type="number" name="lat" step="any" min="-85.0511" max="85.0511" required defaultValue={center.lat}/></label>
      <label className="field">Longitude<input type="number" name="lng" step="any" min="-180" max="180" required defaultValue={center.lng}/></label>
      <Button type="submit">Go to coordinates</Button>
    </form>
    </>}
    {!viewing&&!trainer.mapCenter&&!picker?.focus&&!picker?.point&&<p>Showing a sample location. Enter your farm coordinates to begin.</p>}
    {!viewing&&<div className="satellite-toolbar" role="group" aria-label="Map editing tools">
      {editable&&<>
      <Button aria-pressed={tool==='pan'} onClick={()=>changeTool('pan')}>Pan</Button>
      <Button aria-pressed={tool==='zone'} disabled={!trainer.zones.length} onClick={()=>changeTool('zone')}>Draw zone</Button>
      <Button aria-pressed={tool==='device'} disabled={!trainer.devices.length} onClick={()=>changeTool('device')}>Place equipment</Button>
      </>}
      {picker&&<p>Tap to place a pin or enter coordinates below.</p>}
      {zoomTools}
    </div>}
    {editable&&tool==='zone'&&<div className="satellite-toolbar">
      <label className="field">Zone<select value={zoneIndex} onChange={event=>{setZoneIndex(Number(event.target.value));setDraft([])}}>
        {trainer.zones.map((zone,index)=><option key={zone.name} value={index}>{zone.name}</option>)}
      </select></label>
      <Button disabled={!draft.length} onClick={()=>setDraft(points=>points.slice(0,-1))}>Undo point</Button>
      <Button variant="default" disabled={new Set(draft.map(point=>point.lat+','+point.lng)).size<3} onClick={saveBoundary}>Save boundary</Button>
    </div>}
    {editable&&tool==='device'&&<label className="field satellite-device">Equipment<select value={deviceIndex} onChange={event=>setDeviceIndex(Number(event.target.value))}>
      {trainer.devices.map((device,index)=><option key={index} value={index}>{device.name} · {device.type}</option>)}
    </select></label>}
    {editable&&<p className="satellite-help">{tool==='zone'?'Click at least three corners, then save the boundary. Saving replaces the previous boundary.':tool==='device'?'Click on the map to place or move the selected equipment.':'Drag or use the arrow keys to pan.'}</p>}
    <div ref={viewport} className="satellite-viewport" data-tool={tool} tabIndex={0} role="region" aria-label="Satellite map viewport"
      onPointerDown={down} onPointerMove={move} onPointerUp={()=>drag.current=null} onPointerCancel={()=>drag.current=null}
      onKeyDown={event=>{
        if(event.target!==event.currentTarget) return
        const offset:Record<string,Pixel>={ArrowLeft:{x:-80,y:0},ArrowRight:{x:80,y:0},ArrowUp:{x:0,y:-80},ArrowDown:{x:0,y:80}}
        const direction=offset[event.key]
        if(direction){event.preventDefault();setCenter(unproject({x:world.x+direction.x,y:world.y+direction.y},zoom))}
        if(event.key==='Enter'&&(picker||tool!=='pan')){event.preventDefault();locate(center)}
      }}
      onClick={event=>{
        if(overview&&!moved.current&&!(event.target as HTMLElement).closest('button,a')){
          const rect=event.currentTarget.getBoundingClientRect()
          const x=event.clientX-rect.left,y=event.clientY-rect.top
          const ctx=canvas.current?.getContext('2d')
          if(!ctx) return
          const index=fields.findIndex(({path})=>{
            const polygon=new Path2D()
            path.forEach((point,i)=>{
              const p=relative(point,origin,zoom,width)
              if(i) polygon.lineTo(p.x,p.y)
              else polygon.moveTo(p.x,p.y)
            })
            const ratio=window.devicePixelRatio||1
            return ctx.isPointInPath(polygon,x*ratio,y*ratio)
          })
          if(index>=0) overview.select(index)
          return
        }
        if((tool==='pan'&&(!picker||moved.current))||(event.target as HTMLElement).closest('button,a')) return
        const rect=event.currentTarget.getBoundingClientRect()
        locate(unproject({x:origin.x+event.clientX-rect.left,y:origin.y+event.clientY-rect.top},zoom))
      }}>
      {tiles.map(({x,y,column})=><img key={zoom+':'+x+':'+y} alt="" draggable={false}
        src={imagery+'/'+zoom+'/'+y+'/'+column} onError={()=>setFailed(true)}
        style={{left:x*tileSize-origin.x,top:y*tileSize-origin.y}}/>)}
      <canvas aria-hidden ref={canvas} width={Math.round(width*(window.devicePixelRatio||1))} height={Math.round(height*(window.devicePixelRatio||1))}/>
      {overview&&fields.map(({pin},i)=>{
        if(!pin) return null
        const {x,y}=relative(pin,origin,zoom,width)
        if(x<0||x>width||y<0||y>height) return null
        return <button key={i} type="button" className="zone-tag" style={{left:x,top:y}}
          title={trainer.zones[i].name} aria-label={'Select '+trainer.zones[i].name} aria-pressed={overview.selected===i}
          onClick={()=>overview.select(i)}>{String(i+1).padStart(2,'0')}</button>
      })}
      {tool!=='pan'&&<span className="satellite-crosshair" aria-hidden>+</span>}
      {!hiddenLayers.includes('nodes')&&nodeGroups(trainer).map(([i])=>{
        const node=trainer.devices[i].node
        if(!node?.location) return null
        const {x,y}=relative(node.location,origin,zoom,width)
        if(x<0||y<0||x>width||y>height) return null
        return <button type="button" key={node.id} className="satellite-marker node-pin" style={{left:x,top:y}}
          tabIndex={picker?-1:0} title={node.name} aria-label={'Node '+node.name} onClick={()=>setMessage(node.name+' · '+node.id)}>N</button>
      })}
      {trainer.devices.map((device,index)=>{
        if(!device.location || hiddenLayers.includes(equipmentLayer(device.type))) return null
        const {x,y}=relative(device.location,origin,zoom,width)
        if(x<0||y<0||x>width||y>height) return null
        const position=trainer.zones[queue[0]]?.name
        const active=device.status==='Online' && position && (device===selectedPump(trainer,queue[0])||(device.type==='Valve'&&device.area===position&&(!trainer.requests?.[queue[0]]?.valve||trainer.requests[queue[0]].valve===device.uid)))
        return <button key={index} type="button" className="satellite-marker" data-status={device.status==='Online'?(active?'active':'online'):'alert'}
          tabIndex={picker?-1:0} style={{left:x,top:y}} title={device.name} aria-label={device.name+' · '+device.status}
          onClick={()=>setMessage(device.name+' · '+device.type+' · '+device.status+(active?' · Active in simulation':''))}>{device.type==='Pump'?'P':device.type==='Valve'?'V':device.type.includes('sensor')?'S':'•'}</button>
      })}
      {pin&&<span className="selected-pin" style={{left:pin.x,top:pin.y}}/>}
      {viewing&&<>
        {!trainer.mapCenter&&<a href="#map-settings" className="sample-map"><MapPin/>Sample location</a>}
        <div className="map-zoom" role="group" aria-label="Map controls">
          <Button aria-label="Recenter map" title="Recenter map" type="button" onClick={()=>{
            setCenter(trainer.mapCenter??sampleCenter)
            setZoom(trainer.mapZoom??16)
            setFailed(false)
          }}><LocateFixed/></Button>
          {zoomTools}
        </div>
      </>}
      <a className="satellite-credit" href="https://services.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer" target="_blank" rel="noreferrer">Esri, Vantor, Earthstar Geographics, GIS User Community</a>
    </div>
    {picker?<div className="pin-coordinates">
      <label className="field">Latitude<input type="number" required step="any" min="-85.05113" max="85.05113" value={coords.lat} onChange={e=>enterCoordinate('lat',e.target.value)}/></label>
      <label className="field">Longitude<input type="number" required step="any" min="-180" max="180" value={coords.lng} onChange={e=>enterCoordinate('lng',e.target.value)}/></label>
    </div>:!overview&&<div className="map-legend"><span><i className="map-key running"/> Watering zone</span><span><i className="map-key queued"/> Queued zone</span><span><i className="map-key"/> Idle zone</span><span>N Node</span><span>P Pump</span><span>V Valve</span><span>S Sensor</span></div>}
    {failed&&<p>Some satellite tiles could not load. Check the connection or zoom out.</p>}
    <p role="status">{message}</p>
  </section>
}
