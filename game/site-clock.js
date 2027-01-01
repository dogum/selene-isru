// Environment state is sampled for a particular settlement and surface.
// Source constants/constants.json, lightConnectingRidge, 2037.31 worst storage year.
import {trapDepth,elevation} from './relief.js'
export const RIDGE='connecting-ridge',MARE='apollo-17'
export const sites={
 [RIDGE]:{name:'Connecting ridge',coords:'89.45° S  222.8° E',feature:'Polar ice · long daylight'},
 [MARE]:{name:'Taurus–Littrow',coords:'20.193° N  30.915° E',feature:'Titanium-rich mare · dry'}
}
import {spans} from './sun-year.js'
export {spans}
import {seasonWatch} from './season.js'
const levels=spans.split(' ').flatMap(span=>{
 const [h,sun=100]=span.split(':').map(Number)
 return Array(h).fill(sun/100)
})
const clamp=n=>Math.min(1,Math.max(0,n))
const tau=Math.PI*2
const turns=Float32Array.from(levels,(v,i)=>{
 let j=1
 while(j<levels.length&&(levels[(i+j)%levels.length]<.5)===(v<.5))j++
 return j
})
const smooth=u=>u*u*(3-2*u)
// Preserve the entire year and its order. Arrive toward the end of a sunny spell.
// A watch stretches one daylight spell and one shadow passage into a
// playable day. The pre-existing survey and Meridian clocks are unchanged.
export const dayLength=1680,lightLength=1500
export function watchAt(t,o){
 const time=t%dayLength,phase=time>=lightLength
 return {day:1+Math.floor(t/dayLength),time,phase,left:(phase?dayLength:lightLength)-time,duration:dayLength-lightLength,...o?.winter&&seasonWatch(o,t)}
}
export function skyAt(site,t,o){
 if(o?.camp||o?.visit&&o.winter?.mode&&o.winter.mode!=='off'){
  const watch=watchAt(t,o),u=Math.min(1,(watch.since??watch.time)/(watch.light??lightLength)),mare=site===MARE
  const edge=Math.min(1,watch.left/22,watch.day===1||watch.since!=null&&t-(o.winter?.start||0)<22?1:(watch.since??watch.time)/22)
  const sun=watch.phase?0:smooth(edge)
  return {...watch,sun,azimuth:mare?Math.PI*(.25-u):2.95-u*1.75,altitude:.068+(mare?1.11:.023)*Math.sin(Math.PI*u)}
 }
 if(site===MARE){
  const cycle=(t+32)%405,lit=cycle<325
  const angle=Math.PI*cycle/325
  const sun=lit?smooth(clamp(Math.min(cycle,325-cycle)/9)):0
  return {sun,phase:!lit,left:lit?325-cycle:405-cycle,duration:80,
   azimuth:Math.PI*.25-angle,altitude:lit?.065+1.11*Math.sin(angle):.065}
 }
 const h=(t/.58+2520)%levels.length,i=Math.floor(h),u=h-i,value=levels[i],edge=turns[i],next=(i+edge)%levels.length
 return {sun:value+(levels[(i+1)%levels.length]-value)*smooth(clamp((u-.65)/.35)),hour:h,
  phase:value<.5,left:(edge-u)*.58,duration:(value<.5?0:turns[next])*.58,
  azimuth:2.95-(h-2520)*tau/708.7,altitude:.068+.023*Math.cos(tau*h/levels.length)}
}
// Local relief supplements the reference mast chronology. A nearby lip can
// obstruct panels even when the ridge is lit. Never double-count distant horizons.
export function exposure(moon,x,z,sky,mast=2){
 const site=moon.site,lit=sky.sun*(1-trapDepth(site,x,z))
 if(!lit||sky.altitude>.54)return lit
 const y=elevation(site,x,z,moon.layer)+mast,dx=Math.cos(sky.azimuth),dz=Math.sin(sky.azimuth),slope=Math.tan(sky.altitude)
 let clear=1
 for(const r of [10,25,45,80,120]){
  const obstacle=elevation(site,x+r*dx,z+r*dz,moon.layer)
  clear=Math.min(clear,clamp(.5+(y+slope*r-obstacle)/(.8+.025*r)))
 }
 return lit*clear
}
export function conditions(o,x,z){
 const moon=o.moon,site=moon.site,sky=skyAt(site,o.t,o),dark=trapDepth(site,x,z),lit=exposure(moon,x,z,sky)
 // Diviner anchors, not a measurement or a thermal solver at this pixel.
 const sun=site===MARE?95+290*Math.pow(lit*Math.max(0,Math.sin(sky.altitude)),.25):
  65+(129.4-65)*lit+101.4*lit*clamp((sky.altitude-.045)/.046)
 const kelvin=dark*40+(1-dark)*sun
 return {...sky,lit,dark,kelvin,terrain:dark>.98?'Permanent shadow':dark>.13?'Crater wall':site===MARE?'Mare floor':'Polar ridge'}
}
