"""Sculpt the patrolling wolf spider in Blender, including its groom and leg weights."""
import sys
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parent))
from common import *
import random
from mathutils import noise

bpy.ops.wm.read_factory_settings(use_empty=True)
rng=random.Random(2491);verts=[];faces=[];rig=[];tint=[];tex=[]
def mark(part,color,uv=(0,0),leg=-1,weight=0):
    rig.append((part,(leg%4+int(leg>=4))%2 if leg>=0 else -1,weight,leg))
    tint.append(color);tex.append(uv)
def add(p,part,color,uv=(0,0),leg=-1,weight=0):
    verts.append(p);mark(part,color,uv,leg,weight);return len(verts)-1
def lerp(c,d,t):return tuple(a+(b-a)*t for a,b in zip(c,d))
dark=(.034,.019,.013);buff=(.40,.235,.107)
def fur_pattern(part,t,a):
    s=abs(math.sin(a));top=smooth(-.25,.68,math.cos(a))
    if part==0:
        outline=.35+.22*math.sin(math.pi*t)+.055*math.sin(22*t)
        flank=1-smooth(.065,.25,abs(s-outline))
        heart=(1-smooth(.09,.36,s))*(1-smooth(.50,.71,t))
        chev=(1-smooth(.035,.105,abs((4.1*t+.55*s)%1-.5)))*smooth(.44,.8,t)
        return clamp((.17+.69*flank+.27*chev-.18*heart)*top)
    median=(1-smooth(.08,.30,s+.032*math.cos(13*t)))*(.59+.37*math.sin(math.pi*t))
    radial=.54*(1-smooth(.045,.16,abs(s-.74+.09*math.cos(t*27))))
    return clamp((.105+median+radial)*top)
def hair(p,normal,back,length,width,color,leg=-1,weight=0):
    sweep=normal*.54+back*.92;tip=p+sweep.normalized()*length
    wing=normal.cross(sweep)
    if wing.length_squared<1e-8: wing=normal.cross(V((.31,.56,.77)))
    wing.normalize();wing*=width
    k=add(p-wing,5,tuple(c*.65 for c in color),leg=leg,weight=weight)
    add(p+wing,5,color,leg=leg,weight=weight);add(tip,5,color,leg=leg,weight=weight)
    faces.append((k,k+1,k+2))
def carapace(part,stations,segments,groom):
    first=len(verts);rings=len(stations)
    for i,(z,w,low,high) in enumerate(stations):
        t=i/(rings-1)
        for j in range(segments+1):
            a=-math.pi+math.tau*j/segments
            si,co=math.sin(a),math.cos(a);shoulder=1+.10*max(co,0)**2
            height=(high-low)/2
            y=(high+low)/2+height*co
            if part==1:
                # The fovea and radiating thoracic grooves are in the surface.
                y-=max(0,co)**2*(.025*math.exp(-((t-.36)/.18)**2-(si/.13)**2)+
                    .014*max(0,math.cos(24*t+2.9*abs(si)))**4*abs(si))
            p=V((w*si*shoulder,y,z))
            strength=fur_pattern(part,t,a)
            add(p,part,lerp(dark,buff,strength),(.008+.984*t,(.25 if part==0 else .75)+.246*a/math.pi))
            if i and j:
                k=first+i*(segments+1)+j;faces.append((k-segments-2,k-1,k,k-segments-1))
    for j in range(groom):
        t=rng.uniform(.055,.951);f=t*(rings-1);i=int(f);s=f-i
        z,w,lo,hi=lerp(stations[i],stations[i+1],s)
        a=rng.uniform(-2.28,2.28);si,co=math.sin(a),math.cos(a)
        n=V((si,co,.22*math.cos(math.pi*t))).normalized()
        p=V((w*si*(1+.10*max(co,0)**2),(lo+hi)/2+(hi-lo)*co/2,z))
        length=rng.uniform(.010,.036)*(1+.60*abs(si))
        c=lerp(dark,buff,clamp(fur_pattern(part,t,a)+rng.uniform(-.25,.25)))
        hair(p,n,V((si*.21,-.07,-1)),length,rng.uniform(.0013,.0031),c)
def segment(points,widths,part,color,leg=-1,weights=None,sides=9):
    pts=[V(p) for p in points];weights=weights or [0]*len(pts)
    def attributes(p,n,t,a):
        i=round(t*(len(pts)-1));c=color(t,a) if callable(color) else color
        mark(part,c,(t,a/math.tau),leg,weights[i])
    tube(verts,faces,pts,widths,sides,surface=attributes)
def oval(center,radius,part,col,rows=5,cols=9):
    c=V(center);first=len(verts)
    for j in range(rows+1):
        a=math.pi*j/rows
        for k in range(cols):
            b=math.tau*k/cols
            pt=V((radius[0]*math.sin(a)*math.cos(b),radius[1]*math.cos(a),radius[2]*math.sin(a)*math.sin(b)))
            add(c+pt,part,col)
            if j:
                i=first+j*cols+k;l=first+j*cols+(k+1)%cols
                faces.append((i-cols,l-cols,l,i))

