from pathlib import Path
from math import hypot
from PIL import Image, ImageDraw, ImageFilter, ImageFont

import argparse
parser=argparse.ArgumentParser(description='Render numeral maps using local Google Fonts TTF files.')
parser.add_argument('--fonts', required=True, type=Path, help='Directory containing cinzel.ttf, fraunces.ttf, alegreya.ttf (italic), and grenze.ttf')
fonts=parser.parse_args().fonts
module=Path(__file__).resolve().parents[1]
out=module/"marks"
up=3
# Cuts are built as individual gouges. A short, shallow overrun narrows to a point at each end.
cuts=[
 [[(10,10),(29,4),(38,14),(33,51),(23,62),(6,56),(4,43),(10,10)]],
 [[(4,18),(20,5)],[(20,5),(16,59)],[(5,60),(30,57)]],
 [[(3,15),(14,5),(32,7),(37,18),(6,58)],[(5,58),(35,56)]],
 [[(3,9),(30,5)],[(32,5),(13,31)],[(12,31),(31,32),(34,44),(22,59),(4,57)]],
 [[(25,4),(3,40)],[(2,40),(38,37)],[(28,19),(23,62)]],
 [[(34,5),(9,7),(5,30)],[(5,30),(26,26),(35,35),(29,52),(18,61),(2,55)]],
 [[(31,4),(15,11),(5,31),(4,51),(16,61),(32,52),(34,36),(22,27),(5,33)]],
 [[(3,8),(36,5)],[(35,5),(11,61)],[(12,36),(31,32)]],
 [[(15,4),(30,7),(34,18),(27,28),(9,37),(4,50),(12,60),(27,59),(35,49),(32,38),(10,25),(6,14),(15,4)]],
 [[(33,29),(15,36),(4,28),(5,14),(16,4),(31,8),(35,22),(29,45),(11,61)]]
]
def chisel(value):
    image=Image.new("L",((len(value)*51+17)*up,87*up));pen=ImageDraw.Draw(image)
    for index,digit in enumerate(value):
        for path in cuts[int(digit)]:
            for k,(a,b) in enumerate(zip(path,path[1:])):
                dx,dy=b[0]-a[0],b[1]-a[1];length=hypot(dx,dy)
                dx,dy=dx/length,dy/length
                reachA=6 if k==0 else 2
                reachB=8 if k==len(path)-2 else 2
                w=2.3+1.1*abs(dy)
                pts=[(a[0]-dx*reachA,a[1]-dy*reachA),(a[0]-dy*w,a[1]+dx*w),
                     (b[0]-dy*w*.68,b[1]+dx*w*.68),(b[0]+dx*reachB,b[1]+dy*reachB),
                     (b[0]+dy*w*.72,b[1]-dx*w*.72),(a[0]+dy*w*.77,a[1]-dx*w*.77)]
                pen.polygon([((x+index*51+12)*up,(y+9)*up) for x,y in pts],fill=255)
    return image.crop(image.getbbox())

