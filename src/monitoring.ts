import type {Device,Trainer} from './store'

type Field = {label:string,unit:string,min:number,max?:number}
const temperature={label:'Temperature',unit:'°C',min:-273.15}
const humidity={label:'Humidity',unit:'%',min:0,max:100}
const weather=[temperature,humidity,{label:'Rainfall',unit:'mm',min:0}]
export const instruments:Partial<Record<string,Field[]>>={
  'Soil sensor':[{label:'Soil moisture',unit:'%',min:0,max:100}],
  'Soil temperature':[{...temperature,label:'Soil temperature'}],
  Temperature:[temperature], Humidity:[humidity],
  'Light sensor':[{label:'Light intensity',unit:'lx',min:0}],
  pH:[{label:'pH',unit:'',min:0,max:14}],
  EC:[{label:'Conductivity',unit:'mS/cm',min:0}],
  'Weather station':weather,'Weather data':weather,
  'Pressure sensor':[{label:'Water pressure',unit:'bar',min:0}],
  'Flow meter':[{label:'Flow rate',unit:'L/min',min:0},{label:'Water used since last entry',unit:'L',min:0}]
}
export function sensorModule(d:Device){
  if(d.type.startsWith('Weather')) return 'Weather Station'
  if(d.type==='Flow meter'||d.type==='Pressure sensor') return 'Irrigation'
  return 'Environmental Monitoring'
}
export function validValues(d:Device,values:number[]){
  const fields=instruments[d.type]
  return !!fields&&Array.isArray(values)&&fields.length===values.length&&fields.every(({min,max},i)=>
    Number.isFinite(values[i])&&values[i]>=min&&(max===undefined||values[i]<=max))
}
export function formatValues(d:Device,values:number[]){
  return instruments[d.type]?.map(({label,unit},i)=>(d.type==='pH'?label+' ':'')+values[i]+' '+unit).join(' · ')??''
}
// Freshness policy for manually entered simulation data only.
const day=24*60*60*1000
export function readingState(d:Device,now:number){
  if(d.status!=='Online') return d.status
  if(!d.reading) return 'No reading'
  const age=now-Date.parse(d.reading.at)
  if(!Number.isFinite(age)||age<0||!validValues(d,d.reading.values)) return 'Invalid'
  return age>=day?'Stale':'Current'
}
export function soilReading(t:Trainer,index:number,now:number){
  const area=t.zones[index]
  const devices=t.devices.filter(d=>d.type==='Soil sensor'&&d.area===area.name)
  const readings=devices.filter(d=>d.reading&&validValues(d,d.reading.values)&&Number.isFinite(Date.parse(d.reading.at)))
    .sort((a,b)=>Date.parse(b.reading!.at)-Date.parse(a.reading!.at))
  const current=readings.find(d=>readingState(d,now)==='Current')
  if(current) return {value:current.reading!.values[0],state:'Current'}
  if(readings.length) return {value:readings[0].reading!.values[0],state:readingState(readings[0],now)}
  const sample=t.id==='demo'&&area.moisture!==null&&area.moisture>=0&&area.moisture<=100
  const unavailable=devices.length>0&&devices.every(d=>d.status!=='Online')
  return {value:sample?area.moisture:null,state:unavailable?devices[0].status:sample?'Sample':'No reading'}
}
export function moistureSummary(t:Trainer,now:number){
  const areas=t.zones.map((_,i)=>soilReading(t,i,now))
  const current=areas.filter(a=>a.state==='Current')
  const included=current.length?current:areas.filter(a=>a.state==='Sample')
  const mean=included.length?Math.round(included.reduce((sum,a)=>sum+(a.value??0),0)/included.length):null
  return {areas,mean,count:included.length,sample:!!included.length&&!current.length}
}

export function weeklyActivity(t:Trainer,now:number){
  const recent=t.logs.filter(log=>{
    const age=now-Date.parse(log.at)
    return age>=0&&age<7*day
  })
  const results=[
    ['Run completed','Irrigation completed'],
    ['Run stopped','Irrigation stopped'],
    ['Reading recorded']
  ].map(names=>recent.filter(log=>names.includes(log.label)).length)
  return {recent,results}
}

export function usageByDay(t:Trainer,days:number,now:number){
  const measurements=t.logs.filter(log=>log.liters!==undefined&&Number.isFinite(log.liters)&&log.liters>=0)
  const sample=t.id==='demo'&&!measurements.length
  const values=[3100,4000,2750,4350,3600,3900,4820]
  const readings=Array.from({length:days},(_,i)=>{
    const date=new Date(now)
    date.setDate(date.getDate()+i-days+1)
    const entries=measurements.filter(log=>new Date(log.at).toDateString()===date.toDateString())
    const liters=sample?values[7-days+i]:entries.length?entries.reduce((sum,l)=>sum+l.liters!,0):null
    return {day:date.toLocaleDateString('en',{weekday:'short'}),liters}
  })
  return {sample,readings}
}
