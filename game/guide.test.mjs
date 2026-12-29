import assert from 'node:assert/strict'
import {initial} from './sim.js'
import {openColony} from './sandbox.js'
import {guideMarkup,bindGuide} from './guide.js'
import {campaign as start,chapters} from './campaign.js'
import {visible} from './unlocks.js'
import {gallery,register} from './inventory.js'

// A save with no campaign state retains the full reference.
const campaign=initial()
const output=guideMarkup(campaign)
const count=[...output.matchAll(/role="tab"/g)].length

assert.ok(count>=10)
assert.match(output,/Fleet operations.*<\/button>/)
assert.match(output,/Dispatch convoy/)
assert.match(output,/Motor pool.*CLV-1/)
assert.match(output,/O₂ 0%/)
assert.match(output,/Battery 100%/)
assert.match(guideMarkup(initial(true)),/1,040 g/)
const free=guideMarkup(openColony())
assert.match(free,/2 crew/)
assert.match(free,/Resume colony/)
for(const html of [output,free]){
 assert.doesNotMatch(html,/undefined|NaN|<details/)
 for(const id of ['resume','restart','hard','runbench','live','auto','full','lean']){
  assert.equal(html.split('id="'+id+'"').length,2,id)
 }
 for(const action of ['inventory','saves','free','new']){
  assert.match(html,new RegExp('data-do="'+action+'"'))
 }
 assert.equal(html.split('role="tabpanel"').length,count+1)
 assert.equal(html.split('<option>').length,count+1)
 assert.equal(html.split('aria-selected="true"').length,2)
 assert.equal(html.split(' hidden>').length,count)
 for(let i=0;i<count;i++){
  assert.ok(html.includes('aria-labelledby="fg-tab-'+i+'"'))
  assert.ok(html.includes('aria-controls="fg-page-'+i+'"'))
 }
}

// Exercise both input paths without requiring WebGL or a second DOM dependency.
let focused=-1
const tabs=Array.from({length:count},(_,i)=>({
 setAttribute(key,value){this[key]=value},
 focus(){focused=i}
}))
const pages=tabs.map(()=>({scrollTop:40}))
const picker={}
bindGuide({
 querySelectorAll(q){return {'[role=tab]':tabs,'[role=tabpanel]':pages}[q]},
 querySelector(q){return q==='select'?picker:null}
})
function check(i){
 assert.equal(picker.selectedIndex,i)
 assert.deepEqual(pages.filter(p=>!p.hidden),[pages[i]])
 assert.equal(pages[i].scrollTop,0)
 assert.equal(tabs.filter(t=>t['aria-selected']==='true').length,1)
 assert.equal(tabs[i]['aria-selected'],'true')
 assert.equal(tabs.filter(t=>t.tabIndex===0).length,1)
 assert.equal(tabs[i].tabIndex,0)
}
for(let i=0;i<count;i++){
 tabs[i].onclick()
 check(i)
}
for(const [from,key,to] of [[count-1,'ArrowDown',0],[0,'ArrowUp',count-1],[count-1,'Home',0],[0,'End',count-1]]){
 let handled=false
 tabs[from].onkeydown({key,preventDefault(){handled=true}})
 assert.equal(handled,true)
 assert.equal(focused,to)
 check(to)
}
picker.selectedIndex=3
picker.onchange()
check(3)
console.log('Field guide · campaign and sandbox, controls, tabs, keyboard and touch picker passed')

const title=guideMarkup(campaign,true)
assert.match(title,/Where to begin/)
assert.doesNotMatch(title,/Current shift|0 crew/)
for(const id of ['resume','restart','hard','live','runbench'])assert(title.includes('id="'+id+'"'))
assert.doesNotMatch(title,/Fleet operations|Kite|Tern|Dispatch convoy|20–30/)

// The campaign guide and the 3D register must agree about which equipment
// exists. Keep all the real exhibit records but skip GPU model creation.
const world={objects:Array.from({length:6},()=>({root:{traverse(){}}})),clv:{},battery:{}}
const records=o=>register(world,o).map(e=>e.id)
const flight=start(initial())
assert.match(guideMarkup(flight),/Lift|lift one sample/)
assert.match(guideMarkup(flight),/23 loads/)
const chapterItems=[
 ['miner','oxygen','suit','array','pack'],
 ['worker','water','solar','battery','argo'],
 ['cruiser','beacon','well','crawler'],
 ['excavator','truck','mill'],
 ['hopper','north','refinery','pad'],
 ['cell','tanker','utility','annex','east','farm'],
 ['tern','digger','hauler','grader','gate']
]
for(const {no} of chapters){
 flight.story.chapter=no
 if(no===2){
  const prior=openColony().o
  flight.o={...prior,crew:0}
  assert.doesNotMatch(guideMarkup(flight),/ORBIT-01/)
  assert(!gallery(world,flight.o,id=>visible(flight,id)).some(e=>e.id==='worker'))
  flight.o=prior
 }
 const before=JSON.stringify(flight)
 const html=guideMarkup(flight)
 const topics=[...html.matchAll(/<option>([^<]*)<\/option>/g)].map(m=>m[1])
 for(const {no:at,title} of chapters)assert.equal(topics.includes(title),at<=no,title+' in '+no)
 assert.equal((html.match(/role="tab"/g)||[]).length,topics.length)
 assert.equal((html.match(/role="tabpanel"/g)||[]).length,topics.length)
 assert.doesNotMatch(html,/NaN|undefined|20–30|five log objectives|permanent certification/)
 for(const id of ['resume','restart','hard','live','runbench','auto','full','lean'])assert.equal(html.split('id="'+id+'"').length,2)
 if(no>=2)assert.match(html,/At a gold marker/)
 if(no>=3)assert.match(html,/two automatic loads/)
 if(no>=4)assert.match(html,/three ingots by belt/)
 if(no>=5)assert.match(html,/Wind servos/)
 if(no>=6)assert.match(html,/Hydrogen loop/)
 if(no<3)assert.doesNotMatch(html.split('<h3>Credits</h3>')[0],/Cruiser|Crawler|crawler|bore/)
 if(no<4)assert.doesNotMatch(html,/West cut|ingots/)
 if(no<5)assert.doesNotMatch(html,/Kite|refinery|North Depot/)
 if(no<6)assert.doesNotMatch(html,/Annex 02|East Ridge|WT-01|thermal rack/)
 if(no<7)assert.doesNotMatch(html,/Tern|EX-01|Fleet operations|Earthworks|Motor pool/)
 const models=gallery(world,flight.o,id=>visible(flight,id)),ids=models.map(e=>e.id)
 for(const [at,keys] of chapterItems.entries())for(const key of keys)
  assert.equal(ids.includes(key),at<no,key+' in '+no)
 for(const e of models)assert.ok(!e.related||ids.includes(e.related),'Missing link from '+e.id)
 if(no===1)assert.equal(models.find(e=>e.id==='suit').related,null)
 if(no===7)assert.deepEqual(ids,records(flight.o))
 assert.equal(JSON.stringify(flight),before,'Browsing must not change the shift')
}
assert.deepEqual(gallery(world,null).map(e=>e.id),records(null))
console.log('Field guide · earned lessons and gallery links verified from title to Orbit')
