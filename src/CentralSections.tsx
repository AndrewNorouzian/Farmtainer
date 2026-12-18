import {Status} from './Panel'
import {useEffect,useState,type FormEvent} from 'react'
import {Button} from './button'
import {nodeGroups,useFarm,type Trainer} from './store'
import {ArrowUpRight,Cpu,Layers,LayoutGrid,Droplets,Radio,Sprout,Users as UsersIcon,UserRound,Settings as SettingsIcon,CreditCard,Receipt,History,Wallet} from 'lucide-react'
import {Water} from './Water'
import './central.css'

export const centralTabs = [
  ['trainers','Tainers'],
  ['central-users','Users'],
  ['central-settings','Settings'],
  ['central-billing','Billing'],
  ['central-reports','Reports'],
] as const

import type {Member} from './access'
type Account = {name:string,currency:string,invoicePaid:boolean,plan?:string,paidAt?:string}
const roles = ['Manager','Operator','Viewer']

function useLocal<T,>(key:string, fallback:T) {
  const [value,setValue] = useState<T>(() => {
    try { return JSON.parse(localStorage.getItem(key) ?? 'null') ?? fallback }
    catch { return fallback }
  })
  useEffect(() => {
    try { localStorage.setItem(key,JSON.stringify(value)) }
    catch { /* Keep the current session usable when storage is unavailable. */ }
  }, [key,value])
  return [value,setValue] as const
}

export function CentralSections({page,trainers}:{page:string,trainers:Trainer[]}) {
  const [members,setMembers] = useLocal<Member[]>('farm-central-users-v1',[])
  const [account,setAccount] = useLocal<Account>('farm-central-settings-v1',{name:'Farm operations',currency:'USD',invoicePaid:false})

  if(page==='central-users') return <Users members={members} setMembers={setMembers} trainers={trainers}/>
  if(page==='central-settings') return <Settings account={account} save={setAccount}/>
  if(page==='central-billing') return <Billing account={account} save={setAccount} trainers={trainers}/>
  return <Reports trainers={trainers}/>
}

function Users({members,setMembers,trainers}:{members:Member[],setMembers:(members:Member[])=>void,trainers:Trainer[]}) {
  const [editing,setEditing] = useState<Member>()
  const [message,setMessage] = useState('')
  function submit(event:FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    const name = String(data.get('name')).trim()
    const email = String(data.get('email')).trim().toLowerCase()
    if(!name || members.some(member=>member.email===email && member.id!==editing?.id)) {
      setMessage('Enter a name and a unique email address.')
      return
    }
    const assigned=data.getAll('trainer').map(String)
    const assignments=Object.fromEntries(assigned.map(id=>[id,{
      role:String(data.get('role-'+id)||data.get('role')),
      areas:data.getAll('area-'+id).map(String),
      modules:data.getAll('module-'+id).map(String)
    }]))
    const member = {id:editing?.id ?? crypto.randomUUID(),name,email,role:String(data.get('role')),trainers:assigned,assignments}
    setMembers(editing ? members.map(item=>item.id===member.id ? member : item) : [...members,member])
    event.currentTarget.reset()
    setEditing(undefined)
    setMessage('User assignment saved.')
  }
  return <div className="central-columns">
    <section className="panel">
      <div className="panel-head"><h2><UsersIcon/>Team members</h2></div>
      <div className="central-record"><strong>Farm owner</strong><span className="pill"><UserRound/>Owner</span></div>
      {members.map(member=><div className="central-record" key={member.id}>
        <div><strong>{member.name}</strong><p>{member.email}</p><p>{trainers.filter(trainer=>member.trainers.includes(trainer.id)).map(trainer=>trainer.name+' · '+(member.assignments?.[trainer.id]?.role??member.role)).join(', ') || 'No Tainers assigned'}</p></div>

        <Button onClick={()=>{setMessage('');setEditing(member)}}>Edit</Button>
      </div>)}
      <p>Assignments are saved in this browser. Sign-in and invitations are simulated.</p>
    </section>
    <section className="panel">
      <div className="panel-head"><h2><UserRound/>{editing ? 'Edit user' : 'Add user'}</h2></div>
      <form key={editing?.id ?? 'new'} onSubmit={submit}>
        <label className="field">Name<input name="name" required maxLength={80} defaultValue={editing?.name}/></label>
        <label className="field">Email<input name="email" type="email" required defaultValue={editing?.email}/></label>
        <label className="field">Default role<select name="role" defaultValue={editing?.role ?? 'Viewer'}>{roles.map(role=><option key={role}>{role}</option>)}</select></label>
        <fieldset className="central-checks"><legend>Assigned Tainers</legend>
          {trainers.map(trainer=>{
            const access=editing?.assignments?.[trainer.id]
            return <div key={trainer.id} className="access-row">
              <label><input type="checkbox" name="trainer" value={trainer.id} defaultChecked={editing?.trainers.includes(trainer.id)}/> {trainer.name}</label>
              <details><summary>Permissions</summary>
                <label className="field">Role<select name={'role-'+trainer.id} defaultValue={access?.role??''}>
                  <option value="">Use default role</option>
                  {roles.map(role=><option key={role}>{role}</option>)}
                </select></label>
                <p>Select the zones this user may access. No zones selected means no zone access. An empty module list allows all active modules.</p>
                {trainer.zones.length>0&&<fieldset className="central-checks"><legend>Growing areas</legend>
                  {trainer.zones.map(z=><label key={z.name}><input type="checkbox" name={'area-'+trainer.id} value={z.name} defaultChecked={access?.areas.includes(z.name)}/> {z.name}</label>)}
                </fieldset>}
                {trainer.modules.length>0&&<fieldset className="central-checks"><legend>Modules</legend>
                  {trainer.modules.map(m=><label key={m}><input type="checkbox" name={'module-'+trainer.id} value={m} defaultChecked={access?.modules.includes(m)}/> {m}</label>)}
                </fieldset>}
              </details>
            </div>
          })}
        </fieldset>
        <div className="form-actions">{editing&&<Button type="button" onClick={()=>{setEditing(undefined);setMessage('')}}>Cancel</Button>}<Button type="submit" variant="default">Save user</Button></div>
      </form>
      <p role="status">{message}</p>
    </section>
  </div>
}

