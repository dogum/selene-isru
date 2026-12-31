// ARGO 02. The landing reference is the level deck, not a fictitious flat pad.
// Times and cinematography are deterministic so the arrival can be resumed.
import * as T from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js'

const V=T.Vector3,pi=Math.PI,{cos,sin,max,min}=Math
const clamp=x=>min(1,max(0,x)),ease=x=>clamp(x)**2*(3-2*clamp(x))
export function makeArrival(scene,height,crew,{x:x0=30,z:z0=-23,pilot=false,party=2}={}){
 const y0=height(x0,z0)+.38,sign=pilot?-1:1
 const terrain=(x,z)=>height(sign*x+x0,sign*z+z0)-y0
 let seed=4809
 const rand=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296)
 const site=new T.Group(),ship=new T.Group(),lift=new T.Group()
 site.position.set(x0,y0,z0);scene.add(site);site.add(ship);ship.add(lift)
 site.name='South apron';ship.name='ARGO 02 • crew ferry'
 if(pilot){site.rotation.y=pi;site.name='First landing';ship.name='SELENE 01 • descent module'}
 const material=(color,metalness=.26,roughness=.55,opts={})=>new T.MeshStandardMaterial({color,metalness,roughness,...opts})
 const tile=material(0xe6e3db,.14),shade=material(0xafb2b3,.34),titanium=material(0x989ca4,.71,.36),carbon=material(0x1d2026,.36),rubber=material(0x08090a,.12,.9)
 const orange=material(0xe86a22,.15),foil=material(0xf1b458,.77,.41,{flatShading:true}),visor=material(0x19344c,.63,.11,{emissive:0x051021})
 const lamp=new T.MeshBasicMaterial({color:new T.Color(3,2.95,2.65)}),nav=new T.MeshBasicMaterial({color:0xf54c21})
 const batches=new Map()
 let target=ship,angle=0
 function put(g,m,x=0,y=0,z=0){
   g.translate(x,y,z)
   if(angle)g.rotateY(angle)
   if(!batches.has(target))batches.set(target,new Map())
   const map=batches.get(target)
   if(!map.has(m))map.set(m,[])
   map.get(m).push(g.index?g.toNonIndexed():g)
 }
 const box=(m,x,y,z,w,h,d,r=0)=>put(r?new RoundedBoxGeometry(w,h,d,1,r):new T.BoxGeometry(w,h,d),m,x,y,z)
 const cyl=(m,x,y,z,r,h,s=r,n=20,rot=0)=>put(new T.CylinderGeometry(r,s,h,n).rotateY(rot),m,x,y,z)
 function rod(m,a,b,r,n=8){
   const A=new V(...a),B=new V(...b),q=new T.Quaternion().setFromUnitVectors(new V(0,1,0),B.clone().sub(A).normalize())
   put(new T.CylinderGeometry(r,r,A.distanceTo(B),n).applyQuaternion(q),m,...A.lerp(B,.5))
 }
 const wire=(m,r,...pts)=>put(new T.TubeGeometry(new T.CatmullRomCurve3(pts.map(p=>new V(...p))),pts.length*3,r,6),m)
 function panel(x,y,z,size){
   const g=new T.SphereGeometry(1,20,14),p=g.attributes.position
   for(let i=0;i<p.count;i++){
     let tx=p.getX(i),ty=p.getY(i),tz=p.getZ(i)
     // Seam-safe shallow creases in the individual thermal blankets.
     const f=1+.021*sin(31*tx+55*ty+37*tz)+.013*cos(49*tx-9*ty+27*tz)
     p.setXYZ(i,tx*f,ty*f,tz*f)
   }
   put(g.scale(...size),foil,x,y,z)
 }
 const flange=(m,y,r,h,R=r)=>cyl(m,0,y,0,r,h,R,8,pi/8)
 function decal(text,x,y,z,w,h){
   if(typeof document==='undefined')return
   const c=document.createElement('canvas');c.width=768;c.height=148
   const ctx=c.getContext('2d')
   ctx.fillStyle='#202730';ctx.fillRect(0,0,768,148)
   ctx.fillStyle='#ed7228';ctx.fillRect(15,15,16,118)
   ctx.font='bold 110px Arial';ctx.fillStyle='#f6f5ef'
   ctx.translate(50,114);ctx.scale(690/ctx.measureText(text).width,1);ctx.fillText(text,0,0)
   const map=new T.CanvasTexture(c);map.colorSpace=T.SRGBColorSpace;map.anisotropy=4
   put(new T.PlaneGeometry(w,h),material(0xffffff,.15,.55,{map}),x,y,z)
 }
 // Thrust frame, interrupted annular decks, electronics and access bays.
 flange(carbon,2.09,2.22,.39,1.6);flange(titanium,2.34,2.64,.16)
 flange(carbon,3.1,2.4,1.41);flange(shade,3.92,2.82,.24)
 flange(carbon,4.12,2.6,.22);flange(tile,4.32,2.68,.22)
 flange(tile,5.72,2.47,2.64,2.6)
 flange(carbon,6.98,2.5,.12);flange(shade,7.23,1.98,.45,2.5)
 flange(tile,7.47,1.93,.08);flange(carbon,7.55,1.05,.1)
 for(let [y,r,m] of [[7.64,.81,titanium],[7.73,.93,carbon],[7.8,.94,tile],[7.86,.81,carbon],[7.93,.62,shade]])cyl(m,0,y,0,r,.094,r,40)
 for(let i=0;i<8;i++){
   angle=i*pi/4
   box(titanium,.97,5.62,2.26,.055,2.34,.074)
   box(carbon,0,4.56,2.391,1.93,.13,.073)
   if(i!==0){
     box(shade,0,5.45,2.36,1.83,1.42,.115,.047)
     box(tile,0,5.45,2.425,1.71,1.29,.05,.021)
     if(i%2===0){
       box(carbon,0,5.54,2.48,1.61,.42,.064)
       decal(i===4?'S E L E N E':pilot?'SELENE   01':'ARGO   02',0,5.54,2.52,1.56,.34)
       for(let j=0;j<5;j++)box(carbon,-.63+.14*j,5.02,2.453,.09,.117,.03)
     }else{
       for(let s of [-1,1]){
         box(carbon,s*.424,5.4,2.45,.73,1.03,.05)
         for(let j=0;j<9;j++)box(titanium,s*.424,4.945+j*.113,2.485,.69,.037,.07)
       }
     }
   }
   for(let s of [-1,1]){
     box(orange,s*.84,4.56,2.435,.17,.127,.027)
     for(let j=0;j<7;j++)rod(titanium,[s*.907,4.78+j*.33,2.33],[s*.907,4.78+j*.33,2.438],.022,6)
   }
   // Recessed pilot glass and navigation bars underneath the roof lip.
   if(i===0||i===1||i===7||i===4){
     box(carbon,0,6.58,2.3,1.895,.741,.24,.11)
     box(visor,0,6.58,2.42,1.727,.564,.095,.075)
     box(titanium,0,6.58,2.461,.063,.6,.067)
     box(carbon,0,6.942,2.47,1.887,.065,.341)
     box(lamp,0,6.866,2.481,.504,.031,.049)
   }else{
     box(tile,0,6.58,2.339,1.837,.65,.098,.04)
     box(orange,0,6.57,2.402,1.7,.176,.028)
   }
   if(i%2===1){
     // Cold gas attitude control cluster and shrouded main oleo assembly.
     box(carbon,0,6.86,2.58,.65,.51,.56,.077)
     for(let k of [-1,1]){
       const bell=new T.CylinderGeometry(.146,.068,.31,12)
       put(bell.rotateZ(k*pi/2),titanium,-k*.448,6.88,2.61)
       rod(rubber,[-k*.604,6.88,2.61],[-k*.614,6.88,2.61],.121,12)
       cyl(titanium,0,6.86+k*.377,2.6,k<0?.072:.143,.3,k<0?.143:.072,12)
       cyl(rubber,0,6.86+k*.531,2.6,.121,.012,.121,12)
     }
     box(tile,0,6.86,2.87,.527,.421,.064)
     box(nav,0,6.86,2.914,.18,.115,.071)
     box(carbon,0,3.04,2.19,1.78,1.36,.48)
     box(titanium,0,3.08,2.43,1.625,1.28,.17)
     box(orange,0,3.59,2.54,1.49,.155,.068)
     const F=4.94,ph=terrain(sin(angle)*F,cos(angle)*F)
     const leg=[0,ph+.236,F],hinge=[0,3.55,2.81]
     cyl(carbon,0,ph+.035,F,.556,.14,.619)
     cyl(titanium,0,ph+.123,F,.378,.1,.575)
     cyl(foil,0,ph+.231,F,.166,.14,.394)
     rod(titanium,leg,hinge,.119,14)
     const at=u=>[0,leg[1]*(1-u)+hinge[1]*u,F*(1-u)+2.81*u]
     rod(foil,at(.303),at(.89),.214,16)
     for(let j=0;j<7;j++)rod(j===0||j===6?carbon:titanium,at(.29+j*.099),at(.321+j*.099),.224,16)
     rod(titanium,[-.43,3.55,2.81],[.43,3.55,2.81],.221,14)
     for(let k of [-1,1]){
       box(carbon,.32*k,3.53,2.59,.116,.398,.58)
       const lower=[k*.137,at(.23)[1],at(.23)[2]]
       rod(titanium,[k*1.41,2.44,2.19],lower,.061)
       rod(shade,[k*.905,2.44,2.17],lower,.047)
       rod(carbon,[k*.78,2.39,2.21],[k*.14,2.5,3.45],.073)
       box(lamp,k*.68,2.76,2.547,.182,.147,.064)
     }
     wire(carbon,.042,[.12,3.8,2.61],[.253,3.41,3],[.238,2.231,at(.57)[2]+.14],[.123,leg[1]+.44,F-.172],[.19,leg[1],F])
   }else{
     panel(0,3.119,2.371,[1.11,.718,.821])
     for(let s of [-1,1]){
       const x=.51*s
       wire(titanium,.056,[x,2.38,2.29],[x,2.59,2.938],[x,3.13,3.126],[x,3.65,2.927],[x,3.813,2.3])
       rod(carbon,[.983*s,2.38,2.332],[.985*s,3.85,2.391],.06)
     }
     // Four individual vacuum bells with skirt ribs and plumbing.
     for(let [y,r,h,s,m] of [[2.12,.36,.44,.252,titanium],[1.916,.276,.12,.251,foil],[1.684,.242,.39,.422,carbon],[1.317,.417,.36,.514,carbon],[1.12,.532,.062,.532,titanium],[1.079,.497,.025,.497,rubber]])cyl(m,0,y,1.58,r,h,s,24)
     for(let j=0;j<4;j++)cyl(titanium,0,1.705-j*.152,1.58,.35+j*.046,.023,.35+j*.046,24)
     wire(titanium,.036,[.54,2.35,1.31],[.288,2.191,1.48],[.327,1.811,1.559],[.45,1.31,1.69])
   }
 }
 angle=0
 // Airlock and tracked lift. Its platform is 110 mm thick.
 box(carbon,0,5.311,2.463,1.49,1.941,.34,.124)
 box(shade,0,5.32,2.632,1.277,1.841,.135,.066)
 box(tile,0,5.32,2.707,1.13,1.722,.097,.072)
 for(let [r,z,m] of [[.314,2.79,titanium],[.258,2.819,rubber],[.205,2.854,visor]])rod(m,[0,5.627,z-.047],[0,5.627,z],r,32)
 box(lamp,0,6.247,2.736,.851,.079,.065)
 decal(pilot?'EVA   01':'CREW   02',0,5.054,2.759,.79,.171)
 for(let k of [-1,1]){
   box(carbon,k*1.027,2.484,3.261,.11,3.86,.21)
   rod(titanium,[k*.94,3.839,2.39],[k*1.027,3.839,3.261],.082)
   box(orange,k*1.027,4.474,3.26,.131,.316,.273)
   rod(titanium,[k*1.027,.356,3.274],[k*1.027,4.52,3.274],.042)
 }
 // Roof-mounted HGA, feedhorn and twin ranging antennas.
 cyl(titanium,1.32,7.77,.362,.071,.89)
 const pole=new V(1.32,8.176,.362)
 const q=new T.Quaternion().setFromUnitVectors(new V(0,1,0),new V(-.59,.55,.63).normalize())
 for(let j=0;j<2;j++){
   const profile=[]
   for(let k=0;k<=10;k++){let r=.709*k/10;profile.push(new T.Vector2(r,r*r*.43-j*.062))}
   put(new T.LatheGeometry(j?profile:profile.reverse(),30).applyQuaternion(q),j?carbon:tile,...pole)
 }
 const focus=new V(0,.611,0).applyQuaternion(q).add(pole)
 for(let i=0;i<3;i++)rod(titanium,[...new V(.68*sin(i*2*pi/3),.192,.68*cos(i*2*pi/3)).applyQuaternion(q).add(pole)],[...focus],.014)
 put(new T.SphereGeometry(.063,8,6),carbon,...focus)
 for(let k of [-1,1]){
   cyl(carbon,-1.468,7.65,k*.694,.101,.42)
   cyl(titanium,-1.468,8.114,k*.694,.024,.822)
   cyl(nav,-1.468,8.53,k*.694,.052,.131)
 }
 // Individual ladder geometry follows the pilot's actual footprint. The
 // lower rail may telescope a few centimetres when the pads settle.
 const ladder={top:4.408,z:4.31,zEnd:4.79,bottom:terrain(0,4.79)}
 if(pilot){
   const {top,z,zEnd,bottom}=ladder
   const n=ladder.count=Math.max(8,Math.round((top-bottom)/.315))
   for(let k of [-1,1]){
     const x=.346*k,foot=terrain(x,zEnd)
     rod(titanium,[x,foot,zEnd],[x,top,z],.041)
     rod(rubber,[x,foot-.045,zEnd],[x,foot+.072,zEnd],.083)
     rod(orange,[x,top,z],[x,top+.93,z],.035)
     rod(orange,[x,top+.93,z],[.917*k,top+1.01,4.135],.034)
     rod(titanium,[x,top-.08,z],[x,top-.08,3.95],.049)
     rod(titanium,[x,top-1.72,z+.176],[1.025*k,top-1.99,3.255],.036)
     rod(lamp,[x,top+.72,z],[x,top+.81,z],.037)
   }
   for(let j=0;j<n;j++){
     const y=top+(bottom-top)*j/n,w=z+(zEnd-z)*j/n
     box(j%4?titanium:orange,0,y-.028,w,.689,.054,.121)
     for(let k of [-1,1])box(carbon,k*.178,y+.003,w,.226,.014,.085)
   }
 }
 target=lift
 box(carbon,0,-.051,3.49,1.983,.112,1.536)
 for(let j=0;j<13;j++)box(titanium,0,.004,2.815+.111*j,1.873,.021,.069)
 for(let k of [-1,1]){
   box(orange,.927*k,-.007,3.49,.095,.068,1.56)
   for(let dz of [2.84,4.135])cyl(titanium,.918*k,.48,dz,.033,1.02)
   for(let y of [.555,1.01])rod(orange,[.918*k,y,2.84],[.918*k,y,4.135],.033)
   box(carbon,k*.988,.248,3.251,.167,.76,.326,.034)
   box(lamp,k*.925,-.056,4.27,.102,.052,.037)
 }
 for(let [parent,groups] of batches)for(let [m,gs] of groups){
   const mesh=new T.Mesh(mergeGeometries(gs),m)
   mesh.castShadow=mesh.receiveShadow=true;parent.add(mesh)
   for(let g of gs)g.dispose()
 }
 batches.clear()
 // Vacuum exhaust. Only the luminous core is visible. No smoke column.
 const flare=new T.MeshBasicMaterial({color:0xaaccff,transparent:true,depthWrite:false,blending:T.AdditiveBlending,side:T.DoubleSide})
 const jets=new T.Group();ship.add(jets)
 for(let i=0;i<4;i++){
   const a=pi*i/2,j=new T.Group();j.position.set(1.58*sin(a),1.074,1.58*cos(a))
   for(let k=0;k<4;k++){
     const h=.35+k*.285
     const p=new T.Mesh(new T.CylinderGeometry(.428-k*.063,.13+k*.133,h,18,1,true),flare)
     p.position.y=-h/2;j.add(p)
   }
   jets.add(j)
 }
 // Regolith grains follow low, ballistic trajectories at lunar g. Emission
 // stops at cut-off. Particles that have fallen below grade are occluded.
 const count=3100,particles=new T.BufferGeometry(),pos=new T.BufferAttribute(new Float32Array(count*3),3)
 const dust=new T.Points(particles,new T.PointsMaterial({color:0xc9bba7,transparent:true,size:.039,depthWrite:false}))
 particles.setAttribute('position',pos);dust.frustumCulled=false;site.add(dust)
 const grains=Array.from({length:count},()=>{const a=rand()*2*pi
   const r=1.48+rand(),h=terrain(r*sin(a),r*cos(a))
   return [r,h,sin(a),cos(a),4+rand()*18,.35+rand()*.841,2*rand()]})
 function eject(t){
   dust.visible=t>8.3&&t<16
   if(!dust.visible)return
   dust.material.opacity=.6*ease((t-8.3)/4)*ease((16-t)*.74)
   for(let i=0;i<count;i++){
     const [r,y,dx,dz,v,w,phase]=grains[i]
     const age=(min(t,14)+phase)%2+max(t-14,0),dist=r+age*v
     pos.setXYZ(i,dist*dx,age<2?y+w*age-.81*age*age+.05:-10,dist*dz)
   }
   pos.needsUpdate=true
 }
 // Terrain-conforming footprint under the descending vehicle.
 const stampG=new T.PlaneGeometry(13,13,30,30).rotateX(-pi/2),co=stampG.attributes.position
 let alpha=new Uint8Array(64*64*4)
 for(let i=0;i<4096;i++){
   const r=Math.hypot(i%64-31.5,(i>>6)-31.5)/31.5
   alpha.set([5,7,12,Math.round(255*ease(1-r))],4*i)
 }
 const tex=new T.DataTexture(alpha,64,64);tex.magFilter=T.LinearFilter;tex.needsUpdate=true
 for(let i=0;i<co.count;i++)co.setY(i,terrain(co.getX(i),co.getZ(i))+.056)
 const ao=new T.Mesh(stampG,new T.MeshBasicMaterial({map:tex,transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2}))
 site.add(ao)
 // Preserve articulated joints for the two exit walks. Each pose uses the
 // baked suit's local -X forward axis. Post-walk meshes share GPU buffers.
 const walkers=(pilot?[]:party===3?[-1,0,1]:[-1,1]).map(side=>{
   const body=crew.suit.clone(),joints=body.children.filter(x=>x.isGroup)
   site.add(body)
   return {body,side,joints}
 })
 function moveCrew(t,now){
   for(let {body,joints,side} of walkers){
     body.visible=t>=16.45
     if(!body.visible)continue
     const [pack,head,left,armL,right,armR]=joints
     const u=clamp((t-20.4-(side>0?.55:0))/4.91)
     const walk=u<.5?2*u*u:1-2*(1-u)**2
     const x=side*((party===3?.615:.423)+.67*walk),z=3.525+3.737*walk
     const stride=walk*10*pi,amp=ease(u*6)*ease((1-u)*6),swing=sin(stride)*amp
     const floor=lift.position.y+.021
     body.position.set(x,floor+(terrain(x,z)-floor)*ease((z-4.077)/.489)+.167+.062*Math.abs(swing),z)
     body.rotation.set(0,pi/2-side*(.137+.31*ease((u-.83)*6)),0)
     if(head)head.rotation.y=.27*sin(now*1.41+side)
     for(let [k,leg,arm] of [[1,left,armL],[-1,right,armR]]){
       if(leg){
         leg.rotation.z=k*swing*.48-.076*amp
         const shin=leg.children.find(o=>o.isGroup)
         if(shin)shin.rotation.z=max(0,-k*cos(stride))*.58*amp
       }
       if(arm){
         const greet=side===-1&&k===-1?ease((t-24.15)*1.83)*(1-ease((t-25.25)*1.43)):0
         arm.rotation.z=-.118-k*swing*.32-greet*1.78
         arm.rotation.x=-k*.119
         const fore=arm.children.find(o=>o.isGroup)
         if(fore)fore.rotation.z=-.46-.42*greet+.16*greet*sin(now*3)
       }
     }
   }
 }
 // After the walk, consolidate rigid joints to avoid keeping both complete
 // skeletons live in every orbit view. Replaying the film restores them.
 let settled=null
 function restingPose(){
   if(settled)return settled
   const byMaterial=new Map()
   for(let {body} of walkers){
     body.updateWorldMatrix(true,true)
     body.traverse(obj=>{
       if(!obj.isMesh)return
       const g=obj.geometry.clone()
       // Quantized signed-byte normals need expansion before rotation.
       const n=g.attributes.normal
       if(n.normalized){
         const expanded=new Float32Array(n.count*3)
         for(let i=0;i<n.count;i++)new V().fromBufferAttribute(n,i).toArray(expanded,i*3)
         g.setAttribute('normal',new T.BufferAttribute(expanded,3))
       }
       g.applyMatrix4(new T.Matrix4().copy(site.matrixWorld).invert().multiply(obj.matrixWorld))
       if(!byMaterial.has(obj.material))byMaterial.set(obj.material,[])
       byMaterial.get(obj.material).push(g)
     })
   }
   settled=new T.Group();site.add(settled)
   for(let [mat,gs] of byMaterial){
     const mesh=new T.Mesh(mergeGeometries(gs),mat)
     mesh.castShadow=mesh.receiveShadow=true
     settled.add(mesh);for(let g of gs)g.dispose()
   }
   return settled
 }
 function update(t,now=t){
   site.visible=t>=0
   if(!site.visible)return
   const remaining=max(14-t,0)
   // Gentle final sink after braking on an oblique approach.
   const altitude=.013*remaining**3+.106*remaining**2+.23*remaining
   ship.position.set(.057*remaining**2,altitude,-.138*remaining**2)
   ship.rotation.z=-.066*ease(remaining/9)
   ship.rotation.x=-.113*ease(remaining/9)
   jets.visible=t<14
   if(jets.visible){
     flare.opacity=.205+.047*sin(t*93)
     for(let child of jets.children)child.scale.y=1.02+.085*cos(t*39)+min(1,altitude*.16)
   }
   nav.color.setHex((now*1.32)%1<.18?0xff7451:0x8a1411)
   ao.material.opacity=.88/(1+altitude)
   lift.position.y=pilot?4.408:4.408+(terrain(0,4.12)+.136-4.408)*ease((t-16.5)/3.87)
   eject(t)
   if(pilot)return
   if(party===3){if(t<26)moveCrew(t,now);return}
   if(t<26){
     if(settled)settled.visible=false
     moveCrew(t,now)
   }else{
     if(!settled)moveCrew(26,26)
     restingPose().visible=true
     for(let {body} of walkers)body.visible=false
   }
 }
 // Five shots. The edit after touchdown compresses hatch and suit checks.
 function shot(camera,t){
   const p=ship.position,aspect=camera.aspect
   function frame(x,y,z,a,b,c,fov){
     let aim=new V(a,b,c),eye=new V(x,y,z)
     if(aspect<1.25)eye.lerp(aim,1-Math.min(2.3,1.25/aspect))
     camera.position.set(x0+eye.x,y0+max(eye.y,terrain(eye.x,eye.z)+.68),z0+eye.z)
     camera.lookAt(x0+a,y0+b,z0+c)
     camera.fov=fov;camera.updateProjectionMatrix();camera.updateMatrixWorld()
   }
   if(t<5){
     let u=ease(t/5)
     frame(p.x-8-u*4,p.y+1+u*3,p.z+21-7*u,p.x,p.y+3.66,p.z,36+u*6)
   }else if(t<9.4){
     let u=(t-5)/4.4
     frame(p.x-10+u*4,p.y+13,p.z-7-7*u,p.x,p.y+3,p.z+.6,46)
   }else if(t<16.45){
     let u=(t-9.4)/7.05
     frame(-11+4*u,.96+u*.31,15-2*u,p.x,p.y+3.75,p.z,42)
   }else if(t<21.4){
     let u=(t-16.45)/4.95
     frame(-3.77+u*1.68,1.8,8.15+u*.71,0,lift.position.y+.93,3.56,41)
   }else{
     let u=ease((t-21.4)/4.6)
     frame(-2-3.1*u,1.11+u*.83,10.37+8.18*u,0,1.25+u*1.97,4.571+u*.884,42+6*u)
   }
 }
 function reset(){update(-1,0)}
 reset()
 return {update,shot,reset,site,ship,lift,walkers,ladder}
}
