import {orient,slewTarget,surfaceLevel,touchdown} from './landing-physics.js'
// Selene flight computer. All distances in metres and times in SI seconds.
// Polar coordinates on the Moon. Positive pitch is above the local horizon.
export const R=1737400,MU=4.9028e12
const G=MU/R**2,C=2*Math.PI*R,DEG=Math.PI/180
// Keep held controls out of saves. A released key sends no further impulses.
const sticks=new WeakMap()
export function setStick(f,x=0,z=0,roll=0){
 if(f&&(x||z||roll))sticks.set(f,{x:Math.sign(x),z:Math.sign(z),roll:Math.sign(roll)})
 else if(f)sticks.delete(f)
}

const THRUST=2100,ISP=426,EXHAUST=ISP*9.80665,ALT=18000,H=.1
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v))
const wrap=x=>x-C*Math.floor(x/C+.5)
export const defaultDesign=()=>({stages:1,engines:1,tanks:3,legs:true,guidance:true,
 cabin:true,cargo:0,offset:0,fuel:216})
export function normalize(d={}){
 const a=defaultDesign()
 for(const k in a)if(typeof a[k]==='boolean'?typeof d[k]==='boolean':Number.isFinite(d[k]))a[k]=d[k]
 a.stages=clamp(Math.round(a.stages),1,2)
 a.engines=clamp(Math.round(a.engines),a.stages,4)
 a.tanks=clamp(Math.round(a.tanks),2*a.stages,12)
 a.fuel=clamp(Math.round(a.fuel),1,72*a.tanks)
 a.cargo=clamp(Math.round(a.cargo),0,10)
 a.offset=clamp(Math.round(a.offset),-1,1)
 return a
}
export function bill(design){
 const d=normalize(design),n=d.stages
 const b={stage:n,engine:d.engines-n,section:d.tanks-2*n,electronics:d.guidance?n:0,
   frames:Number(d.cabin)+Number(d.legs),glass:d.cabin?2:0,seals:d.cabin?2:0,plates:d.cabin?3:0,
   drives:+d.legs,metal:d.cargo,propellant:d.fuel}
 for(const k in b)if(!b[k])delete b[k]
 return b
}
// Standardized installed masses on the local fabrication basis in FLIGHT.md.
const kg={stage:515/6,section:6.25,engine:160/3,electronics:20/3,frames:20,glass:5,
 seals:2.5,plates:10/3,drives:20,metal:20,propellant:1}
export function spec(design){
 const d=normalize(design),fuel=d.fuel,capacity=72*d.tanks
 const wet=Object.entries(bill(d)).reduce((m,[k,q])=>m+q*kg[k],d.cabin?90:0),dry=wet-fuel
 const thrust=THRUST*(d.engines-d.stages+1)
 // Fill the two stages proportionally. Kit, cabin and payload fly on the upper stage.
 const drop=d.stages===2?kg.stage+(d.guidance?kg.electronics:0)+(d.engines-2)*kg.engine+(d.tanks-4)*kg.section:0
 const upper=drop?fuel*2/d.tanks:0
 const dv=EXHAUST*(Math.log(wet/(dry+upper))+Math.log((dry+upper-drop)/(dry-drop)))
 return {dry,wet,capacity,fuel,thrust,twr:thrust/(wet*G),dv,isp:ISP,drop,upper}
}

