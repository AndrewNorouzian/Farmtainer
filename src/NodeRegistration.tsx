import {useEffect, useRef, useState} from 'react'
import {Camera, Keyboard, QrCode, Upload} from 'lucide-react'
import {Button} from './button'
import {nodeModels} from './store'

function parseLabel(raw:string){
  const text=raw.trim()
  let data:Record<string,unknown>
  if(text.startsWith('{')){
    data=JSON.parse(text)
  } else {
    const params=text.includes('?')?new URL(text).searchParams:new URLSearchParams(text)
    data=Object.fromEntries(params)
  }
  function field(value:unknown){
    if(typeof value==='string') return value.trim()
    if(typeof value==='number' && Number.isSafeInteger(value)) return String(value)
    return ''
  }
  const id=field(data.id??data.nodeId??data.node_id)
  const serial=field(data.serial??data.serialNumber??data.sn)
  const model=field(data.model)
  if(!id || !serial || [id,serial].some(value=>value.length>128 || /[\r\n]/.test(value))) {
    throw new Error('Missing or invalid node credentials')
  }
  return {id,serial,model}
}

async function decoder(){
  const {default:jsQR}=await import('jsqr')
  const canvas=document.createElement('canvas')
  const context=canvas.getContext('2d',{willReadFrequently:true})
  if(!context) throw new Error('Image decoding unavailable')
  return (source:ImageBitmap|HTMLVideoElement)=>{
    const width=source instanceof HTMLVideoElement?source.videoWidth:source.width
    const height=source instanceof HTMLVideoElement?source.videoHeight:source.height
    if(!width || !height) return
    const scale=Math.min(1,1400/Math.max(width,height))
    canvas.width=Math.max(1,Math.round(width*scale))
    canvas.height=Math.max(1,Math.round(height*scale))
    context.drawImage(source,0,0,canvas.width,canvas.height)
    const pixels=context.getImageData(0,0,canvas.width,canvas.height)
    return jsQR(pixels.data,pixels.width,pixels.height)?.data
  }
}

export function NodeRegistration({children,located}:{children:React.ReactNode,located:boolean}){
  const [scanning,setScanning]=useState(false)
  const [mode,setMode]=useState<'qr'|'manual'>('qr')
  const [reading,setReading]=useState(false)
  const [message,setMessage]=useState('')
  const [id,setId]=useState('')
  const [serial,setSerial]=useState('')
  const [model,setModel]=useState('')
  const video=useRef<HTMLVideoElement>(null)
  const picker=useRef<HTMLInputElement>(null)

  function resetLabel(){
    setId('')
    setSerial('')
    setModel('')
    setMessage('')
  }

  function acceptLabel(raw:string){
    try {
      const label=parseLabel(raw)
      setId(label.id)
      setSerial(label.serial)
      const index=nodeModels.findIndex(item=>item.name.toLowerCase()===label.model.toLowerCase())
      setModel(index<0?'':String(index))
      setMessage(index<0?'QR read. Select the node model to continue.':'QR read. Review the details before registration.')
    } catch {
      setMessage('The QR must contain a valid node ID and serial number. Try another label or enter them manually.')
    }
  }

  useEffect(()=>{
    if(!scanning) return
    let cancelled=false
    let stream:MediaStream|undefined
    let timer:number|undefined
    function release(){
      window.clearTimeout(timer)
      stream?.getTracks().forEach(track=>track.stop())
    }
    async function start(){
      try {
        stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'environment'}},audio:false})
        const preview=video.current
        if(cancelled || !preview) return release()
        preview.srcObject=stream
        await preview.play()
        const read=await decoder()
        function scan(){
          if(cancelled) return
          const raw=read(preview!)
          if(raw){
            setScanning(false)
            acceptLabel(raw)
          } else timer=window.setTimeout(scan,300)
        }
        scan()
      } catch {
        if(!cancelled){
          setScanning(false)
          setMessage('Camera unavailable. Upload a QR image or enter the ID and serial manually.')
        }
      }
    }
    start()
    return ()=>{cancelled=true;release()}
  },[scanning])

  async function upload(file:File){
    setReading(true)
    resetLabel()
    try {
      const image=await createImageBitmap(file)
      try {
        const read=await decoder()
        const raw=read(image)
        if(raw) acceptLabel(raw)
        else setMessage('No QR found. Try a clearer photo of the label.')
      } finally {image.close()}
    } catch {
      setMessage('Could not read this image. Try a PNG or JPEG.')
    } finally {setReading(false)}
  }

  return <>
    <div className="node-method" role="group" aria-label="Registration method">
      <Button type="button" disabled={reading} aria-pressed={mode==='qr'} onClick={()=>{if(mode!=='qr') resetLabel();setMode('qr')}}><QrCode/>Scan QR</Button>
      <Button type="button" disabled={reading} aria-pressed={mode==='manual'} onClick={()=>{setMode('manual');setScanning(false);setMessage('')}}><Keyboard/>ID &amp; serial</Button>
    </div>
    {mode==='qr'&&<div className="node-scanner">
      {scanning?<video ref={video} muted playsInline aria-label="QR camera preview"/>:<p>Scan the QR code on your node or select a photo of its label.</p>}
      <div className="actions">
        <Button type="button" disabled={reading} onClick={()=>{resetLabel();setScanning(!scanning)}}><Camera/>{scanning?'Stop camera':'Open camera'}</Button>
        {!scanning&&<Button type="button" disabled={reading} onClick={()=>picker.current?.click()}><Upload/>{reading?'Reading…':'Upload image'}</Button>}
        <input ref={picker} hidden type="file" accept="image/*" onChange={event=>{
          const file=event.currentTarget.files?.[0]
          event.currentTarget.value=''
          if(file) upload(file)
        }}/>
      </div>
    </div>}
    {message&&<p role="status">{message}</p>}
    <label className="field">Node ID<input name="nodeId" value={id} maxLength={128} required readOnly={mode==='qr'} onChange={e=>setId(e.target.value)}/></label>
    <label className="field">Serial number<input name="serial" value={serial} maxLength={128} required readOnly={mode==='qr'} onChange={e=>setSerial(e.target.value)}/></label>
    <label className="field">Node model<select name="model" value={model} onChange={e=>setModel(e.target.value)} required>
      <option value="" disabled>Select model</option>
      {nodeModels.map((item,i)=><option key={item.name} value={i}>{item.name}</option>)}
    </select></label>
    <label className="field">Display name (optional)<input name="name" maxLength={60} placeholder={id||'Use node ID'}/></label>
    {children}
    <Button className="w-full" variant="default" type="submit" disabled={!located||scanning||reading||!id.trim()||!serial.trim()||!model}>Register node</Button>
  </>
}
