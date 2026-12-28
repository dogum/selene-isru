"""Selene headset recorder. Original procedural effects, no music, voice or samples.
Run python sfx.py next to scene.js. Uses the site physics for motion telemetry.
Stereo 48 kHz, 2,000 samples per 24 fps frame. No changes to the Site source.
"""
import os
os.environ['OPENBLAS_NUM_THREADS'] = '1'
from pathlib import Path
import json, math, re, subprocess
import numpy as np
from scipy import signal
from scipy.io import wavfile

HERE = Path(__file__).parent.resolve()
os.chdir(HERE)
R, FPS = 48000, 24
scene = Path('scene.js').read_text()
frames = [int(n) for _,n in re.findall(r"take\(\s*'(\d\d)',\s*(\d+)",scene)]
assert frames == [96,72,60,108,72,84,84,84,72,96,72,72,84,120]
C = np.r_[0.,0.,np.cumsum(frames)/FPS] # C[1] = opening cut
duration = C[-1]
N = sum(frames)*(R//FPS)
rng = np.random.default_rng(155428)
mix = np.zeros((N,2), dtype=np.float64)

# Replay the game's drives and worker assignment offscreen, including uneven
# terrain under each axle. No screenshot or user state is required.
telemetry = json.loads(subprocess.check_output(['node','--input-type=module'], text=True, input="""
import {readFileSync} from 'node:fs'
import {terrainHeight} from '../landscape.js'
import {chassis} from '../rover.js'
import {openColony} from '../sandbox.js'
import {operate} from '../occupation.js'
import {bots,assign} from '../robots.js'
const grid=readFileSync('../dist/ground.bin')
const h=terrainHeight(new Int16Array(grid.buffer,grid.byteOffset,grid.byteLength/2),
 Array.from({length:513},(_,i)=>{const a=i/256-1;return 54*a+510*a**7}))
const s=openColony(),o=s.o
o.landing=26
bots(o);assign(o,0,'kits');assign(o,1,'eva0')
for(let i=0;i<195;i++)operate(s)
const walk=[]
for(let j=0;j<84;j++){
 for(let k=0;k<(j%2?3:2);k++)operate(s)
 walk.push(o.bots[0].walk)
}
function drive(light){
 const car=chassis(h,light?10/3.6:8.5),out=[]
 car.restore(light?{x:-39,z:28,yaw:.22,speed:2.43}:{x:-63,z:30,yaw:.36,speed:5})
 for(let j=0;j<(light?168:156);j++){
   let [pedal,turn]=light?(j<96?[.68,.02]:[.45,-.05]):(j<84?[.52,.015]:[.12,.045])
   for(let k=0;k<4;k++)car.step(1/96,pedal,turn,false)
   let {x,z,yaw,speed,km}=car.s, u=Math.cos(yaw), v=-Math.sin(yaw)
   let a=light?1.59:2, b=light?1.025:1.94
   const wheels=[-1,1].flatMap(sign=>[-1,1].map(side=>h(x+sign*a*u-side*b*v,z+sign*a*v+side*b*u)))
   out.push([speed,km*1000,...wheels])
 }
 return out
}
console.log(JSON.stringify({walk,heavy:drive(false),light:drive(true)}))
"""))

def clock(d):
    return np.arange(round(d*R))/R

def smooth(x):
    q = np.clip(x,0,1)
    return q*q*(3-2*q)

def band(t, lo, hi, order=2):
    filt = signal.butter(order,[lo,hi], btype='bandpass', fs=R, output='sos')
    x = signal.sosfilt(filt, rng.standard_normal(t.size+600))[600:]
    return x / np.sqrt(np.mean(x*x))

def osc(t,freq):
    # Continuous motor phase, including speed changes
    if np.ndim(freq)==0:
        return np.sin(2*np.pi*freq*t)
    return np.sin((2*np.pi/R)*np.cumsum(freq))

def put(start, sound, pan=0):
    i = round(start*R)
    j = max(i,0)
    end = min(i+len(sound),N)
    if end<=j:return
    a = np.clip(pan,-.97,.97)
    if np.ndim(a):a=a[j-i:end-i]
    y = sound[j-i:end-i]
    mix[j:end,0]+=y*np.sqrt(1-a)
    mix[j:end,1]+=y*np.sqrt(1+a)

def gate(t, attack=.08, release=.08):
    return smooth(t/attack)*smooth((t[-1]-t)/release)

def mist(start,d,lo,hi,amp,pan=0,attack=.08,release=.08):
    t=clock(d)
    put(start,amp*band(t,lo,hi)*gate(t,attack,release),pan)

def hiss(start,d,lo,hi,amp,pan=0,attack=.004):
    t=clock(d)
    put(start,amp*band(t,lo,hi)*np.exp(-4.9*t/d)*gate(t,attack,.01),pan)

def thud(start,freq,amp,pan=0,d=.18):
    # Resonance of a mount under load, followed by a shorter panel vibration
    t=clock(d)
    f=freq*(.49+.51*np.exp(-7*t/d))
    y=osc(t,f)*np.exp(-5*t/d)+.29*osc(t,f*2.37)*np.exp(-13*t/d)
    put(start,amp*y*gate(t,.004,.01),pan)
    hiss(start+.001,.72*d,.85*freq,3.4*freq,.31*amp,pan)

def click(start,amp,pan=0):
    hiss(start,.043,1450,5000,amp*.7,pan,.0008)
    hiss(start+.003,.076,422,1000,amp*.63,pan,.0012)
    thud(start,197,amp*.95,pan,.076)

def radio(start,level=1,pan=.12,ping=False):
    # Narrowband push-to-talk gate, no dialogue.
    click(start,.043*level,pan)
    hiss(start+.008,.092,1770,3560,.039*level,pan)
    mist(start+.027,.12,630,1950,.008*level,pan,.007,.041)
    if ping:
        t=clock(.132)
        y=osc(t,1290+26*np.exp(-74*t))+.22*osc(t,2520)
        put(start+.066,y*gate(t,.003,.021)*np.exp(-26*t)*.025*level,pan)
    click(start+.158,.022*level,pan)

def breathing(start,d,level=1):
    # Closed-loop suit air and two unequal valve strokes.
    t=clock(d)
    y=band(t,280,650)*.006*level
    put(start,gate(t,.2,.28)*y,-.17)
    for i,off in enumerate(np.arange(.04,d,1.67)):
        length=min(d-off,.93 if i%2==0 else 1.25)
        if length<.2:continue
        t=clock(length)
        s=np.sin(np.pi*t/length)
        y=band(t,550 if i%2 else 680,1220 if i%2 else 1560)
        y+=.21*band(t,1800,2650)
        put(start+off,.013*level*s**1.35*y,.07)
        hiss(start+off,.19,510,975,.007*level,.13,.013)

def boot(start,side,level=1):
    # Heel, sole, gritty toe roll, then the suit flexes. Relatively dry.
    p=.14*side
    a=level*rng.uniform(.92,1.03)
    hiss(start-.061,.20,560,1510,.018*a,p,.051)
    thud(start,109+side*6,.17*a,p,.237)
    hiss(start+.009,.26,192,619,.069*a,p,.013)
    hiss(start+.018,.31,980,2090,.029*a,p,.016)
    for _ in range(6):
        click(start+rng.uniform(.01,.125),a*rng.uniform(.004,.012),p)
    hiss(start+.158,.23,450,1170,.016*a,p,.035)

# 01–03. Microphones are inside the systems. Keep the surface quiet. The
# headset's low ventilation bed persists between changes of telemetry channel.
t=clock(duration)
for chan in [-.72,.72]:
    put(0, (.0033*band(t,180,578)+.00083*band(t,980,1830))*gate(t,.68,1.4),chan)
radio(.36,.6,-.08,True)
t=clock(9.67)
close=smooth((t-3.56)/.65)*(1-smooth((t-6.62)/.74))
gain=(.22+.73*close+.09*smooth((t-.3)/3.4))*gate(t,1.15,.57)
phase=2*np.pi*t/.391
put(0,gain*((.033+.006*np.sin(phase))*band(t,90,273)+.018*osc(t,78+1.9*np.sin(3*t))
      +.008*osc(t,203+np.sin(8*t))),-.17-.19*close)
put(0,gain*.009*band(t,492,885)*(.95+.23*np.cos(phase)),.17)
for x in np.arange(.63,9.48,.391):
    a=np.interp(x,t,gain)*rng.uniform(.65,1.11)
    thud(x,rng.uniform(127,160),.13*a,-.21)
    hiss(x+.017,.285,355,986,.059*a,-.29)
    hiss(x+.084,.156,1050,1750,.021*a,-.34)
    click(x+.109,.028*a,-.31)
# Ice loads hit the conveyor then disappear into the hopper, from sim.js.
for x,level in [(1.583,.2),(3.958,.73),(6.292,1),(8.708,.25)]:
    thud(x,186,.14*level,-.08,.23)
    for off in [.034,.052,.09,.133]:
        hiss(x+off,.163,650,2100,.025*level,-.12)
for x,level in [(2.542,.2),(4.917,.27),(7.292,1)]:
    thud(x,121,.15*level,.19,.36)
    for off in [.016,.053,.086,.14]:
        click(x+off,.037*level,.15)
    hiss(x+.078,.52,470,1480,.066*level,.22,.026)
t=clock(2.95)
rolling=(.89+.17*np.cos(34*t))*gate(t,.35,.33)
put(6.67,rolling*(.024*band(t,185,360)+.012*band(t,505,928)),.29)
for x in np.arange(6.97,9.39,.164):
    hiss(x,.122,238,600,.026,-.37+.21*(x-7))
    click(x+.026,.012,-.31+.21*(x-7))
hiss(8.958,.51,764,2192,.048,.19,.027)
thud(8.98,150,.089,.23,.27)

# 04. Recorder feed from the descending airframe. Cut the engine at the
# first settled frame. Seat four landing struts in the game's event order.
touch=C[4]+math.ceil((14-10.94)*FPS)/FPS
d=touch-C[4]+.16
t=clock(d)
throttle=(.927-.27*t/d)*(.96+.04*np.sin(22.1*t))*gate(t,.225,.033)
for pan in [-.48,.48]:
    noise=.035*band(t,37,118)+.023*band(t,105,261)+.009*band(t,535,1215)
    put(C[4]-.16,throttle*noise,pan)
put(C[4]-.16,throttle*(.061*osc(t,50-4*t/d+1.8*np.sin(t*11.4))+
                        .013*band(t,285,384)),0)
thud(touch,91,.374,0,.77)
hiss(touch,.91,55,181,.15,.03,.013)
for dt,g,f,p in [(.014,1,452,-.36),(.066,.73,384,.33),(.154,.77,574,-.16),(.247,.54,366,.21)]:
    thud(touch+dt,117+f*.128,.17*g,p,.28)
    hiss(touch+dt,.39,.49*f,f*1.35,.072*g,p,.003)
hiss(touch+.28,1.38,610,2200,.047,.17,.061)
click(touch+.46,.073,.19)
radio(touch+1.08,.92,.16,True)

# 05–07. Follow the actual gait functions from arrival.js, droids.js and hero.js.
breathing(13.91,3.16,.84)
for side in [-1,1]:
    for step in range(1,10):
        q=step/10
        u=math.sqrt(q/2) if q<.5 else 1-math.sqrt((1-q)/2)
        offset=20.4+(.55 if side>0 else 0)+4.91*u-21.65
        if 0<=offset<2.94:
            boot(C[5]+offset,side,.44 if side<0 else .27)
radio(16.48,.58,-.13)
walk=np.array(telemetry['walk'])
for j,distance in enumerate(np.arange(.29,walk[-1],.58)):
    if distance<walk[0]:continue
    hit=C[6]+np.searchsorted(walk,distance)/FPS
    p=.18*(-1)**j
    t=clock(.346)
    f=187+130*np.sin(np.pi*t/.346)**1.3
    y=.017*osc(t,f)+.005*osc(t,3.2*f)+.012*band(t,526,981)
    put(hit-.318,gate(t,.092,.114)*y,p)
    thud(hit,176,.103,p,.156)
    click(hit+.014,.036,p)
    hiss(hit+.044,.17,411,1267,.029,p)
    thud(hit+.06,290,.037,p,.106)
breathing(C[7]-.18,3.95,1.44)
rate=2.72*(2.65-.64*((2.72-2.7)/2))
for j in range(8):
    when=(j+.5)*np.pi/rate
    boot(C[7]+(math.ceil(when*FPS)-1)/FPS,(-1)**j,.91)

# 08–11. Camera cuts carry the continuous gear phase into each interior.
# A six-wheel enclosed shell transmits different frequencies than an open
# four-wheel frame. Cabin air stays with the Cruiser, suit air with the CLV.
def drive(first,kind):
    light=kind=='light'
    data=np.array(telemetry[kind])
    speed,metres=data[:,:2].T
    wheels=data[:,2:]
    lengths=np.arange(len(data))/FPS
    cut=C[first+1]-C[first]
    onset=C[first]
    d=C[first+2]-onset
    t=clock(d+.15)
    rate=np.interp(t,lengths,speed)
    interior=smooth((t-cut+.026)/.10)
    on=gate(t,.093,.21)
    # Two stages of electric motor noise, low fundamental below gear mesh.
    mesh=61+23.4*rate+np.sin(t*5)*.87
    body=(.75+.26*interior)*on
    put(onset,body*((.016 if light else .019)*osc(t,mesh)+
            .0035*osc(t,mesh*2.97+3)+.007*osc(t,.47*mesh+1.4)),.065)
    gradient=np.abs(np.diff(wheels,axis=0,prepend=wheels[0:1])).mean(axis=1)
    bump=np.interp(t,lengths,np.clip(gradient*17,0,.8))
    for side in [-1,1]:
        pan=side*(.34+.22*interior)
        a=.017 if light else .024
        y=a*(.82+bump)*(1-.19*interior)*band(t,71 if light else 51,172)
        y+=.010*(.87+.26*bump-.33*interior)*band(t,310 if light else 250,748)
        y+=.0035*(1-.51*interior)*band(t,910,1600)
        put(onset,body*y,pan)
    # Individual cable blades and larger Cruiser cleats use distance,
    # not a time-based loop. Deeper body resonance enters on seat cut.
    step=.348 if light else .51
    for i,pos in enumerate(np.arange(step,metres[-1],step)):
        hit=np.interp(pos,metres,lengths)
        gain=(1.29 if i%7==3 else .79)*rng.uniform(.81,1.14)
        p=(-1)**i*.25
        hiss(onset+hit,.143,181 if light else 105,395,.024*gain,p,.007)
        if light:
            hiss(onset+hit+.014,.082,680,2020,.009*gain,p,.007)
        if i%7==3:
            thud(onset+hit,112 if light else 97,.069,p,.159)
    # Slow changes in suspension load. Use both front and rear wheels.
    shock=np.max(np.abs(np.gradient(np.gradient(wheels,axis=0),axis=0)),axis=1)
    peaks=signal.find_peaks(shock,distance=7,prominence=.0017)[0]
    for idx in peaks:
        hit=onset+lengths[idx]
        p=.3 if np.argmax(np.abs(np.gradient(wheels,axis=0)[idx]))%2 else -.3
        a=min(.93,shock[idx]*19)
        thud(hit,102 if light else 82,.21*a,p,.32)
        hiss(hit+.028,.164,270,890,.032*a,p)
        click(hit+.091,.021*a,p)
    if light:
        breathing(onset+cut-.16,d-cut+.14,1)
    else:
        mist(onset+cut-.05,d-cut+.18,142,330,.016,-.1,.14,.26)
        mist(onset+cut-.05,d-cut+.18,520,930,.007,.16,.14,.26)
    click(onset+cut+.018,.028,.19)
    print(kind,'speed',round(speed.min()*3.6,1),'to',round(speed.max()*3.6,1),'km/h, suspension events',len(peaks))

drive(8,'heavy')
drive(10,'light')

# 12. Pump transfer and two differently damped valve seats.
t=clock(3.12)
pump=gate(t,.18,.23)
put(C[12]-.05,pump*(.023*osc(t,103+np.sin(4*t))+
                    .028*band(t,162,279)*(.9+.16*np.cos(39*t))),-.13)
put(C[12]-.05,pump*.013*band(t,401,705),.23)
for off,pan in [(.375,-.27),(1.71,.24)]:
    thud(C[12]+off,170,.119,pan)
    hiss(C[12]+off+.032,1.17,650,2150,.039,pan,.073)
    click(C[12]+off+.127,.062,pan)
    hiss(C[12]+off+.158,.64,220,900,.062,pan,.027)
radio(C[12]+2.53,.89,.14,True)

# 13. Pad clamp release and two seconds of powered flight. Only a short
# recorder tail remains when the onboard accelerometer goes quiet.
launch=C[13]
click(launch-.115,.064,-.12)
thud(launch-.056,148,.178,.17,.28)
thud(launch,103,.208,0,.49)
t=clock(2.02)
distance_gain=(1-.55*smooth(t/1.9))*gate(t,.11,.035)
vibration=.94+.053*np.sin(31*t)+.05*np.cos(88*t)
for side in [-1,1]:
    y=.048*band(t,34,105)+.038*band(t,116,323)+.015*band(t,457,1480)
    put(launch-.02,distance_gain*vibration*y,side*.54)
put(launch-.02,distance_gain*(.085*osc(t,43+23*smooth(t/.68)+2*np.cos(17*t))
                              +.012*osc(t,227+15*np.sin(16*t))),0)
hiss(launch+.01,1.63,82,457,.095,0,.145)
hiss(launch+.012,1.37,680,2100,.031,.22,.16)
thud(launch+2,136,.082,0,.24)
hiss(launch+2,.31,460,1550,.024,.1,.012)
radio(launch+2.72,.51,.15,True)

# 14. Return to the remote telemetry bed. Let the loop open out, then fade.
t=clock(5.18)
distant=gate(t,.46,2.21)
put(C[14]-.18,distant*(.017*band(t,83,257)+.009*osc(t,80+np.sin(2.7*t))),-.17)
put(C[14]-.18,distant*.007*band(t,448,754),.3)
for x in np.arange(.33,3.88,.391):
    g=np.interp(x+.18,t,distant)
    thud(C[14]+x,113,.036*g,-.23,.24)
    hiss(C[14]+x+.023,.28,350,823,.011*g,-.22)
radio(C[14]+2.83,.58,-.1)
mix *= gate(clock(duration),.26,1.65)[:,None]

# Remove subsonic pressure and give the helmet channel a soft HF rolloff.
# Link both channels for the dynamics stage to keep the stereo image steady.
mix=signal.sosfilt(signal.butter(3,[29,8000],btype='bandpass',fs=R,output='sos'),mix,axis=0)
# Very short reflections in helmet, enclosure and structure. A mono fold
# cancels this side signal entirely. No outdoor echo or airborne engine sound.
t = clock(duration)
cab = smooth((t-C[9])/.09)*(1-smooth((t-C[10]+.09)/.09))
source = signal.sosfilt(signal.butter(2,[133,3990],btype='bandpass',fs=R,output='sos'),mix.mean(axis=1))
side = np.zeros(N)
for latency,amplitude in [(2.9,.17),(5.6,-.186),(8.15,.131),(11.76,.107)]:
    n = int(round(.001*R*latency))
    side[n:] += source[:-n]*amplitude
side *= .94+cab*.36
mix[:,0]+=side
mix[:,1]-=side
envelope=signal.sosfiltfilt(signal.butter(1,11,fs=R,output='sos'),np.mean(mix**2,axis=1))
reduction=(1+(np.maximum(0,envelope)/(.064**2))**1.6)**(-.17)
mix *= reduction[:,None]
mix = .84 * np.tanh(3.76*mix/.84)
mix[-8:] *= np.linspace(1,0,8)[:,None]
assert len(mix)==2352000 and np.isfinite(mix).all()
db=lambda x:20*np.log10(max(x,1e-10))
for i in range(1,15):
    segment=mix[round(C[i]*R):round(C[i+1]*R)]
    print(f'{i:02d}  {C[i]:05.2f} s    peak {db(np.max(np.abs(segment))):6.2f} dBFS    RMS {db(np.sqrt(np.mean(segment**2))):6.2f} dBFS')
print('Lengths',frames,'frames',sum(frames),'samples',len(mix),'duration',duration,'touchdown',touch)
wavfile.write('selene.wav',R,np.rint(mix*32767).astype('<i2'))