export function startFlight(design){
 const d=normalize(design),s=spec(d)
 return {design:d,phase:'ascent',reason:'',why:'',alt:0,x:0,z:0,vx:0,vy:0,vz:0,pitch:90,roll:0,throttle:1,
  t:0,fuel:s.fuel,mass:s.wet,stage:1,peri:-R,apo:0,auto:true,target:0,
  cue:{pitch:90,throttle:1,text:'Straight up. Clear the tower.'},thrust:s.thrust,
  drop:s.drop,upper:s.upper,spin:0,acc:0,ground:0,spent:0,jettisoned:0}
}
// One corridor for the map, rehearsals, flight proofs and the return check.
// Evaluate the free trajectory. An oval inside this band is a valid orbit.
export const safeOrbit=(peri,apo)=>peri>=10000&&apo<200000
function conic(f){
 const r=R+f.alt,p=(r*f.vx)**2/MU
 const e=Math.hypot(p/r-1,r*f.vx*f.vy/MU)
 f.peri=p/(1+e)-R
 const alpha=2/r-(f.vx**2+f.vy**2)/MU
 f.apo=alpha<=0?1e12:Math.max(f.alt,(1+e)/alpha-R)
}
// Estimate powered time remaining including the discontinuity at stage separation.
function timeLeft(f,dv){
 const dm=f.mass*(1-Math.exp(-dv/EXHAUST))
 if(!f.drop||dm<=f.fuel-f.upper)return dm*EXHAUST/f.thrust
 const first=f.fuel-f.upper,m=f.mass-first
 const more=(m-f.drop)*(1-Math.exp(-dv/EXHAUST)*f.mass/m)
 return EXHAUST*(first/f.thrust+more/THRUST)
}
function desired(f,ax,ay){
 const c=f.cue
 c.pitch=Math.atan2(ay,ax)/DEG
 if(c.pitch< -90)c.pitch+=360
 c.throttle=Math.min(1,Math.hypot(ax,ay)*f.mass/f.thrust)
}
function ascent(f){
 const r=R+f.alt,v=Math.sqrt(MU/(R+ALT))
 const gravity=MU/r**2-f.vx**2/r,a=f.thrust/f.mass
 if(f.alt<25&&f.vx<2){
  f.cue.text='Straight up. Clear the tower.'
  return desired(f,0,a)
 }
 const dv=v-f.vx
 const t=Math.max(.75,timeLeft(f,Math.max(0,dv)))
 // Cubic terminal guidance in local altitude. Reserve axial thrust for
 // altitude control, run the rest east and trim both velocity components.
 const ay=clamp(gravity+6*(ALT-f.alt)/t**2-4*f.vy/t,-.94*a,.94*a)
 const east=Math.sqrt(Math.max(0,a*a-ay*ay))
 const ax=clamp(dv*2,-east,east)
 f.cue.text=dv>150?'Ease east. Orbit takes sideways speed.':'Trim the burn. Lift the low side of the orbit.'
 desired(f,ax,ay)
}
function fail(f,reason,why){
 f.phase='failed';f.reason=reason;f.why=why;f.throttle=0
 f.cue.text=why
}
function orbit(f){
 if(f.phase==='ascent')f.inserted=f.t
 f.phase='orbit';f.reason='orbit';f.why='Orbit confirmed. The Moon curves away as fast as you fall.'
 f.throttle=f.cue.throttle=0;f.cue.text='Engine cut. Holding orbit.'
}
function tick(f,dt,terrain){
 const returning=f.phase==='descent'
 const stick=sticks.get(f)
 f.vz??=0;f.z??=0;f.roll??=0
 if(returning&&stick&&f.auto&&f.divert&&f.alt<1200){
  f.targetX=f.target;f.targetZ??=0
  slewTarget(f,dt,stick,f.agl??f.alt,0,0,360)
  f.target=f.targetX
 }
 if(returning&&terrain&&f.alt<1300){
  f.targetY=surfaceLevel(terrain,f.target,f.targetZ||0)
  f.origin=terrain.origin
 }
 if(!f.fuel){f.cue.text='Tanks empty. Coasting.';f.cue.throttle=0}
 else if(returning)descent(f)
 else ascent(f)
 if(f.auto){
  const pitch=f.slew&&!returning?90:f.cue.pitch
  f.throttle=f.cue.throttle
  // A long turn through the braking attitude is an engine-off manoeuvre.
  // Reject thrust directed away from the commanded acceleration.
  if(!f.design.offset){
   orient(f,pitch,f.cue.roll||0,dt)
   const error=Math.abs(pitch-f.pitch)
   if(error>35)f.throttle*=clamp((85-error)/50,0,1)
  }
 }else if(!f.design.offset){
  const fine=clamp(.14+Math.max(0,f.agl??f.alt)/95,.14,1)
  if(stick){
   if(stick.x)f.commandPitch=clamp((f.commandPitch??f.pitch)-stick.x*21*fine*dt,-90,270)
   if(stick.roll&&returning&&f.alt<1200)f.commandRoll=clamp((f.commandRoll??f.roll)+stick.roll*18*fine*dt,-35,35)
   if(stick.z)f.throttle=clamp(f.throttle-stick.z*.58*dt,0,1)
  }
  orient(f,f.commandPitch??f.pitch,f.commandRoll??0,dt)
 }
 if(f.design.offset){
  // A misplaced thrust line gives a torque no steering input can cancel.
  f.spin+=dt*(.21*f.design.offset*f.thrust*f.throttle)/(f.mass*4)/DEG
  f.tipAngle=(f.tipAngle||0)+dt*f.spin
  f.pitch=90-f.tipAngle
 }
 const burn=Math.min(f.fuel-f.upper,clamp(f.throttle,0,1)*f.thrust*dt/EXHAUST)
 const a=burn>0?EXHAUST*Math.log(f.mass/(f.mass-burn))/dt:0
 f.fuel-=burn;f.mass-=burn;f.spent+=burn
 // Explicit midpoint method in a radial and transverse rotating basis.
 const r=R+f.alt,u=f.vx,v=f.vy
 const thrust=a*Math.cos(f.roll*DEG),az=a*Math.sin(f.roll*DEG)
 const ax=thrust*Math.cos(f.pitch*DEG),ay=thrust*Math.sin(f.pitch*DEG)
 const rh=r+.5*dt*v,uh=u+.5*dt*(ax-u*v/r),vh=v+.5*dt*(ay+(u*u-MU/r)/r)
 f.t+=dt
 f.x=wrap(f.x+dt*uh*R/rh);f.alt+=vh*dt
 // Metre-scale crossrange over the terminal survey. The coast and main
 // braking burn stay in the launch plane.
 f.z+=dt*(f.vz+.5*dt*az);f.vz+=dt*az
 f.vx+=dt*(ax-uh*vh/rh);f.vy+=dt*(ay+(uh*uh-MU/rh)/rh)
 if(f.drop&&f.fuel<=f.upper+1e-9){
  f.mass-=f.drop;f.jettisoned=f.drop;f.drop=0;f.upper=0;f.stage=2;f.thrust=THRUST
 }
 if(f.fuel<1e-9){f.fuel=0;f.throttle=0}
 conic(f)
 const floor=returning&&terrain&&f.alt<1300?surfaceLevel(terrain,f.x,f.z):0
 f.agl=f.alt-floor
 if(f.agl<=0){
  f.alt=floor;f.agl=0
  if(returning&&terrain)f.contact=touchdown(terrain,f.x,f.z)
  if(!returning&&f.t-f.ground<=dt*1.01&&!f.tipAngle){
   f.ground+=dt;f.vx=f.vy=0;f.x=0;f.apo=0;f.peri=-R
   if(f.ground>=4-1e-9)fail(f,'heavy',f.throttle<.999?'The pad won. Open the throttle before release.':'The pad won. Thrust never exceeded weight. Add an engine or shed mass.')
   return
  }
  if(f.tipAngle)return fail(f,'tip','Excellent lawn dart. Centre the engine under the stack.')
  if(!returning&&!f.fuel)return fail(f,'short','We ran out of propellant. Add a filled tank or lighten the load.')
  if(!f.design.legs)return fail(f,'crash','No legs. The engine bell is a poor landing foot.')
  if(f.contact?.hazard)return fail(f,'crash',f.contact.hazard+'. Choose clear, level ground for the next approach.')
  if(Math.abs(f.vy)>3||Math.hypot(f.vx,f.vz)>2||Math.hypot(f.pitch-90,f.roll)>12)
   return fail(f,'crash',!f.fuel?'Dry before touchdown. Carry more propellant for braking.':'Hard impact. Start braking sooner and level over the site.')
  f.phase='landed';f.reason='landed';f.throttle=0;f.why='Contact. Engines off.'
  f.cue.text=f.why;return
 }
 if(f.phase==='ascent'){
  if(safeOrbit(f.peri,f.apo))orbit(f)
  else if(f.apo>=1e12&&f.vy>0&&!f.fuel)fail(f,'escape','Escape speed. Shut down earlier to stay near the Moon.')
  else if(!f.fuel&&f.peri>0)fail(f,'short','The low point is still below the safe orbit. Add propellant or climb earlier.')
 }else if(returning&&!f.fuel&&f.peri>0){
  if(safeOrbit(f.peri,f.apo)){
   orbit(f);f.why='Too little propellant to deorbit. Still circling.'
  }else fail(f,'short','Braking fuel ran out before descent. Fit another tank.')
 }
}
export function flightRate(f){
 if((!f.auto||f.divert&&f.alt<1200||Math.abs(f.pitchRate)>10)&&f.fuel&&!f.coast)return 1
 if(f.coast)return Math.min(240,Math.max(1,f.coast*.8))
 if(!f.fuel&&f.alt>1000)return Math.min(200,20+f.alt/2500)
 return f.alt<100?1:f.alt<1000?2:5
}
export function stepFlight(f,dt,terrain){
 if(!(dt>0&&Number.isFinite(dt))||f.phase==='landed'||f.phase==='failed')return f
 // A 3.2 flight can already be coasting in a closed orbit while its
 // director hunts for circular speed. Accept that trajectory before firing.
 if(f.phase==='ascent'&&f.alt>=10000&&safeOrbit(f.peri,f.apo)){
  conic(f)
  if(safeOrbit(f.peri,f.apo)){orbit(f);dt+=f.acc;f.acc=0}
 }
 if(f.phase==='orbit'||f.coast>0){
  const t=f.coast>0?Math.min(f.coast,dt):dt
  drift(f,t);dt-=t
  if(f.coast)f.coast-=t
 }
 f.acc+=dt
 while(f.acc>=H-1e-10&&f.phase!=='failed'&&f.phase!=='landed'){
  f.acc-=H;tick(f,H,terrain)
  if(f.phase==='orbit'){
   if(f.acc>0)drift(f,f.acc)
   f.acc=0;break
  }
 }
 return f
}

