// The tree and the construction gate read the same evidence. Keep discovery
// separate from ownership: a drawing is not a free machine.
import {studies,billText} from './recipes.js'
export const chapters=['Camp','Ice','Metal','Parts','People','Flight']
const step=(id,title,via,opens,why,parents=[])=>({id,title,via,opens,why,parents})
const project=(id,title,opens,why,parents)=>({...step(id,title,'Lab · '+billText(studies[id].need),opens,why,parents),lab:true})
export const branches=[
 [
  step('light','First watts','Wire a live solar wing', ['bench','drill','relay'],'Print kits in a workshop or send a drill straight to the soil.'),
  step('home','Shelter','Set down a habitat',['port','rack'],'A full landing site takes heavier loads than the lander courier.'),
  step('air','First breath','Feed local oxygen to a warm home',['pipe','exchange'],'A return line buffers gas. Exchange 1.2 kg of ice for two ingots.',['home']),
  step('reserve','Storage','Charge a battery',['tower','farm'],'Build a wider solar field. Banks and towers supply the dark hours.',['light'])
 ],[
  step('water','Running water','Melt ice in a water station',['tank','thermal'],'A water main and heat exchanger let industry share the melt.',['light']),
  step('food','Table for four','Harvest or receive meals',['annex'],'Fit another two berths. A greenhouse saves freight space.',['home']),
  step('cold','Cold chain','Load ice or cut a local seam',['miner','well','belt'],'Cut permanent shadow on the ridge. The dry mare relies on ice shipments.',['light']),
  step('fields','Field service','Collect a core or return local ice',['fieldSolar','fieldDrill','fieldPlant','fieldTank'],'Stand up a remote district with its own processing train.',['cold'])
 ],[
  step('soil','Break ground','Extract regolith with a drill',['smelter'],'Every molten batch leaves metal, oxygen and slag. Keep all three outlets moving.',['light']),
  step('metal','First stock','Pour, trade for or import an ingot',['press','assembly','lab'],'Press frames, split ingots into blanks and open a project at a wired lab.'),
  step('frame','Structural work','Press or import a frame',['refinery'],'Start making fuel early. Run several lines if the pad empties faster than you can refill it.',['metal']),
  project('alloy','Iron & fission',['reactor'],'Separate ilmenite and reuse hydrogen. Build a steady fission supply instead of a larger battery bank.',['metal'])
 ],[
  project('salvage','Slag works',[],'Fuse glass, fire ceramics, press road bricks and make photovoltaic cells.',['metal']),
  project('circuits','Controls',[],'Print guidance packages from wire, insulators and glass.',['salvage']),
  project('cryo','Cryogenics',['fuelTank','cell'],'Weld tank sections, make seals, liquefy gases and run a fuel cell at night.',['salvage']),
  project('mobility','Motor works',[],'Build chassis, assemble your own ORBIT workers and fit vehicles locally.',['metal'])
 ],[
  step('people','Second watch','Provide meals, local air and bunks',[],'Call a specialist. A new watch needs power, food, water, air and a spare bed.',['food','air']),
  step('fleet','Road freight','Trade ice or make a frame',[],'Book trucks, a crawler or a survey vehicle on Earth freight.',['metal']),
  step('name','Charter','Make or trade for a frame and supply a home',[],'Choose a name that will travel with your colony.',['home','frame']),
  step('kite','First Kite','Return a cargo hopper',[],'Use a powered pad, trade depot, 9 kg fuel and 1.2 kg ice. Repeat the flight to trade without a road.',['fuel'])
 ],[
  step('fuel','First fuel','Refine local propellant',['pad'],'Lay a launch pad away from the houses. Pipe fuel and belt the flight hardware to it.',['frame']),
  project('flight','Engines',[],'Integrate an engine on an assembly cell. Use another cell or change its recipe to stack a stage.',['cryo']),
  step('stage','Flight stage','Stack a stage in your own works',[],'The tender hauls finished goods. Your own stage qualifies the pad for orbital assembly.',['flight']),
  step('orbit','Close the orbit','Reach orbit from your pad',[],'Stay on the flight feed for the burn home, or send freight from another pad.',['stage','fuel'])
 ]]
export const tree=branches.flat()
const draft=Object.fromEntries(tree.flatMap(t=>t.opens.map(k=>[k,t.id])))
const essentials=['solar','battery','home','water','plant','greenhouse','warehouse']
export const earned=(o,id)=>!!(o?.visit||o?.growth?.earned?.[id]!=null||o?.factory?.research?.[id])
export const known=(o,k)=>!o?.growth||essentials.includes(k)||!!o.growth.grandfather[k]||o.growth.crates[k]>0||earned(o,draft[k])
export const discoverable=(o,t)=>t.parents.every(id=>earned(o,id))
export function evidence(o){
 const f=o.factory,m=f.made,i=f.imported,l=o.life
 const has=kind=>o.layout.items.some(b=>b.kind===kind)
 const traded=o.layout.items.some(b=>b.trades>0)||o.motors?.traded>0||o.flights>0
 const home=has('home'),frame=m.frames>0||i.frames>0
 const air=l.breath,food=l.crops>0||l.rations>0||o.growth.mealsReceived
 const light=o.buildings.some(b=>b.kind==='solar'&&!b.off&&(b.kw>0||b.rate>0)&&
   o.flow.links.some(e=>!e.paused&&e.mode==='power'&&(e.to===b.id||e.from===b.id)))
 return {...f.research,light,home,air,food,water:m.water>0,
  reserve:o.buildings.some(b=>b.kind==='battery'&&b.charge>0),
  cold:l.ice>0||m.ice>0||m.water>0||m.oxygen>0,
  fields:o.moon.cores>0||m.ice>0||o.moon.returns>0,
  soil:m.soil>0,metal:m.metal>0||i.metal>0||traded,frame,
  fleet:traded||m.frames>0,people:air&&food&&o.layout.items.some(b=>b.bunks||b.kind==='annex'),
  name:home&&frame&&air, fuel:m.propellant>0,kite:o.flights>0,stage:m.stage>0,orbit:o.space?.orbits>0}
}
