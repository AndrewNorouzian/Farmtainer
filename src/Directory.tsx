import {Status} from './Panel'
import {useState} from 'react'
import {ArrowUpRight, ChartColumn, Cpu, CreditCard, Layers, LayoutGrid, List, Moon, Plus, Search, Settings, Sprout, Trees, Warehouse, Tractor, Sun, Users} from 'lucide-react'
import {centralTabs, CentralSections} from './CentralSections'
import {areaName, nodeGroups, useFarm, type Trainer} from './store'
import {Button} from './button'
import {Wordmark} from './Logo'

const tabIcons = [LayoutGrid, Users, Settings, CreditCard, ChartColumn]

type DirectoryProps = {
  page: string
  title: string
  trainers: Trainer[]
  dark: boolean
  toggleTheme: () => void
  create: () => void
}

export function Directory({page,title,trainers,dark,toggleTheme,create}:DirectoryProps){
  const [search,setSearch]=useState('')
  const [model,setModel]=useState('')
  const [list,setList]=useState(false)
  const visible=trainers.filter(t=>(!model || t.model===model) && t.name.toLowerCase().includes(search.trim().toLowerCase()))
  const devices=trainers.flatMap(t=>t.devices)
  const online=devices.filter(d=>d.status==='Online').length
  return <div className="directory">
    <header className="account-bar">
      <div className="account-inner">
        <a href="#trainers" className="brand" aria-label="Farmtainer"><Wordmark className="brand-wordmark"/></a>
        <nav className="account-tabs" aria-label="Tainers administration">
          {centralTabs.map(([id,label],i)=>{
            const Icon=tabIcons[i]
            return <a key={id} href={'#'+id} aria-current={page===id?'page':undefined}><Icon/>{label}</a>
          })}
        </nav>
        <div className="actions">
          <button className="theme-switch" aria-label="Toggle dark mode" aria-pressed={dark} onClick={toggleTheme}>{dark?<Sun/>:<Moon/>}</button>
          <a href="#central-settings" aria-label="Account settings" className="avatar">FT</a>
        </div>
      </div>
    </header>
    <main>
      {page==='trainers'?<>
        <section className="landscape">
          <div><h1>Tainers</h1><p>{trainers.length} {trainers.length===1?'workspace':'workspaces'} · {online} of {devices.length} devices online</p></div>
          <Button onClick={create} variant="default"><Plus/>New Tainer</Button>
        </section>
        <div className="directory-tools">
          <label className="search-box"><Search/><input aria-label="Search Tainers" placeholder="Search Tainers" type="search" value={search} onChange={e=>setSearch(e.target.value)}/></label>
          <select aria-label="Filter by model" value={model} onChange={e=>setModel(e.target.value)}>
            <option value="">All models</option>
            {['Farm','Greenhouse','Garden','Custom'].map(name=><option key={name}>{name}</option>)}
          </select>
          <div className="chart-period">
            <button aria-label="Grid view" aria-pressed={!list} onClick={()=>setList(false)}><LayoutGrid/></button>
            <button aria-label="List view" aria-pressed={list} onClick={()=>setList(true)}><List/></button>
          </div>
        </div>
        {!visible.length&&<p>No matching Tainers. <button className="text-link" onClick={()=>{setSearch('');setModel('')}}>Clear filters</button></p>}
        <div className={list?'workspace-list':'workspace-grid'}>
          {visible.map(t=>{
            const alerts=t.devices.filter(d=>d.status!=='Online').length
            const photo=t.photo || (t.id==='demo'?'./farm.jpg':undefined)
            const ModelIcon=t.model==='Garden'?Trees:t.model==='Greenhouse'?Warehouse:t.model==='Farm'?Tractor:Sprout
            const nodes=nodeGroups(t).length
            return <a className="workspace-card" key={t.id} href="#overview" onClick={()=>useFarm.setState({selected:t.id})}>
              {photo?<img src={photo} alt=""/>:<span className="model-art" data-model={t.model}><ModelIcon/></span>}
              <div className="workspace-info">
                <div className="model-line">{t.model}<Status label={alerts?alerts+' offline or in service':t.devices.length?'Online':'Setup pending'}/></div>
                <h2><bdi>{t.name}</bdi></h2>
                <div className="counts"><Layers/>{t.zones.length} {areaName(t).toLowerCase()}{t.zones.length===1?'':'s'}<Cpu/>{nodes} {nodes===1?'node':'nodes'}</div>
              </div>
              <span className="launch"><ArrowUpRight/></span>
            </a>
          })}
        </div>
      </>:<>
        {page!=='central-reports'&&<div className="directory-title"><h1>{title}</h1></div>}
        <CentralSections page={page} trainers={trainers}/>
      </>}
    </main>
  </div>
}
