import assert from 'node:assert/strict'
import {newSite} from './sandbox.js'
import {placeBuilding,byId,removeBuilding} from './layout.js'
import {connect,transfer} from './flow.js'
import {crewDemand} from './recipes.js'
import {operate} from './occupation.js'
import {STEP} from './sim.js'
import {elevation} from './relief.js'
import {snapshot,validate} from './saves.js'
import {communityOrder,communityCard} from './community.js'

import {readFileSync} from 'node:fs'
import * as T from 'three'
import {expedition} from './assets.js'
import {supplyRig,shotSupply} from './supply-rig.js'
import {watchCrew} from './residents.js'
const prior=globalThis.fetch
globalThis.fetch=async name=>new Response(readFileSync('dist/'+name))
const crew=await expedition()
globalThis.fetch=prior

const cam={mode:'overview',getPosition:()=>[2,12],rover:{x:27,z:16}}
const close=(x,y)=>assert(Math.abs(x-y)<1e-7,x+' != '+y)
for(const site of ['connecting-ridge','apollo-17']){
 let s=newSite(site,626),o=s.o
 const h=(x,z)=>elevation(site,x,z)
 const build=(kind,x,z)=>{
  assert.equal(placeBuilding(s,{kind,x,z},cam,h),'',kind)
  return [...o.layout.items,...o.buildings].find(b=>b.x===x&&b.z===z).id
 }
 const b=id=>byId(o,id)
 const line=(a,b,mode='power',item='')=>assert.match(connect(o,a,b,mode,item),/^(Already linked)?$/)
 const action=(id,cmd)=>communityOrder(o,'local.'+id+'.'+cmd)
 const run=seconds=>{for(let i=0;i<Math.round(seconds/STEP);i++)operate(s,h)}
 // Two suited explorers use their landing rations even without a house.
 run(2)
 close(s.oxygen,.96-2*crewDemand.oxygen)
 close(o.water,3.4-2*crewDemand.water)
 const home=build('home',0,0),solar=build('solar',0,-14),relay=build('relay',10,-14)
 const port=build('port',25,-14),trade=build('exchange',-23,-14),store=build('warehouse',25,5)
 for(const id of [home,relay,port,trade,store])line(solar,id)
 line(port,store,'belt','electronics')
 run(2)
 assert.equal(b(home).why,'Two aboard')
 assert.equal(o.noLink,false)
 transfer(o,trade,'ice',1.2)
 action(port,'seals');action(port,'electronics')
 run(50)
 assert.equal(b(trade).received,1)
 close(b(trade).storage.ice,0);close(b(trade).storage.metal,2)
 assert.equal(o.supply.flight.port,port)
 assert.match(removeBuilding(s,port),/inbound/)
 s=validate(snapshot(s,cam,-1)).sim;o=s.o
 const card={actions:[]}
 communityCard(o,b(port),card)
 assert(card.actions.some(a=>a.cmd==='arrival.watch'))
 run(70)
 const scene=new T.Scene(),camera=new T.PerspectiveCamera(42,1.6,.07,7200)
 const draw=supplyRig({scene,height:h,camera})
 draw(o,o.t)
 const rig=scene.getObjectByName('Tern • local approach')
 assert(rig?.visible)
 close(rig.position.x,25)
 close(rig.position.z,-16.09)
 assert(shotSupply(camera,h,o))
 assert(camera.position.distanceTo(rig.position)<32)
 run(76)
 draw(o,o.t)
 assert(!rig.visible)
 assert.equal(o.supply.delivered,2)
 assert.equal(b(port).storage.seals,8)
 assert.equal(b(store).storage.electronics,4)
 close(b(home).storage.oxygen,.96-200*crewDemand.oxygen)
 close(b(home).storage.water,3.4-200*crewDemand.water)
 close(o.consumed,200*crewDemand.oxygen)
 close(o.drunk,200*crewDemand.water)
 const watch=watchCrew(scene,camera,h,crew.suit)
 camera.position.set(1,h(0,0)+2,7)
 watch(o)
 const team=scene.children.filter(a=>a.name==='Habitat • exterior watch')
 assert.equal(team.length,2)
 const x=team[0].position.x
 run(1);watch(o)
 assert.notEqual(team[0].position.x,x)
 transfer(o,home,'water',4)
 const stored=b(home).storage.water
 action(home,'pack');run(1);watch(o)
 assert(team.every(a=>!a.visible))
 action(home,'pack');run(1);watch(o)
 close(b(home).storage.water,stored-2*crewDemand.water)
 assert(team.every(a=>a.visible))
 const annex=build('annex',-17,6)
 line(solar,annex)
 run(1)
 assert.equal(o.crew,4)
 assert.equal(b(annex).why,'Needs oxygen')
 transfer(o,annex,'oxygen',1);transfer(o,annex,'water',2)
 run(1)
 assert.equal(b(annex).why,'Two aboard')
 close(b(annex).storage.oxygen,1-crewDemand.oxygen)
 console.log(site,'· Local breathing, two-way trade and Tern-to-belt freight across save/reload.')
}