function Settings({account,save}:{account:Account,save:(account:Account)=>void}) {
  const [message,setMessage] = useState('')
  function submit(event:FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const data=new FormData(event.currentTarget)
    const name=String(data.get('name')).trim()
    if(!name) {setMessage('Enter a workspace name.');return}
    save({...account,name,currency:String(data.get('currency'))})
    setMessage('Settings saved.')
  }
  return <div className="central-columns">
    <section className="panel">
      <div className="panel-head"><h2><SettingsIcon/>General settings</h2></div>
      <form onSubmit={submit}>
        <label className="field">Workspace name<input name="name" required maxLength={80} defaultValue={account.name}/></label>
        <label className="field">Preferred billing currency<select name="currency" defaultValue={account.currency}><option>USD</option><option>EUR</option><option>GBP</option></select></label>
        <Button variant="default" type="submit">Save settings</Button>
      </form>
      <p role="status">{message}</p>
      <div className="central-record"><strong>Tainer assignments</strong><a className="text-link" href="#central-users">Manage users</a></div>
    </section>
    <section className="panel">
      <div className="panel-head"><h2><CreditCard/>Billing</h2></div>
      <p>Review your plan, service costs, invoices, and payment history.</p>
      <a className="text-link" href="#central-billing">Open billing</a>
    </section>
  </div>
}

function Billing({account,save,trainers}:{account:Account,save:(account:Account)=>void,trainers:Trainer[]}) {
  const nodes= trainers.reduce((sum,trainer)=>sum+nodeGroups(trainer).length,0)
  const plan=account.plan ?? 'Starter'
  const amount=plan==='Standard' ? '24.00 USD' : '0.00 USD'
  function pay(){
    save({...account,invoicePaid:true,paidAt:new Date().toISOString()})
  }
  return <>
    <div className="central-columns">
      <section className="panel">
        <div className="panel-head"><h2><Wallet/>Subscription and service costs</h2></div>
        <p>Sample plans. Billing usage is measured across all Tainers.</p>
        <div className="central-record"><strong>Registered nodes</strong><span>{nodes}</span></div>
        <p>Each standalone device counts as one node. Multiple outputs on a controller count together.</p>
        <label className="field">Demo plan<select value={plan} onChange={event=>save({...account,plan:event.target.value})}>
          <option>Starter</option><option>Standard</option>
        </select></label>
        <div className="central-record"><strong>Sample monthly cost</strong><span>{amount}</span></div>
      </section>
      <section className="panel">
        <div className="panel-head"><h2><Receipt/>Invoices</h2></div>
        <div className="central-record"><div><strong>FT-001</strong><p>Sample workspace service · 24.00 USD</p></div>
          <Status tone={account.invoicePaid?'ok':'warn'} label={account.invoicePaid?'Paid in simulation':'Unpaid'}/>
        </div>
        <p>Simulated payments transfer no funds.</p>
        {!account.invoicePaid&&<div className="form-actions"><Button onClick={pay}>Simulate payment</Button></div>}
      </section>
    </div>
    <section className="panel">
      <div className="panel-head"><h2><History/>Payment history</h2></div>
      {account.invoicePaid ? <div className="central-record"><div><strong>Payment for FT-001</strong>
        <p>{account.paidAt?new Date(account.paidAt).toLocaleString('en'):'Date unavailable'}</p></div><span>24.00 USD</span><Status tone="ok" label="Simulated"/>
      </div> : <p>No payments recorded.</p>}
    </section>
  </>
}

