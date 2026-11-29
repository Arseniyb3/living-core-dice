"""Bake three tepal pigments from the garden concept and a cutout moss cushion."""
import math
import random
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

out = Path(__file__).resolve().parents[2] / "assets/anemone"


def tepal_atlas(concept):
    src = np.asarray(Image.open(concept).convert("RGB"), dtype=float)
    # Corresponding landmarks on either edge of the right, upper and lower
    # tepals of the front-facing flower, measured in the 1312px concept.
    pairs = [
        ([(729,549),(731,501),(738,465),(753,442),(775,441),(806,459),(844,474),(876,482)],
         [(735,572),(753,590),(781,602),(809,603),(835,589),(859,564),(875,531),(879,495)]),
        ([(621,492),(599,464),(574,432),(552,407),(535,376),(539,365),(574,348),(625,312)],
         [(695,492),(715,470),(730,448),(734,421),(715,389),(691,365),(671,344),(644,315)]),
        ([(680,622),(675,652),(672,678),(675,707),(687,732),(700,748),(724,758),(746,765)],
         [(726,596),(748,612),(766,634),(782,656),(782,689),(774,716),(758,741),(750,759)])]
    t, w = np.meshgrid(np.linspace(0,1,320),np.linspace(1,0,256))
    tiles=[]
    for left,right in pairs:
        def curve(points):
            return np.stack([np.interp(t,np.linspace(0,1,len(points)),v) for v in zip(*points)],axis=-1)
        xy=curve(left)*(1-w[...,None])+curve(right)*w[...,None]
        xy *= np.array([src.shape[1]/1312,src.shape[0]/1199])
        x,y=xy[...,0],xy[...,1];ix,iy=x.astype(int),y.astype(int)
        dx,dy=(x-ix)[...,None],(y-iy)[...,None]
        rgb=(src[iy,ix]*(1-dx)+src[iy,ix+1]*dx)*(1-dy)+(src[iy+1,ix]*(1-dx)+src[iy+1,ix+1]*dx)*dy
        # Remove broad baked illumination but retain the pigment and pale venation.
        blur=np.asarray(Image.fromarray(rgb.astype('uint8')).filter(ImageFilter.GaussianBlur(9)),dtype=float)
        luma=blur@np.array([.25,.59,.16])
        rgb=(rgb+.55*(rgb-blur))*(.45+.55*181/np.maximum(80,luma))[...,None]
        tiles.append(np.uint8(np.clip(rgb,0,255)))
    Image.fromarray(np.vstack(tiles)).save(out/'tepal-pigments.jpg',quality=95,subsampling=0)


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


def cambium(concept):
    src=np.asarray(Image.open(concept).convert('RGB'),dtype=float)
    u,v=np.meshgrid(np.arange(192)/192,np.arange(400)/400)
    # The curved trunk to the left of the main blossom. A mirrored wrap puts
    # its narrow strip around the circumference without a cut through a ridge.
    y=267+(1-np.cos(2*np.pi*v))*.5*198
    cy=[267,285,310,335,360,385,410,435,465]
    cx=[595,580,560,544,527,508,484,463,433]
    half=np.interp(y,cy,[8,10,12,13,13,14,14,15,15])
    x=np.interp(y,cy,cx)+half*np.cos(np.pi*2*u)
    ix=x.astype(int);iy=y.astype(int);a=(x-ix)[...,None];b=(y-iy)[...,None]
    tex=(src[iy,ix]*(1-a)+src[iy,ix+1]*a)*(1-b)+(src[iy+1,ix]*(1-a)+src[iy+1,ix+1]*a)*b
    rgb=Image.fromarray(np.uint8(np.clip(tex,0,255)))
    rgb.save(out/'cambium.jpg',quality=95,subsampling=0)


if __name__=='__main__':
    tepal_atlas(sys.argv[1])
    cambium(sys.argv[1])
    moss_cushion()
