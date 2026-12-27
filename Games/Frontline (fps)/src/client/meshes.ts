import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

// Shared mesh helpers for procedural models and map geometry. Materials are cached by colour and finish.
export const color = (hex:string) => new THREE.Color(hex);
const materials = new Map<string,THREE.MeshStandardMaterial>();
export function mat(hex:string,metal=.15,rough=.65){const key=hex+metal+rough;if(!materials.has(key))materials.set(key,new THREE.MeshStandardMaterial({color:hex,metalness:metal,roughness:rough}));return materials.get(key)!;}
export function cube(parent:THREE.Object3D,x:number,y:number,z:number,w:number,h:number,d:number,material:THREE.Material){const m=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),material);m.position.set(x,y,z);m.castShadow=true;m.receiveShadow=true;parent.add(m);return m;}
export function cylinder(parent:THREE.Object3D,x:number,y:number,z:number,r:number,h:number,material:THREE.Material,segments=12){const m=new THREE.Mesh(new THREE.CylinderGeometry(r,r,h,segments),material);m.position.set(x,y,z);m.castShadow=true;m.receiveShadow=true;parent.add(m);return m;}
export function sphere(parent:THREE.Object3D,x:number,y:number,z:number,r:number,material:THREE.Material){const m=new THREE.Mesh(new THREE.SphereGeometry(r,12,10),material);m.position.set(x,y,z);m.castShadow=true;parent.add(m);return m;}
export function glow(hex:string,opacity=1){return new THREE.MeshBasicMaterial({color:hex,transparent:opacity<1,opacity,depthWrite:opacity>=1});}
export function labelTexture(text:string,fg:string,bg:string,width=512,height=128){const c=document.createElement('canvas');c.width=width;c.height=height;const ctx=c.getContext('2d')!;ctx.fillStyle=bg;ctx.fillRect(0,0,width,height);ctx.fillStyle=fg;ctx.font=`800 ${height*.5}px Arial`;ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(text,width/2,height/2,width*.9);const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;return t;}
export function plaque(parent:THREE.Object3D,text:string,x:number,y:number,z:number,width:number,height:number,fg='#d7f0f1',bg='#263d50'){const m=new THREE.Mesh(new THREE.PlaneGeometry(width,height),new THREE.MeshStandardMaterial({map:labelTexture(text,fg,bg),roughness:.6,emissive:'#ffffff',emissiveIntensity:.13}));m.position.set(x,y,z);parent.add(m);return m;}
// Bevelled boxes for character parts: the same footprint as cube() with softened edges. Geometries are shared by size.
const rounded=new Map<string,THREE.BufferGeometry>();
export function rcube(parent:THREE.Object3D,x:number,y:number,z:number,w:number,h:number,d:number,material:THREE.Material){
  const key=`${w}|${h}|${d}`;let g=rounded.get(key);if(!g){g=new RoundedBoxGeometry(w,h,d,2,Math.min(w,h,d)*.22);rounded.set(key,g);}
  const m=new THREE.Mesh(g,material);m.position.set(x,y,z);m.castShadow=true;m.receiveShadow=true;parent.add(m);return m;
}

