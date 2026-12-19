// Demo farm assistant.
// A rule-based stand-in for an AI agent: it reads the farm through small "tool"
// functions and proposes actions that the user must confirm. Actions call the
// same run() the buttons use, so every safety rule in store.ts still applies.
// To use a real model later, replace interpret() with a call to your server,
// expose the TOOLS below as tool definitions, and keep the confirm step.
import {useEffect,useRef,useState,type FormEvent} from 'react'
import {Bot,Send,X,Wrench,Mic,MicOff,Volume2,VolumeX} from 'lucide-react'
import {useFarm,run,irrigationBlock,limitFor,type Trainer} from './store'
import {soilReading} from './monitoring'
import {Button} from './button'

const ACTOR='Assistant (demo)'
const SPEAK_KEY='farm-assistant-speak'

// ---- Voice: the browser's built-in speech recognition and speech synthesis ----
// Speech recognition is not in TypeScript's DOM types, so it is typed minimally here.
type Recognition={lang:string,interimResults:boolean,continuous:boolean,start():void,stop():void,abort():void,
  onresult:((e:{resultIndex:number,results:ArrayLike<ArrayLike<{transcript:string}>&{isFinal:boolean}>})=>void)|null,
  onerror:((e:{error:string})=>void)|null,onend:(()=>void)|null}
const Recognizer:(new()=>Recognition)|undefined=typeof window==='undefined'?undefined:
  ((window as unknown as Record<string,unknown>).SpeechRecognition??(window as unknown as Record<string,unknown>).webkitSpeechRecognition) as (new()=>Recognition)|undefined
const canSpeak=typeof window!=='undefined'&&'speechSynthesis' in window
function speak(text:string){
  if(!canSpeak) return
  try{
    window.speechSynthesis.cancel()
    const u=new SpeechSynthesisUtterance(text); u.lang='en-US'
    window.speechSynthesis.speak(u)
  }catch{/* speech output is optional */}
}
function spokenReply(m:Omit<Message,'id'|'role'>){
  return m.proposal?m.text+' Tap Confirm to go ahead.':m.text
}

type Proposal={kind:'start'|'stop',zone:number,minutes?:number,state:'pending'|'done'|'cancelled'|'failed',result?:string}
type Message={id:number,role:'user'|'assistant',text:string,tools?:string[],proposal?:Proposal}

// ---- Tools: read-only views of the farm, and the two actions ----
const latest=(id:string)=>useFarm.getState().trainers.find(item=>item.id===id)!

function farmStatus(t:Trainer){
  const online=t.devices.filter(d=>d.status==='Online').length
  const offline=t.devices.filter(d=>d.status!=='Online')
  const running=t.queue.length?t.zones[t.queue[0]].name:''
  const blocked=t.zones.map((z,i)=>[z.name,irrigationBlock(t,i)] as const).filter(([,b])=>b)
  const lines=[
    `${t.name} has ${t.zones.length} growing area${t.zones.length===1?'':'s'} and ${online} of ${t.devices.length} devices online.`,
    running?`${running} is watering now${t.queue.length>1?`, with ${t.queue.length-1} waiting`:''}.`:'Nothing is watering right now.',
  ]
  if(offline.length) lines.push(`Needs attention: ${offline.map(d=>`${d.name} (${d.status.toLowerCase()})`).join(', ')}.`)
  if(blocked.length) lines.push(`Can't water yet: ${blocked.map(([n,b])=>`${n} — ${b.toLowerCase()}`).join('; ')}.`)
  if(!offline.length&&!blocked.length) lines.push('Everything looks ready.')
  return lines.join(' ')
}

function zoneReport(t:Trainer,i:number){
  const z=t.zones[i]
  const reading=soilReading(t,i,Date.now())
  const sensors=t.devices.filter(d=>d.area===z.name&&d.type==='Soil sensor')
  const valves=t.devices.filter(d=>d.area===z.name&&d.type==='Valve')
  const block=irrigationBlock(t,i)
  const last=t.logs.find(l=>l.zone===z.name&&/^Run (started|completed|stopped)/.test(l.label))
  const parts=[]
  const down=sensors.filter(d=>d.status!=='Online')
  if(down.length) parts.push(`${z.name} shows ${reading.value!==null?reading.value+'% soil moisture':'no reading'}, but its sensor (${down.map(d=>d.name).join(', ')}) is ${down[0].status.toLowerCase()}, so that number may be out of date.`)
  else if(reading.value===null) parts.push(`${z.name} has no soil moisture reading.`)
  else if(reading.state==='Current') parts.push(`${z.name} is at ${reading.value}% soil moisture (current reading).`)
  else if(reading.state==='Sample') parts.push(`${z.name} is at ${reading.value}% soil moisture (sample data).`)
  else parts.push(`${z.name} shows ${reading.value}% soil moisture, but the reading is ${reading.state.toLowerCase()}, so treat it with caution.`)
  if(!valves.length) parts.push('It has no valve assigned, so it can\'t be watered from here yet. Assign one in Zones.')
  else if(block) parts.push(`It can't be watered right now: ${block.toLowerCase()}.`)
  else parts.push(`It's ready to water (time limit ${limitFor(z)} min).`)
  parts.push(last?`Last run: ${last.label.replace('Run ','').toLowerCase()} on ${new Date(last.at).toLocaleString('en',{weekday:'short',hour:'numeric',minute:'2-digit'})}.`:'No runs recorded for it yet.')
  return parts.join(' ')
}

