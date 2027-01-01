// Touchdown works in local metres. +X east, +Z south, +Y up.
// A heading of 90 degrees in the X/Y plane points the stack upright.
// Positive bank rotates its nose south. All rates use flight seconds.
import {elevation,LIMIT} from './relief.js'
import {ejectaCell,ejectaLayers} from './ejecta.js'
const DEG=Math.PI/180,G=4.9028e12/1737400**2,EXHAUST=426*9.80665
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x))

// Finite acceleration, coast at the slew limit, brake to a stop. The
// discrete braking distance includes the next full integration interval.
function turn(f,axis,goal,dt,maxRate,accel){
 const key=axis+'Rate',angle=f[axis],error=goal-angle,rate=f[key]||0
 const dv=accel*dt,brake=Math.sqrt(2*accel*Math.abs(error)+.25*dv**2)-.5*dv
 const desired=Math.sign(error)*Math.min(brake,maxRate)
 const v=rate+clamp(desired-rate,-dv,dv)
 f[key]=v
 f[axis]=angle+v*dt
}
export function orient(f,pitch,roll,dt){
 f.roll??=0
 turn(f,'pitch',pitch,dt,28,52)
 turn(f,'roll',roll,dt,20,40)
}

// Signed grade over the landing footprint plus the height range under
// the gear. Distinct from the small decorative gravel around every boot.
export function landingProbe(site,x,z,height,obstacles=[],radius=2.2){
 const ground=height(x,z)
 const east=height(x+radius,z),west=height(x-radius,z)
 const north=height(x,z-radius),south=height(x,z+radius)
 const slope=Math.atan(Math.hypot(east-west,south-north)/(radius*2))/DEG
 const relief=Math.max(east,west,north,south,ground)-Math.min(east,west,north,south,ground)
 const step=ejectaLayers[2][0],d=radius+1.5
 let rock=0
 if(site)for(let i=Math.floor((x-d)/step);i<=Math.floor((x+d)/step);i++)
  for(let j=Math.floor((z-d)/step);j<=Math.floor((z+d)/step);j++)
   ejectaCell(site,2,i,j,false,height,(u,v,size,rx,ry,rz,stretch)=>{
    const exposed=(stretch-.23)*size
    if(exposed>.23&&Math.hypot(x-u,z-v)<radius+1.35*size)rock=Math.max(rock,exposed)
   })
 const blocked=obstacles.find(b=>Math.hypot(x-b.x,z-b.z)<radius+b.r)
 const hazard=Math.max(Math.abs(x),Math.abs(z))+radius>LIMIT?'Outside survey':
  blocked?'Occupied landing zone':rock?'Boulder under landing gear':slope>8||relief>radius*.31?'Steep ground':''
 return {x,z,ground,slope,rock,hazard}
}

// Pilots move the touchdown cue. The legs and tanks still have to get
// there. Ground speed commands taper with clearance for fine placement.
export function slewTarget(f,dt,input,agl,centerX=0,centerZ=0,range=280){
 const x=input.x||0,z=input.z||0,mag=Math.hypot(x,z)
 if(!mag)return
 const speed=clamp(.42+.135*Math.max(0,agl),.42,11)
 const update=(v,a,c)=>clamp(v+a*speed*dt/Math.max(1,mag),c-range,c+range)
 f.targetX=update(f.targetX,x,centerX)
 f.targetZ=update(f.targetZ,z,centerZ)
}

export function createApproach(site,x=0,z=0){
 const ground=(x,z)=>elevation(site,x,z)
 const alt=ground(x,z)+480
 return {site,x,z:z+380,vx:0,vz:-760/91,vy:-.85-2*(480-.85*110)/110,
  pitch:90,roll:3,throttle:.347,manual:false,phase:'descent',rough:false,why:'',
  fuel:620,mass:8400,alt,ground:ground(x,z+380),agl:alt-ground(x,z+380),
  anchorX:x,anchorZ:z,targetX:x,targetZ:z,t:0,acc:0,forecast:landingProbe(site,x,z,ground,[],3)}
}

