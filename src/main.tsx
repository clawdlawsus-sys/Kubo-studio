import {useEffect,useState} from 'react';
import {createRoot} from 'react-dom/client';
import {list,make,put,remove,uid,type Project} from './db';
import {Editor} from './Editor';
import './style.css';

const Logo=({size=96})=><svg width={size} height={size} viewBox="0 0 100 100" role="img" aria-label="Kubo Studio">
  <path className="k" fill="#16b4e8" d="M22 38h18v19l22-19h25L60 62l29 34H64L46 74l-6 5v17H22z"/>
  <g className="frog" fill="#a5d66f"><ellipse cx="45" cy="30" rx="22" ry="15"/><circle cx="33" cy="17" r="8"/><circle cx="57" cy="17" r="8"/><g fill="#17351c"><circle cx="33" cy="17" r="3"/><circle cx="57" cy="17" r="3"/></g><path d="M35 32q10 8 20 0" fill="none" stroke="#17351c" strokeWidth="2.5"/></g>
  <path className="spark" fill="#ffca28" d="M84 12l3 8 8 3-8 3-3 8-3-8-8-3 8-3zM10 48l2 5 5 2-5 2-2 5-2-5-5-2 5-2z"/></svg>;

function App(){
  const [splash,setSplash]=useState(()=>localStorage.getItem('kuboNoAnim')!=='1');
  const [anim,setAnim]=useState(splash);
  const [projects,setProjects]=useState<Project[]>([]),[open,setOpen]=useState<Project|null>(null),[error,setError]=useState('');
  const [mobile,setM]=useState(()=>{const v=localStorage.getItem('kuboMobile');return v?v==='1':innerWidth<800});
  const setMobile=(v:boolean)=>{localStorage.setItem('kuboMobile',v?'1':'0');setM(v)};
  useEffect(()=>{const f=()=>{if(!localStorage.getItem('kuboMobile'))setM(innerWidth<800)};addEventListener('resize',f);return()=>removeEventListener('resize',f)},[]);
  const refresh=()=>list().then(l=>setProjects(l.sort((a,b)=>b.modified-a.modified))).catch(e=>setError('Could not read projects: '+e));
  const act=(p:Promise<unknown>)=>p.then(refresh).catch(e=>setError(String(e)));
  useEffect(()=>{refresh()},[]);
  useEffect(()=>{if(splash){const t=setTimeout(()=>setSplash(false),2600);return()=>clearTimeout(t)}},[splash]);

  const create=async()=>{const name=prompt('Project name','My Game')?.trim();if(!name)return;
    const p:Project={id:uid(),name,modified:Date.now(),objects:[make('Block',{name:'Baseplate',p:[0,-.5,0],s:[40,1,40],color:'#7aa35a'})]};
    try{await put(p);setOpen(p)}catch(e){setError(String(e))}};
  const importFile=async(f?:File)=>{if(!f)return;try{
    const d=JSON.parse(await f.text());
    const ok=(o:any)=>o&&['id','name','kind','color','material'].every(k=>typeof o[k]==='string')&&[o.p,o.r,o.s].every(v=>Array.isArray(v)&&v.length===3&&v.every(Number.isFinite));
    if(typeof d?.name!=='string'||!Array.isArray(d.objects)||!d.objects.every(ok))throw new Error('this is not a Kubo project file');
    await act(put({...d,id:uid(),modified:Date.now()}))}catch(e){setError('Import failed: '+e)}};
  const download=(p:Project)=>{const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify(p)],{type:'application/json'}));a.download=p.name+'.kubo.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)};

  if(splash)return <div className="splash"><Logo size={180}/><h1>Kubo Studio</h1><button onClick={()=>setSplash(false)}>Skip</button></div>;
  if(open)return <Editor project={open} mobile={mobile} setMobile={setMobile} exit={()=>{setOpen(null);refresh()}}/>;
  return <div className="home"><header><Logo size={48}/><h1>Kubo Studio</h1></header>
    <div className="actions"><button className="primary" onClick={create}>Create new project</button>
      <label className="file">Open project file<input type="file" accept=".json" onChange={e=>{importFile(e.target.files?.[0]);e.target.value=''}}/></label>
      <label><input type="checkbox" checked={anim} onChange={e=>{setAnim(e.target.checked);localStorage.setItem('kuboNoAnim',e.target.checked?'0':'1')}}/> Startup animation</label></div>
    {error&&<p role="alert">{error}</p>}
    <h2>My projects</h2>{!projects.length&&<p>No projects yet. Create one to start building.</p>}
    <div className="cards">{projects.map(p=><article key={p.id}>
      <button className="thumb" onClick={()=>setOpen(p)}>{p.thumb?<img src={p.thumb.startsWith('data:image/')?p.thumb:''} alt={'Open '+p.name}/>:'Open'}</button>
      <b>{p.name}</b><small>Modified {new Date(p.modified).toLocaleString()}</small>
      <div><button onClick={()=>setOpen(p)}>Open</button>
        <button onClick={()=>{const n=prompt('New name',p.name)?.trim();if(n)act(put({...p,name:n,modified:Date.now()}))}}>Rename</button>
        <button onClick={()=>act(put({...p,id:uid(),name:p.name+' copy',modified:Date.now()}))}>Duplicate</button>
        <button onClick={()=>download(p)}>Export</button>
        <button onClick={()=>confirm(`Delete ${p.name}? This cannot be undone.`)&&act(remove(p.id))}>Delete</button></div></article>)}</div></div>;
}
createRoot(document.getElementById('root')!).render(<App/>);
