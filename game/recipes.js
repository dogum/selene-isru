// kg for bulk goods and discrete units for fabricated components. The
// simulator's extraction fractions are kept separate from game fabrication.
// See PROCESS.md for source files, grade basis and the playable shortcuts.
export const names={
 soil:'Soil',ice:'Ice',water:'Water',oxygen:'O₂',hydrogen:'H₂',propellant:'Propellant',
 metal:'Ingot',slag:'Slag',concentrate:'Concentrate',iron:'Iron',blanks:'Blank',
 kits:'Kit',frames:'Frame',drives:'Servo',glass:'Glass',wire:'Wire',plates:'Plate',
 ceramic:'Ceramic',panels:'Solar cell',section:'Tank section',engine:'Engine',
 electronics:'Controls',seals:'Seal',chassis:'Crawler chassis',stage:'Stage',rocket:'Rocket'
}
export const itemName=k=>names[k]||k
export const fluids=['water','oxygen','hydrogen','propellant']
export const solidItems=Object.keys(names).filter(k=>!fluids.includes(k))
export const discrete=solidItems.filter(k=>!['soil','ice','slag','concentrate','iron'].includes(k))
export const qty=(k,q)=>+q.toFixed(4)+(k==='water'?' L':discrete.includes(k)?'':' kg')
export const amount=(k,v)=>k.startsWith('case_')?v+' equipment case'+(v===1?'':'s'):qty(k,v)+' '+itemName(k)+(v!==1&&discrete.includes(k)&&!['wire','glass','electronics','ceramic','chassis'].includes(k)?'s':'')
export const billText=bill=>Object.entries(bill).filter(([,v])=>v>1e-9).map(([k,v])=>amount(k,v)).join(' + ')
// Schreiner mare basis. The residual stream includes reduced metals.
export const oYield=.423*.62
const charge=100*.075*.438*.98/.90,converted=charge*.90*.90
const boundO=converted*.016/(.071844+.079866),Fe=converted*.055844/.15171
const recipe=(kind,title,inputs,outputs,kw,time,tech='')=>({kind,title,inputs,outputs,kw,time,tech})
export const recipes={
 cut:recipe('miner','Harvest ice',{}, {ice:.045},5.5,4),
 dig:recipe('drill','Dig regolith',{}, {soil:40},6,6),
 melt:recipe('tank','Melt ice',{ice:.045},{water:.045},1.5,4),
 electrolysis:recipe('plant','Split melted ice',{ice:.045},{oxygen:.04,hydrogen:.005},10.5,2.4),
 waterSplit:recipe('plant','Split water',{water:.09},{oxygen:.08,hydrogen:.01},10.5,4.8),
 mre:recipe('smelter','Molten electrolysis',{soil:80},{metal:1,oxygen:80*oYield,slag:60-80*oYield},10,24),
 sort:recipe('smelter','Magnetic separation',{soil:100},{concentrate:charge,slag:100-charge},4,8,'alloy'),
 reduce:recipe('smelter','Hydrogen reduction',{concentrate:charge,hydrogen:boundO/8},{iron:Fe,water:boundO*9/8,slag:charge-boundO-Fe},7,13,'alloy'),
 cast:recipe('smelter','Cast recovered iron',{iron:20},{metal:1},6,12,'alloy'),
 fuel:recipe('refinery','Ice to propellant',{ice:9},{propellant:9},12,250),
 blend:recipe('refinery','Liquefy gases',{oxygen:.8,hydrogen:.1},{propellant:.9},5,7,'cryo'),
 frame:recipe('press','Press frames',{metal:1},{frames:1},8,30),
 split:recipe('assembly','Cut blanks',{metal:1},{blanks:2},5,12),
 drive:recipe('assembly','Wind servos',{blanks:2},{drives:1},8,16),
 kits:recipe('assembly','Fasteners',{blanks:1},{kits:2},4,16),
 plates:recipe('assembly','Roll plates',{blanks:1},{plates:3},6,12),
 wire:recipe('assembly','Draw wire',{blanks:1},{wire:6},4,10),
 ironWire:recipe('assembly','Wind iron coils',{iron:1},{wire:2},4,8,'alloy'),
 glass:recipe('smelter','Fuse glass',{slag:10},{glass:2},6,10,'salvage'),
 tint:recipe('smelter','Fuse iron glass',{slag:8,concentrate:2},{glass:2},5,9,'alloy'),
 ceramic:recipe('smelter','Sinter insulators',{slag:5},{ceramic:3},4,9,'salvage'),
 panels:recipe('assembly','Print solar cells',{wire:2,glass:2,plates:1},{panels:3},6,15,'salvage'),
 seals:recipe('assembly','Fire metal seals',{plates:1,ceramic:1},{seals:2},5,14,'cryo'),
 electronics:recipe('assembly','Print controls',{wire:3,ceramic:2,glass:1},{electronics:2},9,18,'circuits'),
 section:recipe('assembly','Weld tank sections',{plates:3,seals:1},{section:2},6,18,'cryo'),
 engine:recipe('assembly','Integrate engine',{drives:2,wire:3,ceramic:2,seals:2},{engine:1},9,22,'flight'),
 chassis:recipe('assembly','Crawler chassis',{frames:2,drives:2,electronics:1},{chassis:1},8,24,'mobility'),
 stage:recipe('assembly','Stack stage',{section:2,engine:1,frames:1},{stage:1},10,30,'flight'),
 strip:recipe('assembly','Unstack rocket',{rocket:1},{stage:2,electronics:2,propellant:9},6,18,'flight'),
 rocket:recipe('assembly','Flight article',{stage:2,electronics:2,propellant:9},{rocket:1},10,36,'flight')
}
export const studies={
 salvage:{name:'Waste recovery',need:{blanks:2},why:'Fuse slag into glass and ceramics. Print solar cells.'},
 alloy:{name:'Hydrogen loop',need:{blanks:2},why:'Concentrate ilmenite, recover iron and recycle water.'},
 cryo:{name:'Cryogenics',need:{glass:1,wire:2},requires:['salvage'],why:'Make seals, weld tank sections and liquefy captured gases.'},
 circuits:{name:'Local controls',need:{panels:2,ceramic:2},requires:['salvage'],why:'Print control modules here instead of waiting for Tern.'},
 mobility:{name:'Surface mobility',need:{drives:1,plates:2},why:'Refit Crawler 02 for faster round trips.'},
 flight:{name:'Flight hardware',need:{section:1,electronics:1,drives:1},requires:['cryo'],why:'Build engines, stages and a fueled test article.'}
}
export const eligible=(o,r)=>!r.tech||o.factory?.research[r.tech]
export function recipePorts(kind){
 const group=Object.values(recipes).filter(r=>r.kind===kind)
 const union=key=>[...new Set(group.flatMap(r=>Object.keys(r[key])))]
 return [union('inputs'),union('outputs')]
}
export const starterRecipe={assembly:'split',smelter:'mre',plant:'electrolysis',refinery:'fuel',press:'frame',tank:'melt'}
export const product=(b)=>b.recipe||starterRecipe[b.kind]
export const researchInputs=[...new Set(Object.values(studies).flatMap(p=>Object.keys(p.need)))]
export const kiteLoad={propellant:9}
export const crewDemand={water:.00325,oxygen:.00117}
export const deliveries={
 // End uses are consumed by actual orders, including the qualification stand.
 flightTest:{rocket:1},engineTest:{engine:1},stageTest:{stage:1},expedition:{chassis:1}
}
