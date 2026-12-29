// One register for keyboard routes, live dock sections, field cards and
// the gallery. An untracked save always uses the free-play catalogue.
const release={
 build:2,route:2,edit:2,grid:2,log:2,lines:2,desk:2,map:3,drive:3,go:3,manual:3,
 quarry:4,factory:4,manage:7,night:6,expedition:7,
 motors:7,motor:7,roverdesk:7,civil:7,economy:7,arrival:7,jobs:7
}
export const sections=Object.keys(release)
export const allowed=(s,id)=>{
 if(!s?.story||s.story.chapter>=7)return true
 if(id==='rates')return s.story.chapter>=4
 if(id==='desk'&&!s.o?.crew)return false
 return s.story.chapter>=(release[id]||1)
}
const groups=[
 ['miner','hab','plant','west','east','socket','spare','crew','suit','oxygen','pipe','belt','array'],
 ['bench','worker','dock','argo','water','solar','battery','relay'],
 ['rover','cruiser','clv','well','beacon','crawler'],
 ['cut','tipper','bank','mill','works','assembly','waterMain','alloyBelt','excavator','truck'],
 ['yard','port','kite','lab','refinery','pad','north','depot'],
 ['stack','cell','annex','tanker','utility','farm','fission','UT-01','WT-01','northPump','homePump']
]
export function visible(s,id){
 const n=s?.story?.chapter
 if(!n||n>=7)return true
 if(/^seam[0-7]$/.test(id))return n>=4
 if(/^lineL[0-9]+$/.test(id))return n>=2
 if(/^u[0-9]+(-line)?$/.test(id))return !!s.o?.layout?.items?.some(b=>b.id===id)||n>=6
 if(/^(built|bus|unit)/.test(id))return n>=2
 if(/^(ORBIT-|person|dock\d)/.test(id))return !!s.o?.crew
 if(/^(field|crawler)\d/.test(id))return n>=3
 if(/^(power|feeder|deposit|apron|thermal|survey|drill|rack|plant-|tank-|solar-|cassette|water-|kit-)/.test(id))return n>=6
 if(id==='bench')return !!s.o?.crew
 if(id==='depot')return n>=5
 return groups.slice(0,n).some(group=>group.includes(id))
}
export function permitted(s,cmd,g,cam,p){
 const n=s.story.chapter
 if(n>=7)return true
 if(cmd.startsWith('first:'))return false
 if(cmd.startsWith('focus:'))return visible(s,cmd.slice(6))
 if(n===1)return false
 if(/^prospect\.[0-7]$/.test(cmd)||/^(recipe|study|selectRecipe|project)\./.test(cmd)||cmd==='rates')return n>=4
 if(cmd==='partsOnly')return n>=4
 if(cmd.startsWith('qualify.'))return n>=5
 if(cmd==='details')return true
 if(cmd.startsWith('route.'))return n>=({power:2,belt:3,pipe:4}[cmd.split('.')[1]]||7)
 if(cmd.startsWith('edit.'))return n>=2
 if(cmd.startsWith('carry:'))return n>=3
 if(cmd.startsWith('site:')){
  const op=cmd.split(':')[1]
  if(op==='rescue')return true
  if(!s.o?.crew)return false
  if(['cut','join'].includes(op))return n>=4||cam.mode==='suit'&&Math.hypot(cam.getPosition()[0]-p.x,cam.getPosition()[1]-p.z)<=3.25
  if(op==='worker')return n>=3&&!cmd.includes('eva')&&(n>=4||!cmd.includes('metal'))
  if(op==='policy')return n>=2
  if(op==='feed'||op==='crawler'||op==='haul')return n>=3
  if(['on','off'].includes(op)&&cmd.endsWith(':machine'))return n>=4
  if(['quarry','line'].includes(op))return n>=4
  if(['on','off'].includes(op))return n>=5
  return n>=6&&!['motor','transfer','pod'].includes(op)
 }
 const [key,id]=cmd.split('.')
 if(['copy','remove','powerunit','launchat'].includes(key))return !!id&&id===p.instance&&n>=(key==='launchat'?5:2)
 if(key==='add'&&['miner','drill','assembly','lab'].includes(id))return n>=(id==='lab'?5:4)
 if(key==='add')return n>=2&&['battery','solar','water','relay'].includes(id)
 if(!allowed(s,key))return false
 if(['build','lines','map','grid','log','desk','quarry','factory','night','inventory','guide'].includes(key))return true
 if(n>=3&&['drive','manual','go','lights','pickup','drop','bore','scan'].includes(key))return !/\.[345]$/.test(cmd)
 if(n>=6&&key==='field')return true
 return false
}
