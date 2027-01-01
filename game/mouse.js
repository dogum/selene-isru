// Only the browser can put Boots into Looking. Remember the player's
// preference while UI owns the cursor, never infer capture from a request.
export function bootsMouse(canvas,available,turn,notify,doc=document,onEscape=()=>{}){
 let wanted=false,request=null,releasing=false,restoreQueued=false
 const captured=()=>doc.pointerLockElement===canvas
 const looking=()=>wanted&&available()&&captured()&&!releasing
 function paint(){
  doc.body.dataset.mouse=looking()?'looking':'pointing'
 }
 function release(){
  if(captured()&&!releasing){
   releasing=true
   doc.exitPointerLock()
  }
  paint()
 }
 function denied(token){
  if(!token||token!==request)return
  request=null
  if(wanted&&available()){
   wanted=false
   notify('Pointer free · Drag to turn or try Tab again')
  }
  paint()
 }
 function acquire(){
  if(!wanted||!available()||request||releasing||captured()||doc.hidden)return
  const token=request={}
  try{
   // Older browsers signal failure only via pointerlockerror.
   // A dialog can have restored focus to a corner button. Return keyboard
   // input to the same surface that is about to receive relative motion.
   canvas.focus?.({preventScroll:true})
   const result=canvas.requestPointerLock()
   result?.catch(()=>denied(token))
  }catch{denied(token)}
 }
 function sync(){
  if(!wanted||!available()){release();return}
  paint()
  // Closing a card can immediately open a dock or a placement. Wait until
  // that action has finished before deciding who needs the pointer.
  if(!restoreQueued){
   restoreQueued=true
   queueMicrotask(()=>{restoreQueued=false;acquire()})
  }
 }
 function point(){wanted=false;release()}
 function look(){
  if(!available())return
  wanted=true
  acquire()
 }
 doc.addEventListener?.('pointerlockchange',()=>{
  if(captured()){
   request=null
   if(!available()||!wanted)release()
   else paint()
  }else{
   // Esc and other browser-initiated exits are final. Never fight Esc or
   // request capture on the next frame just because a card used to be open.
   // Browsers may consume the Escape keypress in order to free the
   // mouse. Treat only an unsolicited, focused exit as the menu key.
   const escaped=!releasing&&wanted&&available()&&!doc.hidden&&doc.hasFocus?.()!==false
   if(!releasing)wanted=false
   releasing=false
   sync()
   if(escaped)onEscape()
  }
 })
 doc.addEventListener?.('pointerlockerror',()=>denied(request))
 doc.addEventListener?.('mousemove',e=>{
  if(looking())turn(e.movementX,e.movementY)
 })
 doc.addEventListener?.('visibilitychange',()=>{if(doc.hidden)point()})
 paint()
 return {sync,point,look,looking,captured,get preferred(){return wanted},
  key(e){
   if(e.key!=='Tab'||e.shiftKey||e.altKey||e.ctrlKey||e.metaKey||!available())return false
   e.preventDefault()
   if(!e.repeat)(wanted?point:look)()
   return true
  }
 }
}
