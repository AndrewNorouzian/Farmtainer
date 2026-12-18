import type {Trainer} from './store'

export type Member = {id:string,name:string,email:string,role:string,trainers:string[],assignments?:Record<string,{role:string,areas:string[],modules:string[]}>}

export function permissions(t:Trainer,member:Member){
  const assignment=member.trainers.includes(t.id)?member.assignments?.[t.id]:undefined
  const role=assignment?.role||member.role
  const scope=t.zones.filter(z=>assignment?.areas.includes(z.name)).map(z=>z.name)
  const permitted=(name:string)=>!!scope.length&&t.modules.includes(name)&&(!assignment?.modules.length||assignment.modules.includes(name))
  const manager=role==='Manager'&&!!scope.length
  return {role,scope,permitted,manager,manual:(manager||role==='Operator')&&permitted('Irrigation')}
}

export function scopedHistory(t:Trainer,scope?:string[]){
  return t.logs.flatMap(l=>{
    if(l.zone)return !scope||scope.includes(l.zone)?[l]:[]
    if(!/^(Run (started|stopped|completed|queued)|Removed from queue|Irrigation (started|stopped|completed))$/.test(l.label))return scope?[]:[l]
    const matches=t.zones.filter(z=>l.detail===z.name||l.detail.startsWith(z.name+' · Started '))
    if(matches.length!==1)return scope?[]:[l]
    const zone=matches[0].name
    return scope&&!scope.includes(zone)?[]:[{...l,zone,detail:scope?zone:l.detail}]
  })
}
