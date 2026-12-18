import {useState} from 'react'
import {Droplet} from 'lucide-react'

import {usageByDay} from './monitoring'
import type {Trainer} from './store'

export function Water({trainer,trainerName,now=Date.now()}:{trainer:Trainer,trainerName?:string,now?:number}){
  const [days,setDays]=useState(7)
  const {sample,readings}=usageByDay(trainer,days,now)
  const total=readings.reduce((sum,reading)=>sum+(reading.liters??0),0)
  const peak=Math.max(...readings.map(r=>r.liters??0),1)
  const empty=readings.every(r=>r.liters===null)
  return <section className="panel water-panel">
    <div className="panel-head">
      <h2><Droplet/>Water usage</h2>
      <div className="chart-period" role="group" aria-label="Water usage period">
        {[7,3].map(period=><button key={period} type="button" aria-pressed={days===period} onClick={()=>setDays(period)}>{period} days</button>)}
      </div>
    </div>
    {empty?<p>No volume entries for this period. Record water used with an assigned flow meter.</p>:<>
    <p className="water-total"><strong>{total.toLocaleString('en')}</strong> L <span>{sample?'Sample':'Recorded'}{trainerName?' · '+trainerName:''}</span></p>
    <ul className="water-bars" aria-label="Daily water usage in liters">
      {readings.map(({day,liters})=><li key={day}>
        <span>{liters?.toLocaleString('en')??'—'}</span>
        <div className="water-track"><i style={{height:(liters??0)/peak*100+'%'}}/></div>
        {day}
      </li>)}
    </ul>
    </>}
  </section>
}
