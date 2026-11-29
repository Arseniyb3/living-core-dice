"""Draw the feather-moss cutout from a seeded arrangement of shoots."""
import math
import random
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw

out = Path(__file__).resolve().parents[2] / "assets/anemone"


def moss_cushion():
    rng=random.Random(731)
    size=384
    im=Image.new('RGBA',(size,size));pen=ImageDraw.Draw(im)
    for i in range(108):
        x=rng.gauss(size*.50,size*.133);y=size*(.99-rng.uniform(0,.18))
        off=(x/size-.5);height=size*rng.uniform(.37,.86)*(1-min(.69,abs(off)*1.2))
        drift=size*(off*1.5+rng.uniform(-.18,.18));bend=rng.uniform(-.14,.14)*size
        tone=rng.uniform(.76,1.26);points=[]
        def point(t):
            return np.array([x+drift*t**1.33+bend*math.sin(t*math.pi),y-height*t])
        for j in range(22):
            t=j/21;start=point(t);points.append(tuple(start))
            for side in (-1,1):
                leaf=height*(.075+.085*math.sin(math.pi*t))*(1-.74*t)*rng.uniform(.77,1.2)
                tip=start+np.array([side*leaf*.58,-leaf])
                mid=(start+tip)*.5
                color=tuple(int(np.clip(c*tone*(.55+.54*t),0,255)) for c in (145,155,60))
                pen.polygon([tuple(start),tuple(mid+[side*leaf*.16,0]),tuple(tip),tuple(mid-[side*leaf*.105,0])],fill=(*color,255))
        pen.line(points, fill=(int(101*tone),int(110*tone),int(45*tone),255),width=2)
    # Transparent texels carry the colour of the shoots to keep the mip fringe olive.
    background=Image.new('RGB',im.size,(105,118,48));background.paste(im,mask=im.getchannel('A'))
    background.putalpha(im.getchannel('A'));background.resize((256,256),Image.Resampling.LANCZOS).save(out/'moss-cushion.png')


if __name__=='__main__':
    moss_cushion()
