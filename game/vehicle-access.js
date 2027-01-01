// Keep controllers and their telemetry in saves even before a truck
// arrives. Only owned units can appear, take an order or occupy a bay.
export function owns(o,id){
 if(!o?.growth)return true
 if(id==='crawler2')return o.growth.fleet?.crawler>=2
 if(['crawler','grader','cruiser','utility','tanker','hauler','digger'].includes(id))return !!o.growth.fleet?.[id]
 if(/^orbit[1-4]$/.test(id))return !!o.bots?.[+id[5]-1]
 return true
}
export function onDuty(o,id){
 return o?.growth?.recruits?.includes(id)&&!o.life.rescue&&!o.life.hunger
}
export const specialists={
 grower:{name:'Chen · Grower',role:0,detail:'Plants a second tray in each greenhouse. Two meals per harvest when supplied with water.'},
 mechanic:{name:'Okafor · Mechanic',role:1,detail:'Purges ORBIT joints with 50 g of spare cabin oxygen in place of a service kit.'},
 driver:{name:'Silva · Driver',role:2,detail:'Pairs two ice pallets in UT-01 for four ingots per trip when the warehouse has stock.'},
 electrician:{name:'Costa · Electrician',role:3,detail:'Recovers waste heat in occupied homes to avoid the shadow heater surge.'}
}
