import {icon} from './icons.js'

// The same button always offers the other end of the boots/overview pair.
// Photo tools take over this strip only while a free camera is in use.
export function cameraUI(cam,$,setClean){
 const toggle=$('walk'),data=$('viewData'),photo=$('photo'),fly=$('fly'),tip=$('tip')
 const mouse=$('mouse-status')
 const touch=matchMedia('(pointer:coarse)')
 const ruler=$('ruler'),bar=ruler.querySelector('span'),units=ruler.querySelector('output')
 const lens=$('perspective'),ride=$('drive')
 let last=''
 const label=(b,name,key)=>{
  b.querySelector('span').textContent=name
  b.title=name+(key?' ('+key+')':'')
  b.ariaLabel=name
 }
 toggle.onclick=()=>cam.ascend()
 lens.onclick=()=>cam.changePerspective()
 photo.onclick=()=>cam.mode==='orbit'?cam.exitPhoto():cam.photo()
 fly.onclick=()=>{cam.tour();setClean(true,true)}
 $('high').onclick=()=>cam.ascend()
 $('home').onclick=()=>cam.home()
 $('locate').onclick=()=>cam.setCenter(...cam.getPosition(),cam.overviewSpan)
 for(const [id,n] of [['plus',-.35],['minus',.35]])$(id).onclick=()=>cam.zoom(n)
 $('up').onclick=()=>cam.lift(6);$('down').onclick=()=>cam.lift(-6)
 return function render(motors){
  if(motors)return
  const mode=cam.mode,suit=mode==='suit',drive=mode==='drive',over=mode==='overview',drone=mode==='orbit'
  const short=touch.matches
  const key=[mode,short,cam.thirdPerson,cam.inAnnex,cam.mouseLocked,cam.freeLook,cam.wantsLook,ride.hidden].join()
  if(last!==key){
   last=key
   if(suit&&!short){
    const looking=cam.mouseLocked
    mouse.querySelector('strong').textContent=looking?'Looking':'Pointing'
    mouse.querySelector('kbd').hidden=!cam.freeLook
    mouse.querySelector('span').textContent=cam.freeLook?(looking?'to point':'to look · Drag to turn'):
     cam.wantsLook?'Close to resume looking':'Close to return'
   }
   lens.hidden=!suit||cam.inAnnex
   label(lens,cam.thirdPerson?'Helmet':'Shoulder','C')
   toggle.querySelector('i').innerHTML=icon(over?'helmet':'map')
   label(toggle,over?'Boots':'Overview','V')
   toggle.classList.toggle('active',over)
   toggle.hidden=false
   photo.hidden=drive
   photo.classList.toggle('active',drone)
   label(photo,drone?'Return':'Photo')
   fly.hidden=data.hidden=!drone
   $('locate').hidden=!over
   if(!ride.hidden)label(ride,drive?'Exit':'Drive','R')
  }
  if(over){
   const scale=innerHeight/cam.overviewSpan
   const metres=[1,2,5,10,20,50,100,200].find(m=>scale*m>=45)??200
   const width=Math.round(metres*scale)+'px',text=metres+' m'
   if(bar.style.width!==width)bar.style.width=width
   if(units.textContent!==text)units.textContent=text
  }
  if(drone)$('droneAlt').textContent='PHOTO   /   '+Math.max(0,Math.round(cam.droneHeight))+' m  ·  '+String(Math.round(cam.heading)%360).padStart(3,'0')+'°'
  const hint=over?(short?'Drag to pan · Tap to walk':'Drag or WASD to pan · Click ground to walk'):
   suit?(short?'Drag to look · Pinch to zoom':'WASD move · Shift run · Space jump'):
   drive?'WASD steer · C camera · F lights':
   drone?'Drag to orbit · WASD fly · Scroll to zoom':''
  if(tip.textContent!==hint)tip.textContent=hint
 }
}
