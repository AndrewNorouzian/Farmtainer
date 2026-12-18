import {useState,type ChangeEvent} from 'react'
import {Button} from './button'
import {update,useFarm,type Trainer} from './store'

export function TrainerPhotoSettings({trainer}:{trainer:Trainer}) {
  const [message,setMessage]=useState('')
  const [busy,setBusy]=useState(false)
  async function upload(event:ChangeEvent<HTMLInputElement>) {
    const file=event.currentTarget.files?.[0]
    event.currentTarget.value=''
    if(!file) return
    if(!['image/jpeg','image/png','image/webp'].includes(file.type) || file.size>10*1024*1024) {
      setMessage('Choose a JPEG, PNG, or WebP image up to 10 MB.')
      return
    }
    setBusy(true)
    setMessage('')
    try {
      const image=await createImageBitmap(file)
      const canvas=document.createElement('canvas')
      try {
        const scale=Math.min(1,960/Math.max(image.width,image.height))
        canvas.width=Math.max(1,Math.round(image.width*scale))
        canvas.height=Math.max(1,Math.round(image.height*scale))
        const context=canvas.getContext('2d')
        if(!context) throw Error('Canvas unavailable')
        context.drawImage(image,0,0,canvas.width,canvas.height)
      } finally { image.close() }
      const latest=useFarm.getState().trainers.find(item=>item.id===trainer.id)
      if(latest) update(latest,{photo:canvas.toDataURL('image/webp',.82)},'Tainer photo updated',latest.name)
      setMessage('Tainer photo updated.')
    } catch {setMessage('This image could not be opened. Try another file.')}
    finally {setBusy(false)}
  }
  return <section className="panel">
    <div className="panel-head"><h2>Tainer photo</h2></div>
    {trainer.photo ? <img className="photo-preview" src={trainer.photo} alt="Current Tainer photo"/> :
      trainer.id==='demo' ? <div className="trainer-photo photo-preview" role="img" aria-label="Default farm photo"/> : <p>No photo selected.</p>}
    <label className="field">Replace photo<input type="file" accept="image/jpeg,image/png,image/webp" onChange={upload} disabled={busy}/></label>
    {trainer.photo&&<Button disabled={busy} onClick={()=>{update(trainer,{photo:undefined},'Tainer photo reset',trainer.name);setMessage('Tainer photo reset.')}}>Reset photo</Button>}
    <p role="status">{message}</p>
  </section>
}