function Reports({trainers}:{trainers:Trainer[]}) {
  const [model,setModel] = useState('')
  const filtered = trainers.filter(trainer=>!model || trainer.model===model)
  const devices=filtered.flatMap(t=>t.devices)
  const online=devices.filter(d=>d.status==='Online').length
  const offline=devices.filter(d=>d.status==='Offline').length
  const ratio=devices.length?online/devices.length:0
  const demo=filtered.find(t=>t.id==='demo'&&t.modules.includes('Irrigation'))
  const totals = [
    [LayoutGrid,'Tainers',filtered.length],
    [Layers,'Growing areas',filtered.reduce((sum,trainer)=>sum+trainer.zones.length,0)],
    [Cpu,'Devices online',online],
    [Droplets,'Queued or running',filtered.reduce((sum,trainer)=>sum+trainer.queue.length,0)],
  ] as const
  return <>
    <div className="directory-title report-heading"><h1>Reports</h1>
      <label className="field central-filter"><span>Tainer model</span><select value={model} onChange={event=>setModel(event.target.value)}>
        <option value="">All models</option>{['Farm','Greenhouse','Garden','Custom'].map(item=><option key={item}>{item}</option>)}
      </select></label>
    </div>
    <div className="cards report-metrics">{totals.map(([Icon,label,value])=><div className="card" key={label}>
      <span className="metric-icon"><Icon/></span><div><p>{label}</p><div className="metric-value">{value}</div></div>
    </div>)}</div>
    {filtered.length>0&&<div className={demo?'report-charts':''}>
      {demo&&<Water trainer={demo} trainerName={demo.name}/>}
      <section className="panel device-health">
        <div className="panel-head"><h2><Radio/>Device status</h2></div>
        <div className="health-body">
          <div className="health-ring">
            <svg viewBox="0 0 120 120" aria-hidden="true">
              <defs><linearGradient id="health-gradient" x1="0" x2="1" y1="0" y2="1">
                <stop stopColor="var(--chart-top)"/><stop offset=".55" stopColor="var(--chart-mid)"/><stop offset="1" stopColor="var(--chart-end)"/>
              </linearGradient></defs>
              {ratio>0&&<circle cx="60" cy="60" r="52" fill="none" stroke="url(#health-gradient)" strokeWidth="11" strokeLinecap="round" pathLength="100" strokeDasharray={ratio*100+' 100'} transform="rotate(-90 60 60)"/>}
            </svg>
            <div><strong>{devices.length?Math.round(ratio*100)+'%':'—'}</strong><span>Online</span></div>
          </div>
          <dl>
            <div><dt>Online</dt><dd>{online}</dd></div>
            <div><dt>Offline</dt><dd>{offline}</dd></div>
            <div><dt>Maintenance</dt><dd>{devices.length-online-offline}</dd></div>
          </dl>
        </div>
      </section>
    </div>}
    <section className="panel report-summary">
      <div className="panel-head"><h2><Layers/>Tainer summary</h2></div>
      {filtered.length===0&&<p>No Tainers match this model.</p>}
      {filtered.map(trainer=><a className="central-record" href="#overview" onClick={()=>useFarm.setState({selected:trainer.id})} key={trainer.id}>
        <span className="metric-icon"><Sprout/></span>
        <div><strong>{trainer.name}</strong><p>{trainer.model} · {trainer.zones.length} growing areas · {trainer.devices.length} devices</p></div>
        <span className="pill idle">{trainer.logs.length} log entries</span>
        <span className="launch"><ArrowUpRight/></span>
      </a>)}
    </section>
  </>
}
