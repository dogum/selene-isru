// A pair of low beams per moving truck. Project onto surveyed soil at
// metre intervals. Only tyre ejecta scatter light above the road in vacuum.
import * as T from 'three'
const {sin,cos,abs,min}=Math
export function runningLights(world){
 const {scene,height,camera}=world
 const points=new T.BufferGeometry(),road=new T.BufferGeometry()
 const N=640,rows=11
 const position=new T.Float32BufferAttribute(new Float32Array(N*3),3)
 const tint=new T.Float32BufferAttribute(new Float32Array(N*3),3)
 points.setAttribute('position',position);points.setAttribute('color',tint)
 const dust=new T.Points(points,new T.PointsMaterial({size:.036,vertexColors:true,blending:T.AdditiveBlending,transparent:true,depthWrite:false}))
 dust.name='Sunlit fines • tyre contact';dust.frustumCulled=false
 const xyz=new T.Float32BufferAttribute(new Float32Array(4*2*rows*3*3),3)
 const rgb=new T.Float32BufferAttribute(new Float32Array(xyz.count*3),3)
 const faces=[]
 for(let beam=0;beam<8;beam++)for(let j=0;j<rows-1;j++)for(let k=0;k<2;k++){
  const n=(beam*rows+j)*3+k
  faces.push(n,n+1,n+3,n+3,n+1,n+4)
 }
 road.setAttribute('position',xyz);road.setAttribute('color',rgb);road.setIndex(faces)
 const ribbons=new T.Mesh(road,new T.MeshBasicMaterial({vertexColors:true,blending:T.AdditiveBlending,depthWrite:false,transparent:true,side:T.DoubleSide,toneMapped:false}))
 ribbons.material.forceSinglePass=true;ribbons.name='Running lights • road';ribbons.frustumCulled=false
 scene.add(dust,ribbons)
 let p=0,u=0
 function finish(){
  dust.visible=p>0;ribbons.visible=u>0
  if(p){points.setDrawRange(0,p);position.needsUpdate=tint.needsUpdate=true}
  if(u){road.setDrawRange(0,u/(rows*3)*(rows-1)*12);xyz.needsUpdate=rgb.needsUpdate=true}
  p=0;u=0
 }
 function truck(v,rig,t,beam,night){
  const {x,z,yaw,speed}=v
  const d=(camera.position.x-x)**2+(camera.position.z-z)**2
  if(d>105**2||!Number.isFinite(speed+yaw))return
  const c=cos(yaw),s=sin(yaw),g=rig.width*.34,forward=rig.nose[0]
  for(const side of [-1,1]){
   if(beam&&u+rows*3<=xyz.count){
    for(let j=0;j<rows;j++)for(let k=-1;k<=1;k++){
     const a=forward+.75+j*1.28,b=g*side+k*(.55+.32*j)
     const X=x+c*a+s*b,Z=z-s*a+c*b
     const f=k||j===0?0:.18*(1-j/(rows-1))**2
     xyz.setXYZ(u,X,height(X,Z)+.047,Z)
     rgb.setXYZ(u++,f*.55,f*.83,f)
    }
   }
   if(d>58**2||abs(speed)<.45)continue
   const n=world.ultra?80:world.soft?16:36
   for(let i=0;i<n&&p<N;i++){
    const phase=(t*1.56+.618034*i+side*.23+1)%1
    const exit=Math.sin(79*i+1.2)
    const a=(i%2?1:-1)*rig.length*.307-speed*phase*.72
    const b=g*side*(1+.28*phase)+.19*exit
    const X=x+c*a+s*b,Z=z-s*a+c*b
    const rise=.5*1.62*(1/1.56)**2*phase*(1-phase)*(1+.63*exit)
    const f=(night?beam?.76:.14:.55)*min(abs(speed)/3,1)*(1-phase)
    position.setXYZ(p,X,height(X,Z)+.038+rise,Z)
    tint.setXYZ(p++,f*.82,f*.93,f)
   }
  }
 }
 dust.visible=ribbons.visible=false
 return {truck,finish}
}
