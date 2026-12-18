import {CircleCheck, CircleDashed, Clock, Droplets, TriangleAlert, WifiOff} from 'lucide-react'
import type {ReactNode} from 'react'

export function Panel({title,children,action}:{title:string,children:ReactNode,action?:ReactNode}){
  return <section className="panel"><div className="panel-head"><h2>{title}</h2>{action}</div>{children}</section>
}
export function Row({name,detail,children}:{name:string,detail?:string,children?:ReactNode}){
  return <div className="row"><div><strong><bdi>{name}</bdi></strong><small>{detail}</small></div><div className="actions">{children}</div></div>
}

const states={
  ok:CircleCheck, idle:CircleDashed, offline:WifiOff, warn:TriangleAlert, queue:Clock, watering:Droplets
}
export function Status({label,tone}:{label:string,tone?:keyof typeof states}){
  const kind=tone??statusTone(label)
  const Icon=states[kind]
  return <span className={'pill '+kind}><Icon aria-hidden="true"/>{label}</span>
}
function statusTone(label:string){
  switch(label){
    case 'Ready for irrigation': case 'Ready': case 'Online': case 'Enabled': return 'ok'
    case 'Offline': return 'offline'
    case 'Queued': return 'queue'
    case 'Running': case 'Watering': case 'Pump on': case 'Open in simulation': return 'watering'
    case 'Idle': case 'Setup pending': case 'Planned': case 'Pump off':
    case 'Closed in simulation': case 'Irrigation disabled': return 'idle'
    default: return 'warn'
  }
}
