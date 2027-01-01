import {soundscape} from './soundscape.js'
// Headset mix. Machinery arrives as filtered vibration through boots and telemetry.
export function makeAudio(){
  let ctx,out,master,noise,active=false,stepTime=0,clankTime=0,boot=0,suspendTimer;
  const loops={};
  let lastLanding=-1,lastTime=0,tread=0,treadIndex=0,sweepStart=-1,nextSweep=0;
  const clamp=x=>Math.max(0,Math.min(1,x));
  const volume=(v,dest)=>{const g=ctx.createGain();g.gain.value=v;g.connect(dest);return g};
  function voice(type,hz,q,level,at,life,attack,finish){
    const src=type==='noise'?ctx.createBufferSource():ctx.createOscillator();
    const gain=volume(0,master);
    let tone;
    if(type==='noise'){
      src.buffer=noise;src.loop=true;
      const filter=ctx.createBiquadFilter();
      filter.type='bandpass';filter.Q.value=q;
      src.connect(filter);filter.connect(gain);tone=filter.frequency;
    }else{
      src.type=type;src.connect(gain);tone=src.frequency;
    }
    tone.setValueAtTime(hz,at);
    if(finish)tone.exponentialRampToValueAtTime(finish,at+life);
    if(life){
      gain.gain.setValueAtTime(0,at);
      gain.gain.linearRampToValueAtTime(level,at+attack);
      gain.gain.exponentialRampToValueAtTime(.00001,at+life);
    }
    if(type==='noise')src.start(at,Math.random()*noise.duration);else src.start(at);
    if(life)src.stop(at+life+.02);
    return {gain:gain.gain,tone};
  }
  const yard=soundscape(voice);
  function init(){
    const AC=window.AudioContext||window.webkitAudioContext;
    ctx=new AC();
    out=volume(0,ctx.destination);
    master=ctx.createDynamicsCompressor();master.connect(out);
    master.threshold.value=-14;master.ratio.value=4;
    noise=ctx.createBuffer(1,ctx.sampleRate*3,ctx.sampleRate);
    const data=noise.getChannelData(0);
    for(let i=0;i<data.length;i++)data[i]=Math.random()*2-1;
    for(const [name,hz,q] of [['air',440,.59],['breath',1050,1.3],['mine',175,.93],['motor',83,0],['pump',273,2.1],['roller',640,2.5]]){
      loops[name]=voice(q?'noise':'sine',hz,q,0,ctx.currentTime);
    }
  }
  function toggle(){
    try{
      if(!ctx)init();
      active=!active;clearTimeout(suspendTimer);
      if(active){lastTime=0;lastLanding=-1;sweepStart=-1;ctx.resume().catch(()=>{});event('select')}
      out.gain.setTargetAtTime(active?.67:0,ctx.currentTime,.024);
      if(!active)yard.update(ctx.currentTime,null,null,false,0,k=>{
        const n=loops[k]
        if(n){n.level=0;n.gain.setTargetAtTime(0,ctx.currentTime,.025)}
      },true);
      if(!active)suspendTimer=setTimeout(()=>{if(!active)ctx.suspend().catch(()=>{})},220);
    }catch{active=false}
    return active;
  }
  function event(name){
    if(!active)return;
    const t=ctx.currentTime;
    const puff=(dt,hz,amp,len,to,attack=.006,q=1.4)=>voice('noise',hz,q,amp,t+dt,len,attack,to);
    const knock=(dt,amp,hz=118)=>voice('sine',hz,0,amp,t+dt,.2,.006,43);
    const radio=dt=>{puff(dt,2350,.4,.052,760);puff(dt+.019,1140,.23,.07,630)};
    switch(name){
      case 'count':knock(0,.16,380);break
      case 'ignite':
        knock(0,.48,95);puff(.04,105,1.1,2.4,55,.12,.65);radio(.3);break
      case 'impact':
        knock(0,.5,89);puff(0,240,.74,1,45);radio(.65);break
      case 'dock':
        knock(0,.31,159);puff(.05,1411,.34,.28,356);knock(.21,.28,227);radio(.42);break
      case 'stamp':
        puff(0,513,.24,.33,104);knock(.08,.24,121);knock(.23,.19,96);puff(.3,1811,.12,.33,384);break
      case 'linkbot':
       knock(0,.13,237);puff(.02,2381,.18,.117,650);radio(.145);break
      case 'lift':
       knock(0,.21,172);puff(.045,104,.65,1.8,620,.25);puff(.087,2191,.23,1.3,812,.16);break
      case 'touchdown':
        // Onboard recorder. Four oleos load in succession, then the fuel
        // isolation valves seat and the comm channel cuts back in.
        voice('sine',91,0,.43,t,.77,.011,33);
        puff(0,156,.98,.9,53,.013,.62);
        for(const [dt,amp,f] of [[.014,.26,452],[.066,.18,384],[.154,.19,574],[.247,.138,366]]){
          knock(dt,amp,117+f*.128);
          puff(dt,f,amp*1.93,.39,161,.003,.87);
        }
        puff(.28,2210,.25,1.38,462,.061,.86);
        puff(.46,1120,.362,.22,433);
        radio(1.08);
        break;
      case 'gravel':
        for(let i=0;i<10;i++){knock(i*.064,.15-i*.009,109+i*8);puff(i*.065,510+i*117,.21,.23,180)}
        break;
      case 'servo':
        voice('sine',75,0,.18,t,.82,.08,264);puff(.09,891,.18,.72,286);knock(.78,.23);break;
      case 'cartridge':
        knock(0,.32,134);puff(.055,661,.29,.3,171, .02,.85);knock(.33,.28,196);radio(.48);break;
      case 'carrier':
        puff(0,1880,.24,.18,611,.012,8);puff(.15,815,.17,.29,2400,.04,12);radio(.46);break;
      case 'latch':
        knock(0,.25,206);puff(.017,3110,.37,.072,626);knock(.13,.36,124);radio(.28);break;
      case 'vent':
        puff(0,2070,.42,.48,680,.032,.77);knock(.165,.27,154);puff(.2,1200,.22,.155,260);break;
      case 'pin':knock(0,.21,171);puff(.028,1851,.19,.096,484);break;
      case 'select':radio(0);break;
      case 'build':knock(0,.26);puff(0,690,.51,.22,312);puff(.078,3030,.33,.88,850,.08);radio(.424);break;
      case 'start':radio(0);puff(.038,474,.46,.77,1900,.12);knock(.224,.18);break;
      case 'warn':puff(0,612,.86,.32,235,.018,4);puff(.148,521,.67,.42,175,.021,3);break;
      case 'charter':
        // Two mechanical detents on the standard, followed by the crew radio opening.
        knock(0,.16,193);puff(.04,286,.22,.77,1130,.13,2.9)
        knock(.74,.22,139);puff(.77,1740,.15,.2,460);radio(1.27);break
      case 'win':knock(0,.29,157);puff(.07,452,.59,1.55,2270,.19);puff(.25,2800,.27,1.24,580,.1);radio(.89);break;
      case 'jump':puff(0,714,.35,.33,242);stepTime=t+.55;break;
      case 'land':puff(0,475,.64,.31,185);knock(0,.27);stepTime=t+.3;break;
    }
  }
  function update({o,listener,helmet=false,rocket=0,walk,moving,grader=0,spindle=0,relayHum=0,carrierLoad=0,stackLoad=0,waterPump=0,dig=0,split=0,belt=0,distMine=12,distPlant=12,paused,landing=-1,drive=0,scanning=false}){
    if(!active)return;
    const t=ctx.currentTime;
    const mix=(key,v,hz,q=0)=>{
      // Avoid starting silent oscillators until the feature has been used.
      if(!loops[key]&&(!v||paused))return;
      const node=loops[key]??=voice(q?'noise':'sine',hz,q,0,t);
      const level=paused?0:v;
      if(node.level!==level){node.level=level;node.gain.setTargetAtTime(level,t,.08)}
      if(hz&&node.hz!==hz&&(level||node.hz==null)){node.hz=hz;node.tone.setTargetAtTime(hz,t,.13)}
    };
    yard.update(t,o,listener,helmet,rocket,mix,paused);
    const dt=lastTime>0?Math.min(.2,Math.max(0,t-lastTime)):0;lastTime=t;
    const landingCam=landing>=0&&landing<26,descending=landingCam&&landing<14;
    const cabin=landingCam?.075:Math.abs(drive)>.1?.23:1;
    const m=cabin*dig/(1+.035*distMine**2),p=cabin*split/(1+.03*distPlant**2);
    const breath=Math.sin(t*1.49);
    mix('mount',.16*rocket,65+rocket*13,.85);mix('feed',.08*rocket,280,1.1);
    mix('air',walk?.056:.016);
    mix('breath',walk?.011+.076*breath*breath:0,920+breath*285);
    mix('mine',m*(.26+.052*Math.sin(t*25)),142+61*dig);
    mix('motor',m*.062,54+26*dig+Math.sin(t*3));
    // Contact microphone on the cutter and a telemetry feed from the gearbox.
    mix('cutter',grader*(.092+.039*Math.cos(t*16)),189+40*grader+15*Math.sin(t*4),1.7)
    mix('graderDrive',grader*.048,66+39*grader+2*Math.sin(t*16))
    mix('lathe',spindle*(.07+.02*Math.sin(13*t)),163+spindle*120+Math.sin(24*t)*3)
    mix('idler',carrierLoad*(.074+.04*Math.sin(17*t)),775,2)
    mix('substation',relayHum*.052,94+relayHum*12)
    mix('coolant',stackLoad*.087,123+stackLoad*37+Math.sin(t*2)*1.3);
    mix('recirculation',stackLoad*.149,364+97*stackLoad,2.7);
    mix('filterSkid',waterPump*.093,91+waterPump*17+Math.sin(t*4));
    mix('filterFlow',waterPump*(.12+.03*Math.cos(t*7)),436+64*Math.sin(t*2.6),1.65);
    mix('pump',p*(.157+.029*Math.sin(t*9)),190+122*split);
    mix('roller',cabin*belt*(.065+.018*Math.sin(t*34))/(1+.012*Math.min(distMine,distPlant)**2));
    // A pressure pickup and an accelerometer on the airframe provide two
    // independent channels. Throttle backs off near the deck.
    const sink=descending?clamp(landing/14):0;
    const thrust=descending?(.58+.41*clamp(landing/8)-.35*clamp((landing-10)/4))*(.94+.06*Math.sin(landing*22.1)):0;
    mix('hull',thrust*.154,63-17*sink+Math.sin(t*11.4)*2);
    mix('chamber',thrust*.785,184-66*sink+Math.sin(t*9.8)*9,.62);
    mix('turbine',thrust*.21,810+275*thrust+43*Math.sin(t*8.5),1.17);
    const lift=landing>16.5&&landing<20.37?Math.sin((landing-16.5)*Math.PI/3.87):0;
    mix('winch',.081*lift,128+lift*92,5.2);
    mix('hoist',.025*lift,206+lift*107);
    // Speed-linked gear mesh, suspension noise, and distinct cleat impacts.
    const speed=Math.min(21,Math.abs(drive));
    const movingWheel=clamp(speed/.7),load=movingWheel*(.29+.71*clamp(speed/9));
    const mesh=61+23.4*speed;
    mix('traction',.034*load,mesh+Math.sin(t*5)*.87);
    mix('inverter',.009*load,mesh*2.97+3);
    mix('chassis',.291*load,97+speed*5.65,.8);
    mix('grit',.093*load,470+speed*51,1.25);
    if(!scanning||paused)sweepStart=-1;
    if(paused){lastLanding=landing;return}
    if(landingCam&&lastLanding>=0){
      for(const mark of [5,9.4,16.5,20.37])if(landing>=mark&&lastLanding<mark&&landing<mark+.7){
        if(mark<14){
          voice('noise',2170,2,.09,t,.09,.007,730);
          voice('noise',1670,1.4,.12,t+.11,.133,.005,620);
        }else{
          voice('noise',849,1.27,.31,t,.21,.004,259);
          voice('sine',125,0,.108,t,.24,.004,49);
        }
      }
    }
    lastLanding=landing;
    if(movingWheel){
      tread+=speed*dt;
      if(tread>=.51){
        tread%=.51;treadIndex=(treadIndex+1)%7;
        const bump=treadIndex===3?1.29:.79;
        voice('noise',238+21*treadIndex,.96,.124*load*bump,t,.143,.007,86);
        if(treadIndex===3)voice('sine',97,0,.06*load,t,.159,.009,56);
      }
    }
    if(scanning){
      if(sweepStart<0){sweepStart=t;nextSweep=t}
      if(t>=nextSweep){
        // A returning filtered chirp and a faint, delayed sample echo.
        nextSweep=t+.89;
        voice('noise',592,6.8,.218,t,.67,.132,3140);
        voice('noise',2201,10,.146,t+.246,.435,.018,798);
        voice('noise',1272,2.1,.124,t+.438,.181,.005,419);
      }
    }
    if(walk&&moving&&!landingCam&&!movingWheel&&t>=stepTime){
      boot^=1;stepTime=t+.48+boot*.042;
      voice('noise',helmet?352+boot*62:780+boot*140,1.06,helmet?.188:.27,t,.27,.016,helmet?115:218);
      voice('sine',95+boot*8,0,helmet?.166:.115,t,.17,.012,49);
    }
    if(m>.02&&t>=clankTime){
      clankTime=t+.39/Math.max(.15,dig);
      voice('noise',467,1.35,m*.37,t,.17,.006,152);
    }
  }
  return {toggle,event,update};
}