// Exact Kepler drift. Ground track is a signed arc from the launch pad.
// This keeps the far side of a 6,600-second coast cheap to fast-forward.
// Stop residual rotation at the director's normal acceleration limits.
// Integrate analytically so a long coast and a series of short frames agree.
function damp(f,axis,t,accel){
 const k=axis+'Rate',v=f[k]
 if(!v)return
 const stop=Math.abs(v)/accel
 const end=t>=stop?0:v-Math.sign(v)*accel*t
 f[axis]+=(v+end)*.5*Math.min(t,stop)
 f[k]=end
}
function drift(f,t){
 damp(f,'pitch',t,52);damp(f,'roll',t,40)
 const r=R+f.alt,a=1/(2/r-(f.vx*f.vx+f.vy*f.vy)/MU)
 const sin=r*f.vy/Math.sqrt(MU*a),cos=1-r/a,e=Math.hypot(sin,cos)
 const E0=Math.atan2(sin,cos),mean=E0-sin+t*Math.sqrt(MU/a**3)
 let E=mean
 for(let i=0;i<5;i++)E-=(E-e*Math.sin(E)-mean)/(1-e*Math.cos(E))
 const q=Math.sqrt(1-e*e),dir=Math.sign(f.vx)
 const nu=w=>Math.atan2(q*Math.sin(w),Math.cos(w)-e)
 const r1=a*(1-e*Math.cos(E))
 f.alt=r1-R;f.agl=f.alt;f.x=wrap(f.x+dir*R*(nu(E)-nu(E0)))
 f.vx=dir*Math.sqrt(MU*a)*q/r1;f.vy=Math.sqrt(MU*a)*e*Math.sin(E)/r1
 f.t+=t
}
function descent(f){
 const r=R+f.alt,g=MU/r**2-f.vx**2/r,a=f.thrust/f.mass
 if(f.terminal||Math.abs(f.vx)<2.5){
  f.terminal=true
  const err=wrap(f.target-f.x),cross=(f.targetZ||0)-f.z
  const above=Math.max(0,f.alt-(f.targetY||0))
  const horizon=Math.max(1,Math.sqrt(above*4))
  // A divert spends time and propellant arresting drift. Settle before
  // dropping through the flare, even for lateral approaches.
  const far=Math.hypot(err,cross)>4&&!f.forecast
  const down=far?clamp((above-46)*.18,-2,0):Math.min(7,.9+above*.14)
  const ax=f.forecast?-f.vx:clamp((clamp(err/horizon,-6,6)-f.vx)*1.35,-.4*a,.4*a)
  const az=f.forecast?0:clamp((clamp(cross/horizon,-6,6)-f.vz)*.92,-1,1)
  const ay=g+clamp((-down-f.vy)*1.4,-.8*g,Math.max(0,a-g))
  f.cue.text='Hold upright. Touch down below 3 m/s.'
  desired(f,ax,ay)
  f.cue.roll=Math.atan2(az,Math.hypot(ax,ay))/DEG
  f.cue.throttle=Math.min(1,Math.hypot(ax,ay,az)/a)
  return
 }
 const speed=Math.abs(f.vx),brake=Math.min(.90*a,13)
 const t=Math.max(timeLeft(f,speed/.90),speed/13)+1
 const ay=clamp(g+6*(55+(f.targetY||0)-f.alt)/t**2-4*f.vy/t,-.88*a,.88*a)
 const ax=-Math.sign(f.vx)*Math.min(speed*1.5,brake,Math.sqrt(Math.max(0,a*a-ay*ay)))
 f.cue.text='Brake against your motion. Turn upright over the beacon.'
 desired(f,ax,ay)
}
function arrival(f,t){
 const test={...f,cue:{...f.cue},phase:'descent',auto:true,forecast:true,coast:0}
 drift(test,t)
 for(let i=0;i<30000&&test.phase==='descent'&&test.fuel&&!test.terminal;i++)tick(test,H)
 return test
}
export function beginLanding(f,target=0,z=0,terrain){
 if(f.phase!=='orbit'||!f.fuel||!Number.isFinite(target)||!Number.isFinite(z))return false
 f.targetZ=z;f.targetY=surfaceLevel(terrain,target,z)
 if(terrain)f.origin=terrain.origin
 f.terminal=false;f.divert=false;f.cue.roll=0
 delete f.commandPitch;delete f.commandRoll
 const r=R+f.alt,a=1/(2/r-(f.vx*f.vx+f.vy*f.vy)/MU)
 const period=2*Math.PI*Math.sqrt(a**3/MU)
 let t=0
 for(let i=0;i<8;i++){
  const test=arrival(f,t),err=wrap(target-test.x)
  if(Math.abs(err)<.05)break
  const start={...f}
  drift(start,t)
  t=(t+period+err*(R+start.alt)/(start.vx*R))%period
 }
 f.target=wrap(target);f.phase='descent';f.reason='';f.why=''
 f.coast=t;f.cue.text='Coasting to the braking point.'
 f.throttle=0;f.cue.throttle=0;f.cue.pitch=180
 return true
}

