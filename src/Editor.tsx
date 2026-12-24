import {useEffect,useRef,useState,type ReactNode} from 'react';
import {make,put,uid,type Kind,type Obj,type Project} from './db';
import {Viewport,type Tool} from './viewport';

const kinds:Kind[]=['Block','Sphere','Cylinder','Wedge','CornerWedge','Plane','Model','Folder'];
const tools:[Tool,string][]=[['select','Select'],['translate','Move'],['rotate','Rotate'],['scale','Scale']];
const tree=(all:Obj[],id:string):string[]=>[id,...all.filter(x=>x.parent===id).flatMap(x=>tree(all,x.id))];

export function Editor({project,mobile,setMobile,exit}:{project:Project;mobile:boolean;setMobile:(v:boolean)=>void;exit:()=>void}){
  const [hist,setHist]=useState({past:[] as Obj[][],now:project.objects,future:[] as Obj[][]});
  const [sel,setSel]=useState<string|null>(null),[tool,setTool]=useState<Tool>('select'),[snap,setSnap]=useState(true);
  const [sheet,setSheet]=useState(''),[left,setLeft]=useState(true),[right,setRight]=useState(true);
  const [closed,setClosed]=useState<string[]>([]),[log,setLog]=useState(['Project opened']);
  const host=useRef<HTMLDivElement>(null),vp=useRef<Viewport>(),dirty=useRef(false);
  const objs=hist.now,o=objs.find(x=>x.id===sel);
  const say=(m:string)=>setLog(l=>[...l.slice(-20),m]);
  const commit=(f:(a:Obj[])=>Obj[])=>{dirty.current=true;setHist(h=>({past:[...h.past.slice(-49),h.now],now:f(h.now),future:[]}))};
  const undo=()=>{dirty.current=true;setHist(h=>h.past.length?{past:h.past.slice(0,-1),now:h.past[h.past.length-1],future:[h.now,...h.future]}:h)};
  const redo=()=>{dirty.current=true;setHist(h=>h.future.length?{past:[...h.past,h.now],now:h.future[0],future:h.future.slice(1)}:h)};
  const set=(patch:Partial<Obj>)=>commit(a=>a.map(x=>x.id===sel?{...x,...patch}:x));
  const insert=(k:Kind)=>{const n=make(k,{p:vp.current!.spawn(),s:k==='Plane'?[4,1,4]:[1,1,1]});commit(a=>[...a,n]);setSel(n.id);setSheet('');say('Inserted '+k)};
  const del=()=>{if(!o)return;const ids=tree(objs,o.id);commit(a=>a.filter(x=>!ids.includes(x.id)));setSel(null);say('Deleted '+o.name)};
  const dup=()=>{if(!o)return;const ids=tree(objs,o.id),map:Record<string,string>=Object.fromEntries(ids.map(i=>[i,uid()]));
    commit(a=>[...a,...a.filter(x=>ids.includes(x.id)).map(x=>({...x,id:map[x.id],parent:x.id===o.id?x.parent:map[x.parent!],p:[x.p[0]+1,x.p[1],x.p[2]]}))]);setSel(map[o.id])};
  const save=async()=>{try{await put({...project,objects:objs,modified:Date.now(),thumb:vp.current!.thumb()});dirty.current=false;say('Saved '+new Date().toLocaleTimeString());return true}catch(e){say('Save failed: '+e);return false}};

  useEffect(()=>{vp.current=new Viewport(host.current!,setSel,(id,t)=>commit(a=>a.map(x=>x.id===id?{...x,...t}:x)));return()=>vp.current!.dispose()},[]);
  useEffect(()=>{vp.current!.sync(objs,sel,tool,snap)},[objs,sel,tool,snap]);
  useEffect(()=>{if(!dirty.current)return;const t=setTimeout(save,600);return()=>clearTimeout(t)},[objs]);
  useEffect(()=>{const key=(e:KeyboardEvent)=>{if((e.target as HTMLElement).matches('input,select'))return;
    if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='z'){e.preventDefault();e.shiftKey?redo():undo()}else if(e.key==='Delete')del();else if(e.key==='f')vp.current!.focus(sel)};
    addEventListener('keydown',key);return()=>removeEventListener('keydown',key)});

  const rows=(parent:string|null,depth:number):ReactNode[]=>objs.filter(x=>x.parent===parent).flatMap(x=>{
    const group=x.kind==='Folder'||x.kind==='Model',shut=closed.includes(x.id);
    return [<div key={x.id} className="line" style={{paddingLeft:depth*14}}>
      <button className="twist" disabled={!group} aria-label="Expand or collapse" onClick={()=>setClosed(c=>shut?c.filter(i=>i!==x.id):[...c,x.id])}>{group?(shut?'▸':'▾'):'·'}</button>
      <button className={x.id===sel?'row on':'row'} onClick={()=>setSel(x.id)}>{x.name}</button></div>,...(shut?[]:rows(x.id,depth+1))]});
  const explorer=<><h3>Explorer</h3><b>Workspace</b><div className="line muted">Camera</div>{rows(null,1)}
    <div className="muted">{['Players','Lighting','ReplicatedStorage','ServerScriptService','StarterGui','StarterPlayer','SoundService'].map(s=><div key={s} className="line">{s} (empty)</div>)}</div></>;

  const num=(label:string,value:number,apply:(n:number)=>void)=><input key={sel+label+value} aria-label={label} type="number" step="0.1" defaultValue={value}
    onBlur={e=>{const n=e.target.valueAsNumber;if(Number.isFinite(n)&&n!==value)apply(n)}} onKeyDown={e=>e.key==='Enter'&&e.currentTarget.blur()}/>;
  const vec=(label:string,k:'p'|'r'|'s')=><label>{label}<span className="vec">{[0,1,2].map(i=><span key={i}>{num(label+' '+'XYZ'[i],o![k][i],n=>set({[k]:o![k].map((v,j)=>j===i?(k==='s'?Math.max(.05,n):n):v)}))}</span>)}</span></label>;
  const clamp=(n:number)=>Math.min(1,Math.max(0,n));
  const props=<><h3>Properties</h3>{!o?<p className="muted">Select an object to edit it.</p>:<div key={o.id}>
    <label>Name<input key={o.name} defaultValue={o.name} onBlur={e=>{const v=e.target.value.trim();if(v&&v!==o.name)set({name:v})}}/></label>
    <label>Parent<select value={o.parent??''} onChange={e=>set({parent:e.target.value||null})}><option value="">Workspace</option>
      {objs.filter(x=>(x.kind==='Folder'||x.kind==='Model')&&!tree(objs,o.id).includes(x.id)).map(x=><option key={x.id} value={x.id}>{x.name}</option>)}</select></label>
    {o.kind!=='Folder'&&o.kind!=='Model'&&<>{vec('Position','p')}{vec('Rotation','r')}{vec('Scale','s')}
      <label>Color<input type="color" value={o.color} onChange={e=>set({color:e.target.value})}/></label>
      <label>Material<select value={o.material} onChange={e=>set({material:e.target.value})}>{['Plastic','Smooth plastic','Metal','Wood'].map(m=><option key={m}>{m}</option>)}</select></label>
      <label>Transparency{num('Transparency',o.transparency,n=>set({transparency:clamp(n)}))}</label>
      <label>Reflectance{num('Reflectance',o.reflectance,n=>set({reflectance:clamp(n)}))}</label>
      <label>Can collide<input type="checkbox" checked={o.collide} onChange={e=>set({collide:e.target.checked})}/></label></>}
    <button onClick={dup}>Duplicate</button> <button onClick={del}>Delete</button></div>}</>;

  const toolButtons=tools.map(([t,n])=><button key={t} className={tool===t?'on':''} onClick={()=>setTool(t)}>{n}</button>);
  const insertButtons=kinds.map(k=><button key={k} onClick={()=>insert(k)}>{k==='CornerWedge'?'Corner wedge':k}</button>);
  const toggle=(s:string,n:string)=><button className={sheet===s?'on':''} onClick={()=>setSheet(sheet===s?'':s)}>{n}</button>;
  return <div className={mobile?'editor mobile':'editor'}>
    <header><button onClick={async()=>{if(!dirty.current||await save())exit()}}>Home</button><strong>{project.name}</strong>
      {!mobile&&<>{toolButtons}{toggle('insert','Insert')}<button onClick={()=>setLeft(!left)}>Explorer</button><button onClick={()=>setRight(!right)}>Properties</button></>}
      <button disabled={!hist.past.length} onClick={undo}>Undo</button><button disabled={!hist.future.length} onClick={redo}>Redo</button>
      <button className={snap?'on':''} onClick={()=>setSnap(!snap)}>Snap</button><button onClick={()=>vp.current!.focus(sel)}>Focus</button>
      <button onClick={()=>vp.current!.reset()}>Reset camera</button><button onClick={save}>Save</button>
      <button className="primary" onClick={()=>{setSheet('');setMobile(!mobile)}}>{mobile?'Desktop UI':'Mobile UI'}</button></header>
    <main>
      {!mobile&&left&&<aside>{explorer}</aside>}
      <section><div className="view" ref={host}/>{sheet==='insert'&&!mobile&&<div className="menu">{insertButtons}</div>}
        {!mobile&&<footer aria-label="Output">{log.map((l,i)=><div key={i}>{l}</div>).reverse()}</footer>}</section>
      {!mobile&&right&&<aside>{props}</aside>}
    </main>
    {mobile&&sheet&&<div className="sheet">{sheet==='explorer'?explorer:sheet==='props'?props:<div className="grid">{insertButtons}</div>}</div>}
    {mobile&&<nav>{toolButtons}{toggle('insert','Insert')}{toggle('explorer','Explorer')}{toggle('props','Properties')}</nav>}
  </div>;
}
