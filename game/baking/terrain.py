import numpy as np
from scipy.ndimage import map_coordinates as sample, gaussian_filter
from PIL import Image
rng=np.random.default_rng(825)
N=2561
a=np.linspace(-1,1,N,dtype='f')
A=a*54+510*a**7
x,z=np.meshgrid(A,A)
r=np.hypot(x,z)
def sat(x):return np.clip(x,0,1)
def smooth(x):return sat(x)**2*(3-2*sat(x))
def noise(k,amp=1):
 size=min(2100,int(1160/k)+4)
 return sample(rng.standard_normal((size,size),dtype='f'),(z/k,x/k),mode='grid-wrap',order=1 if k<1 else 3)*amp
roll=smooth((r-21)/35)
rim=smooth((r-66)/110)
u=noise(63)
h=(noise(121,15)+u*12+13-abs(noise(40))*3+noise(25,4))*rim
h+=smooth((r-62)/36)*(noise(5,.84)+noise(2.5,.41)+noise(1.2,.24))
h+=smooth((r-175)/172)*(r*.136+noise(48,5))
h+=np.exp(-((r-125)/34)**2)*(10+noise(45,6))
h+=roll*(noise(16,1.64)+noise(8,.75)+noise(3,.33)+noise(1.5,.139))
h+=smooth((r-13)/15)*(noise(5,.34)+noise(1.2,.09)+noise(.68,.043))
h+=noise(.36,.014)+noise(.14,.006)
# grading
h*=.23+.77*smooth((np.maximum(abs(x)/21,abs(z)/17)-.86)*3)
def crater(X,Z,R):
 i,j,k,l=np.searchsorted(A,[X-2*R,X+2*R,Z-2*R,Z+2*R])
 sub=np.s_[k:l,i:j]
 rr=np.hypot(x[sub]-X,z[sub]-Z)/R
 h[sub]+=R*(-.174*sat(1-rr**2)**1.42+.039*np.exp(-((rr-1.05)/.24)**2))
for size,spread,n in [(1.5,43,140),(.45,25,360),(7,102,80),(22,500,420)]:
 for _ in range(n):
  X,Z=rng.uniform(-spread,spread,2);R=rng.uniform(.18,1.1)*size
  if np.hypot(max(abs(X)-18,0),max(abs(Z)-13,0))<R*1.4:continue
  crater(X,Z,R)
crater(-21,5,4);crater(21,-2,2);crater(23,9,3.4)
# shallow excavation
h-=.27*np.exp(-((x+16.45)/1.54)**4-(z/1.19)**4)
# actual displaced double tracks + chevron grousers
track=np.zeros_like(x)
for side in (-1,1):
 d=z-12.9+(x-6.7)*.45-.012*np.maximum(6-x,0)**2-side*2.12
 t=(x*.91-z*.414+abs(d)*.39)
 tr=smooth((.328-abs(d))/.12)*smooth((9-x)/.65)*smooth((x+16)/6)
 tread=.55+.45*(np.cos(t*27)>.2);h-=tr*tread*.032
 track+=tr*tread
for X,Z,W,D in [(-12,0,3.45,1.98),(0,0,3.18,2.22),(12,0,3.9,2.88),(6.7,12.9,3.2,2.54),(-11,-12,1.95,1.31),(2,-12,1.5,1.21)]:
 track+=1.85*np.exp(-((x-X)/W)**4-((z-Z)/D)**4)+.44*np.exp(-((x-X)/(W+1.57))**2-((z-Z)/(D+1.57))**2)
h*=1-.554*smooth((r-24)/52)
dz,dx=np.gradient(h,A,A)
light=np.maximum(0,(.43+dx-.35*dz)/np.sqrt(1+dx**2+dz**2))
shade=np.ones_like(x)
for d in np.geomspace(.15,112,29):
 ix=np.interp(A-d,A,np.arange(N)).astype(int)
 iz=np.interp(A+d*.35,A,np.arange(N)).astype(int)
 shade=np.minimum(shade,sat((h+d*.442-h[np.ix_(iz,ix)])/(.031*d)))
light=(.033+light*shade)**.51/.68
grain=(.96+noise(32,.047)+noise(6,.039)+noise(1.3,.054)+noise(.3,.054)+noise(.12,.042)+noise(.047,.046))
raw=119*grain*(1-.29*np.minimum(track,2.8))
# distant slopes use prebaked macro lighting with the same key light
im=raw*((1-roll)+roll*light*.79)
Image.fromarray(np.uint8(np.clip(im,0,255))).save('dist/soil.jpg',quality=94)
print(h.min(),h.max());(np.clip(h[::5,::5]*160,-32767,32767).round().astype('<i2')).tofile('dist/ground.bin')
