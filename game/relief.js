// A survey is keyed by site and layer. Angles beyond the 5 m map describe
// a view from a 10 m mast, not the elevation of navigable ground. See SURVEY.md.
import {plates} from './relief-data.js'
export const LIMIT=1200
export const trap={x:960,z:0,core:145,rim:300}
const cell=x=>Math.max(0,Math.min(11,Math.floor((x+LIMIT)/200)))
export const tileIndex=(x,z)=>cell(x)+12*cell(z)
export const ticks=Array.from({length:481},(_,i)=>i*5-LIMIT)
const clamp=t=>Math.max(0,Math.min(1,t))
const fade=t=>(t=clamp(t),t*t*(3-2*t))
const mix=(a,b,t)=>a+t*(b-a)
export function trapDepth(site,x,z){
 return site==='connecting-ridge'?fade((trap.rim-Math.hypot(x-trap.x,z-trap.z))/(trap.rim-trap.core)):0
}
const tiles=new Map()
function tile(site){
 if(tiles.has(site))return tiles.get(site)
 if(!Object.hasOwn(plates,site))throw Error('Unknown survey site')
 const bytes=atob(plates[site])
 let i=0
 function plane(w,h,scale){
  const a=new Int16Array(w*h)
  for(let k=0;k<a.length;k++){
   let v=0,shift=0,b
   do{b=bytes.charCodeAt(i++);v|=(b&127)<<shift;shift+=7}while(b&128)
   const x=k%w,up=k>=w
   a[k]=((v>>>1)^-(v&1))+(x?a[k-1]:0)+(up?a[k-w]:0)-(up&&x?a[k-w-1]:0)
  }
  return Float32Array.from(a,y=>y*scale)
 }
 const survey={terrain:plane(481,481,.02),rays:plane(240,56,.002)}
 if(i!==bytes.length)throw Error('Incomplete survey')
 tiles.set(site,survey)
 return survey
}
export const lattice=site=>tile(site).terrain
function bearing(a,band,degrees){
 const pos=(degrees%360+360)%360/1.5,i=Math.floor(pos)%240,b=band*240
 return mix(a[b+i],a[b+(i+1)%240],pos-Math.floor(pos))
}
// Clockwise degrees from -Z. Peak sightline in the 56 retained bands.
export function skyline(site,degrees){
 const a=tile(site).rays
 let hi=-90
 for(let i=0;i<56;i++)hi=Math.max(hi,bearing(a,i,degrees))
 return hi
}
// Keep all true metres within the square. The fringe compresses distance
// geometrically outward to 300 km, preserving angular heights over the mast.
export function bandHeight(site,r,degrees){
 const a=tile(site).rays
 const t=clamp((r-1800)/1700),row=14+41*t
 const i=Math.min(54,Math.floor(row))
 return 10+r*Math.tan(Math.PI/180*mix(bearing(a,i,degrees),bearing(a,i+1,degrees),row-i))
}
const index=x=>Math.max(0,Math.min(479,Math.floor((x+LIMIT)/5)))
export function elevation(site,x,z,layer='surface'){
 if(layer!=='surface')return undefined
 const a=lattice(site),n=ticks.length,i=index(x),j=index(z),k=j*n+i
 // Outside the last navigable cell clamp to the perimeter. The skyline skirt
 // is a backdrop, deliberately excluded from driving, sampling and earthworks.
 const u=clamp((x-ticks[i])*.2),v=clamp((z-ticks[j])*.2)
 return u+v<=1?a[k]+(a[k+1]-a[k])*u+(a[k+n]-a[k])*v:
  a[k+n+1]+(a[k+n]-a[k+n+1])*(1-u)+(a[k+1]-a[k+n+1])*(1-v)
}
