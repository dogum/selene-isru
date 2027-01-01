// Ice nucleates at couplings and service seams before climbing across the
// jacket. This is a view of the thermal model, with no second timer to drift
// on pause, replay, a change of camera or a move between detail levels.
import * as T from 'three'
import {ports} from './flow.js'
import {wear} from './winter.js'
import {catalogue} from './layout.js'
import {weld} from './frontier.js'

const clamp=x=>Math.max(0,Math.min(1,x))
const chill=b=>clamp(b.chill??(b.frozen?1:0))
const eligible=new Set(['water','tank','pipe','thermal','plant','refinery','fuelTank','warehouse',
 'drill','press','smelter','assembly','bench','well','miner','greenhouse','rack','cell','battery'])
function stream(n){
 return ()=>((n=Math.imul(n,1664525)+1013904223>>>0)/4294967296)
}
// One seamless tile per renderer. Channels hold crystal nuclei, facets,
// brush marks and grain. All mips come from this same repeatable pattern.
let tile
function surfaceTile(){
 if(tile)return tile
 const n=256,data=new Uint8Array(n*n*4),r=stream(8921)
 const sites=Array.from({length:256},()=>[.18+.64*r(),.18+.64*r(),r()])
 for(let y=0;y<n;y++)for(let x=0;x<n;x++){
  const u=x/16,v=y/16,ix=u|0,iy=v|0
  let nearest=2,next=2,shade=0
  for(let j=iy-1;j<=iy+1;j++)for(let i=ix-1;i<=ix+1;i++){
   const point=sites[(i&15)+16*(j&15)]
   const d=(i+point[0]-u)**2+(j+point[1]-v)**2
   if(d<nearest){next=nearest;nearest=d;shade=point[2]}
   else if(d<next)next=d
  }
  const k=(y*n+x)*4
  data[k]=255*clamp(.16+.51*shade+.33*nearest)
  data[k+1]=255*clamp(.11+.59*shade+.50*clamp(1-(next-nearest)*12))
  data[k+3]=r()*256
 }
 for(let i=0;i<450;i++){
  const x=r()*256,y=r()*256,length=3+r()**2*31,slope=r()*.61-.30,strength=80+r()*174
  for(let j=0;j<length;j++){
   if(r()<.15)continue
   const off=4*(((x+j)&255)+n*((y+j*slope)&255))+2
   data[off]=Math.max(data[off],strength*Math.sin(j/length*Math.PI))
  }
 }
 tile=new T.DataTexture(data,n,n)
 tile.wrapS=tile.wrapT=T.RepeatWrapping
 tile.generateMipmaps=true;tile.magFilter=T.LinearFilter;tile.minFilter=T.LinearMipmapLinearFilter
 tile.needsUpdate=true
 return tile
}
const uniforms=`
 varying vec3 vFitting;
 uniform vec4 skidDatum;
 uniform vec4 skidWear;
 uniform float skidHeat;
 uniform vec2 readingFace;
 uniform sampler2D skidFinish;
`
const surface=`
 // Two oblique projections eliminate pole pinching on vessel caps.
 vec2 uv1=vFitting.xy+vec2(.57,-.79)*vFitting.z;
 vec2 uv2=vFitting.zy+vec2(-.68,.38)*vFitting.x;
 vec4 patina=texture2D(skidFinish,.64*uv1+vec2(skidWear.z,.0));
 vec4 crystal=texture2D(skidFinish,1.32*uv2+vec2(0.,skidWear.z));
 float grain=(patina.a+crystal.a)-1.;
 float brush=smoothstep(.22,.64,patina.b+.28*crystal.b)*(.25+.61*skidWear.y);
 float grit=1.-smoothstep(.05,.89,vFitting.y+.11*grain);
 diffuseColor.rgb*=1.+grain*.105-.12*grit;
 diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.21,.20,.19),grit*.27);
 diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.32,.34,.36),brush);
 metalnessFactor=mix(metalnessFactor,.66,brush);
 roughnessFactor=clamp(roughnessFactor+.082*grain+.08*grit-.18*brush,.14,1.);
 // Progressive hoarfrost. Amber colour bands and seals read through
 // narrow clearances beyond the leading edge, even in complete shadow.
 float face=patina.g*.42+crystal.g*.58;
 float altitude=clamp(vFitting.y*skidDatum.w,0.,1.);
 float seed=.37*patina.r+.28*crystal.r+.35*texture2D(skidFinish,uv1*.155).r;
 float band=smoothstep(.0,.40,abs(vFitting.y-.74));
 float threshold=.04+.52*altitude+.12*band+.47*seed+.075*grain;
 float rime=smoothstep(threshold-.09,threshold+.08,skidWear.x);
 float fleck=smoothstep(.74,.91,face+grain*.14);
 // Porous ceramic insulation takes ice first. Leave gaps across
 // graphite seals, coloured pressure stripes and the recessed meters.
 float coating=smoothstep(.028,.42,min(min(diffuseColor.r,diffuseColor.g),diffuseColor.b));
 // The pump dials and nameplates stand just proud of the tanks.
 float plane=dot(vFitting.xz,readingFace);
 float meter=smoothstep(.479,.508,plane)*(1.-smoothstep(.599,.66,plane));
 // Quilted gold foil fits around the working section, leaving the
 // instruments and caps clear. Facets wrinkle between welded seams.
 if(skidWear.w>0.){
  float wrap=coating*(1.-meter)*(1.-smoothstep(.225,.241,abs(altitude-.46)));
  vec2 uv=vec2(vFitting.x+.79*vFitting.z,vFitting.y);
  vec2 seam=abs(fract(vec2(uv.x+uv.y,uv.y-uv.x)*3.15)-.5);
  float welt=smoothstep(.415,.483,max(seam.x,seam.y));
  vec3 foil=mix(vec3(.27,.106,.026),vec3(1.,.70,.239),face+.14*grain);
  foil=mix(foil,vec3(.137,.066,.014),.64*welt);
  diffuseColor.rgb=mix(diffuseColor.rgb,foil,wrap);
  metalnessFactor=mix(metalnessFactor,.53,wrap);
  roughnessFactor=mix(roughnessFactor,.51-.24*face,wrap);
 }
 float cover=rime*(.12+.77*coating*(1.-.68*meter)+.11*fleck);
 vec3 frost=mix(vec3(.029,.114,.229),vec3(.49,.748,.93),smoothstep(.15,.91,face))+.18*fleck;
 diffuseColor.rgb=mix(diffuseColor.rgb,frost,cover);
 roughnessFactor=mix(roughnessFactor,.84-.45*face,cover);
 metalnessFactor*=1.-.94*cover;
 totalEmissiveRadiance+=cover*(mix(vec3(.019,.053,.11),vec3(.112,.204,.29),face)+.07*fleck);
 // Two narrow ribbons darken to copper as power falls. Drive this from
 // actual dispatched heat, so a tripped breaker takes the glint away.
 if(skidHeat>0.){
  float gap=abs(abs(altitude-.302)-.017);
  float strip=1.-smoothstep(.005,.005+max(fwidth(gap),.002),gap);
  float warmth=1.-smoothstep(.0,.11,gap);
  totalEmissiveRadiance+=skidHeat*(strip+.15*warmth)*vec3(1.55,.361,.034);
 }
`
function finish(shader,state,datum,heat,panel){
 shader.uniforms.readingFace={value:panel}
 shader.uniforms.skidHeat=heat
 shader.uniforms.skidDatum={value:datum}
 shader.uniforms.skidWear={value:state}
 shader.uniforms.skidFinish={value:surfaceTile()}
 shader.vertexShader='varying vec3 vFitting;\nuniform vec4 skidDatum;\n'+shader.vertexShader.replace(
  '#include <project_vertex>','#include <project_vertex>\nvFitting=(modelMatrix*vec4(transformed,1.)).xyz-skidDatum.xyz;')
 shader.fragmentShader=uniforms+shader.fragmentShader.replace('#include <metalnessmap_fragment>','#include <metalnessmap_fragment>\n'+surface)
}
// Only the materials vary. Duplicate rigs continue sharing immutable mesh
// buffers. Moving from a cold machine to a warm one rebinds all uniforms.
export function finishMachine(root,kind,top){
 if(!eligible.has(kind))return
 const materials=new Map(),state=new T.Vector4(),datum=new T.Vector4(),heat={value:0},panel=new T.Vector2()
 root.traverse(m=>{
  if(!m.isMesh||m.isInstancedMesh||!m.material?.isMeshStandardMaterial||m.material.transparent||
    m.material.map||m.material.emissive.getHex()||m.material.alphaTest)return
  const old=m.material
  if(!materials.has(old)){
   const mat=old.clone()
   mat.onBeforeCompile=shader=>finish(shader,state,datum,heat,panel)
   materials.set(old,mat)
  }
  m.material=materials.get(old)
 })
 return b=>{
  datum.set(root.position.x,root.position.y,root.position.z,1/Math.max(.6,top))
  state.set(chill(b),clamp(wear(b)),((b.x*17+b.z*23)%137)/137,Number(!!b.jacket))
  heat.value=b.off?0:clamp(b.tracing||0)
  if(kind==='water')panel.set(Math.sin(root.rotation.y),Math.cos(root.rotation.y))
 }
}

