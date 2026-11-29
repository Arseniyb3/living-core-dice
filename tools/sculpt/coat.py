"""Paint directional guard hairs over the markings of the sculpted wolf spider."""
from pathlib import Path
import numpy as np
from PIL import Image,ImageDraw

N=768
rng=np.random.default_rng(872)
v,u=np.mgrid[0:N,0:N]/N
def smooth(a,b,t):
    x=np.clip((t-a)/(b-a),0,1);return x*x*(3-2*x)
def cloud(scale):
    im=Image.fromarray(rng.integers(0,255,(scale,scale),dtype='uint8')).resize((N,N),Image.Resampling.BICUBIC)
    return np.asarray(im,dtype=float)/255-.5
for_noise=cloud(39);fine=cloud(105);broad=cloud(9)
abdomen=v>.5
angle=np.pi*((1-v-np.where(abdomen,.25,.75))/.246)
s=np.abs(np.sin(angle));dorsal=smooth(-.35,.62,np.cos(angle))
outline=.34+.24*np.sin(np.pi*u)+.048*np.sin(22*u)+.10*for_noise
bands=1-smooth(.035,.235,np.abs(s-outline))
cardiac=(1-smooth(.09,.29,s))*(1-smooth(.50,.71,u))
chev=(1-smooth(.025,.13,np.abs((4.1*u+.55*s+.1*for_noise)%1-.5)))*smooth(.36,.84,1-u)
median=(1-smooth(.09,.34,s+.04*np.cos(13*u)))*(.61+.35*np.sin(np.pi*u))
radial=.58*(1-smooth(.035,.19,np.abs(s-.74+.07*np.cos(u*26))))
coat=np.clip((np.where(abdomen,.11+.82*bands+.34*chev-.15*cardiac,.12+median+radial)+.16*broad+.25*for_noise+.23*fine)*dorsal,0,1)
col=np.array([39,31,28])+(np.array([164,118,72])-np.array([39,31,28]))*coat[...,None]
col+=rng.normal(0,3,(N,N,1))
im=Image.fromarray(np.uint8(np.clip(col,0,255)));draw=ImageDraw.Draw(im)
for x,y in rng.integers(0,N,(125000,2)):
    tone=col[y,x]+rng.normal(10,17);c=tuple(np.clip(tone,10,207).astype(int))
    a=angle[y,x];sweep=.4*np.sin(2*a)+.24*np.sin(9*u[y,x]+a)
    length=rng.uniform(1.6,6.4)
    draw.line((x,y,x-length,y+length*sweep+rng.normal(0,.42)),fill=c)
im.save(Path(__file__).resolve().parents[2]/'assets/brood/wolf-velvet.jpg',quality=93,subsampling=0)