def letterform(kind,value):
    if kind=="armor":return chisel(value)
    family,axes={"eye":("cinzel",[610]),"liquid":("fraunces",[68,530,80,1]),
                 "spider":("grenze",[430]),"fairy":("alegreya",[620]),"skull":("grenze",[685])}[kind]
    font=ImageFont.truetype(str(fonts/(family+".ttf")),180*up)
    font.set_variation_by_axes(axes)
    im=Image.new("L",(580*up,290*up))
    ImageDraw.Draw(im).text((12*up,0),value,font=font,fill=255)
    shape=im.crop(im.getbbox())
    if kind not in {"fairy","liquid","spider"}:return shape
    # Grow the ornament from an inked serif, so it shares a stroke at game resolution.
    scale=shape.height/100
    pad=round(20*scale)
    decorated=Image.new("L",(shape.width+2*pad,shape.height+2*pad))
    decorated.paste(shape,(pad,pad))
    pen=ImageDraw.Draw(decorated)
    def at(x,y):return (int(anchor[0]+x*scale),int(anchor[1]+y*scale))
    top=round(shape.height*.19)
    band=shape.crop((0,0,shape.width,top)).getbbox()
    if not band:return shape
    xx=band[2]-1
    yy=next((y for y in range(top) if shape.getpixel((xx,y))>32),top//2)
    anchor=(pad+xx,pad+yy)
    if kind=="fairy":
        pen.polygon([at(-2,2),at(0,-3),at(4,-7),at(12,-11),at(10,-4),at(7,0)],fill=255)
        pen.polygon([at(0,2),at(4,1),at(11,2),at(15,6),at(8,6),at(4,5)],fill=255)
    elif kind=="liquid":
        pen.line([at(-2,1),at(2,0),at(6,-1),at(9,-4)],fill=255,width=max(1,round(2.7*scale)))
        pen.ellipse([at(6,-9),at(12,-3)],fill=255)
    else:
        pen.line([at(-2,1),at(4,-3),at(12,-7)],fill=255,width=max(1,round(2.1*scale)))
        pen.line([at(1,0),at(4,1),at(9,2)],fill=255,width=max(1,round(1.6*scale)))
    return decorated.crop(decorated.getbbox())

def place(kind,layout,value):
    shape=letterform(kind,value)
    y={"tip":128,"square":49 if kind in {"eye","skull"} else 128,
       "triangle":174 if kind in {"eye","skull"} else 143,"face":151 if kind in {"eye","skull"} else 129}[layout]
    target_h={"tip":205,"square":60 if kind=="eye" else 90,
              "triangle":58 if kind=="eye" else 64,"face":59 if kind=="eye" else 73}[layout]
    height=target_h*up
    max_width=({"tip":203,"square":163,"triangle":116,"face":147}[layout])*up
    width=min(max_width,round(height*shape.width/shape.height))
    shape=shape.resize((width,height),Image.Resampling.LANCZOS)
    # Include the orientation notch in the optical centre of the complete mark.
    notch=value in {"6","9"}
    full_h=height+(8*up if notch else 0)
    tile=Image.new("L",(256*up,256*up))
    x=128*up
    top=round(y*up-full_h/2)
    tile.paste(shape,(x-width//2,top))
    if notch:
        bar_y=top+height+5*up
        ImageDraw.Draw(tile).polygon([(x-7*up,bar_y),(x,bar_y-2*up),(x+7*up,bar_y),(x,bar_y+2*up)],fill=255)
    ink=tile.resize((256,256),Image.Resampling.LANCZOS)
    edge=ink.filter(ImageFilter.MaxFilter(3 if kind=='armor' else 5))
    depth=ink.filter(ImageFilter.MinFilter(5)).filter(ImageFilter.GaussianBlur(.8))
    # RGB encode mouth, recessed bed profile and fill; alpha limits the native atlas footprint.
    return Image.merge("RGBA",(Image.new("L",ink.size,255),depth,ink,edge))

for kind in ["eye","liquid","armor","spider","fairy","skull"]:
    directory=out if kind=="eye" else out/kind
    directory.mkdir(parents=True,exist_ok=True)
    for layout,labels in [
        ("tip",map(str, range(1,5))),
        ("square",map(str, range(1,7))),
        ("triangle",map(str, range(1,21))),
        ("face",sorted(set(map(str,range(13))) | set(map(str,range(20,100,10))) | {"00"})),
    ]:
        for value in labels:
            image=place(kind,layout,value)
            if kind=="liquid" and layout=="square":
                l,t,r,b=image.getchannel("A").getbbox()
                assert abs((l+r)/2-128)<=1 and abs((t+b)/2-128)<=2,(value,l,t,r,b)
            image.save(directory/f"{layout}-{value}.png",optimize=True)
