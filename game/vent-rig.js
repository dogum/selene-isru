// Frost in the exhaust makes an otherwise invisible gas release readable.
// A straight, expanding jet in vacuum. No wind, buoyancy or looping smoke.
import * as T from 'three'
import {weld} from './frontier.js'

function riser(){
 const group=new T.Group(),{strut,box,finish}=weld(group)
 const dark=0x333941,steel=0x8e9496,white=0xdad8c8,gold=0xdb7429
 const barrel=(y,h,r,c)=>strut(c,[0,y,0],[0,y+h,0],r,false,16)
 barrel(-.22,1.19,.099,steel)
 barrel(-.14,.26,.212,dark)
 barrel(.06,.095,.222,gold)
 barrel(.21,.56,.155,white)
 barrel(.34,.08,.161,dark)
 barrel(.59,.08,.161,dark)
 barrel(.81,.12,.213,steel)
 barrel(.92,.11,.154,dark)
 barrel(1.03,.034,.165,gold)
 for(const x of [-.28,.28]){
  strut(steel,[x,-.08,0],[x*.42,.52,0],.028)
  box(dark,[x,-.078,0],[.12,.11,.31])
 }
 strut(steel,[0,.17,0],[0,.17,.24],.046)
 box(gold,[0,.17,.245],[.23,.16,.052])
 finish()
 return group.children[0]
}

function exhaust(){
 const g=new T.BufferGeometry(),points=[],colors=[],idx=[]
 // Nested open shells with a bright core and a rapidly thinning edge.
 for(const [cone,strength] of [[.86,.14],[.49,.22],[.24,.33]]){
  for(const y of [0,.12,.38,.82,1.5,2.5,3.6]){
   const base=points.length/3
   for(let j=0;j<18;j++){
    const a=2*Math.PI*j/18,r=.111+y*cone*(.9+.1*Math.sin(7*a))
    points.push(r*Math.cos(a),y,r*Math.sin(a))
    colors.push(.68,.89,1,strength*(1-y/3.6)**2/(1+.57*y))
    if(y>0){
     const i=base+j,k=base+(j+1)%18
     idx.push(i-18,i,k,k,k-18,i-18)
    }
   }
  }
 }
 g.setAttribute('position',new T.Float32BufferAttribute(points,3))
 g.setAttribute('color',new T.Float32BufferAttribute(colors,4))
 g.setIndex(idx)
 return new T.Mesh(g,new T.MeshBasicMaterial({vertexColors:true,transparent:true,side:T.DoubleSide,
  forceSinglePass:true,depthWrite:false,blending:T.AdditiveBlending,toneMapped:false}))
}
export function reliefValves(layer,batch){
 let valve,jet
 const matrix=new T.Matrix4()
 return (items,t)=>{
  for(const {b,base,y,distance} of items){
   if(b.overflow?.vent===undefined||distance>135**2)continue
   if(!valve){
    const v=riser(),f=exhaust()
    valve=batch(layer,'O₂ relief mast',v.geometry,v.material,false)
    jet=batch(layer,'O₂ release',f.geometry,f.material,false)
   }
   const x=b.x,z=b.z,top=y+base.top-.035
   valve.push(matrix.makeRotationY(b.yaw||0).setPosition(x,top,z))
   const age=t-b.lastVent
   if(!b.overflow.vent||!(age>=0&&age<1.3))continue
   const pulse=(.97+.03*Math.sin(t*39))*Math.min(1,(1.3-age)/.8)
   jet.push(matrix.makeScale(.65+.35*pulse,pulse,.65+.35*pulse).setPosition(x,top+1.064,z))
  }
  valve?.finish()
  jet?.finish()
 }
}