function offlineReport(t:Trainer){
  const down=t.devices.filter(d=>d.status!=='Online')
  if(!down.length) return 'All devices are online.'
  return `${down.length} device${down.length===1?' is':'s are'} not online: ${down.map(d=>`${d.name} in ${d.area||'no area'} (${d.status.toLowerCase()})`).join('; ')}.`
}

function activityReport(t:Trainer){
  const recent=t.logs.slice(0,4)
  if(!recent.length) return 'No activity recorded yet. Start a run and it will show up here and in Reports & logs.'
  return 'Most recent activity: '+recent.map(l=>`${l.label}${l.zone?' · '+l.zone:''}${l.actor?' (by '+l.actor+')':''}`).join('; ')+'.'
}

// ---- Interpreting a request (the part a real model would replace) ----
function findZone(t:Trainer,text:string){
  const lower=text.toLowerCase()
  let best=-1,score=0
  t.zones.forEach((z,i)=>{
    const name=z.name.toLowerCase()
    const s=lower.includes(name)?3:name.split(/\s+/).some(w=>w.length>3&&lower.includes(w))?1:0
    if(s>score){best=i;score=s}
  })
  return best
}

function interpret(t:Trainer,text:string):Omit<Message,'id'|'role'>{
  const q=text.toLowerCase()
  const zone=findZone(t,q)
  const minutesMatch=q.match(/(\d{1,3})\s*(m\b|min|mins|minute|minutes)/)
  if(/\b(stop|cancel|halt|turn off|end)\b/.test(q)){
    const target=zone>=0&&t.queue.includes(zone)?zone:t.queue[0]
    if(target===undefined) return {text:'Nothing is watering or queued right now, so there is nothing to stop.',tools:['get_farm_status']}
    return {text:`I can stop ${t.zones[target].name}${t.queue[0]===target?', which is watering now':', which is waiting in the queue'}.`,tools:['get_farm_status'],proposal:{kind:'stop',zone:target,state:'pending'}}
  }
  if(/\b(water|irrigate|start|run)\b/.test(q)){
    if(zone<0) return {text:`Which area should I water? ${t.zones.map(z=>z.name).join(', ')}.`,tools:['list_zones']}
    const block=irrigationBlock(t,zone)
    if(block) return {text:`I can't water ${t.zones[zone].name}: ${block.toLowerCase()}. ${block==='Assign a valve'?'Assign a valve to it in Zones, then ask me again.':'Fix that first, then ask me again.'}`,tools:['get_zone','check_run_rules']}
    if(t.queue.includes(zone)) return {text:`${t.zones[zone].name} is already ${t.queue[0]===zone?'watering':'in the queue'}.`,tools:['get_farm_status']}
    const limit=limitFor(t.zones[zone])
    const asked=minutesMatch?parseInt(minutesMatch[1]):15
    const minutes=Math.max(1,Math.min(asked,limit))
    const note=minutesMatch?(asked>limit?` That's capped at its ${limit}-minute limit.`:''):' You didn\'t give a duration, so I\'ve suggested 15 minutes.'
    return {text:`I can start ${t.zones[zone].name} for ${minutes} minutes${t.queue.length?`; it will wait behind ${t.zones[t.queue[0]].name}`:''}.${note}`,tools:['get_zone','check_run_rules'],proposal:{kind:'start',zone,minutes,state:'pending'}}
  }
  if(/\b(offline|down|broken|unavailable|alert|alerts|fault)\b/.test(q)) return {text:offlineReport(t),tools:['list_devices']}
  if(/\b(log|history|happened|activity|recent)\b/.test(q)) return {text:activityReport(t),tools:['get_activity_log']}
  if(zone>=0) return {text:zoneReport(t,zone),tools:['get_zone','get_sensor_readings']}
  if(/\b(status|summary|overview|brief|how('s| is)|going|doing|farm)\b/.test(q)) return {text:farmStatus(t),tools:['get_farm_status']}
  if(/\b(help|what can you|who are you|hello|hi)\b/.test(q)) return {text:'I can summarize the farm, explain a zone\'s readings, list offline devices, show recent activity, and start or stop a run after you confirm. Try one of the suggestions.'}
  return {text:'I\'m a simple demo, so I only understand a few kinds of request: farm status, a zone by name, offline devices, recent activity, or starting and stopping a run. A real AI agent would handle open questions.'}
}

function suggestions(t:Trainer){
  const readings=t.zones.map((_,i)=>soilReading(t,i,Date.now()).value??101)
  const driest=t.zones[readings.indexOf(Math.min(...readings))]?.name
  const ready=t.zones.find((_,i)=>!irrigationBlock(t,i))?.name
  return ['How\'s the farm?',driest&&`Why is ${driest} dry?`,ready&&`Water ${ready} for 10 minutes`,'What\'s offline?'].filter(Boolean) as string[]
}

export function Assistant({t}:{t:Trainer}){
  const [open,setOpen]=useState(false)
  const [busy,setBusy]=useState(false)
  const [draft,setDraft]=useState('')
  const [listening,setListening]=useState(false)
  const [voiceNote,setVoiceNote]=useState('')
  const [speakOn,setSpeakOn]=useState(()=>{try{return localStorage.getItem(SPEAK_KEY)==='on'}catch{return false}})
  const recognition=useRef<Recognition|null>(null)
  const speakRef=useRef(speakOn)
  const [messages,setMessages]=useState<Message[]>([{id:0,role:'assistant',text:`Hi, I'm the farm assistant for ${t.name}. Ask me about the farm, or tell me what to water. I'll always ask before changing anything.`}])
  const input=useRef<HTMLInputElement>(null)
  const launcher=useRef<HTMLButtonElement>(null)
  const list=useRef<HTMLOListElement>(null)
  const nextId=useRef(1)
  const restore=useRef(false)
  useEffect(()=>{
    if(open) input.current?.focus()
    else if(restore.current){restore.current=false;launcher.current?.focus()}
  },[open])
  useEffect(()=>{list.current?.lastElementChild?.scrollIntoView({block:'end'})},[messages,busy])
  function stopVoice(){recognition.current?.abort();recognition.current=null;setListening(false)}
  function close(){stopVoice();if(canSpeak)window.speechSynthesis.cancel();restore.current=true;setOpen(false)}
  useEffect(()=>()=>{recognition.current?.abort();if(canSpeak)window.speechSynthesis.cancel()},[])
  useEffect(()=>{speakRef.current=speakOn;try{localStorage.setItem(SPEAK_KEY,speakOn?'on':'off')}catch{/* optional */};if(!speakOn&&canSpeak)window.speechSynthesis.cancel()},[speakOn])
  function listen(){
    if(!Recognizer) return
    if(listening){recognition.current?.stop();return}
    setVoiceNote('')
    const r=new Recognizer()
    r.lang='en-US'; r.interimResults=true; r.continuous=false
    let finalText=''
    r.onresult=e=>{
      let interim=''
      for(let i=e.resultIndex;i<e.results.length;i++){
        const res=e.results[i]
        if(res.isFinal) finalText+=res[0].transcript
        else interim+=res[0].transcript
      }
      setDraft((finalText+interim).trim())
    }
    r.onerror=e=>{
      setVoiceNote(e.error==='not-allowed'||e.error==='service-not-allowed'?'Microphone access is blocked. Allow it in your browser settings to use voice.':
        e.error==='no-speech'?'I didn\'t hear anything. Tap the microphone and try again.':
        e.error==='aborted'?'':'Voice input stopped. You can type instead.')
    }
    r.onend=()=>{
      setListening(false); recognition.current=null
      const text=finalText.trim()
      if(text) ask(text)
    }
    recognition.current=r
    try{r.start();setListening(true)}catch{setVoiceNote('Voice input isn\'t available right now. You can type instead.')}
  }
  function push(m:Omit<Message,'id'>){setMessages(ms=>[...ms,{...m,id:nextId.current++}])}
  function ask(text:string){
    const clean=text.trim()
    if(!clean||busy) return
    push({role:'user',text:clean});setDraft('');setBusy(true)
    const delay=matchMedia('(prefers-reduced-motion: reduce)').matches?150:650
    setTimeout(()=>{
      const now=latest(t.id), reply=interpret(now,clean)
      push({role:'assistant',...reply});setBusy(false)
      if(speakRef.current) speak(spokenReply(reply))
    },delay)
  }
  function submit(e:FormEvent){e.preventDefault();ask(draft)}
  function settle(id:number,state:Proposal['state'],result:string){
    if(speakRef.current) speak(result.replace(/ Logged as .*$/,''))
    setMessages(ms=>ms.map(m=>m.id===id&&m.proposal?{...m,proposal:{...m.proposal,state,result}}:m))
  }
  function confirm(m:Message){
    const p=m.proposal!
    const before=latest(t.id)
    const name=before.zones[p.zone]?.name
    if(p.kind==='start'){
      const block=irrigationBlock(before,p.zone)
      if(block) return settle(m.id,'failed',`Couldn't start ${name}: ${block.toLowerCase()}.`)
      run(before,p.zone,false,undefined,ACTOR,p.minutes)
      const after=latest(t.id)
      const pos=after.queue.indexOf(p.zone)
      if(pos<0) return settle(m.id,'failed',`${name} didn't start. Check Reports & logs for the reason.`)
      settle(m.id,'done',pos===0?`Started ${name} for ${p.minutes} min. Logged as "${ACTOR}".`:`Queued ${name} (position ${pos+1}). Logged as "${ACTOR}".`)
    }else{
      if(!before.queue.includes(p.zone)) return settle(m.id,'failed',`${name} isn't running or queued any more.`)
      run(before,p.zone,false,undefined,ACTOR)
      const after=latest(t.id)
      settle(m.id,after.queue.includes(p.zone)?'failed':'done',after.queue.includes(p.zone)?`Couldn't stop ${name}.`:`Stopped ${name}. Logged as "${ACTOR}".`)
    }
  }
  return <>
    {!open&&<button ref={launcher} type="button" className="assistant-launch" aria-label="Open farm assistant" aria-expanded={false} onClick={()=>setOpen(true)}><Bot/><span>Assistant</span></button>}
    {open&&<section className="assistant" aria-label="Farm assistant" onKeyDown={e=>{if(e.key==='Escape'){e.stopPropagation();close()}}}>
      <header className="assistant-head">
        <span className="assistant-avatar" aria-hidden="true"><Bot/></span>
        <div><strong>Farm assistant</strong><small>Demo · rule-based, no AI connected</small></div>
        {canSpeak&&<button type="button" className="icon-button" aria-pressed={speakOn} aria-label="Read replies aloud" title={speakOn?'Reading replies aloud':'Read replies aloud'} onClick={()=>setSpeakOn(!speakOn)}>{speakOn?<Volume2/>:<VolumeX/>}</button>}
        <button type="button" className="icon-button" aria-label="Close farm assistant" onClick={close}><X/></button>
      </header>
      <ol className="assistant-log" ref={list} aria-live="polite" aria-label="Conversation" tabIndex={0}>
        {messages.map(m=><li key={m.id} className={'assistant-msg '+(m.role==='user'?'from-user':'from-agent')}>
          {m.tools&&<p className="assistant-tools"><Wrench aria-hidden="true"/>Checked {m.tools.join(', ').replaceAll('_',' ')}</p>}
          <p>{m.text}</p>
          {m.proposal&&<div className="assistant-proposal" data-state={m.proposal.state}>
            <strong>{m.proposal.kind==='start'?`Start ${t.zones[m.proposal.zone]?.name} · ${m.proposal.minutes} min`:`Stop ${t.zones[m.proposal.zone]?.name}`}</strong>
            {m.proposal.state==='pending'?<div className="assistant-actions">
              <Button variant="default" onClick={()=>confirm(m)}>Confirm</Button>
              <Button onClick={()=>settle(m.id,'cancelled','Cancelled. Nothing was changed.')}>Cancel</Button>
            </div>:<p role="status">{m.proposal.result}</p>}
          </div>}
        </li>)}
        {busy&&<li className="assistant-msg from-agent typing"><p>Checking the farm…</p></li>}
      </ol>
      {messages.length<3&&<div className="assistant-chips" aria-label="Suggestions">
        {suggestions(latest(t.id)).map(s=><button type="button" key={s} onClick={()=>ask(s)}>{s}</button>)}
      </div>}
      {voiceNote&&<p className="assistant-voice-note" role="status">{voiceNote}</p>}
      <form className="assistant-form" onSubmit={submit}>
        <label className="sr-only" htmlFor="assistant-input">Message the farm assistant</label>
        {Recognizer&&<button type="button" className="assistant-mic" aria-pressed={listening} aria-label={listening?'Stop listening':'Speak to the assistant'} title={listening?'Stop listening':'Speak'} onClick={listen} disabled={busy}>{listening?<MicOff/>:<Mic/>}</button>}
        <input id="assistant-input" ref={input} value={draft} onChange={e=>setDraft(e.target.value)} placeholder={listening?'Listening…':'Ask about the farm…'} autoComplete="off" maxLength={300}/>
        <button type="submit" className="assistant-send" aria-label="Send" disabled={!draft.trim()||busy}><Send/></button>
      </form>
    </section>}
  </>
}