// The vertical director flies a 110 s nominal flare. Keep a hover
// margin for lateral settling. Emergency gear absorbs a hard arrival.
function approach(f,dt,h,input,obstacles){
 if(f.manual)slewTarget(f,dt,input,f.agl,f.anchorX,f.anchorZ,125)
 // Keep the approach clear of the other ships, including their ramps.
 for(const b of obstacles){
  const x=f.targetX-b.x,z=f.targetZ-b.z,d=Math.hypot(x,z),clear=b.r+4.5
  if(d<clear){
   f.targetX=b.x+(d?x/d:0)*clear
   f.targetZ=b.z+(d?z/d:1)*clear
  }
 }
 const tx=f.targetX,tz=f.targetZ
 if(f.forecast.x!==tx||f.forecast.z!==tz||!f.checked){
  f.forecast=landingProbe(f.site,tx,tz,h,obstacles,3)
  f.checked=true
 }
 const time=Math.max(0,110-f.t),t=Math.max(0,91-f.t),c=(480-.85*110)/110**2
 const kz=380/91**2
 const err=Math.hypot(tx-f.x,tz-f.z)
 const available=h(f.x,f.z),goal=f.forecast.ground
 const ref=goal+.85*time+c*time*time
 const lift=err>1.6?Math.max(available,goal)+Math.min(22,5+.23*err):goal
 const y=Math.max(ref,lift),dy=ref>=lift?-.85-2*c*time:0
 const ax=clamp(.32*(tx-f.x)-1.07*f.vx,-.72,.72)
 const az=clamp(.32*(tz+kz*t*t-f.z)-1.07*(f.vz+2*kz*t)+(t?2*kz:0),-.72,.72)
 const ay=clamp(G+2*c+.52*(y-f.alt)+1.23*(dy-f.vy),.35,4.3)
 const q=Math.hypot(ax,ay)
 orient(f,Math.atan2(ay,ax)/DEG,Math.atan2(az,q)/DEG,dt)
 const force=Math.min(42000,Math.hypot(q,az)*f.mass)
 const burn=Math.min(f.fuel,force*dt/EXHAUST),a=EXHAUST*Math.log(f.mass/(f.mass-burn))/dt
 f.mass-=burn;f.fuel-=burn;f.throttle=burn*EXHAUST/(42000*dt)
 const pitch=DEG*f.pitch,roll=DEG*f.roll
 const du=a*Math.cos(pitch)*Math.cos(roll)*dt,dv=(a*Math.sin(pitch)*Math.cos(roll)-G)*dt,dw=a*Math.sin(roll)*dt
 f.x+=(f.vx+.5*du)*dt;f.z+=(f.vz+.5*dw)*dt;f.alt+=(f.vy+.5*dv)*dt
 f.vx+=du;f.vy+=dv;f.vz+=dw
 f.t+=dt;f.ground=h(f.x,f.z);f.agl=f.alt-f.ground
 if(f.agl<=0){
  f.phase='landed';f.alt=f.ground;f.agl=0;f.throttle=0
  f.forecast=landingProbe(f.site,f.x,f.z,h,obstacles,3)
  f.why=f.forecast.hazard||(Math.abs(f.vy)>2.5||Math.hypot(f.vx,f.vz)>1.5?'Hard contact':'')
  f.rough=!!f.why
  f.vx=f.vy=f.vz=f.pitchRate=f.rollRate=0
 }
}
export function stepApproach(f,dt,height,input={},obstacles=[]){
 if(f.phase!=='descent'||!(dt>0&&Number.isFinite(dt)))return f
 const h=height||((x,z)=>elevation(f.site,x,z))
 f.acc+=dt
 const step=1/60
 while(f.acc>=step-1e-10&&f.phase==='descent'){
  f.acc-=step;approach(f,step,h,input,obstacles)
 }
 return f
}

// Local coordinates for orbital craft are relative to their launch deck.
// A 4.4 m landing circle has a level surface 1.595 m above the pad centre.
export const deckHeight=1.595
export function landingChart(site,pad,height,buildings=[]){
 if(!site)return null
 const h=height||((x,z)=>elevation(site,x,z))
 return {site,x:pad.x,z:pad.z,height:h,origin:h(pad.x,pad.z)+deckHeight,buildings,pad}
}
export function surfaceLevel(chart,x,z){
 if(!chart||x*x+z*z<=4.4*4.4)return 0
 return chart.height(chart.x+x,chart.z+z)-chart.origin
}
export function touchdown(chart,x,z){
 if(!chart||x*x+z*z<=4.4*4.4)return {x,z,ground:0,rock:0,slope:0,hazard:'',pad:true}
 const {site,height,buildings,pad}=chart
 const sample=landingProbe(site,chart.x+x,chart.z+z,height,[],1.6)
 const clash=buildings.find(b=>b!==pad&&Math.hypot(b.x-sample.x,b.z-sample.z)<1.6+(b.r||2))
 if(clash)sample.hazard='Occupied by '+clash.kind+' '+clash.id
 return {...sample,x,z,ground:sample.ground-chart.origin,pad:false}
}
