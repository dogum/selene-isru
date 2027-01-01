// Arrival is part of the save. The deck camera, skip action, manual stick
// and unattended test all advance this same flight on the selected terrain.
import {createApproach,stepApproach} from './landing-physics.js'
import {STEP} from './sim.js'

export const argoPad={x:34,z:13,r:6}
export const freightSpots=[[-14,-18],[12,-22],[27,-8]]
const protectedShips=[...freightSpots.map(([x,z])=>({x,z,r:6})),argoPad]
// The physical hulls have south-facing ramps and the pilot has a
// north-facing ladder. Include their working aprons in the approach.
const aprons=protectedShips.map(({x,z,r})=>({x,z:z+2,r:r+2.05}))

export function newArrival(site){
 return {flight:createApproach(site),stage:'descent',cargo:freightSpots.map(([x,z])=>({x,z,open:false})),
  rung:0,hatch:0,climbing:false,argo:null}
}

export function shipPosition(c){
 const {x,z}=c.flight
 return {x,z}
}

export function exitPose(c){
 const {x,z}=shipPosition(c)
 // The ladder faces north. If a pilot has landed south of a cargo hold,
 // step sideways into the free aisle instead of inside another hull.
 let a=x,b=z-5.85
 for(const dx of [0,-1.35,1.35,-2.8,2.8,-4.7,4.7,-6.4,6.4]){
  if(protectedShips.every(p=>Math.hypot(p.x-(x+dx),p.z-b)>p.r+.9)){a=x+dx;break}
 }
 const dist=p=>Math.hypot(a-p.x,b-p.z-4)
 const pick=c.cargo.reduce((p,q)=>dist(p)<dist(q)?p:q)
 return [a,b,Math.atan2(a-pick.x,b-pick.z-4),.03]
}

export function approachStep(c,dt,height,input={}){
 if(c.stage==='descent'){
  stepApproach(c.flight,dt,height,input,aprons)
  if(c.flight.phase==='landed')c.stage='ladder'
 }else if(c.stage==='ladder'){
  c.hatch+=dt
  // A held key can stop or reverse partway down. The latch also offers
  // a complete hands-free descent to a player with one touch control.
  const drive=input.climb||(c.climbing?1:0)
  if(c.hatch>.85)c.rung=Math.max(0,Math.min(1,c.rung+drive*dt/8))
  if(c.rung===1){c.stage='boots';c.climbing=false}
 }
 return c
}

export function skipApproach(c,height){
 if(c.stage==='boots')return c
 for(let i=0;c.stage==='descent'&&i<180/STEP;i++)approachStep(c,STEP,height)
 if(c.stage==='ladder'){
  c.hatch=Math.max(c.hatch,.85)
  c.rung=1;c.stage='boots';c.climbing=false
 }
 return c
}
