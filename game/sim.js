// One fixed tick is one second of plant time (60 solar-site seconds per play second).
// A load represents 45 g of recovered water. The electrolyser diverts 5 g H2
// to storage and sends 40 g O2 to the habitat's make-up bank.
export const STEP=1/60
export function initial(hard=false){
 return {hard,target:hard?1.04:.96,deadline:hard?110:95,started:false,builtB:false,builtP:false,solar:false,kit:'',deploy:0,
  eva:0,hatchAge:0,t:0,bin:0,buffer:0,cargo:[],feed:0,made:0,work:0,tank:0,oxygen:0,dig:0,belt:0,split:0,flow:0,
  battery:hard?1.3:2,cap:2,draw:0,gen:14,mode:'auto',shade:0,won:false,lost:false,finish:0,throttle:1,
  beltAge:0,pipeAge:0,processed:0}
}
export function act(s,key){
 if(s.won||s.lost)return false
 if(key==='start'&&!s.started)s.started=true
 else if(key==='pickup'&&s.kit&&s.eva===0)s.eva=1
 else if(key==='dock'&&s.eva===1){s.eva=2;s.cap+=3;s.battery+=3}
 else if(key==='belt'&&s.started&&!s.builtB)s.builtB=true
 else if(key==='pipe'&&(s.builtB||s.story&&s.processed)&&!s.builtP)s.builtP=true
 else if(['solar','cell'].includes(key)&&s.builtP&&!s.kit){
  s.kit=key
  if(key==='solar')s.solar=true
  else{s.cap+=3.6;s.battery+=3.6}
 }else if(s.builtP&&['rush','auto','save'].includes(key))s.mode=key
 else return false
 return true
}
export function tick(s){
 if(!s.started||s.won||s.lost)return
 let dt=STEP
 s.t+=dt
 if(s.builtB)s.beltAge+=dt
 if(s.builtP)s.pipeAge+=dt
 if(s.solar)s.deploy=Math.min(1,s.deploy+dt/3.5)
 let start=s.hard?31:44,end=s.hard?59:64
 s.shade=Math.min(1,Math.max(0,Math.min(s.t-start,end-s.t)/2))
 s.gen=(s.hard?14:15)*(1-s.shade*.94)+s.deploy**2*9*(1-s.shade*.88)
 const activeB=s.beltAge>1.2,activeP=s.pipeAge>1.2
 let canSend=activeB&&s.buffer+s.cargo.length<6&&(!s.cargo.length||s.cargo.at(-1).x>=.84)
 if(s.bin&&canSend){s.bin--;s.cargo.push({x:0,id:s.feed++})}
 let mining=s.bin<5&&(!s.story||s.builtB||!s.made),convey=activeB&&s.cargo.length>0,processing=s.buffer>0&&s.tank<.159999,pumping=activeP&&s.tank>1e-8
 let factor=s.mode==='save'?.68:s.mode==='rush'?1.68:1
 // Sprint trades efficiency for speed, saver caps battery discharge outside shadow.
 let load=(mining?5.5:0)+(convey?1:0)+(processing?10.5:0)+(pumping?.6:0)
 let desired=load*factor*(s.mode==='rush'?1.08:s.mode==='save'?.89:1)
 let cap=s.gen+Math.min(26,s.battery*60/dt)
 s.throttle=desired?Math.min(1,cap/desired):1
 s.draw=desired*s.throttle
 s.battery=Math.max(0,Math.min(s.cap,s.battery+(s.gen-s.draw)*dt/60))
 let speed=factor*s.throttle
 s.dig=mining?speed:0;s.belt=convey?speed:0;s.split=processing?speed:0;s.flow=pumping?speed:0
 s.work+=s.dig*dt/2.37
 if(s.work>=1){s.bin++;s.work--;s.made++}
 for(let q of s.cargo)q.x+=s.belt*dt
 if(s.cargo[0]?.x>=5.7){s.cargo.shift();s.buffer++}
 if(processing){
  s.process=(s.process||0)+dt*s.split/3.18
  if(s.process>=1){s.process--;s.buffer--;s.tank+=.04;s.processed++}
 }
 let flow=Math.min(s.tank,dt*.025*s.flow)
 s.tank-=flow;s.oxygen+=flow
 if(s.oxygen>=s.target-1e-7){s.won=true;s.finish=s.t}
 else if(s.hard&&s.t>=s.deadline){s.lost=true;s.finish=s.t}
 if(s.won||s.lost){s.dig=s.belt=s.flow=s.split=s.draw=0}
}