// Fly the actual orbit and selected approach on a private copy before committing crew.
export function checkReturn(f,target,z=0,terrain){
 if(!f.design.legs||f.phase!=='orbit')return false
 const test={...f,cue:{...f.cue},auto:true}
 if(!beginLanding(test,target,z,terrain))return false
 stepFlight(test,test.coast)
 for(let i=0;i<30000&&test.phase==='descent'&&test.fuel;i++)tick(test,H,terrain)
 return test.phase==='landed'
}

// Run the same director and equations as play. Keep these immutable, bounded
// previews outside the save so a hovered slider never advances the world.
const forecasts=new Map()
export function predict(design){
 const d=normalize(design),key=JSON.stringify(d)
 if(forecasts.has(key))return forecasts.get(key)
 const f=startFlight(d)
 for(let i=0;i<36000&&f.phase==='ascent';i++)tick(f,H)
 const orbital=f.phase==='orbit',outcome=f.reason||'short'
 const reserve=f.fuel,elapsed=f.t,peri=f.peri,apo=f.apo
 let why=f.why||'Too little thrust to reach a stable orbit.',canLand=false
 if(orbital){
  canLand=checkReturn(f,0)
  why=canLand?'Low orbit and a powered return. Aim for the beacon.'
    :d.legs?'Low orbit. Add fuel to brake for home.':'Low orbit. No legs for touchdown.'
 }
 if(forecasts.size>=128)forecasts.delete(forecasts.keys().next().value)
 const result=Object.freeze({outcome,why,canLand,reserve,elapsed,peri,apo})
 forecasts.set(key,result)
 return result
}

// Release the stick on a private state and fly to contact. No plot
// interpolation, control changes, or live propellant debits.
export function projectContact(f,terrain){
 if(f.phase!=='descent'||f.alt>1200||f.coast)return null
 const test={...f,cue:{...f.cue}}
 for(let i=0;i<2400&&test.phase==='descent';i++)tick(test,H,terrain)
 if(test.phase!=='landed'&&(test.phase!=='failed'||test.agl>0))return null
 const spot=test.contact||touchdown(terrain,test.x,test.z)
 return {...spot,speed:Math.hypot(test.vx,test.vz),vy:test.vy,fuel:test.fuel,
  hazard:spot.hazard||(test.phase==='failed'?test.why:''),eta:test.t-f.t}
}
