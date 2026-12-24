import * as THREE from 'three';
import {OrbitControls} from 'three/examples/jsm/controls/OrbitControls.js';
import {TransformControls} from 'three/examples/jsm/controls/TransformControls.js';
import {ConvexGeometry} from 'three/examples/jsm/geometries/ConvexGeometry.js';
import type {Kind,Obj} from './db';

export type Tool='select'|'translate'|'rotate'|'scale';
const surface:Record<string,[number,number]>={Plastic:[.6,0],'Smooth plastic':[.25,0],Metal:[.35,.6],Wood:[.9,0]};
function shape(k:Kind):THREE.BufferGeometry{
  if(k==='Sphere')return new THREE.SphereGeometry(.5,32,16);
  if(k==='Cylinder')return new THREE.CylinderGeometry(.5,.5,1,32);
  if(k==='Plane')return new THREE.BoxGeometry(1,.02,1);
  if(k==='Wedge'||k==='CornerWedge'){
    const v=(x:number,y:number,z:number)=>new THREE.Vector3(x,y,z);
    const base=[v(-.5,-.5,-.5),v(.5,-.5,-.5),v(-.5,-.5,.5),v(.5,-.5,.5),v(.5,.5,-.5)];
    return new ConvexGeometry(k==='Wedge'?[...base,v(-.5,.5,-.5)]:base);
  }
  return new THREE.BoxGeometry();
}

export class Viewport{
  private scene=new THREE.Scene();
  private camera=new THREE.PerspectiveCamera(60,1,.1,2000);
  private renderer=new THREE.WebGLRenderer({antialias:true});
  private orbit:OrbitControls; private gizmo:TransformControls;
  private meshes=new Map<string,THREE.Mesh<THREE.BufferGeometry,THREE.MeshStandardMaterial>>();
  private ro:ResizeObserver;
  constructor(host:HTMLElement,pick:(id:string|null)=>void,moved:(id:string,t:Pick<Obj,'p'|'r'|'s'>)=>void){
    const el=this.renderer.domElement;
    this.renderer.setPixelRatio(Math.min(devicePixelRatio,2));host.appendChild(el);
    this.scene.background=new THREE.Color('#d5e6f2');
    const sun=new THREE.DirectionalLight(0xffffff,1.6);sun.position.set(5,10,7);
    const grid=new THREE.GridHelper(100,100,0x6b7f6b,0xaab8aa);grid.position.y=.01;
    this.scene.add(new THREE.HemisphereLight(0xffffff,0x667755,1.8),sun,grid);
    this.orbit=new OrbitControls(this.camera,el);this.reset();
    this.gizmo=new TransformControls(this.camera,el);this.scene.add(this.gizmo.getHelper());
    this.gizmo.addEventListener('dragging-changed',e=>{
      this.orbit.enabled=!e.value;const m=this.gizmo.object;
      if(!e.value&&m){const n=(a:number)=>Math.round(a*1000)/1000;
        moved(m.userData.id,{p:m.position.toArray().map(n),r:[m.rotation.x,m.rotation.y,m.rotation.z].map(a=>n(THREE.MathUtils.radToDeg(a))),s:m.scale.toArray().map(a=>n(Math.max(.05,Math.abs(a))))});}
    });
    let down:number[]|null=null;
    el.addEventListener('pointerdown',e=>{down=e.isPrimary&&!(this.gizmo.object&&this.gizmo.axis)?[e.clientX,e.clientY]:null});
    el.addEventListener('pointerup',e=>{
      if(!down||Math.hypot(e.clientX-down[0],e.clientY-down[1])>6)return;
      const b=el.getBoundingClientRect(),ray=new THREE.Raycaster();
      ray.setFromCamera(new THREE.Vector2((e.clientX-b.left)/b.width*2-1,-(e.clientY-b.top)/b.height*2+1),this.camera);
      pick(ray.intersectObjects([...this.meshes.values()])[0]?.object.userData.id??null);
    });
    this.ro=new ResizeObserver(()=>{const w=host.clientWidth||1,h=host.clientHeight||1;this.renderer.setSize(w,h);this.camera.aspect=w/h;this.camera.updateProjectionMatrix()});
    this.ro.observe(host);
    this.renderer.setAnimationLoop(()=>this.renderer.render(this.scene,this.camera));
  }
  sync(objs:Obj[],sel:string|null,tool:Tool,snap:boolean){
    for(const [id,m] of this.meshes)if(!objs.some(o=>o.id===id)){if(this.gizmo.object===m)this.gizmo.detach();this.scene.remove(m);m.geometry.dispose();m.material.dispose();this.meshes.delete(id)}
    for(const o of objs){
      if(o.kind==='Folder'||o.kind==='Model')continue;
      let m=this.meshes.get(o.id);
      if(!m){m=new THREE.Mesh(shape(o.kind),new THREE.MeshStandardMaterial());m.userData.id=o.id;this.meshes.set(o.id,m);this.scene.add(m)}
      m.position.fromArray(o.p);m.scale.fromArray(o.s);
      const [x,y,z]=o.r.map(THREE.MathUtils.degToRad);m.rotation.set(x,y,z);
      const [rough,metal]=surface[o.material]??surface.Plastic;
      m.material.color.set(o.color);m.material.roughness=rough*(1-o.reflectance*.8);m.material.metalness=Math.min(1,metal+o.reflectance*.5);
      m.material.opacity=1-o.transparency;
      if(m.material.transparent!==o.transparency>0){m.material.transparent=o.transparency>0;m.material.needsUpdate=true}
      m.material.emissive.set(o.id===sel?'#1f6b2a':'#000000');
    }
    const m=sel?this.meshes.get(sel):undefined;
    if(m&&tool!=='select'){this.gizmo.attach(m);this.gizmo.setMode(tool)}else this.gizmo.detach();
    this.gizmo.setTranslationSnap(snap?1:null);this.gizmo.setRotationSnap(snap?Math.PI/12:null);this.gizmo.setScaleSnap(snap?.5:null);
  }
  spawn(){const t=this.orbit.target;return [Math.round(t.x),Math.max(.5,Math.round(t.y)+.5),Math.round(t.z)]}
  focus(id:string|null){const m=id?this.meshes.get(id):undefined;if(!m)return;
    const d=this.camera.position.clone().sub(this.orbit.target).setLength(Math.max(...m.scale.toArray())*2+4);
    this.orbit.target.copy(m.position);this.camera.position.copy(m.position).add(d);this.orbit.update()}
  reset(){this.camera.position.set(12,10,14);this.orbit.target.set(0,0,0);this.orbit.update()}
  thumb(){this.renderer.render(this.scene,this.camera);const c=document.createElement('canvas');c.width=240;c.height=150;c.getContext('2d')!.drawImage(this.renderer.domElement,0,0,240,150);return c.toDataURL('image/jpeg',.7)}
  dispose(){this.renderer.setAnimationLoop(null);this.ro.disconnect();this.gizmo.dispose();this.orbit.dispose();this.renderer.dispose();this.renderer.domElement.remove()}
}
