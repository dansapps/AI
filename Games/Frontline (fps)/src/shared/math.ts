import type { V3, Box, Ramp } from './types';
export const v = (x = 0, y = 0, z = 0): V3 => ({ x, y, z });
export const add = (a: V3, b: V3): V3 => v(a.x+b.x, a.y+b.y, a.z+b.z);
export const sub = (a: V3, b: V3): V3 => v(a.x-b.x, a.y-b.y, a.z-b.z);
export const mul = (a: V3, n: number): V3 => v(a.x*n, a.y*n, a.z*n);
export const dot = (a: V3, b: V3) => a.x*b.x+a.y*b.y+a.z*b.z;
export const len = (a: V3) => Math.hypot(a.x,a.y,a.z);
export const dist = (a: V3,b: V3) => len(sub(a,b));
export const flatDist = (a: V3,b: V3) => Math.hypot(a.x-b.x,a.z-b.z);
export const norm = (a: V3) => mul(a,1/(len(a)||1));
export const clamp = (n:number,a:number,b:number) => Math.max(a,Math.min(b,n));
export const lerp = (a:number,b:number,t:number) => a+(b-a)*t;
export const direction = (yaw:number,pitch=0) => v(Math.sin(yaw)*Math.cos(pitch),Math.sin(pitch),-Math.cos(yaw)*Math.cos(pitch));
export const aim = (from:V3,to:V3) => { const d=sub(to,from);return { yaw:Math.atan2(d.x,-d.z),pitch:Math.atan2(d.y,Math.hypot(d.x,d.z)) }; };
export function rayBox(origin: V3, dir: V3, box: Box, padding = 0): number | null {
  let lo=0,hi=Infinity;
  for(const axis of ['x','y','z'] as const) {
    const size=box[axis==='x'?'w':axis==='y'?'h':'d']/2+padding;
    const min=box[axis]-size,max=box[axis]+size;
    if(Math.abs(dir[axis])<1e-8) { if(origin[axis]<min||origin[axis]>max)return null; }
    else { let a=(min-origin[axis])/dir[axis],b=(max-origin[axis])/dir[axis];if(a>b)[a,b]=[b,a];lo=Math.max(lo,a);hi=Math.min(hi,b);if(lo>hi)return null; }
  }
  return lo;
}
export function raySphere(origin:V3,dir:V3,center:V3,radius:number):number|null {
  const oc=sub(origin,center),b=dot(oc,dir),c=dot(oc,oc)-radius*radius,d=b*b-c;
  if(d<0)return null;
  const t=-b-Math.sqrt(d);return t>=0?t:(-b+Math.sqrt(d)>=0?0:null);
}
export function routePoint(route:V3[],progress:number):V3 {
  const s=clamp(progress,0,1)*(route.length-1),i=Math.min(route.length-2,Math.floor(s));
  return add(route[i],mul(sub(route[i+1],route[i]),s-i));
}
export function seededRandom(seed:number) { let a=seed;return ()=>{a|=0;a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return ((t^t>>>14)>>>0)/4294967296;}; }
// Surface height of a ramp at a point inside its footprint.
export function rampHeight(r:Ramp,pos:V3){const along=r.axis==='x'?(pos.x-r.x)/r.w:(pos.z-r.z)/r.d,t=r.direction===1?along+.5:.5-along;return (r.base??0)+clamp(t,0,1)*r.height;}
export const routeLength=(route:V3[])=>route.slice(1).reduce((sum,p,i)=>sum+Math.hypot(p.x-route[i].x,p.z-route[i].z),0);
