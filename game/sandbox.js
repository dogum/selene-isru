import {initial} from './sim.js'
import {begin,construct,survey,record} from './occupation.js'
import {stocks} from './industry.js'
import {fresh} from './quarry.js'
export function openColony(){
 const s=Object.assign(initial(),{sandbox:true,started:true,won:true,builtB:true,builtP:true,beltAge:10,pipeAge:10,kit:'solar',solar:true,deploy:1,oxygen:.96,buffer:5,made:5,hatchAge:10,gen:33})
 begin(s)
 const o=stocks(s.o)
 Object.assign(o,{free:true,crew:2,landing:26,parts:20,water:3.4,quarry:fresh()})
 for(const [kind,x,z] of [['battery',13,-10],['battery',21,-9],['water',18,8],['relay',-19,10],['solar',-24,-9]])construct(s,kind,x,z,0)
 for(const [i,x,z] of [[0,-96,58],[1,60,128]]){
  survey(o,i);construct(s,'well',x,z,0);o.sites[i].stock=3
 }
 // These are landed starting supplies. No fictitious hauls or flight credits.
 s.battery=s.cap;o.raw=10.2;o.components=2;o.quarry.recipe='smelt'
 o.records=[]
 record(o,'Open colony','Two bores surveyed. Starter cargo has 10.2 kg of ice and two frames. Set your own priorities.')
 return s
}