function iceCluster(){
 // Faceted growth along the collar, with short plates normal to the
 // metal. No long dripping icicles in vacuum.
 const r=stream(1687),points=[],values=[],c=new T.Color(),white=new T.Color(0xd0edff),v=new T.Vector3()
 const base=new T.OctahedronGeometry(1).attributes.position
 for(let i=0;i<48;i++){
  const arc=(i%24+r()*.67)*Math.PI/12,x=(i<24?1:-1)*(.068+r()*.146)
  const radius=.165+r()*.079
  const size=.059+.08*r(),depth=1.25+r()*.52
  const q=new T.Quaternion().setFromEuler(new T.Euler(arc+.53*r()-.265,r(),r()-.5))
  for(let j=0;j<base.count;j++){
   if(!(j%3))c.setRGB(.056,.272,.516).lerp(white,r()**2)
   v.fromBufferAttribute(base,j)
   v.x*=size*1.61;v.y*=size*depth;v.z*=size*.84
   v.applyQuaternion(q)
   points.push(v.x+x,v.y+radius*Math.cos(arc),v.z+radius*Math.sin(arc))
   values.push(c.r,c.g,c.b)
  }
 }
 const g=new T.BufferGeometry()
 g.setAttribute('position',new T.Float32BufferAttribute(points,3))
 g.setAttribute('color',new T.Float32BufferAttribute(values,3))
 g.computeVertexNormals()
 return g
}
function serviceKit(){
 const root=new T.Group(),{box:B,strut:S,finish}=weld(root)
 const anodised=0x303741,pad=0x13171c,steel=0xced2cf,gold=0xf49725
 // A folded-back EVA case with a polished socket set and a wired meter.
 B(anodised,[0,.051,0],[.49,.104,.328])
 B(gold,[0,.086,0],[.498,.05,.335])
 B(pad,[0,.112,0],[.46,.026,.293])
 B(anodised,[0,.201,-.225],[.497,.25,.045],[-.57,0,0])
 for(let i=-1;i<=1;i++)B(0x51606c,[.141*i,.213,-.214],[.112,.154,.023],[-.57,0,0])
 for(let i=0;i<5;i++){
  const x=.018+i*.042
  S(steel,[x,.126,-.082],[x,.161,-.082],.012+i*.001,false,6)
  S(pad,[x,.16,-.082],[x,.163,-.082],.008,false,6)
 }
 B(gold,[-.128,.146,-.02],[.116,.051,.186],[0,.18,0])
 B(0x6af4ef,[-.12,.173,-.053],[.078,.009,.056],[0,.18,0])
 S(steel,[-.024,.136,.101],[.192,.136,.029],.013)
 S(0xd65a28,[.094,.136,.062],[.202,.136,.025],.022)
 for(const s of [-1,1]){
  S(steel,[-.016,.136,.101],[-.064,.136,.11+s*.027],.013)
  B(steel,[s*.146,.089,.174],[.035,.065,.012])
 }
 finish()
 return root.children[0]
}
function coupling(){
 // Centre these collars on the exact piping endpoints. A stand carries
 // the exposed service flange even with the pipe disconnected.
 const root=new T.Group(),{strut:S,box:B,finish}=weld(root)
 B(0x343a41,[-.118,-.38,0],[.139,.765,.173])
 B(0x606975,[-.118,-.736,0],[.273,.105,.366])
 S(0x323945,[-.796,0,0],[.094,0,0],.127,false,12)
 S(0x95a2ab,[-.179,0,0],[.046,0,0],.198,false,12)
 S(0x146580,[-.121,0,0],[-.048,0,0],.206,false,12)
 S(0x19212b,[.078,0,0],[.106,0,0],.094,false,12)
 finish()
 return root.children[0]
}
function tracerGeometry(){
 const root=new T.Group(),w=weld(root)
 for(const x of [-.18,.053]){
  w.add(new T.CylinderGeometry(.218,.218,.054,12,1,true),0xffffff,[x,0,0],[0,0,Math.PI/2])
 }
 w.finish()
 return root.children[0].geometry
}
export function serviceProps(layer,batch,height){
 const pose=new T.Matrix4(),front=new T.Matrix4(),color=new T.Color(),p=new T.Vector3()
 let kits,ice,traces,couplers
 const fittings=item=>{
  if(item.fittings)return item.fittings
  const {b}=item
  const fittings=ports(b).filter(p=>p.mode==='pipe').map(({x,z,rise,side})=>{
   const m=new T.Matrix4().makeRotationY((b.yaw||0)+(side==='in'?Math.PI:0))
   return m.setPosition(x,height(x,z)+rise,z)
  })
  item.fittings=fittings
  return fittings
 }
 return (near,o)=>{
  for(const item of near){
   const {b,full}=item
   if(!full)continue
   if(eligible.has(b.kind))for(const port of fittings(item)){
    if(!couplers){
     const m=coupling()
     couplers=batch(layer,'Frost • service couplings',m.geometry,m.material,false)
    }
    couplers.push(port)
   }
   if(b.chill>.34||b.frozen||b.tracing>0){
    const scale=clamp((chill(b)-.34)/.66)
    const width=b.frozen?.9+.22*scale:.19+.69*scale
    const hot=b.off?0:clamp(b.tracing||0)
    if(width>.19){
     ice??=batch(layer,'Frost • joint crystals',iceCluster(),new T.MeshStandardMaterial({
      vertexColors:true,roughness:.39,metalness:.085,emissive:0x396585,flatShading:true
     }),false)
     for(const port of fittings(item)){
      pose.makeScale(width,.56+.55*width,.56+.55*width).premultiply(port)
      ice.push(pose)
     }
     // Filters, pressure relief fittings and the service outlet on the
     // water skid. Transform from factory space, including deck grading.
     if(b.kind==='water'){
      const m=full.root.children[0]
      m.updateMatrix()
      front.copy(item.matrix).multiply(m.matrix)
      for(const s of [-1,1]){
       pose.makeScale(.78*width,.58*width,.64*width).setPosition(s*.56,1.34,.724)
       ice.push(pose.premultiply(front))
       pose.makeScale(.48*width,.49*width,.47*width).setPosition(s*1.588,3.052,.319)
       ice.push(pose.premultiply(front))
      }
      pose.makeScale(width,.62*width,.58*width).setPosition(0,.736,1.065)
      ice.push(pose.premultiply(front))
     }
    }
    if(hot>0){
     traces??=batch(layer,'Frost • heated bands',tracerGeometry(),new T.MeshBasicMaterial({toneMapped:false}),false)
     for(const port of fittings(item))traces.push(port,color.setHex(0xff8a1f).multiplyScalar(.31+hot))
    }
   }
   if(o?.winter?.hand?.id!==b.id&&!o?.watch?.people?.some(person=>person.last===b.id))continue
   if(!kits){
    const m=serviceKit()
    kits=batch(layer,'Rounds • service kits',m.geometry,m.material,false)
   }
   const {w,d}=catalogue[b.kind]
   p.set(.26*w,0,.5*d+.246).applyMatrix4(item.matrix)
   p.y=height(p.x,p.z)+.009
   pose.makeRotationY((b.yaw||0)+.182).setPosition(p)
   kits.push(pose)
  }
  couplers?.finish();kits?.finish();traces?.finish();ice?.finish()
 }
}
