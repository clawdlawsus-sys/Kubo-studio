export type Kind='Block'|'Sphere'|'Cylinder'|'Wedge'|'CornerWedge'|'Plane'|'Folder'|'Model';
export type Obj={id:string;name:string;kind:Kind;parent:string|null;p:number[];r:number[];s:number[];color:string;material:string;transparency:number;reflectance:number;collide:boolean};
export type Project={id:string;name:string;modified:number;thumb?:string;objects:Obj[]};
export const uid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,8);
export const make=(kind:Kind,extra:Partial<Obj>={}):Obj=>({id:uid(),name:kind,kind,parent:null,p:[0,.5,0],r:[0,0,0],s:[1,1,1],color:'#a3a8ab',material:'Plastic',transparency:0,reflectance:0,collide:true,...extra});

async function run<T>(mode:IDBTransactionMode,f:(s:IDBObjectStore)=>IDBRequest):Promise<T>{
  const db=await new Promise<IDBDatabase>((ok,no)=>{const r=indexedDB.open('kubo',1);r.onupgradeneeded=()=>r.result.createObjectStore('projects',{keyPath:'id'});r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error)});
  return new Promise((ok,no)=>{const t=db.transaction('projects',mode),q=f(t.objectStore('projects'));t.oncomplete=()=>{db.close();ok(q.result)};t.onabort=()=>{db.close();no(t.error)}});
}
export const list=()=>run<Project[]>('readonly',s=>s.getAll());
export const put=(p:Project)=>run('readwrite',s=>s.put(p));
export const remove=(id:string)=>run('readwrite',s=>s.delete(id));
