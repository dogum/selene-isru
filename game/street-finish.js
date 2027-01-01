// Project onto the actual terrain shader. No floating strips, seams at
// tile changes or depth fighting after the grader edits the height field.
// R = compacted fines, G = tyre wear, B = reflective shoulder paint.
import * as T from 'three'
import {streetPlan} from './streets.js'
import {transit,vehicle} from './fleet.js'
const span=384,scale=4
function paving(c,streets){
 c.fillStyle='black';c.fillRect(-span/2,-span/2,span,span)
 function line({a,b},w,colour,offset=0,dash=[]){
  const dx=b[0]-a[0],dz=b[1]-a[1],r=Math.hypot(dx,dz)
  const x=offset*dz/r,z=-offset*dx/r
  c.lineWidth=w;c.strokeStyle=colour;c.setLineDash(dash)
  c.beginPath();c.moveTo(a[0]+x,a[1]+z);c.lineTo(b[0]+x,b[1]+z);c.stroke()
 }
 c.lineCap='round'
 for(const p of streets)line(p,p.width+.65,'#4c0000')
 for(const p of streets)line(p,p.width,p.width<6?'#ab0000':'#ef0000')
 c.lineCap='butt'
 for(const p of streets){
  for(const side of [-1,1]){
   const d=side*(p.width/2-.18)
   line(p,.18,'#e000a3',d)
   line(p,.23,p.width<6?'#bc00bd':'#ed00ff',d,[.82,5.18])
  }
  if(p.width>=6)line(p,.13,'#ff007e',0,[1,4])
 }
 c.setLineDash([])
 if(!streets.length)return
 // Stencilled sight lines and destinations are paint on the dust.
 function stencil(label,x,z,yaw,font=1.1){
  c.save();c.translate(x,z);c.rotate(yaw)
  c.textAlign='center';c.textBaseline='middle'
  c.fillStyle='#e000eb'
  c.font='bold '+(font*scale)+'px sans-serif'
  c.scale(1/scale,1/scale);c.fillText(label,0,0)
  c.restore()
 }
 stencil('← MILL',-7,9,0)
 stencil('BERTH →',-6,23,0)
 stencil('ICE ROAD',45,13,0,1.7)
 stencil('UT   01',32,42,Math.PI/2,1.5)
 stencil('FLIGHT →',-34,29,Math.PI/2,1.5)
 stencil('↑ EARTH',-29,9,-.637,1)
 stencil('PAD  01',-54,81,0,1.7)
}
export function streetFinish(){
 if(typeof document==='undefined')return
 const canvas=document.createElement('canvas')
 canvas.width=canvas.height=span*scale
 const c=canvas.getContext('2d')
 c.setTransform(scale,0,0,scale,canvas.width/2,canvas.height/2)
 const texture=new T.CanvasTexture(canvas)
 texture.flipY=false
 texture.anisotropy=4
 const last=new Map()
 let colony,updated=0,next=0,dirty=false
 function track(k,p,r){
  if(!p||!Number.isFinite(p.x+p.z)){last.delete(k);return}
  const {x,z}=p,q=last.get(k)
  if(Math.max(Math.abs(x),Math.abs(z))>=span/2-2){last.delete(k);return}
  const length=q?Math.hypot(x-q.x,z-q.z):Infinity
  if(length<.32)return
  last.set(k,{x,z})
  // Discard camera jumps, restorations, handoffs and tows.
  if(length>7)return
  c.save()
  c.translate(x,z);c.rotate(Math.atan2(q.z-z,q.x-x))
  c.globalCompositeOperation='lighter'
  c.fillStyle=r>.4?'#002a00':r<.15?'#000900':'#001900'
  for(const side of [-1,1])c.fillRect(0,side*r-(r>.4?.19:.08),length,r>.4?.38:.16)
  c.restore();dirty=true
 }
 return {texture,update(o){
  if(colony!==o){
   colony=o;next=updated=0;last.clear()
   paving(c,streetPlan(o));texture.needsUpdate=true
  }
  if(!o||o.t<next)return
  next=o.t+.12
  for(const [id,v] of Object.entries(o.motors?.units||{}))track(id,v,id==='utility'?.94:1.19)
  // Boots compress the same fines as the crawler. A small mark
  // becomes a path only with repeated use of the real route.
  for(const p of o.watch?.people||[])track('crew'+p.name,p.ride||p.inside?null:p,.115)
  for(const b of o.bots||[])track(b.id,b,.19)
  if(o.sites?.length)for(const i of [0,1]){
   const v=vehicle(o,i)
   track('ice'+i,v.route>=0?transit(v):null,1.08)
  }
  if(dirty&&o.t>updated){
   texture.needsUpdate=true;updated=o.t+2;dirty=false
  }
 }}
}
export const streetShader=`
 vec2 streetUV=localP.xz/${span}.0+.5;
 if(all(greaterThan(streetUV,vec2(0.)))&&all(lessThan(streetUV,vec2(1.)))){
  vec3 ink=texture2D(streetMap,streetUV).rgb;
  float aggregate=clamp(.88+grain*.92+bed*.5+sand*.43,.55,1.32);
  diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.075,.082,.096)*aggregate,ink.r*.88);
  diffuseColor.rgb*=1.-.55*ink.g;
  diffuseColor.rgb+=vec3(.82,.62,.34)*ink.b*aggregate;
 }
`
