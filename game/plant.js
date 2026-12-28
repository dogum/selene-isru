import * as T from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';

// Selene ISRU oxygen skid. +X export, -X intake. All dimensions in metres.
export function makePlant(){
  const root=new T.Group(), P=Math.PI, TAU=2*P;
  root.name='ISRU • O2 / 02';
  const steel=(color,metalness=.39,roughness=.43,options={})=>new T.MeshStandardMaterial({color,metalness,roughness,...options});
  const coal=steel(0x232832), graphite=steel(0x414750), seal=steel(0x11141a,.04,.79),
    alum=steel(0xa6acb3,.57,.31), bright=steel(0xd2d5d3,.54,.27), white=steel(0xe2e2da,.16,.44),
    orange=steel(0xf68a20,.22,.34), blue=steel(0x20639c,.26,.46), brass=steel(0xc48940,.53,.32),
    led=steel(0x78f6e0,.04,.23,{emissive:0x20efca}), light=steel(0xfff2d4,.2,.3,{emissive:0xfde1ae,emissiveIntensity:1.8}),
    beacon=steel(0xee862d,.16,.26,{emissive:0xff5b06});
  let seed=803;
  const rand=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);
  function paint(w,h,fn,bump=false) {
    const c=document.createElement('canvas'); c.width=w;c.height=h;
    const g=c.getContext('2d');
    fn(g,w,h);
    const tex=new T.CanvasTexture(c);
    tex.anisotropy=4;
    if(!bump)tex.colorSpace=T.SRGBColorSpace;
    return tex;
  }
  const foilMap=paint(256,256,(c,w,h)=>{
    c.fillStyle='#888'; c.fillRect(0,0,w,h);
    for(let i=0;i<550;i++){
      const x=rand()*w,y=rand()*h,d=rand()*35+2;
      c.beginPath();c.moveTo(x,y);c.lineTo(x+d,y+d*(rand()-.5)); c.lineTo(x+rand()*d,y+(rand()-.5)*20);
      c.fillStyle='rgba(255,255,255,'+(rand()*.32)+')'; if(i%2)c.fillStyle='rgba(0,0,0,.25)';c.fill();
    }
  },true);
  foilMap.wrapS=foilMap.wrapT=T.RepeatWrapping;foilMap.repeat.set(2,2);
  const foil=steel(0xc9862b,.46,.34,{bumpMap:foilMap,bumpScale:.013});
  const jacket=steel(0xe4e1d4,.28,.52,{bumpMap:foilMap,bumpScale:.006});
  const stencil=(c,msg,x,y,size,color,align='center')=>{
    c.fillStyle=color;c.font='900 '+size+'px Arial, sans-serif';c.textAlign=align;c.fillText(msg,x,y)
  };
  const tankSkin=paint(3072,1792,(g,w,h)=>{
    g.fillStyle='#eeede5';g.fillRect(0,0,w,h);
    for(let k=0;k<8;k++){
      const x=k*w/8;
      g.fillStyle='#c3c3bd'; g.fillRect(x+190,0,3,h);
      g.fillStyle='white';g.fillRect(x+193,0,2,h);
      for(let i=5;i<h;i+=52){g.fillStyle='#919290';g.fillRect(x+185,i,3,4);g.fillRect(x+199,i,3,4)}
    }
    const ink='#222c38';
    for(let [y,col,l] of [[70,'#275f95',119],[204,'#275f95',18],[1450,'#2a3441',42],[1510,'#ef8c26',91]]){
      g.fillStyle=col;g.fillRect(0,y,w,l)
    }
    for(let x of [768,1536,2304]){
      stencil(g,'S E L E N E     /     0 2',x,404,48,ink);
      stencil(g,'O',x-61,833,439,ink);stencil(g,'2',x+172,875,219,ink);
      stencil(g,'O X Y G E N',x,995,70,ink);
      g.fillStyle=ink;g.fillRect(x-200,1037,400,4);
      stencil(g,'CRYOGENIC   •   LOX',x,1096,36,ink);
      stencil(g,'PRESSURIZED      //      NO STEP',x,1717,27,ink);
      stencil(g,'S E R V I C E    •    2 4',x,1568,35,ink);
      for(let s=0;s<2;s++){
        g.save();g.translate(x+297,1201+104*s);g.rotate(P/4);g.fillStyle=ink;g.fillRect(-36,-36,72,72);
        g.fillStyle=s?'#f7c239':'#53adc9';g.fillRect(-33,-33,66,66);g.rotate(-P/4);
        stencil(g,s?'!':'❄',0,15,41,ink);g.restore()
      }
      for(let i=0;i<87;i++){g.fillStyle=ink;g.fillRect(x-250+2*i,1296,rand()*2.1,42)}
      stencil(g,'SN 2103 • 3501',x-166,1367,21,ink)
    }
    for(let i=0;i<7500;i++){
      const u=rand()*w,v=rand()*h;
      g.fillStyle='rgba(69,61,53,.08)';g.fillRect(u,v,rand()*2,rand()**3*42)
    }
  });
  const paintTank=steel(0xffffff,.15,.45,{map:tankSkin});
  const caution=steel(0xffffff,.15,.47,{map:paint(1024,112,(c,w,h)=>{
    c.fillStyle='#f1af34';c.fillRect(0,0,w,h);c.fillStyle='#26272a';
    for(let i=-130;i<w+200;i+=128){c.beginPath();c.moveTo(i,0);c.lineTo(i+64,0);c.lineTo(i-16,h);c.lineTo(i-80,h);c.fill()}
  })});
  const plate=steel(0xffffff,.24,.41,{map:paint(1024,256,(c,w,h)=>{
    c.fillStyle='#242830';c.fillRect(0,0,w,h);
    c.fillStyle='#f4901e';c.fillRect(0,0,37,h);
    stencil(c,'ELECTROLYSIS',84,133,109,'#f2f2e9','left');
    stencil(c,'ISRU   /   MODULE   02     •     WATER FEED',91,207,39,'#d2d3d7','left');
    for(let i=0;i<4;i++){c.fillStyle='#e5e5da';c.fillRect(970,(i+1)*46,22,18)}
  })});
  // Cache static parts by material so bolts, fins and fasteners add no draw calls.
  let parts=new Map();
  function add(geo,m,x,y,z,rotation){
    if(rotation){
      const q=rotation.isQuaternion?rotation:new T.Quaternion().setFromEuler(new T.Euler(...rotation));
      geo.applyQuaternion(q)
    }
    geo.translate(x,y,z);geo.clearGroups();
    if(!parts.has(m))parts.set(m,[]);parts.get(m).push(geo)
  }
  const X=[P/2,0,0], Z=[0,0,P/2];
  const box=(m,x,y,z,a,b,c,r)=>add(new T.BoxGeometry(a,b,c),m,x,y,z,r);
  const cyl=(m,x,y,z,r,h,n=16,a,R=r)=>add(new T.CylinderGeometry(R,r,h,n,1,false,-P),m,x,y,z,a);
  const ring=(m,x,y,z,r,d,a=X,n=36)=>add(new T.TorusGeometry(r,d,7,n),m,x,y,z,a);
  const dome=(m,x,y,z,r,depth)=>add(new T.SphereGeometry(r,44,16).scale(1,depth/r,1),m,x,y,z);
  const V=a=>new T.Vector3(...a);
  const segment=(m,a,b,r,square=false,n=10)=>{
    const d=V(b).sub(V(a)),p=V(a).add(V(b)).multiplyScalar(.5),q=new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),d.clone().normalize());
    if(square) box(m,...p,r,d.length(),r,q); else cyl(m,...p,r,d.length(),n,q)
  };
  function pipe(m,r,...points){
    // Fillets, with straight runs preserved either side of a bend.
    const pts=points.map(V),path=new T.CurvePath();
    let p=pts[0];
    for(let i=1;i<pts.length-1;i++){
      const a=pts[i-1],b=pts[i],c=pts[i+1],d=Math.min(r*2.15,b.distanceTo(a)*.46,b.distanceTo(c)*.46),
        from=b.clone().lerp(a,d/b.distanceTo(a)),to=b.clone().lerp(c,d/b.distanceTo(c));
      path.add(new T.LineCurve3(p,from));path.add(new T.QuadraticBezierCurve3(from,b,to));p=to
    }
    path.add(new T.LineCurve3(p,pts.at(-1)));
    add(new T.TubeGeometry(path,Math.min(120,Math.max(20,Math.ceil(path.getLength()/(r*.52)))),r,r>.09?14:9,false),m,0,0,0)
  }
  function finish(parent){
    for(const [m,gs] of parts){
      const geometry=mergeGeometries(gs,false);
      const mesh=new T.Mesh(geometry,m);mesh.castShadow=mesh.receiveShadow=true;
      parent.add(mesh);
      gs.forEach(g=>g.dispose());
    }
    parts.clear()
  }

  // Structural pallet and six independent jack feet.
  for(const x of [-2.41,0,2.41]) for(const z of [-1.72,1.72]){
    cyl(coal,x,.006,z,.385,.12,20,undefined,.31);
    cyl(alum,x,.118,z,.185,.19);cyl(brass,x,.24,z,.215,.13);
    box(graphite,x,.32,z,.54,.19,.48)
  }
  box(coal,0,.395,0,5.52,.26,3.93);
  box(graphite,0,.55,0,5.6,.095,4.03);
  for(let s of [-1,1]) {
    for(let y of [.293,.48]) box(alum,0,y,s*1.98,5.55,.045,.055);
    for(let i=-2.58;i<2.76;i+=.43){
      box(alum,i,.38,s*1.98,.065,.17,.053);cyl(coal,i,.386,s*2.016,.024,.02,6,X)
    }
  }
  for(let i=0;i<19;i++)box(alum,2.63,.61,-1.7+i*.188,.26,.026,.04);

  // Vacuum jacket and pressure vessel.
  const x=1.12,z=.12;
  cyl(coal,x,.749,z,1.15,.326,44);
  cyl(foil,x,1.017,z,1.08,.36,48);
  for(let i=0;i<14;i++){const a=i/14*TAU;box(graphite,x+1.078*Math.sin(a),1.075,z+1.078*Math.cos(a),.154,.87,.145,[0,a,0])}
  dome(alum,x,1.446,z,1.131,.451);cyl(paintTank,x,3.469,z,1.153,4.08,72);
  dome(white,x,5.492,z,1.151,.567);
  for(let y of [1.419,1.537,5.484,5.376]){
    cyl(alum,x,y,z,1.172,.059,56);ring(bright,x,y+.026,z,1.17,.009)
  }
  for(let y of [1.416,5.49]){
    for(let i=0;i<28;i++){
      const a=i*TAU/28;box(graphite,x+Math.sin(a)*1.17,y,z+Math.cos(a)*1.17,.05,.089,.028,[0,a,0])
    }
  }
  cyl(alum,x,6.034,z,.408,.143,32);cyl(foil,x,6.166,z,.312,.17,32);
  cyl(graphite,x,6.272,z,.348,.091,32);cyl(alum,x,6.343,z,.225,.08,24);
  for(let i=0;i<12;i++)cyl(bright,x+Math.cos(i*P/6)*.305,6.338,z+Math.sin(i*P/6)*.305,.022,.048,6);
  pipe(bright,.098,[1.12,6.252,.12],[1.12,6.535,.12],[2.5,6.535,.12],[2.5,1.17,.12],[2.5,1.17,1.475],[1.656,1.17,1.475]);
  for(let y of [1.6,2.76,4.04,5.43,6.139]){
    box(coal,2.33,y,.12,.4,.081,.103);cyl(graphite,2.5,y,.12,.127,.12);
    cyl(bright,2.5,y+.08,.12,.117,.04)
  }
  pipe(jacket,.127,[2.04,5.734,.305],[2.312,5.734,.505],[2.312,1.396,.505],[2.312,1.396,1.605],[1.85,1.396,1.605],[1.85,.803,1.605]);
  pipe(brass,.039,[1.16,5.966,.43],[1.16,6.124,1.476],[.168,6.124,1.476],[.168,1.27,1.476],[.168,1.27,.81]);
  for(let i=0;i<3;i++){
    const x=.65+i*.302;
    pipe(i===1?alum:bright,.071,[x,1.312,.93],[x,1.312,1.65],[x,.774,1.65],[2.522,.774,1.65]);
    cyl(graphite,x,1.138,1.65,.097,.12);cyl(blue,x,.937,1.65,.082,.057)
  }
  pipe(alum,.159,[2.522,.774,1.65],[2.522,.774,0],[2.522,.65,0],[3,.65,0]);
  for(let x of [2.72,2.95])cyl(graphite,x,.65,0,.225,.08,20,Z);
  cyl(blue,2.838,.65,0,.181,.095,20,Z);

  // Evaporator receiving hood.
  box(coal,-1.51,1.89,.13,2.44,2.55,2.73);
  box(jacket,-1.55,2.302,0,2.38,1.62,2.62);
  box(seal,-2.82,1.161,0,.31,1.025,1.86);
  for(let z of [-.94,.94]){
    box(orange,-2.903,1.176,z,.177,1.105,.11);
    box(alum,-2.974,1.23,z,.079,.67,.13)
  }
  box(caution,-2.933,1.723,0,.103,.139,2.01);
  for(let k=0;k<9;k++) box(graphite,-2.985,1.502,(k-4)*.189,.03,.306,.176);
  for(let k=0;k<6;k++) box(alum,-2.758,1.997+k*.156,0,.061,.057,2.129);
  for(let x of [-2.669,-.319])for(let z of [-1.315,1.529]){
    box(graphite,x,1.952,z,.156,2.836,.16);
    box(alum,x,2.883,z,.189,.27,.181);box(alum,x,.856,z,.189,.27,.181)
  }
  for(let z of [-1.23,1.272])segment(alum,[-2.552,1.694,z],[-.418,2.944,z],.089,true);
  box(white,-1.52,1.718,1.556,2.136,1.981,.173);
  box(coal,-1.608,1.772,1.658,1.695,1.71,.09);
  box(plate,-1.556,2.944,1.598,1.935,.48,.085);
  box(caution,-1.502,.707,1.675,2.262,.096,.059);
  for(let i=0;i<14;i++)box(alum,-1.783,.976+i*.028,1.724,1.304,.012,.052);
  const fans=[];
  for(let j=0;j<2;j++){
    const x=-2.007+j*.782;
    cyl(seal,x,2.031,1.716,.384,.072,32,X);
    ring(alum,x,2.031,1.793,.358,.029,[0,0,0],32);
    for(let i=0;i<5;i++){
      const a=TAU*i/5;
      segment(graphite,[x,2.031,1.829],[x+Math.cos(a)*.345,2.031+Math.sin(a)*.345,1.829],.01)
    }
    cyl(orange,x,2.031,1.835,.079,.044,16,X);cyl(coal,x,2.031,1.865,.044,.023,6,X);
    const fan=new T.Group();fan.position.set(x,2.031,1.763);root.add(fan);fans.push(fan)
  }
  for(let i=0;i<8;i++)box(i<3?led:graphite,-.957,2.397-i*.16,1.725,.218,.074,.042);
  for(let i=0;i<4;i++){
    const x=-2.41+i*.47;
    pipe(i%2?alum:brass,.039,[x,1.418,1.7],[x,1.418,1.918],[x-.212,1.418,1.918],[x-.212,1.418,1.7]);
  }
  // Maintenance deck, caged access and high-temperature stage.
  box(graphite,-1.52,3.297,.076,2.849,.161,3.639);
  box(alum,-1.52,3.385,.076,2.875,.046,3.664);
  for(let i=0;i<4;i++)box(coal,-1.5,3.416,1.35+i*.136,2.484,.02,.066);
  for(let i=0;i<4;i++){
    const x=-2.799+i*.827;
    cyl(orange,x,3.821,1.796,.029,.915,10);
    cyl(graphite,x,3.48,1.796,.055,.188,10)
  }
  for(let y of [3.853,4.275])pipe(orange,.031,[-2.799,y,-1.347],[-2.799,y,1.796],[-.319,y,1.796],[-.319,y,1.278]);
  for(let z of [-1.335,-.175,.75]) cyl(orange,-2.799,3.821,z,.029,.915,10);
  for(let x of [-.552,-.087]){
    cyl(bright,x,2.051,2.097,.027,3.118,10);
    for(let y of [.917,2.092,3.224])box(coal,x,y,1.912,.036,.07,.41);
    pipe(orange,.027,[x,3.395,2.097],[x,4.133,2.097],[x,4.133,1.617],[x,3.395,1.617])
  }
  for(let i=0;i<11;i++)cyl(alum,-.3195,.746+.248*i,2.097,.024,.469,9,Z);
  for(let k=0;k<3;k++){
    const x=-2.2+k*.692;
    cyl(coal,x,3.535,.512,.323,.226,24);
    cyl(k===1?alum:foil,x,4.18,.512,.289,1.174,26);
    dome(alum,x,4.788,.512,.292,.19);
    for(let y of [3.719,4.42,4.712])cyl(alum,x,y,.512,.302,.064,24);
    cyl(graphite,x,4.968,.512,.147,.077,16);
    pipe(bright,.074,[x,4.93,.512],[x,5.216,.512],[x,5.216,-.45],[x,4.297,-.45]);
    box(white,x,4.097,.807,.244,.305,.034);box(orange,x,4.192,.826,.242,.042,.011)
  }
  box(graphite,-1.395,3.941,-.546,2.089,1.047,.693);
  pipe(alum,.094,[-.412,4.135,-.551],[.573,4.135,-.551],[.573,4.135,-.168]);
  // Heat rejection bank and coolant manifolds, rear side.
  for(let x of [-2.492,-.569]){
    box(coal,x,3.266,-1.81,.128,5.461,.114);
    segment(graphite,[x,2.196,-1.828],[x,3.197,-1.218],.103,true)
  }
  box(bright,-1.543,5.206,-1.728,2.565,2.565,.153);
  for(let k=0;k<3;k++){
    const x=-2.362+k*.818;
    box(coal,x,5.206,-1.728,.787,2.463,.192);
    for(let j=0;j<23;j++) box(graphite,x,4.055+j*.105,-1.728,.721,.068,.225);
    for(let s of [-1,1])cyl(alum,x+s*.355,5.206,-1.593,.025,2.41,8)
  }
  for(let s of [-1,1])box(alum,-1.543,5.206+s*1.231,-1.728,2.54,.079,.32);
  cyl(graphite,-2.729,4.849,.883,.035,2.871);
  cyl(alum,-2.729,6.307,.883,.123,.089);
  cyl(beacon,-2.729,6.45,.883,.091,.209);
  cyl(coal,-2.729,6.571,.883,.102,.047);
  box(light,-1.53,3.29,1.91,1.337,.049,.038);
  finish(root);
  for(const fan of fans){
    for(let i=0;i<7;i++){
      const a=i*TAU/7;
      box(i===0?orange:alum,.19*Math.sin(a),.19*Math.cos(a),0,.088,.255,.027,[0,0,-a-.243]);
    }
    finish(fan)
  }
  let previous=0;
  function update(t,rate=0){
    const delta=Math.max(0,Math.min(.2,t-previous));previous=t;
    fans.forEach((fan,j)=>fan.rotation.z+=delta*rate*(j?12:-12));
    led.color.set(rate>.01?0x70fbd9:0x334449);
    led.emissiveIntensity=rate*(1.55+.43*Math.sin(t*4));
    beacon.emissiveIntensity=rate>.01?.13+4*Math.pow(Math.max(0,Math.cos(t*4.5)),6):0;
  }
  update(0,0);
  return {root, update};
}
