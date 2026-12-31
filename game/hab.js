import * as T from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// First crew shelter. Units in metres. Local Z points toward the landing.
export function makeHab(){
 const root=new T.Group(), hatch=new T.Group(), dish=new T.Group(), V=T.Vector3;
 root.name='Kepler • Habitat 01';root.add(hatch,dish);
 const mat=(color,metalness=.24,roughness=.47)=>new T.MeshStandardMaterial({color,roughness,metalness});
 const shell=mat(0xe8e5db,.14,.56), pearl=mat(0xc9c9c2,.29,.55), trim=mat(0xf9f7ee,.32,.36), titanium=mat(0x9b9fa0,.64,.39), foil=mat(0xc9a373,.57,.37), rubber=mat(0x171b21,.14,.78), frame=mat(0x363b41,.53,.53), shadow=mat(0x0d1117,.2,.39), yellow=mat(0xfab747), red=mat(0xd85522), mineral=mat(0x758184), blue=mat(0x32899a), glass=mat(0x101e28,.28,.16), inside=mat(0x465059), lights=mat(0xfde6b9), cabin=mat(0xe9d5b0), signal=mat(0x78d5d5), beacon=mat(0xff5426), screen=mat(0x174356);
 const batches=new Map();
 function place(geo,m,x=0,y=0,z=0,r=null,g=root){
   if(geo.index) geo=geo.toNonIndexed();
   if(r)geo.applyQuaternion(r.isQuaternion?r:new T.Quaternion().setFromEuler(new T.Euler(...r)));
   geo.translate(x,y,z);
   if(!batches.has(g))batches.set(g,new Map());let byMat=batches.get(g);
   if(!byMat.has(m))byMat.set(m,[]);
   byMat.get(m).push(geo);
 }
 const alongX=[0,0,-Math.PI/2],front=[Math.PI/2,0,0],side=[0,Math.PI/2,0];
 const box=(m,x,y,z,w,h,d,b=0,r,g)=>place(b?new RoundedBoxGeometry(w,h,d,1,b):new T.BoxGeometry(w,h,d),m,x,y,z,r,g);
 const cyl=(m,x,y,z,R,h,r=null,n=32,g)=>place(new T.CylinderGeometry(R,R,h,n),m,x,y,z,r,g);
 const ring=(m,x,y,z,R,b,r=null,g)=>place(new T.TorusGeometry(R,b,7,50),m,x,y,z,r,g);
 function bar(m,a,b,r,g,n=10){
  let A=new V(...a),B=new V(...b),u=B.clone().sub(A),o=A.add(B).multiplyScalar(.5);
  cyl(m,o.x,o.y,o.z,r,u.length(),new T.Quaternion().setFromUnitVectors(new V(0,1,0),u.normalize()),n,g);
 }
 function hose(m,pts,r){
  place(new T.TubeGeometry(new T.CatmullRomCurve3(pts.map(v=>new V(...v))),28,r,8,false),m)
 }
 function label(m,text,x,y,z,w,h,r=null,g=root){
  const c=document.createElement('canvas');c.width=768;c.height=192;
  const ctx=c.getContext('2d');
  ctx.fillStyle='#'+m.color.getHexString();ctx.textAlign='center';ctx.textBaseline='middle';
  ctx.font='900 166px Arial, sans-serif';ctx.scale(715/ctx.measureText(text).width,1);ctx.fillText(text,384*ctx.measureText(text).width/715,105);
  const map=new T.CanvasTexture(c);map.colorSpace=T.SRGBColorSpace;map.anisotropy=4;
  const ink=new T.MeshStandardMaterial({map,alphaTest:.44,roughness:.64,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1});
  place(new T.PlaneGeometry(w,h),ink,x,y,z,r,g);
 }
 const Y=2.67,Z=-.47,X=-1.9,tau=2*Math.PI;
 // Pressure vessel and individually inset bumper shield panels.
 cyl(frame,0,Y,Z,1.958,6.94,alongX,80);
 for(let i=0;i<9;i++){
   const x=(i-4)*.74;
   for(let j=0;j<16;j++){
     const a=(j-.5)*tau/16, w=.726;
     const material=(i===1||i===7)?(j===0||j===1||j===15?red:pearl):j>=6&&j<=10?mineral:((i+4*j)%11===0?pearl:shell);
     const panel=new T.CylinderGeometry(2.014,2.014,w,8,5,true,a+.003,tau/16-.006);
     const v=panel.attributes.position,uv=panel.attributes.uv;
     // Rolled, stitched rims catch grazing light on the blanket squares.
     for(let n=0;n<v.count;n++){
       const u=uv.getX(n),q=uv.getY(n),f=Math.sin(Math.PI*u)*Math.sin(Math.PI*q);
       const k=1-.008*Math.exp(-f*7)+.002*Math.sin(i*7+j+u*6)*Math.sin(q*5)*f;
       v.setXYZ(n,v.getX(n)*k,v.getY(n),v.getZ(n)*k);
     }
     panel.computeVertexNormals();
     place(panel,material,x,Y,Z,alongX);
   }
 }
 for(const s of [-1,1]){
   for(const [x,r,h,m] of [[3.3,2.035,.17,rubber],[3.35,2.055,.078,pearl],[3.43,2.014,.125,frame],[3.49,2.015,.04,titanium],[3.57,1.83,.2,shell],[3.68,1.6,.085,pearl],[3.72,1.32,.06,shell],[3.778,1.04,.11,frame],[3.84,.94,.08,titanium],[3.882,.86,.055,rubber],[3.923,.74,.06,glass]]){
     cyl(m,x*s,Y,Z,r,h,alongX,64);
   }
   ring(trim,s*3.64,Y,Z,1.797,.051,side);ring(titanium,s*3.78,Y,Z,1.12,.029,side);
   ring(mineral,s*3.94,Y,Z,.717,.034,side);ring(rubber,s*3.76,Y,Z,1.258,.023,side);
   for(let i=0;i<32;i++){
    const a=i*tau/32,sa=Math.sin(a),ca=Math.cos(a);
    cyl(titanium,s*3.835,Y+.988*ca,Z+.988*sa,.029,.028,alongX,6);
    if(i%2===0){
     box(i%4===0?red:pearl,s*3.703,Y+1.582*ca,Z+1.582*sa,.11,.27,.17,.018,[a,0,0]);
     cyl(frame,s*3.76,Y+1.581*ca,Z+1.581*sa,.03,.031,alongX,6);
    }
    if(i%4===0)bar(frame,[s*3.955,Y+.13*ca,Z+.13*sa],[s*3.955,Y+.72*ca,Z+.72*sa],.024);
   }
   cyl(titanium,s*3.953,Y,Z,.16,.066,alongX,12);
   ring(frame,s*1.48,Y,Z,2.017,.037,side);
   for(const f of [-1,1]){
    const x=2.878*s,z=Z+f*1.89;
    cyl(frame,x,.073,z,.443,.125,null,12);
    cyl(titanium,x,.169,z,.342,.089,null,12);
    cyl(rubber,x,.264,z,.232,.12,null,12);
    cyl(titanium,x,.396,z,.112,.22,null,16);
    bar(foil,[x,.427,z],[x,1.185,Z+f*1.134],.138);
    bar(frame,[x,.512,z-f*.046],[x,.642,z-f*.165],.17);
    bar(pearl,[x+.018*s,.34,z],[x-.625*s,1.236,Z+f*1.215],.065);
    bar(titanium,[x,.29,z],[x+.29*s,1.42,Z+f*.798],.056);
    box(frame,x,1.04,Z+f*.98,.61,.25,.55,.05);
    for(let i=0;i<8;i++)cyl(frame,x+.275*Math.cos(i*tau/8),.22,z+.275*Math.sin(i*tau/8),.024,.04,null,6);
   }
 }
 box(frame,3.756,Y+1.44,Z,.074,.39,1.156,.033);
 label(trim,'HAB  01',3.798,Y+1.44,Z,1.015,.314,side);
 // Hard points and feed into the scrubbers.
 box(frame,0,.73,Z,5.88,.3,1.945,.082);
 box(mineral,-3.024,.774,0,1.014,.632,1.21,.089);
 cyl(trim,-3.73,.65,0,.177,.61,alongX);
 for(const x of [-3.9,-3.83,-3.561])cyl(x===-3.83?blue:frame,x,.65,0,.224,.062,alongX,16);
 hose(blue,[[-3.33,.65,0],[-3.38,.65,.86],[-3.29,.8,1.18],[-3.07,1.22,1.21],[-3.07,1.976,1.04]],.066);
 for(let k=0;k<3;k++){
  let y=.545+k*.129;
  hose([mineral,blue,titanium][k],[[-2.97,y,1],[-2.57,y,.67],[-.18,y,.64],[.4,y,.58],[.84,.89,.47]],.041);
 }
 // Observation enclosure. Deep inset and lit interior behind separate panes.
 box(frame,1.093,2.586,1.408,3.953,1.857,.962,.225);
 box(shell,1.091,2.603,1.57,3.906,1.751,.807,.198);
 box(rubber,1.092,2.68,1.883,3.617,1.236,.44,.169);
 box(titanium,1.092,2.68,2.05,3.516,1.128,.122,.058);
 box(shadow,1.092,2.68,2.114,3.433,1.054,.034,.016);
 box(inside,1.09,2.68,2.141,3.35,.987,.015);
 for(let i=0;i<4;i++){
   const x=-.17+.84*i;
   box(cabin,x,2.711,2.161,.754,.817,.019);
   for(let k=-1;k<2;k++){
     box(inside,x+k*.235,2.99,2.18,.225,.23,.04,.015);
     box(frame,x+k*.235,2.923,2.204,.081,.013,.012);
   }
   box(lights,x,2.856,2.206,.647,.023,.018);
   box(frame,x,2.406,2.19,.524,.205,.05,.016);
   box(screen,x,2.41,2.22,.467,.152,.019);
   box(inside,x-.237,2.566,2.204,.13,.087,.062);
   box(frame,x,2.254,2.218,.81,.073,.08);
   box(frame,x-.42,2.679,2.206,.089,1.055,.165,.019);
 }
 box(frame,2.765,2.679,2.206,.09,1.055,.165,.019);
 for(const y of [2.156,3.204])box(frame,1.092,y,2.204,3.435,.108,.189,.024);
 box(trim,1.092,3.35,2.024,3.886,.161,.68,.064);
 box(trim,1.092,2.012,2.021,3.824,.109,.461,.044);
 box(red,1.092,1.847,1.97,2.91,.175,.025);
 label(trim,'K E P L E R    /    H A B I T A T      0 1',1.092,1.848,1.987,2.539,.162);
 // External racks, motorized louvers and hull service ports.
 for(let i=0;i<3;i++){
   let x=.025+i*1.035;
   box(frame,x,1.371,1.366,.977,.661,.807,.064);
   box(pearl,x,1.371,1.746,.918,.563,.095,.036);
   if(i===1){
    box(rubber,x,1.37,1.797,.808,.429,.021);
    for(let k=0;k<8;k++)box(titanium,x,1.193+k*.05,1.823,.776,.018,.061,0,[-.42,0,0]);
   }else{
    box(frame,x-.23,1.392,1.809,.241,.332,.038,.014);
    cyl(rubber,x-.23,1.417,1.845,.089,.059,front,12);
    cyl(i===0?blue:red,x-.23,1.417,1.885,.064,.032,front,12);
    for(let k=0;k<3;k++)box(mineral,x+.19,1.331+.048*k,1.803,.274,.021,.018);
    box(yellow,x+.123,1.537,1.802,.16,.035,.018);
   }
 }
 // Airlock with an independently hinged protective hatch.
 box(frame,X,2.343,1.455,1.978,3.159,1.719,.26);
 box(pearl,X,2.36,1.528,1.9,3.054,1.963,.214);
 box(trim,X,2.346,2.149,1.817,2.93,1.048,.187);
 box(frame,X,2.16,2.589,1.444,2.419,.231,.105);
 box(inside,X,2.16,2.711,1.334,2.317,.071,.034);
 box(cabin,X,2.119,2.747,1.209,2.208,.027,.012);
 box(mineral,X,2.079,2.755,.977,1.986,.052,.021);
 box(pearl,X,2.07,2.778,.922,1.91,.054,.024);
 label(frame,'A I R L O C K',X,1.812,2.81,.71,.156);
 for(const [r,z,m] of [[.329,2.816,frame],[.285,2.827,trim],[.244,2.841,glass],[.22,2.847,screen]]){
   cyl(m,X,2.465,z,r,.021,front);
 }
 for(let i=0;i<8;i++){
   let a=tau*i/8;
   cyl(mineral,X+Math.sin(a)*.31,2.465+Math.cos(a)*.31,2.839,.017,.023,front,6);
 }
 for(const s of [-1,1]){
    box(lights,X+s*.564,2.149,2.769,.041,1.813,.039);
    box(rubber,X+s*.844,2.944,2.622,.107,.687,.082,.029);
    for(let i=0;i<6;i++)box(i===5?signal:titanium,X+s*.844,2.706+i*.09,2.671,.067,.056,.019);
 }
 label(shadow,'H A B    0 1',X,3.549,2.686,1.278,.31);
 box(frame,X,3.715,2.729,1.355,.121,.347,.051);
 box(lights,X,3.656,2.806,1.146,.037,.173);
 hatch.position.set(X-.638,2.113,2.89);
 box(rubber,.635,0,.004,1.272,2.103,.101,.045,null,hatch);
 box(trim,.635,0,.043,1.237,2.066,.114,.054,null,hatch);
 box(red,.635,.04,.103,1.221,.358,.015,0,null,hatch);
 label(trim,'01',.636,.047,.116,.498,.371,null,hatch);
 for(const [r,z,m] of [[.318,.11,frame],[.275,.136,titanium],[.233,.159,glass]])cyl(m,.635,.596,z,r,.054,front,12,hatch);
 for(const y of [-.818,.817]){
   cyl(frame,0,y,0,.066,.357,null,12,hatch);
   cyl(titanium,0,y,0,.069,.177,null,12,hatch);
 }
 for(const s of [-1,1]){
    let x=.635+s*.482;
    bar(yellow,[x,-.209,.145],[x,.424,.145],.022,hatch);
    for(let y of [-.209,.424])bar(frame,[x,y,.151],[x,y,.087],.034,hatch);
 }
 box(pearl,.635,-.599,.098,.874,.641,.062,.027,null,hatch);
 box(frame,.635,-.594,.119,.579,.42,.045,.021,null,hatch);
 for(let i=0;i<6;i++)box(titanium,.635,-.438-i*.061,.153,.502,.025,.046,0,[-.42,0,0],hatch);
 for(const s of [-1,1]){
    let x=X+s*.726;
    bar(frame,[x,.934,3.228],[x,.056,4.415],.07);
    bar(frame,[x,.942,3.208],[x,.072,2.551],.047);
    bar(frame,[x,.946,3.211],[x,.042,3.208],.047);
    cyl(titanium,x,.055,3.208,.129,.077,null,12);
    bar(yellow,[x,1.872,3.091],[x,1.872,3.277],.027);
    bar(yellow,[x,1.872,3.276],[x,.96,4.411],.027);
    bar(titanium,[x,1.471,3.276],[x,.559,4.411],.019);
    for(let j=0;j<=2;j++){
       let y=1.872-.456*j,z=3.276+.566*j;
       bar(titanium,[x,y,z],[x,y-.901,z],.024);
       cyl(yellow,x,y,z,.035,.086,null,12);
    }
    box(frame,x,.973,2.781,.089,.116,1.065);
 }
 box(titanium,X,.976,2.817,1.52,.092,.848,.026);
 for(let i=0;i<6;i++){
   let y=.89-.152*i,z=3.302+.204*i;
   box(frame,X,y,z,1.471,.097,.242);
   box(titanium,X,y+.044,z,1.414,.024,.236);
   box(yellow,X,y+.048,z+.114,1.414,.029,.029);
   for(let j=0;j<4;j++)box(mineral,X,y+.059,z-.071+.049*j,1.337,.009,.021);
   for(const s of [-1,1])box(lights,X+s*.611,y-.008,z+.122,.136,.027,.01);
 }
 // Roof docking rail, insulated heat exchanger, handholds, mast, Ka-band antenna.
 for(const s of [-1,1]){
   box(frame,0,4.527,Z+s*.812,5.878,.109,.13);
   bar(titanium,[-2.98,4.664,Z+s*.812],[2.98,4.664,Z+s*.812],.032);
   for(let i=-4;i<=4;i++){
     const x=i*.72;
     box(mineral,x,4.569,Z+s*.812,.11,.236,.163,.028);
     if(s===1&&i>0&&i<4){
       box(red,x,4.25,.797,.663,.103,.196,.032,[.687,0,0]);
       box(inside,x,4.344,.67,.676,.178,.298,.033,[.687,0,0]);
       for(let k=-4;k<=4;k++)box(titanium,x+k*.065,4.451,.747,.025,.12,.288,0,[.687,0,0]);
     }
   }
 }
 box(frame,.3,4.697,Z,2.54,.229,1.347,.074);
 for(let i=0;i<4;i++){
  let x=-.621+i*.619;
  box(pearl,x,4.812,Z,.598,.065,1.259,.027);
  box(mineral,x,4.852,Z,.544,.021,1.175);
  for(let j=-4;j<=4;j++)box(titanium,x,4.88,Z+.126*j,.526,.053,.074);
 }
 box(frame,-1.997,4.723,Z,1.29,.204,1.302,.092);
 box(shell,-1.997,4.828,Z,1.229,.077,1.231,.033);
 label(frame,'H 01',-1.997,4.873,Z,1.122,.789,[-Math.PI/2,0,0]);
 cyl(mineral,-2.897,4.774,-.82,.146,.339,null,12);
 cyl(frame,-2.897,5.311,-.82,.039,1.024,null,12);
 cyl(titanium,-2.897,5.734,-.82,.014,.661,null,8);
 for(let j=0;j<3;j++)cyl(j===1?red:pearl,-2.897,5.3+.139*j,-.82,.065,.137,null,12);
 cyl(beacon,-2.897,6.022,-.82,.031,.079,null,12);
 bar(titanium,[-2.897,5.15,-.82],[-2.442,4.657,-1.112],.024);
 const dx=2.283,dz=-.634;
 cyl(frame,dx,4.682,dz,.565,.157);
 cyl(trim,dx,4.81,dz,.458,.183);
 cyl(titanium,dx,4.943,dz,.321,.082);
 box(frame,dx,5.052,dz,.392,.25,.407,.029);
 dish.position.set(dx,5.343,dz);
 for(const s of [-1,1]){
   box(pearl,dx+s*.22,5.193,dz,.113,.389,.274,.054);
   cyl(red,dx+s*.227,5.335,dz,.1,.163,alongX,24);
 }
 const tilt=-.863,da=[tilt,0,0],dc=Math.cos(tilt),ds=Math.sin(tilt);
 const local=(x,y,z)=>[x,y*dc-z*ds,z*dc+y*ds];
 for(let i=0;i<3;i++){
  let center=local(0,0,.026+i*.059);
  cyl([frame,mineral,trim][i],...center,.114+i*.073,.072,[Math.PI/2+tilt,0,0],32,dish);
 }
 for(let i=0;i<8;i++){
   let a=i*tau/8;
   bar(titanium,local(0,0,.082),local(Math.sin(a)*.704,Math.cos(a)*.704,.346),.022,dish);
   if(i%2===0)bar(frame,local(Math.sin(a)*.672,Math.cos(a)*.672,.357),local(0,0,.858),.009,dish);
 }
 // Recessed paraboloid shell.
 let dishGeometry=new T.CircleGeometry(.748,48);
 const p=dishGeometry.attributes.position;
 for(let i=0;i<p.count;i++)p.setZ(i,.23+.246*(p.getX(i)**2+p.getY(i)**2));
 dishGeometry.computeVertexNormals();
 trim.side=T.DoubleSide;
 place(dishGeometry,trim,0,0,0,da,dish);
 ring(pearl,...local(0,0,.366),.746,.017,da,dish);
 cyl(frame,...local(0,0,.855),.069,.136,[Math.PI/2+tilt,0,0],16,dish);
 cyl(foil,...local(0,0,.904),.072,.058,[Math.PI/2+tilt,0,0],16,dish);
 for(let i=0;i<4;i++){
    let x=i===0?-3.17:i===1?-.873:i===2?.53:3.18;
    const z=i===1?2.222:1.48;
    box(frame,x,3.676,z,.426,.209,.296,.046);
    box(lights,x,3.667,z+.147,.349,.121,.024,.008,[.315,0,0]);
    bar(mineral,[x,3.685,z],[x,3.556,z-.416],.03);
 }
 // One batch per material and moving assembly.
 for(const [g,byMat] of batches)for(const [m,list] of byMat){
    const geo=mergeGeometries(list,false);
    if(!m.map&&![signal,beacon,cabin,lights,screen,glass].includes(m)){
      // Local cavity shading at overlaps, plumbing and landing pads.
      const pos=geo.attributes.position, colors=new Float32Array(pos.count*3);
      for(let i=0;i<pos.count;i++){
        const x=pos.getX(i),y=pos.getY(i),z=pos.getZ(i);
        if(g!==root){colors.fill(1,3*i,3*i+3);continue;}
        let f=.97-.31*Math.exp(-y*2.87);
        if(Math.abs(x)<3.36){
          const edge=Math.hypot(y-Y,z-Z)-2;
          if(edge<0)f*=.62+.38*Math.exp(2.45*edge);
          else if(y<Y&&z<1.84)f*=.73+.27*Math.exp(-edge);
        }
        if(z>.67&&x>-.84&&x<3.12&&y<1.77)f*=1-.28*Math.exp(-Math.abs(1.76-y)*6);
        colors.set([f,f,f],3*i);
      }
      geo.setAttribute('color',new T.BufferAttribute(colors,3));m.vertexColors=true;
    }
    const mesh=new T.Mesh(geo,m);
    mesh.castShadow=!(m.map||m===lights||m===cabin||m===beacon);
    mesh.receiveShadow=true;
    g.add(mesh);
 }
 batches.clear();
 let opened=0,last=0;
 const daylight=new T.Color(0x101a25), warm=new T.Color(0xffcc81), warmLamp=new T.Color(0xffdea5),
       coldLamp=new T.Color(0xacdbff);
 function update(t,progress,online,night=1){
    const delta=Math.min(.2,Math.max(0,t-last));last=t;
    opened=T.MathUtils.clamp(opened+(online?1:-1)*delta*.51,0,1);
    hatch.rotation.y=-1.374*opened*opened*(3-2*opened);
    dish.rotation.y=.782+Math.sin(t*.08)*.587;
    const p=T.MathUtils.clamp(progress,0,1),light=online?.15+.85*night:.01+.093*p;
    cabin.color.copy(daylight).lerp(warm,light);
    cabin.emissive.copy(warm).multiplyScalar(1.73*light);
    lights.emissive.copy(warmLamp).multiplyScalar(online?.18+3.62*night:.012+p*.21);
    lights.color.copy(daylight).lerp(coldLamp,online?1:.147+p*.201);
    glass.emissive.copy(warm).multiplyScalar(online?.796*light:p*.014);
    screen.emissive.copy(coldLamp).multiplyScalar(online?.87:.023*p);
    signal.emissive.setHex(online?0x6bfcad:0xff7f18).multiplyScalar(online?2.43:.943+.663*Math.sin(6*t));
    beacon.emissive.setHex(0xff4d22).multiplyScalar((t%1.72)<.241?6:.12);
 }
 update(0,0,false);
 return {root,update};
}