# Longitudinal stations control silhouette, shoulder, waist and flattened eye shelf.
carapace(0,[(-.61,.018,.26,.29),(-.586,.083,.211,.357),(-.54,.149,.168,.412),(-.465,.196,.139,.465),
    (-.36,.222,.132,.497),(-.25,.234,.132,.513),(-.13,.216,.140,.501),(-.046,.177,.158,.461),
    (.015,.101,.198,.395),(.045,.050,.235,.329)],32,920)
carapace(1,[(.009,.047,.214,.318),(.05,.118,.171,.378),(.104,.163,.164,.405),(.174,.194,.155,.41),
    (.24,.197,.161,.423),(.306,.164,.166,.444),(.358,.135,.183,.441),(.398,.111,.210,.399),
    (.415,.093,.234,.358),(.421,.046,.26,.32)],30,500)
for s in [-1,1]:
    # Paired spinnerets, dark chelicerae, hooked fangs, five-segment palps.
    segment([(s*.032,.263,-.56),(s*.051,.205,-.61),(s*.042,.208,-.638)],[.030,.022,.009],1,dark)
    oval((s*.069,.247,.392),(.060,.084,.062),1,(.054,.031,.017))
    segment([(s*.076,.222,.43),(s*.080,.17,.46),(s*.047,.143,.461),(s*.026,.15,.45)],
            [.029,.020,.010,.002],4,(.018,.009,.006),sides=7)
    segment([(s*.126,.265,.278),(s*.165,.263,.346),(s*.183,.218,.423),(s*.14,.170,.482),(s*.126,.155,.498)],
            [.032,.027,.021,.027,.007],2,(.13,.078,.036))
    for x,y,z,r in [(.059,.407,.385,.021),(.125,.401,.313,.015),(.029,.370,.41,.009),(.09,.362,.404,.010)]:
        oval((s*x,y,z),(r*1.28,r*.92,r),1,(.063,.040,.021))
        oval((s*x,y+r*.34,z+r*.38),(r*.87,r*.78,r*.84),4,(.006,.005,.004))
    for row in range(4):
        leg=row+(4 if s>0 else 0)
        def mirror(p):return V((p[0]*s,p[1],p[2]))
        tips=[(.53,.018,.88),(.81,.018,.44),(.84,.018,-.19),(.62,.018,-.81)]
        knees=[(.339,.459,.538),(.457,.434,.340),(.48,.401,-.105),(.379,.432,-.399)]
        toe=mirror(tips[row]);knee=mirror(knees[row])
        hip=mirror((.144,.237,.265-row*.060));trochanter=mirror((.220,.282,.290-row*.093))
        ankle=knee.lerp(toe,.70);ankle.y=.123
        pts=[hip,trochanter,trochanter.lerp(knee,.23),trochanter.lerp(knee,.72),knee,
             knee.lerp(ankle,.13),knee.lerp(ankle,.44),ankle,ankle.lerp(toe,.12),ankle.lerp(toe,.68),toe]
        widths=[.036,.044,.040,.036,.036,.030,.023,.019,.018,.011,.004]
        weights=[0,.04,.09,.20,.30,.38,.54,.76,.81,.95,1]
        def legcoat(t,a):
            pale=.47*math.exp(-((t-.34)/.105)**2)+.62*math.exp(-((t-.58)/.067)**2)+.46*math.exp(-((t-.81)/.057)**2)
            return lerp((.047,.024,.014),(.48,.324,.168),clamp(.066+pale+.08*math.cos(a*3)))
        segment(pts,widths,2,legcoat,leg,weights,10)
        for j in range(72):
            k=rng.randrange(1,9);u=rng.random();start=pts[k].lerp(pts[k+1],u);axis=(pts[k+1]-pts[k]).normalized()
            side=axis.cross(V((0,1,0))).normalized();a=rng.random()*math.tau;n=side*math.cos(a)+axis.cross(side)*math.sin(a)
            p=start+n*(widths[k]*(1-u)+widths[k+1]*u)
            hair(p,n,axis,rng.uniform(.013,.042),.0017,legcoat((k+u)/10,a),leg,weights[k]*(1-u)+weights[k+1]*u)

obj=new_mesh('Lycosidae | eight weighted legs and directional setae',verts,faces)
pigment_material(obj,tint,.90);point_attribute(obj.data,'Gait',rig,'FLOAT_COLOR')
for i in range(8):
    group=obj.vertex_groups.new(name=('L' if i<4 else 'R')+str(i%4+1))
    for j,(_,_,weight,limb) in enumerate(rig):
        if limb==i:group.add([j],max(.001,weight),'REPLACE')
uv=obj.data.uv_layers.new(name='Coat')
for loop in obj.data.loops:uv.data[loop.index].uv=tex[loop.vertex_index]
# Recalculate consistent outward normals on the closed anatomical surfaces.
import bmesh
bm=bmesh.new();bm.from_mesh(obj.data);bmesh.ops.recalc_face_normals(bm,faces=bm.faces[:]);bm.to_mesh(obj.data);bm.free()
export_mesh(obj,'wolf.json.gz',[('joint',rig,4),('tint',tint,3),('uv',tex,2)])
bpy.context.preferences.filepaths.save_version=0
bpy.ops.wm.save_as_mainfile(filepath=sys.argv[-1],compress=True)
